/* ============================================================
   EMBER LABYRINTH — multiplayer link (Supabase Realtime)
   ------------------------------------------------------------
   Static-hosting friendly: talks the Phoenix/Realtime socket
   protocol directly, so there is no SDK to download and no
   backend of our own.  Everything is co-op in one shared
   session; the room code is the only thing a player needs.

   The key below is the project's PUBLIC anon key.  It is meant
   to be shipped in a browser bundle.  The service_role / secret
   key must NEVER appear in this file.
   ============================================================ */
(function (global) {
  'use strict';

  var SUPABASE_URL = 'https://wpmczqvwuwdtpzzqflss.supabase.co';
  var SUPABASE_ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndwbWN6cXZ3dXdkdHB6enFmbHNzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcwMTI3MTQsImV4cCI6MjExMjU4ODcxNH0.2z7bDnEqu7hc8F7gb3Jk5QToVLkqN6MnJhQoIKyNRdg';

  var ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no I/O/0/1 — easy to read out loud
  var CODE_LEN = 6;
  var HEARTBEAT_MS = 25000;
  var POS_MIN_GAP = 85;      // throttle for position broadcasts
  var MAX_EV_PER_SEC = 12;   // simple client-side flood guard
  var RECONNECT_MAX = 6;

  var PALETTE = ['#f2c14e', '#67d5c1', '#8fb8ff', '#ff8fa8', '#b6e06a', '#d9a3ff', '#ffb46b', '#7ee0f0'];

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

  function normalizeCode(raw) {
    return String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LEN);
  }

  function nowMs() { return (global.performance && performance.now) ? performance.now() : Date.now(); }

  var listeners = {
    status: [], roster: [], pos: [], ev: [], snap: [], error: []
  };

  var Net = {
    supported: typeof global.WebSocket === 'function',
    status: 'offline',      // offline | connecting | online | reconnecting | error
    roomCode: null,
    selfId: makeId(),
    name: 'Oyunçu',
    colorIdx: 0,
    profile: null,
    players: {},            // id -> { id, name, color, hp, level, weapon, ts }
    hostId: null,
    session: { seed: 0, level: 1, version: 0 },
    latency: 0,
    lastError: null,

    on: function (type, fn) {
      if (listeners[type] && typeof fn === 'function') listeners[type].push(fn);
      return this;
    },
    emit: function (type, payload) {
      var arr = listeners[type] || [];
      for (var i = 0; i < arr.length; i++) {
        try { arr[i](payload); } catch (e) { /* a bad listener must not break the link */ }
      }
    },

    /* ---------------------------------------------------------- internals */
    _ws: null,
    _ref: 0,
    _joined: false,
    _hbTimer: null,
    _reconnectTimer: null,
    _attempts: 0,
    _wantOpen: false,
    _lastPosAt: 0,
    _lastPosKey: '',
    _evWindow: [],
    _topic: null,

    _ref_inc: function () { this._ref = (this._ref + 1) % 100000; return String(this._ref || 1); },

    _setStatus: function (s, info) {
      this.status = s;
      this.emit('status', { status: s, info: info || null });
    },

    _socketUrl: function () {
      var base = SUPABASE_URL.replace(/^https:/, 'wss:').replace(/^http:/, 'ws:');
      return base + '/realtime/v1/websocket?apikey=' + encodeURIComponent(SUPABASE_ANON) + '&vsn=1.0.0';
    },

    _send: function (msg) {
      if (!this._ws || this._ws.readyState !== 1) return false;
      try { this._ws.send(JSON.stringify(msg)); return true; }
      catch (e) { return false; }
    },

    _open: function () {
      var self = this;
      if (!this.supported) { this._setStatus('error', 'WebSocket dəstəklənmir'); return; }
      if (this._ws) { try { this._ws.close(); } catch (e) {} }

      this._setStatus(this._attempts ? 'reconnecting' : 'connecting');
      var ws;
      try { ws = new WebSocket(this._socketUrl()); }
      catch (e) { this._setStatus('error', 'Bağlantı qurulmadı'); return; }
      this._ws = ws;

      ws.onopen = function () {
        self._attempts = 0;
        self._joinChannel();
        self._startHeartbeat();
      };
      ws.onmessage = function (ev) { self._onMessage(ev.data); };
      ws.onerror = function () { self.lastError = 'Şəbəkə xətası'; };
      ws.onclose = function () {
        self._stopHeartbeat();
        self._joined = false;
        if (!self._wantOpen) { self._setStatus('offline'); return; }
        if (self._attempts >= RECONNECT_MAX) {
          self._setStatus('error', 'Otağa qoşulmaq mümkün olmadı');
          self._wantOpen = false;
          return;
        }
        self._attempts++;
        self._setStatus('reconnecting');
        clearTimeout(self._reconnectTimer);
        self._reconnectTimer = setTimeout(function () { self._open(); }, Math.min(1200 * self._attempts, 6000));
      };
    },

    _joinChannel: function () {
      var payload = {
        config: {
          broadcast: { self: false, ack: false },
          presence: { key: this.selfId },
          postgres_changes: [],
          private: false
        },
        access_token: SUPABASE_ANON
      };
      this._send({ topic: this._topic, event: 'phx_join', payload: payload, ref: this._ref_inc() });
    },

    _startHeartbeat: function () {
      var self = this;
      this._stopHeartbeat();
      this._hbTimer = setInterval(function () {
        self._send({ topic: 'phoenix', event: 'heartbeat', payload: {}, ref: self._ref_inc() });
      }, HEARTBEAT_MS);
    },
    _stopHeartbeat: function () { if (this._hbTimer) { clearInterval(this._hbTimer); this._hbTimer = null; } },

    _onMessage: function (raw) {
      var msg;
      try { msg = JSON.parse(raw); } catch (e) { return; }
      var ev = msg.event;
      var p = msg.payload || {};

      if (ev === 'phx_reply') {
        if (p.status === 'ok' && !this._joined) {
          this._joined = true;
          this._setStatus('online');
          this._trackPresence();
        } else if (p.status === 'error') {
          this.lastError = (p.response && p.response.reason) || 'kanal xətası';
          this._setStatus('error', this.lastError);
        }
        return;
      }
      if (ev === 'phx_error' || ev === 'phx_close') {
        this._joined = false;
        return;
      }
      if (ev === 'presence_state') { this._applyPresenceState(p); return; }
      if (ev === 'presence_diff') { this._applyPresenceDiff(p); return; }
      if (ev === 'broadcast') { this._onBroadcast(p); return; }
    },

    _applyPresenceState: function (state) {
      var next = {};
      Object.keys(state || {}).forEach(function (key) {
        var metas = state[key] && state[key].metas;
        if (metas && metas.length) {
          var m = metas[metas.length - 1];
          next[key] = m;
        }
      });
      var prev = this.players;
      this.players = {};
      var self = this;
      Object.keys(next).forEach(function (k) {
        var m = next[k];
        self.players[k] = {
          id: k, name: m.n || 'Oyunçu', color: m.c || PALETTE[0],
          hp: typeof m.hp === 'number' ? m.hp : 3,
          level: m.lv || 1, weapon: m.w || null, x: m.x, y: m.y,
          ts: m.ts || 0
        };
      });
      // announce arrivals we have not seen before
      Object.keys(this.players).forEach(function (k) {
        if (!prev[k] && k !== self.selfId) self.emit('roster', { type: 'join', id: k, player: self.players[k] });
      });
      Object.keys(prev).forEach(function (k) {
        if (!next[k] && k !== self.selfId) self.emit('roster', { type: 'leave', id: k });
      });
      this._recomputeHost();
      this.emit('roster', { type: 'sync', players: this.players });
    },

    _applyPresenceDiff: function (diff) {
      var self = this;
      var joins = diff.joins || {}, leaves = diff.leaves || {};
      Object.keys(leaves).forEach(function (k) {
        if (k === self.selfId) return;
        delete self.players[k];
        self.emit('roster', { type: 'leave', id: k });
      });
      Object.keys(joins).forEach(function (k) {
        var metas = joins[k].metas || [];
        if (!metas.length) return;
        var m = metas[metas.length - 1];
        var isNew = !self.players[k];
        self.players[k] = {
          id: k, name: m.n || 'Oyunçu', color: m.c || PALETTE[0],
          hp: typeof m.hp === 'number' ? m.hp : 3,
          level: m.lv || 1, weapon: m.w || null, x: m.x, y: m.y,
          ts: m.ts || 0
        };
        if (isNew && k !== self.selfId) self.emit('roster', { type: 'join', id: k, player: self.players[k] });
      });
      this._recomputeHost();
      if (Object.keys(joins).length || Object.keys(leaves).length) {
        this.emit('roster', { type: 'sync', players: this.players });
      }
    },

    _recomputeHost: function () {
      // Deterministic on every client: the lexicographically smallest live id hosts.
      var ids = Object.keys(this.players).sort();
      var host = ids.length ? ids[0] : null;
      if (host !== this.hostId) {
        this.hostId = host;
        this.emit('roster', { type: 'host', hostId: host, isHost: host === this.selfId });
      }
    },

    _onBroadcast: function (p) {
      var evName = p.event, data = p.payload;
      if (evName === 'pos') this.emit('pos', data);
      else if (evName === 'ev') this.emit('ev', data);
      else if (evName === 'snap') this.emit('snap', data);
      else if (evName === 'req') this.emit('ev', { t: 'req', i: data && data.i });
    },

    _trackPresence: function () {
      var prof = this.profile || {};
      this._send({
        topic: this._topic, event: 'presence',
        payload: {
          type: 'presence', event: 'track',
          payload: {
            n: prof.name || this.name,
            c: prof.color || PALETTE[this.colorIdx % PALETTE.length],
            hp: prof.hp == null ? 3 : prof.hp,
            lv: prof.level || 1,
            w: prof.weapon || null,
            ts: Date.now()
          }
        },
        ref: this._ref_inc()
      });
    },

    /* ---------------------------------------------------------- public api */
    isHost: function () { return this.hostId === this.selfId; },
    isOnline: function () { return this.status === 'online' || this.status === 'reconnecting'; },
    hasPeers: function () { return Object.keys(this.players).length > 1; },
    peerCount: function () { return Math.max(0, Object.keys(this.players).length - 1); },
    peerList: function () {
      var self = this, out = [];
      Object.keys(this.players).forEach(function (k) {
        if (k !== self.selfId) out.push(self.players[k]);
      });
      return out;
    },
    selfColor: function () { return (this.profile && this.profile.color) || PALETTE[0]; },

    joinRoom: function (code, profile) {
      var self = this;
      var room = normalizeCode(code);
      if (room.length !== CODE_LEN) {
        return Promise.reject(new Error('Otaq kodu 6 simvol olmalıdır'));
      }
      this.leave(true);
      this.roomCode = room;
      this._topic = 'realtime:ember:' + room;
      this._attempts = 0;
      this._wantOpen = true;
      this.profile = profile || {};
      this.name = this.profile.name || 'Oyunçu';
      this.session = { seed: 0, level: 1, version: 0 };
      this.players = {};
      this.hostId = null;

      return new Promise(function (resolve, reject) {
        var settled = false;
        var off = function () {};
        var timer = setTimeout(function () {
          if (settled) return;
          settled = true;
          reject(new Error(self.lastError || 'Vaxt bitdi — otağa qoşulmadı'));
        }, 12000);

        off = self.on('status', function (s) {
          if (settled) return;
          if (s.status === 'online') {
            settled = true;
            clearTimeout(timer);
            resolve(room);
          } else if (s.status === 'error') {
            settled = true;
            clearTimeout(timer);
            reject(new Error(s.info || 'Qoşulma xətası'));
          }
        });

        self._open();
      });
    },

    createRoom: function (profile) {
      // Retry a few times if the generated code is somehow already in use.
      var self = this;
      var tries = 0;
      function attempt() {
        tries++;
        var code = makeCode();
        return self.joinRoom(code, profile).then(function () {
          // The channel always subscribes, so probe for squatters before we
          // accept the code: wait a beat and confirm we are alone.
          return new Promise(function (resolve) {
            setTimeout(function () {
              if (self.peerCount() === 0 || tries >= 3) resolve(code);
              else { self.leave(true); resolve(attempt()); }
            }, 500);
          });
        });
      }
      return Promise.resolve().then(attempt);
    },

    leave: function (silent) {
      this._wantOpen = false;
      this._joined = false;
      this._stopHeartbeat();
      clearTimeout(this._reconnectTimer);
      if (this._ws) {
        try {
          if (this.roomCode) {
            this._send({ topic: this._topic, event: 'presence', payload: { type: 'presence', event: 'untrack' }, ref: this._ref_inc() });
          }
          this._ws.close();
        } catch (e) {}
      }
      this._ws = null;
      this.players = {};
      this.hostId = null;
      this.roomCode = null;
      this._topic = null;
      this._lastPosKey = '';
      if (!silent) this._setStatus('offline');
    },

    sendPos: function (data) {
      if (!this._joined) return;
      var t = nowMs();
      var key = data.x + '|' + data.y + '|' + data.d + '|' + data.m;
      if (t - this._lastPosAt < POS_MIN_GAP && key === this._lastPosKey) return;
      this._lastPosAt = t;
      this._lastPosKey = key;
      this._send({
        topic: this._topic, event: 'broadcast',
        payload: { type: 'broadcast', event: 'pos', payload: data },
        ref: this._ref_inc()
      });
    },

    sendEv: function (data) {
      if (!this._joined) return;
      var t = nowMs();
      this._evWindow = this._evWindow.filter(function (x) { return t - x < 1000; });
      if (this._evWindow.length >= MAX_EV_PER_SEC) return;
      this._evWindow.push(t);
      this._send({
        topic: this._topic, event: 'broadcast',
        payload: { type: 'broadcast', event: 'ev', payload: data },
        ref: this._ref_inc()
      });
    },

    sendSnap: function (data) {
      if (!this._joined) return;
      this._send({
        topic: this._topic, event: 'broadcast',
        payload: { type: 'broadcast', event: 'snap', payload: data },
        ref: this._ref_inc()
      });
    },

    requestSnapshot: function () {
      if (!this._joined) return;
      this._send({
        topic: this._topic, event: 'broadcast',
        payload: { type: 'broadcast', event: 'req', payload: { i: this.selfId } },
        ref: this._ref_inc()
      });
    },

    updatePresence: function (patch) {
      if (!this._joined) return;
      this.profile = this.profile || {};
      Object.keys(patch || {}).forEach(function (k) { this.profile[k] = patch[k]; }, this);
      this._trackPresence();
    }
  };

  global.EmberNet = Net;
})(window);
