/* ============================================================
   Şəbəkə qatı — oyunun onlayn nəqliyyatı.
   ------------------------------------------------------------
   Plain static hosting: the browser talks MQTT 3.1.1 over a
   WebSocket straight to a public broker, so there is no backend
   of our own and no secret key to leak.

   Rooms are just topic prefixes:
       <ns>/r/<ROOMCODE>/pos     player positions
       <ns>/r/<ROOMCODE>/ev      gameplay events
       <ns>/r/<ROOMCODE>/snap    host snapshots
       <ns>/r/<ROOMCODE>/pres    presence heartbeats
       <ns>/rooms/<ROOMCODE>     retained room advert (open rooms)

   Otaq kodu 6 simvoldur, oxşar görünən simvollar (I/O/0/1) atılıb.
   ============================================================ */
(function (global) {
  'use strict';

  var BROKERS = [
    'wss://broker.emqx.io:8084/mqtt',
    'wss://broker.hivemq.com:8884/mqtt',
    'wss://test.mosquitto.org:8081/mqtt'
  ];
  var NS = 'sonzona/v1';
  var ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  var CODE_LEN = 6;
  var KEEPALIVE = 45;
  var PING_MS = 20000;
  var PRESENCE_MS = 4000;
  var PRESENCE_TTL = 16000;
  var POS_GAP = 85;
  var MAX_EV_PER_SEC = 14;
  var RECONNECT_MAX = 8;
  var ROOM_AD_MS = 2500;
  var ROOM_TTL = 14000;

  var PALETTE = ['#f2c14e', '#67d5c1', '#8fb8ff', '#ff8fa8', '#b6e06a', '#d9a3ff', '#ffb46b', '#7ee0f0'];

  // ---------------------------------------------------------------- helpers
  function randInt(n) {
    if (global.crypto && global.crypto.getRandomValues) {
      var a = new Uint32Array(1);
      global.crypto.getRandomValues(a);
      return a[0] % n;
    }
    return Math.floor(Math.random() * n);
  }
  function makeCode() {
    var out = '';
    for (var i = 0; i < CODE_LEN; i++) out += ALPHABET[randInt(ALPHABET.length)];
    return out;
  }
  function makeId() {
    var s = '';
    for (var i = 0; i < 4; i++) s += randInt(0x10000).toString(16).padStart(2, '0');
    return s;
  }
  // Otaq rejimi: 'br' | 'zombie' | 'dungeon' | 'coop'. Əvvəl hər şey 'br'
  // olmayan 'coop'-a yığılırdı — ona görə zombi otağı labirent kimi başlayırdı.
  function normalizeMode(raw) {
    var m = String(raw || '').toLowerCase();
    if (m === 'br') return 'br';
    if (m === 'zombie') return 'zombie';
    if (m === 'dungeon') return 'dungeon';
    return 'coop';
  }
  function normalizeCode(raw) {
    return String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LEN);
  }
  function nowMs() { return (global.performance && performance.now) ? performance.now() : Date.now(); }
  function enc(s) {
    var str = String(s);
    var bytes = [];
    for (var i = 0; i < str.length; i++) {
      var c = str.charCodeAt(i);
      if (c < 0x80) bytes.push(c);
      else if (c < 0x800) bytes.push(0xc0 | (c >> 6), 0x80 | (c & 63));
      else bytes.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    }
    return new Uint8Array(bytes);
  }
  function dec(bytes) {
    var s = '';
    for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    try { return decodeURIComponent(escape(s)); } catch (e) { return s; }
  }

  // ---------------------------------------------------------------- mqtt codec
  function encStr(s) {
    var b = enc(s);
    var out = new Uint8Array(2 + b.length);
    out[0] = b.length >> 8; out[1] = b.length & 255;
    out.set(b, 2);
    return out;
  }
  function encVarLen(n) {
    var out = [];
    do {
      var d = n % 128;
      n = Math.floor(n / 128);
      if (n > 0) d |= 128;
      out.push(d);
    } while (n > 0);
    return out;
  }
  function concat(list) {
    var len = 0, i;
    for (i = 0; i < list.length; i++) len += list[i].length;
    var out = new Uint8Array(len), off = 0;
    for (i = 0; i < list.length; i++) { out.set(list[i], off); off += list[i].length; }
    return out;
  }
  function mkPacket(type, flags, body) {
    var head = [(type << 4) | flags];
    var l = encVarLen(body.length);
    for (var i = 0; i < l.length; i++) head.push(l[i]);
    return concat([new Uint8Array(head), body]);
  }
  function connectPacket(clientId) {
    return mkPacket(1, 0, concat([
      encStr('MQTT'), new Uint8Array([4, 0x02, KEEPALIVE >> 8, KEEPALIVE & 255]), encStr(clientId)
    ]));
  }
  function subscribePacket(pid, filter) {
    return mkPacket(8, 2, concat([
      new Uint8Array([pid >> 8, pid & 255]), encStr(filter), new Uint8Array([0])
    ]));
  }
  function unsubscribePacket(pid, filter) {
    return mkPacket(10, 2, concat([
      new Uint8Array([pid >> 8, pid & 255]), encStr(filter)
    ]));
  }
  function publishPacket(topic, payload, retain) {
    return mkPacket(3, retain ? 1 : 0, concat([encStr(topic), payload]));
  }
  function pingPacket() { return mkPacket(12, 0, new Uint8Array(0)); }

  // Pulls complete control packets out of a rolling byte buffer.
  function decodePackets(buf) {
    var out = [], off = 0;
    while (off + 2 <= buf.length) {
      var type = buf[off] >> 4;
      var flags = buf[off] & 15;
      var mult = 1, len = 0, i = off + 1, byte, guard = 0;
      do {
        if (i >= buf.length) return { packets: out, rest: buf.subarray(off) };
        byte = buf[i++];
        len += (byte & 127) * mult;
        mult *= 128;
      } while ((byte & 128) && guard++ < 4);
      if (i + len > buf.length) return { packets: out, rest: buf.subarray(off) };
      out.push({ type: type, flags: flags, body: buf.subarray(i, i + len) });
      off = i + len;
    }
    return { packets: out, rest: buf.subarray(off) };
  }

  var listeners = { status: [], roster: [], pos: [], ev: [], snap: [], rooms: [], error: [] };

  var Net = {
    supported: typeof global.WebSocket === 'function',
    status: 'offline',        // offline | connecting | online | reconnecting | error
    roomCode: null,
    roomMode: 'coop',
    roomCap: 4,
    selfId: makeId(),
    name: 'Oyunçu',
    colorIdx: 0,
    profile: null,
    players: {},
    hostId: null,
    latency: 0,
    lastError: null,
    openRooms: {},

    on: function (type, fn) {
      if (listeners[type] && typeof fn === 'function') listeners[type].push(fn);
      return this;
    },
    emit: function (type, payload) {
      var arr = listeners[type] || [];
      for (var i = 0; i < arr.length; i++) {
        try { arr[i](payload); } catch (e) { /* one bad listener must not break the link */ }
      }
    },

    /* ------------------------------------------------------------ internals */
    _ws: null,
    _buf: new Uint8Array(0),
    _pid: 0,
    _joined: false,
    _wantOpen: false,
    _attempts: 0,
    _brokerIdx: 0,
    _pingTimer: null,
    _presTimer: null,
    _adTimer: null,
    _sweepTimer: null,
    _reconnectTimer: null,
    _lastPosAt: 0,
    _lastPosKey: '',
    _evWindow: [],
    _roomTopic: null,
    _roomsTopic: null,
    _watchingRooms: false,
    _joinWaiter: null,

    _nextPid: function () {
      this._pid = (this._pid + 1) % 60000;
      if (!this._pid) this._pid = 1;
      return this._pid;
    },

    _setStatus: function (s, info) {
      this.status = s;
      this.emit('status', { status: s, info: info || null });
    },

    _url: function () {
      return BROKERS[this._brokerIdx % BROKERS.length];
    },

    _send: function (bytes) {
      var ws = this._ws;
      if (!ws || ws.readyState !== 1) return false;
      try { ws.send(bytes); return true; } catch (e) { return false; }
    },

    _open: function () {
      var self = this;
      if (!this.supported) { this._setStatus('error', 'Bu brauzer WebSocket dəstəkləmir'); return; }
      this._closeSocket();
      this._buf = new Uint8Array(0);
      this._setStatus(this._attempts ? 'reconnecting' : 'connecting');

      var ws;
      try { ws = new WebSocket(this._url(), 'mqtt'); }
      catch (e) {
        try { ws = new WebSocket(this._url()); } catch (e2) { this._setStatus('error', 'Şəbəkəyə qoşulmaq alınmadı'); return; }
      }
      this._ws = ws;
      ws.binaryType = 'arraybuffer';

      var watchdog = setTimeout(function () {
        if (self._joined || self._ws !== ws) return;
        self.lastError = 'Server cavab vermədi';
        try { ws.close(); } catch (e) {}
      }, 9000);

      ws.onopen = function () {
        self.lastError = null;
        self._send(connectPacket('sz_' + self.selfId + '_' + randInt(9999)));
      };
      ws.onmessage = function (ev) {
        var raw = ev.data;
        if (typeof raw === 'string') return;
        var bytes = new Uint8Array(raw);
        var joined = new Uint8Array(self._buf.length + bytes.length);
        joined.set(self._buf, 0);
        joined.set(bytes, self._buf.length);
        var res = decodePackets(joined);
        self._buf = res.rest;
        for (var i = 0; i < res.packets.length; i++) self._onPacket(res.packets[i], watchdog);
      };
      ws.onerror = function () { self.lastError = 'Şəbəkə xətası'; };
      ws.onclose = function () {
        clearTimeout(watchdog);
        if (self._ws !== ws) return;
        self._ws = null;
        self._stopTimers();
        self._joined = false;
        if (!self._wantOpen) { self._setStatus('offline'); return; }
        self._attempts++;
        if (self._attempts > RECONNECT_MAX) {
          self._setStatus('error', self.lastError || 'Bağlantı kəsildi');
          self._wantOpen = false;
          self._failJoin(new Error(self.lastError || 'Bağlantı qurulmadı'));
          return;
        }
        // rotate brokers so a single dead node cannot block us
        if (self._attempts % 2 === 0) self._brokerIdx++;
        self._setStatus('reconnecting');
        clearTimeout(self._reconnectTimer);
        self._reconnectTimer = setTimeout(function () { self._open(); }, Math.min(900 * self._attempts, 5000));
      };
    },

    _closeSocket: function () {
      if (this._ws) {
        try { this._ws.close(); } catch (e) {}
        this._ws = null;
      }
    },

    _failJoin: function (err) {
      var w = this._joinWaiter;
      if (!w) return;
      this._joinWaiter = null;
      clearTimeout(w.timer);
      w.reject(err);
    },

    _onPacket: function (p, watchdog) {
      var i, t = p.type;
      if (t === 2) {                              // CONNACK
        var rc = p.body.length > 1 ? p.body[1] : 0;
        if (rc !== 0) {
          this.lastError = 'Broker rədd etdi (' + rc + ')';
          this._brokerIdx++;
          try { this._ws.close(); } catch (e) {}
          return;
        }
        this._attempts = 0;
        this._startTimers();
        this._subscribeAll();
        return;
      }
      if (t === 9) {                              // SUBACK
        if (!this._joined) {
          this._joined = true;
          clearTimeout(watchdog);
          this._setStatus('online');
          this._announcePresence();
          this._advertiseRoom();
          var w = this._joinWaiter;
          if (w) {
            this._joinWaiter = null;
            clearTimeout(w.timer);
            w.resolve(this.roomCode);
          }
        }
        return;
      }
      if (t === 3) {                              // PUBLISH
        var off = 0;
        var tl = (p.body[0] << 8) | p.body[1];
        off = 2;
        var topic = dec(p.body.subarray(off, off + tl));
        off += tl;
        var qos = (p.flags >> 1) & 3;
        if (qos > 0) off += 2;
        var payload = p.body.subarray(off);
        this._onPublish(topic, payload);
        return;
      }
      if (t === 13) return;                        // PINGRESP
      if (t === 14) {                              // DISCONNECT by broker
        try { this._ws.close(); } catch (e) {}
      }
    },

    _startTimers: function () {
      var self = this;
      this._stopTimers();
      this._pingTimer = setInterval(function () { self._send(pingPacket()); }, PING_MS);
      this._presTimer = setInterval(function () {
        self._announcePresence();
        self._prunePlayers();
      }, PRESENCE_MS);
      this._adTimer = setInterval(function () { self._advertiseRoom(); }, ROOM_AD_MS);
    },

    _stopTimers: function () {
      if (this._pingTimer) { clearInterval(this._pingTimer); this._pingTimer = null; }
      if (this._presTimer) { clearInterval(this._presTimer); this._presTimer = null; }
      if (this._adTimer) { clearInterval(this._adTimer); this._adTimer = null; }
    },

    _subscribeAll: function () {
      if (this._roomTopic) this._send(subscribePacket(this._nextPid(), this._roomTopic + '/#'));
      if (this._watchingRooms) this._send(subscribePacket(this._nextPid(), NS + '/rooms/+'));
    },

    _publish: function (suffix, obj, retain) {
      if (!this.roomCode) return;
      this._send(publishPacket(NS + '/r/' + this.roomCode + '/' + suffix, enc(JSON.stringify(obj)), !!retain));
    },

    _onPublish: function (topic, payload) {
      var text = dec(payload);
      if (!text) {
        // an empty retained advert means the room closed
        if (topic.indexOf(NS + '/rooms/') === 0) {
          var gone = topic.slice((NS + '/rooms/').length);
          if (this.openRooms[gone]) {
            delete this.openRooms[gone];
            this.emit('rooms', this.roomList());
          }
        }
        return;
      }
      var data;
      try { data = JSON.parse(text); } catch (e) { return; }

      if (topic.indexOf(NS + '/rooms/') === 0) {
        var code = topic.slice((NS + '/rooms/').length);
        if (!data || !data.ts || Date.now() - data.ts > ROOM_TTL) {
          if (this.openRooms[code]) { delete this.openRooms[code]; this.emit('rooms', this.roomList()); }
          return;
        }
        this.openRooms[code] = {
          code: code, mode: normalizeMode(data.mode),
          cap: Math.max(2, Math.min(10, data.cap || 4)),
          n: Math.max(1, data.n || 1), name: data.name || 'Otaq', ts: data.ts
        };
        this.emit('rooms', this.roomList());
        return;
      }

      var prefix = NS + '/r/' + this.roomCode + '/';
      if (topic.indexOf(prefix) !== 0) return;
      var kind = topic.slice(prefix.length);
      if (kind === 'pos') { this._onPeerPresence(data, true); this.emit('pos', data); }
      else if (kind === 'ev') {
        if (data && data.t === 'req') this.emit('ev', { t: 'req', i: data.i });
        else this.emit('ev', data);
      } else if (kind === 'snap') this.emit('snap', data);
      else if (kind === 'pres') this._onPeerPresence(data, false);
    },

    _onPeerPresence: function (d, moving) {
      if (!d || !d.i || d.i === this.selfId) return;
      var prev = this.players[d.i];
      var p = prev || { id: d.i, hp: 100, level: 1, x: 0, y: 0 };
      p.name = d.n || p.name || 'Oyunçu';
      p.color = d.c || p.color || PALETTE[0];
      if (typeof d.hp === 'number') p.hp = d.hp;
      else if (typeof d.h === 'number') p.hp = d.h;
      if (typeof d.lv === 'number') p.lv = d.lv;
      p.level = p.lv || 1;
      p.weapon = d.w || p.weapon;
      if (d.s) p.skin = d.s;
      if (d.x != null) { p.x = d.x; p.y = d.y; }
      p.dead = !!d.dead || (typeof p.hp === 'number' && p.hp <= 0);
      p.ts = Date.now();
      this.players[d.i] = p;
      if (!prev) {
        this.emit('roster', { type: 'join', id: d.i, player: p });
        this._recomputeHost();
        this.emit('roster', { type: 'sync', players: this.players });
      }
      if (this._adTimer) this._advertiseRoom();
      else if (this.roomCode && this.isHost()) this._advertiseRoom();
    },

    _prunePlayers: function () {
      var now = Date.now(), changed = false;
      for (var id in this.players) {
        if (!Object.prototype.hasOwnProperty.call(this.players, id)) continue;
        if (now - (this.players[id].ts || 0) > PRESENCE_TTL) {
          delete this.players[id];
          this.emit('roster', { type: 'leave', id: id });
          changed = true;
        }
      }
      if (changed) {
        this._recomputeHost();
        this.emit('roster', { type: 'sync', players: this.players });
      }
    },

    _recomputeHost: function () {
      var ids = Object.keys(this.players).concat([this.selfId]).sort();
      var host = ids.length ? ids[0] : this.selfId;
      if (host !== this.hostId) {
        this.hostId = host;
        this.emit('roster', { type: 'host', hostId: host, isHost: host === this.selfId });
      }
    },

    _announcePresence: function () {
      if (!this._joined) return;
      var p = this.profile || {};
      this._publish('pres', {
        i: this.selfId, n: p.name || this.name, c: p.color || this.selfColor(),
        hp: p.hp == null ? 100 : p.hp, lv: p.level || 1, w: p.weapon || null,
        s: p.skin || null,
        x: p.x, y: p.y, dead: !!p.dead, ts: Date.now()
      });
    },

    _advertiseRoom: function () {
      if (!this.roomCode) return;
      if (!this.isHost()) {
        // only the host keeps the advert alive; its peers keep the count fresh
        return;
      }
      var n = Object.keys(this.players).length + 1;
      this._send(publishPacket(NS + '/rooms/' + this.roomCode, enc(JSON.stringify({
        mode: this.roomMode, cap: this.roomCap, n: n,
        name: (this.profile && this.profile.name) || this.name,
        s: (this.profile && this.profile.skin) || null, ts: Date.now()
      })), true));
    },

    _clearAdvert: function () {
      if (!this.roomCode) return;
      this._send(publishPacket(NS + '/rooms/' + this.roomCode, new Uint8Array(0), true));
    },

    roomList: function () {
      var out = [];
      var now = Date.now();
      for (var k in this.openRooms) {
        if (!Object.prototype.hasOwnProperty.call(this.openRooms, k)) continue;
        var r = this.openRooms[k];
        if (now - r.ts > ROOM_TTL) continue;
        out.push(r);
      }
      out.sort(function (a, b) { return b.n - a.n || a.code.localeCompare(b.code); });
      return out;
    },

    /* ------------------------------------------------------------ public api */
    isHost: function () { return this.hostId === this.selfId || !this.hostId; },
    isOnline: function () { return this.status === 'online' || this.status === 'reconnecting'; },
    hasPeers: function () { return Object.keys(this.players).length > 0; },
    peerCount: function () { return Object.keys(this.players).length; },
    peerList: function () {
      var self = this, out = [];
      Object.keys(this.players).forEach(function (k) { out.push(self.players[k]); });
      return out;
    },
    selfColor: function () { return (this.profile && this.profile.color) || PALETTE[this.colorIdx % PALETTE.length]; },
    playerCount: function () { return Object.keys(this.players).length + 1; },
    squadCap: function () { return this.roomCap || 8; },

    // Open the socket just to watch adverts: the lobby needs the room list
    // before the player has joined anything.
    connectLobby: function () {
      if (!this.supported) return;
      if (this.roomCode) return;
      this._watchingRooms = true;
      if (this._ws && (this._ws.readyState === 1 || this._ws.readyState === 0)) return;
      this._attempts = 0;
      this._wantOpen = true;
      this._open();
    },

    watchRooms: function (on) {
      on = !!on;
      this._watchingRooms = on;
      if (!on) {
        if (this._ws && this._ws.readyState === 1) {
          this._send(unsubscribePacket(this._nextPid(), NS + '/rooms/+'));
        }
        return;
      }
      if (this._ws && this._ws.readyState === 1) {
        this._send(subscribePacket(this._nextPid(), NS + '/rooms/+'));
        return;
      }
      // socket was closed when the room was left — reopen it just for the list
      if (!this.roomCode && !this._wantOpen) {
        this._attempts = 0;
        this._wantOpen = true;
        this._open();
      }
    },

    joinRoom: function (code, profile, extra) {
      var self = this;
      var room = normalizeCode(code);
      if (room.length !== CODE_LEN) {
        return Promise.reject(new Error('Otaq kodu 6 simvol olmalıdır'));
      }
      this.leave(true);
      extra = extra || {};
      this.roomCode = room;
      this.roomMode = normalizeMode(extra.mode);
      this.roomCap = Math.max(2, Math.min(10, extra.cap || 8));
      this._roomTopic = NS + '/r/' + room;
      this._attempts = 0;
      this._wantOpen = true;
      this.profile = profile || {};
      this.name = this.profile.name || 'Oyunçu';
      this.players = {};
      this.hostId = null;

      return new Promise(function (resolve, reject) {
        var timer = setTimeout(function () {
          if (self._joinWaiter === waiter) {
            self._joinWaiter = null;
            reject(new Error(self.lastError || 'Server cavab vermədi'));
          }
        }, 14000);
        var waiter = { resolve: resolve, reject: reject, timer: timer };
        self._joinWaiter = waiter;
        if (self._ws && self._ws.readyState === 1) {
          self._subscribeAll();
          setTimeout(function () {
            if (self._joinWaiter !== waiter) return;
            self._joined = true;
            clearTimeout(timer);
            self._joinWaiter = null;
            self._setStatus('online');
            self._announcePresence();
            self._advertiseRoom();
            resolve(room);
          }, 500);
        } else {
          self._open();
        }
      });
    },

    createRoom: function (profile, opts) {
      opts = opts || {};
      var self = this;
      var ensureUnique = !opts.code;
      var tries = 0;
      function attempt() {
        tries++;
        var code = opts.code || makeCode();
        return self.joinRoom(code, profile, { mode: opts.mode, cap: opts.cap }).then(function () {
          return new Promise(function (resolve) {
            // a short beat to see whether somebody already sits in that room
            setTimeout(function () {
              if (!ensureUnique || self.peerCount() === 0 || tries >= 4) resolve(code);
              else { self.leave(true); resolve(attempt()); }
            }, 700);
          });
        });
      }
      return Promise.resolve().then(attempt);
    },

    leave: function (silent) {
      this._clearAdvert();
      this._wantOpen = false;
      this._joined = false;
      this._failJoin(new Error('Otaqdan çıxıldı'));
      this._stopTimers();
      clearTimeout(this._reconnectTimer);
      this._closeSocket();
      this._buf = new Uint8Array(0);
      this.players = {};
      this.hostId = null;
      this.roomCode = null;
      this._roomTopic = null;
      this._lastPosKey = '';
      this._brokerIdx = 0;
      this._attempts = 0;
      if (!silent) this._setStatus('offline');
    },

    setRoomMode: function (mode, cap) {
      this.roomMode = normalizeMode(mode);
      if (cap) this.roomCap = Math.max(2, Math.min(10, cap));
      this._advertiseRoom();
    },

    // Profil (ad, rəng, skin) dəyişəndə dərhal hamıya elan et.
    setProfile: function (profile) {
      if (!profile) return;
      this.profile = profile;
      this._announcePresence();
      this._advertiseRoom();
    },

    sendPos: function (data) {
      if (!this._joined) return;
      var t = nowMs();
      var key = data.x + '|' + data.y + '|' + data.d + '|' + data.m;
      if (t - this._lastPosAt < POS_GAP && key === this._lastPosKey) return;
      this._lastPosAt = t;
      this._lastPosKey = key;
      this._publish('pos', data);
    },

    sendEv: function (data) {
      if (!this._joined) return;
      var t = nowMs();
      this._evWindow = this._evWindow.filter(function (x) { return t - x < 1000; });
      if (this._evWindow.length >= MAX_EV_PER_SEC) return;
      this._evWindow.push(t);
      this._publish('ev', data);
    },

    sendSnap: function (data) {
      if (!this._joined) return;
      this._publish('snap', data);
    },

    requestSnapshot: function () {
      if (!this._joined) return;
      this._publish('ev', { t: 'req', i: this.selfId });
    },

    updatePresence: function (patch) {
      this.profile = this.profile || {};
      Object.keys(patch || {}).forEach(function (k) { this.profile[k] = patch[k]; }, this);
      if (this._joined) this._announcePresence();
    }
  };

  global.SZNet = Net;
})(window);
