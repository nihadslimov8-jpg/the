/* ============================================================
   SON ZONA — LOBİ idarəçisi
   ------------------------------------------------------------
   Yalnız iki ictimai obyektlə danışır:
     window.SZCloud  → Supabase (giriş, dostlar, otaqlar)
     window.SZGame   → oyun (solo, otaq, ayarlar)
   Oyun məntiqi burada YOXDUR.
   ============================================================ */
(function (global) {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var C = null;   // SZCloud
  var G = null;   // SZGame

  var UI = {
    mode: 'zombie',
    cap: 4,
    authMode: 'login',
    authBusy: false,
    settingsTab: 'general',
    busy: false,
    lastFriendsKey: '',
    lastRoomsKey: '',
    lastMembersKey: '',
    lastInvitesKey: '',
    lastLiveKey: ''
  };

  // ------------------------------------------------------------ köməkçilər
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function shortId(uuid) {
    return String(uuid || '').replace(/-/g, '').slice(0, 6).toUpperCase() || '------';
  }
  function modeName(m) {
    return m === 'br' ? 'Battle Royale' : (m === 'dungeon' ? 'Labirent' : 'Zombi');
  }
  function modeTag(m) {
    return m === 'br' ? 'Savaş' : (m === 'dungeon' ? 'Labirent' : 'Zombi');
  }
  function T(s) {
    try { if (global.SZI18N) return global.SZI18N.t(s); } catch (e) { }
    return s;
  }

  function toast(text, kind) {
    text = T(text);
    var wrap = document.querySelector('.sz-toasts');
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.className = 'sz-toasts';
      document.body.appendChild(wrap);
    }
    var d = document.createElement('div');
    d.className = 'sz-toast' + (kind ? ' ' + kind : '');
    d.textContent = text;
    wrap.appendChild(d);
    setTimeout(function () {
      d.classList.add('out');
      setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 280);
    }, 3600);
  }
  function show(id) { var el = $(id); if (el) el.classList.remove('hidden'); }
  function hide(id) { var el = $(id); if (el) el.classList.add('hidden'); }
  function isOpen(id) { var el = $(id); return el && !el.classList.contains('hidden'); }
  function setText(id, v) { var el = $(id); if (el) el.textContent = String(v); }

  /* Otaqdadırsa rejim kilidlidir — otaqda başqa rejim seçilə bilməz. */
  function lockedMode() {
    if (!G) return null;
    var code = G.roomCode();
    if (!code) return null;
    return G.roomMode() || 'zombie';
  }

  // ------------------------------------------------------------ oyunçu kartı
  function paintIdCard() {
    var snap = G ? G.snapshot() : null;
    var prof = C && C.profile;
    var user = C && C.user;
    var name = prof ? prof.username : (user ? shortId(user.id) : 'Qonaq');

    setText('id-name', name);
    setText('id-handle', '#' + (user ? shortId(user.id) : '------'));

    var lvl = prof ? Math.max(1, prof.level || 1) : 1;
    var best = snap ? snap.bestWave : 0;
    var pct = Math.min(100, Math.max(8, 10 + lvl * 4 + best * 2));
    var fill = $('id-level-fill');
    if (fill) fill.style.width = pct + '%';
    setText('id-level-text', T('Səviyyə ') + lvl);

    setText('id-gold', snap ? snap.gold : 0);
    setText('id-best', best);
    setText('wallet-gold', snap ? snap.gold : 0);
    setText('shop-badge', snap ? snap.gold : 0);
    setText('best-wave', best);

    var dot = $('id-online-dot');
    if (dot) {
      dot.classList.toggle('off', !user);
      dot.title = user ? 'Onlayn' : 'Qonaq';
    }

    var cv = $('id-avatar-canvas');
    if (cv && G) {
      var c = cv.getContext('2d');
      if (c) {
        c.clearRect(0, 0, cv.width, cv.height);
        var img = G.heroesImage ? G.heroesImage() : null;
        var row = G.skinRow(snap ? snap.skin : 'miner');
        if (img) c.drawImage(img, 0, row * 128, 128, 128, 0, 0, cv.width, cv.height);
        else { c.fillStyle = '#22303a'; c.fillRect(0, 0, cv.width, cv.height); }
      }
    }

    if (snap) {
      setText('hero-name', G.skinName(snap.skin).toUpperCase());
      var lo = $('hero-loadout');
      if (lo) {
        lo.innerHTML =
          '<div class="lo-row"><i>▤</i>' + esc(G.weaponName(snap.weapon)) + '</div>' +
          (snap.perk && snap.perk !== 'none'
            ? '<div class="lo-row"><i>✦</i>' + esc(G.perkName(snap.perk)) + '</div>' : '') +
          '<div class="lo-row"><i>◆</i>' + esc(G.skinName(snap.skin)) + '</div>';
      }
    }

    paintPlayButton();
    paintModeChips();
    paintStageLive();
  }

  function paintPlayButton() {
    var mode = lockedMode() || UI.mode;
    var inRoom = G && G.roomCode();
    var lbl = 'OYNA';
    var sub = 'Zombi dalğaları · təkbaşına';

    if (inRoom) {
      lbl = mode === 'br' ? 'DÖYÜŞƏ BAŞLA' : (mode === 'dungeon' ? 'LABİRENTƏ GİR' : 'DALĞALARI BAŞLAT');
      sub = G.playerCount() + '/' + G.squadCap() + ' oyunçu · otaq ' + inRoom;
    } else if (mode === 'br') {
      lbl = 'BATTLE ROYALE';
      sub = '12 oyunçu · fırtına';
    } else if (mode === 'dungeon') {
      lbl = 'LABİRENT';
      sub = 'Açarı tap, çıxışa çat';
    }

    setText('play-label', lbl);
    setText('play-sub', sub);
    setText('solo-sub', mode === 'br' ? 'Botlara qarşı' : (mode === 'dungeon' ? 'Təkbaşına' : 'Zombi dalğaları'));
  }

  function paintModeChips() {
    var lock = lockedMode();
    var active = lock || UI.mode;
    if (lock) UI.mode = lock;

    ['zombie', 'br', 'dungeon'].forEach(function (m) {
      var el = $('chip-' + m);
      if (!el) return;
      el.classList.toggle('active', active === m);
      el.classList.toggle('locked', !!lock && active !== m);
      el.disabled = !!lock && active !== m;
      el.title = (lock && active !== m) ? 'Otaq rejimi kilidlidir' : '';
    });

    var box = $('setup-modes');
    if (box) {
      Array.prototype.forEach.call(box.querySelectorAll('.mini-chip'), function (b) {
        var m = b.getAttribute('data-mode');
        b.classList.toggle('active', m === active);
        b.disabled = !!lock && m !== active;
        b.classList.toggle('locked', !!lock && m !== active);
      });
    }
    setText('room-mode-pill', modeTag(active));
  }

  /* Səhnədə otaqdakı oyunçular canlı görünür (ad + skin). */
  function paintStageLive() {
    var box = $('stage-live');
    if (!box) return;
    var peers = (G && G.roomCode()) ? (G.peers() || []) : [];
    var key = peers.map(function (p) {
      return p.id + '|' + (p.name || '') + '|' + (p.skin || '') + '|' + (p.dead ? 1 : 0);
    }).join(',');
    if (key === UI.lastLiveKey) return;
    UI.lastLiveKey = key;

    box.innerHTML = '';
    peers.slice(0, 4).forEach(function (p) {
      var row = document.createElement('div');
      row.className = 'sl-row';
      row.innerHTML = '<canvas width="36" height="36"></canvas><span>' + esc(p.name || 'Oyunçu') + '</span>';
      paintAvatar(row.querySelector('canvas'), p.skin || 'miner');
      box.appendChild(row);
    });
  }

  // ------------------------------------------------------------ dostlar
  function friendRow(f, opts) {
    opts = opts || {};
    var online = !!f.online;
    var inGame = !!f.room_code;
    var dotCls = inGame ? 'ingame' : (online ? 'on' : '');
    var sub = inGame ? ('Oynayır · ' + modeTag(f.room_mode)) : (online ? 'Onlayn' : 'Oflayn');

    var row = document.createElement('div');
    row.className = 'friend-row' + (opts.request ? ' request' : '');
    row.innerHTML =
      '<div class="f-av"><canvas width="56" height="56"></canvas>' +
      '<span class="f-dot ' + dotCls + '"></span></div>' +
      '<div class="f-meta"><span class="f-name">' + esc(f.username) + '</span>' +
      '<span class="f-sub ' + (online && !inGame ? 'on' : '') + '">' + esc(sub) + '</span></div>';

    paintAvatar(row.querySelector('canvas'), f.avatar);

    var actions = document.createElement('div');
    actions.className = 'f-actions';

    if (opts.request) {
      var acc = document.createElement('button');
      acc.type = 'button'; acc.className = 'fbtn'; acc.textContent = 'QƏBUL';
      acc.addEventListener('click', function () { respondRequest(f.request_id, true, acc); });
      var rej = document.createElement('button');
      rej.type = 'button'; rej.className = 'fbtn ghost'; rej.textContent = '✕';
      rej.title = 'Rədd et';
      rej.addEventListener('click', function () { respondRequest(f.request_id, false, rej); });
      actions.appendChild(acc); actions.appendChild(rej);
    } else if (opts.search) {
      var rel = f.relation || 'none';
      var b = document.createElement('button');
      b.type = 'button';
      if (rel === 'friend') { b.className = 'fbtn ghost'; b.textContent = 'DOST'; b.disabled = true; }
      else if (rel === 'outgoing') { b.className = 'fbtn ghost'; b.textContent = 'GÖNDƏRİLDİ'; b.disabled = true; }
      else if (rel === 'incoming') {
        b.className = 'fbtn'; b.textContent = 'QƏBUL';
        b.addEventListener('click', function () { respondRequest(f.request_id, true, b); });
      } else {
        b.className = 'fbtn go'; b.textContent = 'ƏLAVƏ ET';
        b.addEventListener('click', function () { sendRequest(f.id, b); });
      }
      actions.appendChild(b);
    } else {
      var inv = document.createElement('button');
      inv.type = 'button'; inv.className = 'fbtn'; inv.textContent = 'DƏVƏT';
      inv.title = 'Otağa dəvət et';
      inv.disabled = !online;
      inv.addEventListener('click', function () { inviteFriend(f, inv); });
      var rm = document.createElement('button');
      rm.type = 'button'; rm.className = 'fbtn ghost'; rm.textContent = '✕';
      rm.title = 'Dostluqdan çıxar';
      rm.addEventListener('click', function () { removeFriend(f, rm); });
      actions.appendChild(inv); actions.appendChild(rm);
    }

    row.appendChild(actions);
    return row;
  }

  function paintAvatar(cv, avatar) {
    if (!cv || !G) return;
    var c = cv.getContext('2d');
    if (!c) return;
    c.clearRect(0, 0, cv.width, cv.height);
    var img = G.heroesImage ? G.heroesImage() : null;
    var row = G.skinRow(avatar || 'miner');
    if (img) c.drawImage(img, 0, row * 128, 128, 128, 0, 0, cv.width, cv.height);
    else { c.fillStyle = '#2a3844'; c.fillRect(0, 0, cv.width, cv.height); }
  }

  function paintFriends() {
    if (!C) return;
    var list = C.friends.list || [];
    var reqs = C.friends.requests || [];

    var badge = $('friends-badge');
    if (badge) {
      badge.textContent = String(reqs.length);
      badge.classList.toggle('hidden', reqs.length === 0);
    }

    var rbox = $('friend-requests');
    if (rbox) {
      var rkey = reqs.map(function (r) { return r.request_id + r.username; }).join(',');
      if (rbox.dataset.key !== rkey) {
        rbox.dataset.key = rkey;
        rbox.innerHTML = '';
        if (!reqs.length) rbox.classList.add('hidden');
        else {
          rbox.classList.remove('hidden');
          reqs.forEach(function (r) { rbox.appendChild(friendRow(r, { request: true })); });
        }
      }
    }

    var box = $('friend-list');
    if (box) {
      // canlı dəyişikliklər (onlayn/oyunda/skin) dərhal əks olunur
      var key = list.map(function (f) {
        return f.id + '|' + (f.online ? 1 : 0) + '|' + (f.room_code || '') + '|' + (f.avatar || '');
      }).join(',');
      if (key !== UI.lastFriendsKey) {
        UI.lastFriendsKey = key;
        box.innerHTML = '';
        if (!list.length) {
          box.innerHTML = '<p class="empty-hint">Hələ dostun yoxdur. <b>+</b> ilə istifadəçi adı və ya ID əlavə et.</p>';
        } else {
          var sorted = list.slice().sort(function (a, b) {
            return (b.online ? 1 : 0) - (a.online ? 1 : 0) || String(a.username).localeCompare(String(b.username));
          });
          sorted.forEach(function (f) { box.appendChild(friendRow(f)); });
        }
      }
    }

    var online = list.filter(function (f) { return f.online; }).length;
    setText('online-count', online + ' ' + T('onlayn'));
  }

  // ------------------------------------------------------------ otaqlar
  function paintOpenRooms() {
    if (!G) return;
    var box = $('open-rooms');
    if (!box) return;

    var mine = G.roomCode();
    var rooms = (G.openRooms() || []).filter(function (r) { return r.code !== mine; });
    var key = rooms.map(function (r) { return r.code + '|' + r.n + '|' + r.mode + '|' + r.cap; }).join(',');

    if (key === UI.lastRoomsKey) return;
    UI.lastRoomsKey = key;

    box.innerHTML = '';
    if (!rooms.length) {
      box.innerHTML = '<p class="rooms-empty">Hazırda açıq otaq yoxdur.</p>';
      return;
    }
    rooms.slice(0, 6).forEach(function (r) {
      var row = document.createElement('div');
      row.className = 'room-row';
      var modeCls = r.mode === 'br' ? 'br' : (r.mode === 'dungeon' ? 'dungeon' : '');
      row.innerHTML =
        '<span class="rmode ' + modeCls + '">' + modeTag(r.mode) + '</span>' +
        '<span class="rcode">' + esc(r.code) + '</span>' +
        '<span class="rhost">' + esc(r.name || 'Otaq') + '</span>' +
        '<span class="rnum">' + r.n + '/' + r.cap + '</span>';

      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'rjoin';
      b.textContent = 'QOŞUL';
      b.disabled = r.n >= r.cap || UI.busy;
      b.addEventListener('click', function () { joinRoom(r.code, r.mode, r.cap); });
      row.appendChild(b);
      box.appendChild(row);
    });
  }

  function paintRoom() {
    if (!G) return;
    var code = G.roomCode();
    var live = !!code;

    setText('room-code-live', code || '------');

    var listEl = $('lobby-players');
    if (listEl) {
      var peers = G.peers() || [];
      var key = [G.playerCount(), G.isHost()].join('|') +
        peers.map(function (p) { return p.id + p.name + Math.round(p.hp || 0) + (p.skin || ''); }).join(',');
      if (key !== UI.lastMembersKey) {
        UI.lastMembersKey = key;
        listEl.innerHTML = '';
        var me = document.createElement('div');
        me.className = 'lobby-player self';
        me.innerHTML = '<i style="background:#a6ea4a"></i><b>Sən</b><span>' +
          (G.isHost() ? 'host' : 'oyunçu') + '</span>';
        listEl.appendChild(me);
        peers.forEach(function (p) {
          var d = document.createElement('div');
          d.className = 'lobby-player';
          d.innerHTML = '<i style="background:' + esc(p.color || '#67d5c1') + '"></i><b>' +
            esc(p.name || 'Oyunçu') + '</b><span>' + Math.max(0, Math.round(p.hp || 0)) + '</span>';
          listEl.appendChild(d);
        });
      }
    }

    var hint = $('room-ready-hint');
    if (hint) {
      hint.textContent = live
        ? (G.playerCount() > 1
          ? G.playerCount() + ' oyunçu hazır. Başlat düyməsi hamını eyni vaxtda oyuna salır.'
          : 'Dostların kodu daxil etsin və ya onları dəvət et.')
        : '';
    }

    var playBtn = $('btn-play-room');
    if (playBtn) {
      playBtn.textContent = G.playerCount() > 1 ? ('BAŞLAT (' + G.playerCount() + ')') : 'BAŞLAT';
      playBtn.disabled = !live || !G.isHost();
      playBtn.title = live && !G.isHost() ? 'Oyunu otaq sahibi başladır' : '';
    }

    var setupBox = $('room-setup');
    if (setupBox) setupBox.classList.toggle('hidden', live);
    var liveBox = $('room-live');
    if (liveBox) liveBox.classList.toggle('hidden', !live);

    var cfg = $('room-config');
    if (cfg) cfg.classList.toggle('locked', live && !G.isHost());

    var nb = $('btn-join');
    if (nb) nb.disabled = !!code || UI.busy;

    paintStageLive();
    paintStatus();
    paintPlayButton();
    paintModeChips();
    paintOpenRooms();
  }

  function box(id) { return $(id); }

  function paintStatus() {
    var el = $('lobby-status');
    if (!el) return;
    if (UI.busy) { el.textContent = 'İcra olunur…'; el.className = 'lobby-status busy'; return; }
    if (!G) { el.textContent = ''; el.className = 'lobby-status'; return; }
    if (G.roomCode()) {
      el.textContent = G.playerCount() + '/' + G.squadCap() + ' oyunçu · ' +
        modeName(G.roomMode()) + (G.isHost() ? ' · host sənsən' : '');
      el.className = 'lobby-status ok';
      return;
    }
    var st = G.netStatus();
    if (st === 'online') { el.textContent = 'Çoxoyunçulu hazırdır'; el.className = 'lobby-status ok'; }
    else if (st === 'connecting' || st === 'reconnecting') { el.textContent = 'Qoşulur…'; el.className = 'lobby-status busy'; }
    else if (st === 'error') { el.textContent = 'Bağlantı xətası · yenidən cəhd et'; el.className = 'lobby-status err'; }
    else { el.textContent = ''; el.className = 'lobby-status'; }
  }

  function paintNetState() {
    var el = $('net-state');
    if (!el) return;
    var st = G ? G.netStatus() : 'offline';
    var map = {
      online: ['bağlı', 'ok'],
      connecting: ['qoşulur…', 'sync'],
      reconnecting: ['bərpa olunur…', 'sync'],
      error: ['xəta', 'off'],
      offline: [C && C.user ? 'hazır' : 'qonaq', 'off']
    };
    var m = map[st] || map.offline;
    el.textContent = m[0];
    el.className = 'net-state ' + m[1];
  }

  // ------------------------------------------------------------ dəvətlər
  function paintInvites() {
    if (!C) return;
    var list = C.rooms.invites || [];
    setText('invite-count', list.length);
    var cnt = $('invite-count');
    if (cnt) cnt.classList.toggle('none', list.length === 0);

    var boxEl = $('invite-list');
    if (!boxEl) return;
    var key = list.map(function (i) { return i.invite_id + i.code; }).join(',');
    if (key === UI.lastInvitesKey) return;
    UI.lastInvitesKey = key;

    boxEl.innerHTML = '';
    if (!list.length) {
      boxEl.innerHTML = '<p class="empty-hint small">Gələn dəvət yoxdur.</p>';
      return;
    }
    list.forEach(function (inv) {
      var row = document.createElement('div');
      row.className = 'invite-row';
      row.innerHTML =
        '<div class="f-meta"><span class="f-name">' + esc(inv.inviter_name) + '</span>' +
        '<span class="f-sub">' + modeTag(inv.mode) + ' · otaq ' + esc(inv.code) + '</span></div>';
      var ok = document.createElement('button');
      ok.type = 'button'; ok.className = 'fbtn'; ok.textContent = 'QOŞUL';
      ok.addEventListener('click', function () { acceptInvite(inv, ok); });
      var no = document.createElement('button');
      no.type = 'button'; no.className = 'fbtn ghost'; no.textContent = '✕';
      no.addEventListener('click', function () { declineInvite(inv, no); });
      row.appendChild(ok); row.appendChild(no);
      boxEl.appendChild(row);
    });
  }

  // ------------------------------------------------------------ bulud əməliyyatları
  function requireAuth(then) {
    if (C && C.user) { then(); return; }
    openAuth('login');
    toast('Əvvəlcə hesabına giriş et.', 'bad');
  }

  function sendRequest(id, btn) {
    requireAuth(function () {
      btn.disabled = true;
      C.friends.send(id).then(function (res) {
        btn.textContent = res && res.status === 'accepted' ? 'DOST' : 'GÖNDƏRİLDİ';
        btn.className = 'fbtn ghost';
        toast(res && res.status === 'accepted' ? 'Artıq dostsunuz!' : 'Dostluq istəyi göndərildi.', 'good');
        runSearch();
      }).catch(function (e) {
        btn.disabled = false;
        toast(C.errorText ? C.errorText(e) : e.message, 'bad');
      });
    });
  }

  function respondRequest(requestId, accept, btn) {
    if (btn) btn.disabled = true;
    C.friends.respond(requestId, accept).then(function () {
      toast(accept ? 'İstək qəbul edildi.' : 'İstək rədd edildi.', accept ? 'good' : null);
    }).catch(function (e) {
      if (btn) btn.disabled = false;
      toast(C.errorText ? C.errorText(e) : e.message, 'bad');
    });
  }

  function removeFriend(f, btn) {
    if (btn) btn.disabled = true;
    C.friends.remove(f.id).then(function () {
      toast(f.username + ' dostluqdan çıxarıldı.', null);
    }).catch(function (e) {
      if (btn) btn.disabled = false;
      toast(C.errorText ? C.errorText(e) : e.message, 'bad');
    });
  }

  function inviteFriend(f, btn) {
    if (!G.roomCode()) {
      toast('Əvvəlcə otaq yarat və ya bir otağa qoşul.', 'bad');
      return;
    }
    btn.disabled = true;
    C.rooms.invite(f.id).then(function () {
      toast(f.username + ' otağa dəvət edildi.', 'good');
      setTimeout(function () { if (btn) btn.disabled = false; }, 2500);
    }).catch(function (e) {
      btn.disabled = false;
      toast(C.errorText ? C.errorText(e) : e.message, 'bad');
    });
  }

  function acceptInvite(inv, btn) {
    if (btn) btn.disabled = true;
    C.rooms.respondInvite(inv.invite_id, true).then(function (res) {
      if (!res || !res.code) { toast('Otaq artıq açıq deyil.', 'bad'); return; }
      joinRoom(res.code, res.mode, res.max_players);
    }).catch(function (e) {
      if (btn) btn.disabled = false;
      toast(C.errorText ? C.errorText(e) : e.message, 'bad');
    });
  }

  function declineInvite(inv, btn) {
    if (btn) btn.disabled = true;
    C.rooms.respondInvite(inv.invite_id, false).catch(function () { });
  }

  // ------------------------------------------------------------ otaq axını
  function randomCode() {
    var abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    var s = '';
    for (var i = 0; i < 6; i++) s += abc.charAt(Math.floor(Math.random() * abc.length));
    return s;
  }

  function createRoom() {
    if (!G || UI.busy) return;
    if (G.roomCode()) { toast('Artıq bir otaqdasan. Əvvəlcə otaqdan çıx.', 'bad'); return; }

    UI.busy = true; paintRoom();
    var code = randomCode();
    var mode = UI.mode === 'br' ? 'br' : (UI.mode === 'dungeon' ? 'dungeon' : 'zombie');

    function startMqtt() {
      G.createRoom({ mode: mode, cap: UI.cap, code: code })
        .then(function (real) {
          UI.busy = false;
          UI.lastMembersKey = '';
          UI.lastRoomsKey = '';
          G.refreshLobby();
          paintRoom();
          toast('Otaq hazır · kod ' + real, 'good');
          if (C && C.user && C.rooms.current) C.rooms.loadMembers();
        })
        .catch(function (e) {
          UI.busy = false;
          paintRoom();
          toast((e && e.message) || 'Otaq yaradıla bilmədi', 'bad');
        });
    }

    if (!C || !C.user) { startMqtt(); return; }

    C.rooms.create(code, mode, UI.cap)
      .then(function () { startMqtt(); })
      .catch(function (e) {
        UI.busy = false;
        paintRoom();
        toast(C.errorText ? C.errorText(e) : e.message, 'bad');
      });
  }

  function joinRoom(code, mode, cap) {
    if (!G || UI.busy) return;
    if (G.roomCode()) { toast('Artıq bir otaqdasan. Əvvəlcə otaqdan çıx.', 'bad'); return; }
    code = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length !== 6) { toast('Otaq kodu 6 simvol olmalıdır.', 'bad'); return; }

    UI.busy = true; paintRoom();
    var mode2 = mode === 'br' ? 'br' : (mode === 'dungeon' ? 'dungeon' : 'zombie');

    G.joinRoom(code, mode2, cap || UI.cap)
      .then(function (real) {
        UI.busy = false;
        UI.lastMembersKey = '';
        UI.lastRoomsKey = '';
        G.refreshLobby();
        paintRoom();
        toast('Otağa qoşuldun · ' + real, 'good');
        if (C && C.user) {
          C.rooms.join(real).then(function () {
            if (C.rooms.current) C.rooms.loadMembers();
          }).catch(function () { });
        }
      })
      .catch(function (e) {
        UI.busy = false;
        paintRoom();
        toast((e && e.message) || 'Otağa qoşulmaq olmadı', 'bad');
      });
  }

  function leaveRoom() {
    if (!G) return;
    var had = G.roomCode();
    G.leaveRoom();
    if (C && C.rooms.current) C.rooms.leave().catch(function () { });
    UI.lastMembersKey = '';
    UI.lastLiveKey = '';
    UI.lastRoomsKey = '';
    paintRoom();
    if (had) toast('Otaqdan çıxdın.', null);
  }

  function playNow() {
    if (!G) return;

    if (G.roomCode()) {
      // Otaqdadırsa yalnız otağın rejimi oynanılır.
      if (!G.isHost()) {
        toast('Oyunu otaq sahibi başladır. Onu gözlə.', 'bad');
        return;
      }
      G.playRoom();
      return;
    }

    // Solo: seçilmiş rejim
    G.startSolo(UI.mode);
  }

  // ------------------------------------------------------------ auth
  function openAuth(mode) {
    UI.authMode = mode || 'login';
    paintAuth();
    show('screen-auth');
    var e = $('auth-email');
    if (e) setTimeout(function () { try { e.focus(); } catch (err) { } }, 80);
  }

  function paintAuth() {
    var login = UI.authMode === 'login';
    var t = $('auth-title'), s = $('auth-sub'), submit = $('btn-auth-submit');
    if (t) t.textContent = login ? 'GİRİŞ ET' : 'QEYDİYYATDAN KEÇ';
    if (s) s.textContent = login
      ? 'Dost əlavə et, otaq qur və birlikdə oyna.'
      : 'Hesab yarat: dostların səni tapa bilsin.';
    if (submit) submit.textContent = login ? 'GİRİŞ ET' : 'QEYDİYYATDAN KEÇ';

    var uf = $('auth-user-field');
    if (uf) uf.classList.toggle('hidden', login);
    var tl = $('tab-login'), tr = $('tab-register');
    if (tl) tl.classList.toggle('active', login);
    if (tr) tr.classList.toggle('active', !login);
    var pw = $('auth-password');
    if (pw) pw.setAttribute('autocomplete', login ? 'current-password' : 'new-password');
    var reset = $('btn-auth-reset');
    if (reset) reset.classList.toggle('hidden', !login);
  }

  function authMsg(text, ok) {
    var el = $('auth-msg');
    if (!el) return;
    el.textContent = text || '';
    el.className = 'auth-msg' + (ok ? ' ok' : '');
  }

  function submitAuth() {
    if (UI.authBusy || !C) return;
    var email = (($('auth-email') || {}).value || '').trim();
    var pass = ($('auth-password') || {}).value || '';
    var user = (($('auth-username') || {}).value || '').trim();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { authMsg('Düzgün e-poçt daxil et.'); return; }
    if (pass.length < 6) { authMsg('Şifrə ən azı 6 simvol olmalıdır.'); return; }
    if (UI.authMode === 'register' && !/^[\p{L}\p{N}_]{3,16}$/u.test(user)) {
      authMsg('İstifadəçi adı 3–16 simvol; hüruf, rəqəm və _ ola bilər.'); return;
    }

    UI.authBusy = true;
    var btn = $('btn-auth-submit');
    if (btn) { btn.disabled = true; btn.textContent = 'GÖZLƏ…'; }
    authMsg('');

    var p = UI.authMode === 'login'
      ? C.auth.signIn(email, pass)
      : C.auth.signUp(email, pass, user, 'miner', '#f2c14e');

    p.then(function (res) {
      UI.authBusy = false;
      if (btn) btn.disabled = false;
      paintAuth();
      if (res && res.needsConfirm) {
        authMsg('Təsdiq bağlantısı e-poçtuna göndərildi. Təsdiqlədikdən sonra giriş et.', true);
        return;
      }
      hide('screen-auth');
      onSignedIn();
    }).catch(function (e) {
      UI.authBusy = false;
      if (btn) btn.disabled = false;
      paintAuth();
      authMsg(C.errorText ? C.errorText(e.message || e) : (e.message || 'Xəta'));
    });
  }

  function onSignedIn() {
    var prof = C && C.profile;
    if (prof) {
      if (G) G.setIdentity(prof.username, prof.color || '#f2c14e');
      toast('Xoş gəldin, ' + prof.username + '!', 'good');
    }
    paintIdCard();
    paintAccountPane();
    paintFriends();
    paintInvites();
    if (C && C.rooms) C.rooms.refreshOpen();
    if (G && G.syncStats && C && C.client && prof) {
      var st = G.syncStats();
      try { C.client.rpc('sync_stats', { p_gold: st.gold, p_best_wave: st.bestWave, p_level: st.level }); } catch (e) { }
    }
  }

  function signOut() {
    if (!C) return;
    C.auth.signOut().then(function () {
      hide('screen-settings');
      paintIdCard();
      paintAccountPane();
      paintFriends();
      toast('Çıxış edildi.', null);
    });
  }

  // ------------------------------------------------------------ axtarış
  function runSearch() {
    var inp = $('friend-search-input');
    var q = inp ? inp.value.trim() : '';
    var boxEl = $('friend-search-results');
    if (!boxEl) return;
    if (q.length < 2) {
      boxEl.innerHTML = '<p class="empty-hint small">Axtarmaq üçün ən azı 2 simvol yaz.</p>';
      return;
    }
    boxEl.innerHTML = '<p class="empty-hint small">Axtarılır…</p>';
    C.friends.search(q).then(function (rows) {
      boxEl.innerHTML = '';
      if (!rows.length) {
        boxEl.innerHTML = '<p class="empty-hint small">İstifadəçi tapılmadı.</p>';
        return;
      }
      rows.forEach(function (r) { boxEl.appendChild(friendRow(r, { search: true })); });
    }).catch(function (e) {
      boxEl.innerHTML = '<p class="empty-hint small">' + esc(C.errorText ? C.errorText(e) : e.message) + '</p>';
    });
  }

  // ------------------------------------------------------------ ayarlar
  function paintSettings() {
    if (!G) return;
    var s = G.settings();
    sw('set-music', s.music);
    sw('set-sfx', s.sfx);
    sw('set-aim', s.aim);
    sw('set-autofire', s.autofire);
    sw('set-touch', s.touch);
    sw('set-shake', s.shake);
    sw('set-lowfx', s.lowfx);
    var vol = $('set-volume');
    if (vol) vol.value = String(s.volume);
    var diff = $('set-difficulty');
    if (diff) diff.value = s.difficulty;
    var spd = $('set-speed');
    if (spd) spd.value = String(s.runSpeed == null ? 100 : s.runSpeed);
    var spdOut = $('set-speed-out');
    if (spdOut) spdOut.textContent = (s.runSpeed == null ? 100 : s.runSpeed) + '%';
    var lg = $('set-lang');
    if (lg) lg.value = s.lang || 'az';
    var un = $('set-username');
    if (un) un.value = (C && C.profile && C.profile.username) || '';
    var fs = $('set-fullscreen');
    if (fs) swSet(fs, !!document.fullscreenElement);
    paintAccountPane();
  }

  function sw(id, on) { var el = $(id); if (el) swSet(el, on); }
  function swSet(el, on) {
    el.classList.toggle('on', !!on);
    el.setAttribute('aria-pressed', on ? 'true' : 'false');
  }

  function paintAccountPane() {
    var user = C && C.user, prof = C && C.profile;
    setText('acc-status', user ? 'Giriş edilib' : 'Qonaq');
    setText('acc-email', user ? user.email : '—');
    setText('acc-username', prof ? prof.username : '—');
    setText('acc-id', user ? user.id : '—');
    var lo = $('btn-acc-logout');
    if (lo) lo.classList.toggle('hidden', !user);
    var li = $('btn-acc-login');
    if (li) li.textContent = user ? 'HESABI DƏYİŞ' : 'GİRİŞ / QEYDİYYAT';
  }

  function saveUsername() {
    if (!C || !C.user) { toast('İstifadəçi adı üçün giriş etməlisən.', 'bad'); return; }
    var v = ($('set-username') || {}).value || '';
    C.client.from('profiles').update({ username: v.trim() }).eq('id', C.user.id).select('*')
      .then(function (res) {
        if (res.error) {
          toast(/duplicate|unique/i.test(res.error.message) ? 'Bu ad artıq götürülüb.' : C.errorText(res.error), 'bad');
          return;
        }
        if (res.data && res.data[0]) {
          C.profile = res.data[0];
          if (G) G.setIdentity(C.profile.username, C.profile.color);
          paintIdCard();
          paintAccountPane();
          toast('İstifadəçi adı yeniləndi.', 'good');
        }
      }).catch(function (e) { toast(C.errorText ? C.errorText(e) : e.message, 'bad'); });
  }

  // ------------------------------------------------------------ bağlantılar
  function on(id, evt, fn) {
    var el = $(id);
    if (el) el.addEventListener(evt, fn);
  }

  function wire() {
    // ---- yuxarı panel
    on('btn-copy-id', 'click', function () {
      var txt = C && C.user ? C.user.id : 'qonaq';
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(txt).then(function () { toast('ID kopyalandı.', 'good'); })
          .catch(function () { toast(txt); });
      } else toast(txt);
    });
    on('btn-account', 'click', function () { openSettings('account'); });
    on('id-card', 'click', function (e) {
      if (e.target.closest('button')) return;
      openSettings('account');
    });
    on('btn-wallet-plus', 'click', function () { toast('Qızıl qazanmaq üçün oyna!', null); });
    on('btn-friends-quick', 'click', function () { requireAuth(function () { openAddFriend(); }); });
    on('btn-lobby-sound', 'click', function () { if (G) G.toggleMusic(); });
    on('btn-rules', 'click', function () { show('screen-rules'); });
    on('btn-settings', 'click', function () { openSettings('general'); });

    // ---- sol sütun
    on('btn-add-friend', 'click', function () { requireAuth(function () { openAddFriend(); }); });
    on('btn-friends-refresh', 'click', function () {
      if (!C) return;
      C.friends.refresh();
      C.rooms.refreshInvites();
      C.rooms.refreshOpen();
      if (G) G.refreshLobby();
      toast('Yeniləndi', null);
    });
    on('btn-refresh-rooms', 'click', function () {
      if (G) { G.refreshLobby(); }
      UI.lastRoomsKey = '';
      paintOpenRooms();
    });

    // ---- rejim düymələri
    ['zombie', 'br', 'dungeon'].forEach(function (m) {
      on('chip-' + m, 'click', function () { pickMode(m); });
    });

    // ---- səhnə düymələri
    on('btn-solo', 'click', function () {
      if (G && G.roomCode()) { toast('Otaqdasan — oyunu BAŞLAT ilə başlat.', 'bad'); return; }
      if (G) G.startSolo(UI.mode);
    });
    on('btn-room-toggle', 'click', function () {
      if (G && G.roomCode()) {
        var lv = $('room-live');
        if (lv) lv.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        return;
      }
      var setup = $('room-setup');
      if (setup) setup.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      var inp = $('lobby-code-input');
      if (inp) { try { inp.focus(); } catch (e) { } }
    });
    on('btn-shop', 'click', function () { if (G) G.showScreen('shop'); });
    on('btn-play', 'click', playNow);

    // ---- otaq ayarları
    var modes = $('setup-modes');
    if (modes) {
      Array.prototype.forEach.call(modes.querySelectorAll('.mini-chip'), function (b) {
        b.addEventListener('click', function () { pickMode(b.getAttribute('data-mode')); });
      });
    }
    paintCapPicker();
    on('btn-create', 'click', createRoom);
    on('btn-join', 'click', function () {
      var inp = $('lobby-code-input');
      joinRoom(inp ? inp.value : '', UI.mode, UI.cap);
    });
    on('lobby-code-input', 'input', function (e) {
      var v = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
      if (e.target.value !== v) e.target.value = v;
    });
    on('lobby-code-input', 'keydown', function (e) {
      if (e.key === 'Enter') { var b = $('btn-join'); if (b) b.click(); }
    });
    on('btn-copy-code-live', 'click', copyCode);
    on('btn-play-room', 'click', function () {
      if (!G) return;
      if (!G.isHost()) { toast('Oyunu otaq sahibi başladır.', 'bad'); return; }
      G.playRoom();
    });
    on('btn-leave-live', 'click', leaveRoom);

    // ---- alt sıra
    on('btn-invite-panel', 'click', function () {
      if (!G || !G.roomCode()) { toast('Əvvəlcə otaq yarat.', 'bad'); return; }
      var list = $('friend-list');
      if (list) list.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      toast('Dost siyahısından DƏVƏT düyməsinə bas.', 'good');
    });
    on('btn-quick-room', 'click', function () {
      if (G && G.roomCode()) { toast('Artıq bir otaqdasan.', 'bad'); return; }
      UI.mode = 'zombie';
      paintModeChips();
      createRoom();
    });
    on('btn-menu-help', 'click', function () { show('screen-rules'); });
    on('btn-fullscreen', 'click', function () { if (G) G.toggleFullscreen(); });

    // ---- qaydalar
    on('btn-rules-close', 'click', function () { hide('screen-rules'); });
    on('btn-rules-ok', 'click', function () { hide('screen-rules'); });

    // ---- dost əlavə et
    on('btn-addfriend-close', 'click', function () { hide('screen-addfriend'); });
    on('btn-friend-search', 'click', runSearch);
    on('friend-search-input', 'keydown', function (e) {
      if (e.key === 'Enter') { runSearch(); return; }
      clearTimeout(UI._st);
      UI._st = setTimeout(runSearch, 420);
    });

    // ---- auth
    on('tab-login', 'click', function () { UI.authMode = 'login'; paintAuth(); });
    on('tab-register', 'click', function () { UI.authMode = 'register'; paintAuth(); });
    on('btn-auth-submit', 'click', submitAuth);
    ['auth-email', 'auth-username', 'auth-password'].forEach(function (id) {
      var el = $(id);
      if (!el) return;
      el.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); submitAuth(); }
        e.stopPropagation();
      });
      el.addEventListener('keyup', function (e) { e.stopPropagation(); });
      el.addEventListener('keypress', function (e) { e.stopPropagation(); });
    });
    on('btn-auth-skip', 'click', function () { hide('screen-auth'); });
    on('btn-auth-reset', 'click', function () {
      var email = (($('auth-email') || {}).value || '').trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { authMsg('Əvvəlcə e-poçt ünvanını yaz.'); return; }
      C.auth.resetPassword(email).then(function () {
        authMsg('Sıfırlama bağlantısı e-poçtuna göndərildi.', true);
      }).catch(function (e) { authMsg(C.errorText ? C.errorText(e) : e.message); });
    });

    // ---- ayarlar
    on('btn-settings-close', 'click', function () { hide('screen-settings'); });
    var stabs = document.querySelector('.settings-tabs');
    if (stabs) {
      Array.prototype.forEach.call(stabs.querySelectorAll('[data-settings-tab]'), function (b) {
        b.addEventListener('click', function () {
          var tab = b.getAttribute('data-settings-tab');
          UI.settingsTab = tab;
          Array.prototype.forEach.call(stabs.querySelectorAll('[data-settings-tab]'), function (x) {
            x.classList.toggle('active', x === b);
          });
          Array.prototype.forEach.call(document.querySelectorAll('.settings-pane'), function (p) {
            p.classList.toggle('active', p.getAttribute('data-pane') === tab);
          });
          paintSettings();
        });
      });
    }
    toggle('set-music', 'music'); toggle('set-sfx', 'sfx'); toggle('set-aim', 'aim');
    toggle('set-autofire', 'autofire'); toggle('set-touch', 'touch');
    toggle('set-shake', 'shake'); toggle('set-lowfx', 'lowfx');
    on('set-fullscreen', 'click', function () {
      if (G) G.toggleFullscreen();
      setTimeout(paintSettings, 250);
    });
    on('set-volume', 'input', function (e) {
      if (!G) return;
      G.setSetting('volume', parseInt(e.target.value, 10) || 0);
    });
    on('set-difficulty', 'change', function (e) {
      if (G) G.setSetting('difficulty', e.target.value);
    });
    on('set-speed', 'input', function (e) {
      var v = parseInt(e.target.value, 10) || 100;
      var out = $('set-speed-out');
      if (out) out.textContent = v + '%';
      if (G) G.setSetting('runSpeed', v);
    });
    on('set-speed', 'change', function (e) {
      if (G) G.setSetting('runSpeed', parseInt(e.target.value, 10) || 100);
    });
    on('set-lang', 'change', function (e) {
      if (G) G.setSetting('lang', e.target.value === 'tr' ? 'tr' : 'az');
    });
    // sözlük dəyişəndə canlı panellər də yenilənsin
    global.addEventListener('sz:lang', function () {
      try { paintSettings(); paintIdCard(); paintRoom(); paintInvites(); paintFriends(); } catch (err) { }
    });
    on('set-username', 'change', saveUsername);
    on('btn-open-rules', 'click', function () { hide('screen-settings'); show('screen-rules'); });
    on('btn-acc-login', 'click', function () { hide('screen-settings'); openAuth(C && C.user ? 'login' : 'register'); });
    on('btn-acc-logout', 'click', signOut);

    // ESC yalnız löbbi pəncərələrini bağlayır
    window.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      var closed = false;
      ['screen-auth', 'screen-settings', 'screen-rules', 'screen-addfriend'].forEach(function (id) {
        if (isOpen(id)) { hide(id); closed = true; }
      });
      if (closed) e.stopPropagation();
    }, true);

    // mətn sahələrində oyun düymələri işə düşməsin
    document.addEventListener('keydown', function (e) {
      var t = e.target;
      if (!t) return;
      var tag = String(t.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || t.isContentEditable) {
        e.stopPropagation();
      }
    }, true);
  }

  function pickMode(m) {
    var lock = lockedMode();
    if (lock && lock !== m) { toast('Otaq rejimi kilidlidir — əvvəlcə otaqdan çıx.', 'bad'); return; }
    if (G && G.roomCode() && !G.isHost()) { toast('Rejimi otaq sahibi müəyyən edir.', 'bad'); return; }
    UI.mode = m;
    if (G && G.roomCode() && G.isHost()) G.setRoomMode(m, UI.cap);
    paintModeChips();
    paintPlayButton();
  }

  function toggle(id, key) {
    var el = $(id);
    if (!el) return;
    el.addEventListener('click', function () {
      if (!G) return;
      var next = !el.classList.contains('on');
      swSet(el, next);
      G.setSetting(key, next);
    });
  }

  function openSettings(tab) {
    paintSettings();
    show('screen-settings');
    var t = document.querySelector('[data-settings-tab="' + (tab || 'general') + '"]');
    if (t) t.click();
  }

  function openAddFriend() {
    show('screen-addfriend');
    var r = $('friend-search-results');
    if (r) r.innerHTML = '<p class="empty-hint small">Axtarmaq üçün ən azı 2 simvol yaz.</p>';
    var i = $('friend-search-input');
    if (i) setTimeout(function () { try { i.focus(); } catch (e) { } }, 80);
  }

  function copyCode() {
    var code = G ? G.roomCode() : '';
    if (!code) { toast('Əvvəlcə otaq yarat.', 'bad'); return; }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(code).then(function () { toast('Kod kopyalandı: ' + code, 'good'); })
        .catch(function () { toast('Otaq kodu: ' + code); });
    } else toast('Otaq kodu: ' + code);
  }

  function paintCapPicker() {
    var boxEl = $('setup-cap');
    if (!boxEl) return;
    boxEl.innerHTML = '';
    [2, 3, 4, 5, 6, 8, 10].forEach(function (n) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'cap-btn' + (n === UI.cap ? ' active' : '');
      b.textContent = String(n);
      b.addEventListener('click', function () {
        if (G && G.roomCode() && !G.isHost()) { toast('Tutumu otaq sahibi dəyişir.', 'bad'); return; }
        UI.cap = n;
        if (G && G.roomCode() && G.isHost()) G.setRoomMode(UI.mode, n);
        paintCapPicker();
      });
      boxEl.appendChild(b);
    });
  }

  // ------------------------------------------------------------ yenilənmə
  function refresh() {
    if (!G) return;
    paintIdCard();
    paintNetState();
    paintRoom();
    paintPlayButton();
    paintOpenRooms();
  }

  function boot() {
    C = global.SZCloud || null;
    G = global.SZGame || null;
    if (!G) { console.warn('[lobi] SZGame tapılmadı'); return; }

    try { G.loadSettings(); G.applySettings(); } catch (e) { }

    wire();
    paintAuth();
    paintSettings();
    paintIdCard();
    paintNetState();
    paintRoom();
    paintInvites();
    paintModeChips();
    paintPlayButton();
    paintOpenRooms();

    // otaq siyahısı dərhal canlı olsun
    try { if (G.connectLobby) G.connectLobby(); } catch (e) { }

    global.addEventListener('sz:lobby-refresh', refresh);

    // 1.2 saniyəlik yüngül takt: otaq siyahısı və status canlı qalsın
    setInterval(function () {
      if (!G || G.mode() !== 'menu') return;
      paintNetState();
      paintOpenRooms();
      paintStageLive();
    }, 1200);

    if (C) {
      C.on('auth', function () {
        paintIdCard(); paintAccountPane();
        if (C.user) onSignedIn(); else paintFriends();
      });
      C.on('friends', function () { if (G.mode() === 'menu') paintFriends(); });
      C.on('requests', function () { if (G.mode() === 'menu') paintFriends(); });
      C.on('invites', function () { paintInvites(); });
      C.on('rooms', function () { if (G.mode() === 'menu') paintOpenRooms(); });
      C.on('profile', function () { paintIdCard(); paintAccountPane(); });
      C.on('toast', function (t) { if (t && t.text) toast(t.text, t.kind); });
      C.on('status', function (s) {
        if (s && s.ready === false && s.error) {
          toast('Bulud bağlantısı yoxdur — qonaq kimi davam et.', 'bad');
        }
      });

      C.init().then(function (user) {
        paintIdCard();
        paintAccountPane();
        paintFriends();
        paintInvites();
        if (user) {
          if (C.profile && G) G.setIdentity(C.profile.username, C.profile.color || '#f2c14e');
          onSignedIn();
        }
      }).catch(function () { paintIdCard(); });
    } else {
      toast('Bulud kitabxanası yüklənmədi — qonaq rejimi.', 'bad');
    }
  }

  global.SZLobby = {
    refresh: refresh,
    openAuth: openAuth,
    openSettings: openSettings,
    toast: toast,
    ui: UI
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(window);
