/* ============================================================
   SON ZONA — LOBİ 2.0 idarəçisi
   ------------------------------------------------------------
   Bu fayl yalnız iki ictimai obyektlə danışır:
     window.SZCloud  → Supabase (auth, dostlar, otaqlar)
     window.SZGame   → oyun (solo, otaq, ayarlar)
   Oyun məntiqi burada YOXDUR — heç bir canvas/state idarəsi yox.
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
    notices: 0
  };

  // ------------------------------------------------------------ helpers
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

  function toast(text, kind) {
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

  // ------------------------------------------------------------ ID card
  function paintIdCard() {
    var snap = G ? G.snapshot() : null;
    var prof = C && C.profile;
    var user = C && C.user;

    setText('id-name', prof ? prof.username : (user ? shortId(user.id) : 'Misafir'));
    setText('id-handle', '#' + (user ? shortId(user.id) : '------'));

    var lvl = prof ? Math.max(1, prof.level || 1) : 1;
    var best = snap ? snap.bestWave : 0;
    var pct = Math.min(100, Math.max(6, 8 + lvl * 4 + best * 2));
    var fill = $('id-level-fill');
    if (fill) fill.style.width = pct + '%';
    setText('id-level-text', 'Seviye ' + lvl);

    setText('id-gold', snap ? snap.gold : 0);
    setText('id-best', best);
    setText('wallet-gold', snap ? snap.gold : 0);
    setText('shop-badge', snap ? snap.gold : 0);
    setText('best-wave', best);

    var dot = $('id-online-dot');
    if (dot) {
      var online = !!(user);
      dot.classList.toggle('off', !online);
      dot.title = online ? 'Çevrimiçi' : 'Misafir';
    }

    // little avatar from the hero sheet
    var cv = $('id-avatar-canvas');
    if (cv && G) {
      var c = cv.getContext('2d');
      if (c) {
        c.clearRect(0, 0, cv.width, cv.height);
        var img = G.heroesImage ? G.heroesImage() : null;
        var row = G.skinRow(snap ? snap.skin : 'miner');
        if (img) {
          c.drawImage(img, 0, row * 256, 256, 256, 0, 0, cv.width, cv.height);
        } else {
          c.fillStyle = '#22303a';
          c.fillRect(0, 0, cv.width, cv.height);
        }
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
  }

  function paintPlayButton() {
    var mode = UI.mode;
    var inRoom = G && G.roomCode();
    var lbl = 'OYNA';
    var sub = 'Zombi dalgaları · tek başına';
    if (inRoom) {
      lbl = mode === 'br' ? 'SAVAŞA BAŞLA' : (mode === 'dungeon' ? 'LABİRENTE GİR' : 'DALGALARI BAŞLAT');
      sub = G.playerCount() + '/' + G.squadCap() + ' oyuncu · oda ' + inRoom;
    } else if (mode === 'br') {
      lbl = 'BATTLE ROYALE';
      sub = '12 oyuncu · fırtına';
    } else if (mode === 'dungeon') {
      lbl = 'LABİRENT';
      sub = 'Anahtarı bul, çıkışa ulaş';
    }
    setText('play-label', lbl);
    setText('play-sub', sub);
    setText('solo-sub', mode === 'br' ? 'Botlara karşı' : (mode === 'dungeon' ? 'Tek başına' : 'Zombi dalgaları'));
  }

  function paintModeChips() {
    ['zombie', 'br', 'dungeon'].forEach(function (m) {
      var el = $('chip-' + m);
      if (el) el.classList.toggle('active', UI.mode === m);
    });
    var box = $('setup-modes');
    if (box) {
      Array.prototype.forEach.call(box.querySelectorAll('.mini-chip'), function (b) {
        b.classList.toggle('active', b.getAttribute('data-mode') === UI.mode);
      });
    }
    setText('room-mode-pill', modeTag(UI.mode));
  }

  // ------------------------------------------------------------ friends
  function friendRow(f, opts) {
    opts = opts || {};
    var online = !!f.online;
    var inGame = !!f.room_code;
    var dotCls = inGame ? 'ingame' : (online ? 'on' : '');
    var sub = inGame ? ('Oynayır · ' + modeTag(f.room_mode))
      : (online ? 'Çevrimiçi' : 'Çevrimdışı');
    var row = document.createElement('div');
    row.className = 'friend-row' + (opts.request ? ' request' : '');
    row.innerHTML =
      '<div class="f-av"><canvas width="56" height="56"></canvas>' +
      '<span class="f-dot ' + dotCls + '"></span></div>' +
      '<div class="f-meta"><span class="f-name">' + esc(f.username) + '</span>' +
      '<span class="f-sub ' + (online && !inGame ? 'on' : '') + '">' + esc(sub) + '</span></div>';

    var cv = row.querySelector('canvas');
    paintAvatar(cv, f.avatar);

    var actions = document.createElement('div');
    actions.className = 'f-actions';

    if (opts.request) {
      var acc = document.createElement('button');
      acc.type = 'button'; acc.className = 'fbtn'; acc.textContent = 'KABUL';
      acc.addEventListener('click', function () { respondRequest(f.request_id, true, acc); });
      var rej = document.createElement('button');
      rej.type = 'button'; rej.className = 'fbtn ghost'; rej.textContent = '✕';
      rej.title = 'Reddet';
      rej.addEventListener('click', function () { respondRequest(f.request_id, false, rej); });
      actions.appendChild(acc); actions.appendChild(rej);
    } else if (opts.search) {
      var rel = f.relation || 'none';
      var b = document.createElement('button');
      b.type = 'button';
      if (rel === 'friend') { b.className = 'fbtn ghost'; b.textContent = 'DOST'; b.disabled = true; }
      else if (rel === 'outgoing') { b.className = 'fbtn ghost'; b.textContent = 'GÖNDƏRİLDİ'; b.disabled = true; }
      else if (rel === 'incoming') {
        b.className = 'fbtn'; b.textContent = 'KABUL';
        b.addEventListener('click', function () { respondRequest(f.request_id, true, b); });
      } else {
        b.className = 'fbtn go'; b.textContent = 'EKLE';
        b.addEventListener('click', function () { sendRequest(f.id, b); });
      }
      actions.appendChild(b);
    } else {
      var inv = document.createElement('button');
      inv.type = 'button'; inv.className = 'fbtn'; inv.textContent = 'DAVET';
      inv.title = 'Odaya davet et';
      inv.disabled = !online;
      inv.addEventListener('click', function () { inviteFriend(f, inv); });
      var rm = document.createElement('button');
      rm.type = 'button'; rm.className = 'fbtn ghost'; rm.textContent = '✕';
      rm.title = 'Arkadaşlıktan çıkar';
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
    if (img) {
      c.drawImage(img, 0, row * 256, 256, 256, 0, 0, cv.width, cv.height);
    } else {
      c.fillStyle = '#2a3844';
      c.fillRect(0, 0, cv.width, cv.height);
    }
  }

  function paintFriends() {
    if (!C) return;
    var list = C.friends.list || [];
    var reqs = C.friends.requests || [];
    var badge = $('friends-badge');
    if (badge) {
      var n = reqs.length;
      badge.textContent = String(n);
      badge.classList.toggle('hidden', n === 0);
    }

    var rbox = $('friend-requests');
    if (rbox) {
      var rkey = reqs.map(function (r) { return r.request_id; }).join(',');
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
      var key = list.map(function (f) { return f.id + f.online + f.room_code; }).join(',');
      if (key !== UI.lastFriendsKey) {
        UI.lastFriendsKey = key;
        box.innerHTML = '';
        if (!list.length) {
          box.innerHTML = '<p class="empty-hint">Henüz arkadaşın yok. <b>+</b> ile kullanıcı adı veya ID ile ekle.</p>';
        } else {
          list.forEach(function (f) { box.appendChild(friendRow(f)); });
        }
      }
    }

    var online = list.filter(function (f) { return f.online; }).length;
    setText('online-count', online + ' çevrimiçi');
  }

  // ------------------------------------------------------------ rooms
  function paintOpenRooms() {
    if (!G) return;
    var box = $('open-rooms');
    if (!box) return;
    var rooms = (G.openRooms() || []).filter(function (r) { return r.code !== G.roomCode(); });
    var key = rooms.map(function (r) { return r.code + r.n + r.mode; }).join(',');
    if (key === UI.lastRoomsKey) return;
    UI.lastRoomsKey = key;

    box.innerHTML = '';
    if (!rooms.length) {
      box.innerHTML = '<p class="rooms-empty">Şu anda açık oda yok.</p>';
      return;
    }
    rooms.slice(0, 6).forEach(function (r) {
      var row = document.createElement('div');
      row.className = 'room-row';
      var modeCls = r.mode === 'br' ? 'br' : (r.mode === 'dungeon' ? 'dungeon' : '');
      row.innerHTML =
        '<span class="rmode ' + modeCls + '">' + modeTag(r.mode) + '</span>' +
        '<span class="rcode">' + esc(r.code) + '</span>' +
        '<span class="rhost">' + esc(r.name) + '</span>' +
        '<span class="rnum">' + r.n + '/' + r.cap + '</span>';
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'rjoin';
      b.textContent = 'KATIL';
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
    var setup = $('room-setup');
    var liveBox = $('room-live');
    if (setup) setup.classList.toggle('hidden', live);
    if (liveBox) liveBox.classList.toggle('hidden', !live);

    setText('room-code-live', code || '------');

    var listEl = $('lobby-players');
    if (listEl) {
      var peers = G.peers() || [];
      var key = [G.playerCount(), G.isHost()].join('|') +
        peers.map(function (p) { return p.id + p.name + p.hp; }).join(',');
      if (key !== UI.lastMembersKey) {
        UI.lastMembersKey = key;
        listEl.innerHTML = '';
        var me = document.createElement('div');
        me.className = 'lobby-player self';
        me.innerHTML = '<i style="background:#a6ea4a"></i><b>Sen</b><span>' +
          (G.isHost() ? 'host' : 'oyuncu') + '</span>';
        listEl.appendChild(me);
        peers.forEach(function (p) {
          var d = document.createElement('div');
          d.className = 'lobby-player';
          d.innerHTML = '<i style="background:' + esc(p.color || '#67d5c1') + '"></i><b>' +
            esc(p.name) + '</b><span>' + Math.max(0, Math.round(p.hp || 0)) + '</span>';
          listEl.appendChild(d);
        });
      }
    }

    var hint = $('room-ready-hint');
    if (hint) {
      hint.textContent = live
        ? (G.playerCount() > 1
          ? G.playerCount() + ' oyuncu hazır. Başlat düğmesi herkesi aynı anda oyuna sokar.'
          : 'Arkadaşların kodu girsin ya da onları davet et.')
        : '';
    }

    var playBtn = $('btn-play-room');
    if (playBtn) {
      playBtn.textContent = G.playerCount() > 1
        ? ('BAŞLAT (' + G.playerCount() + ')') : 'BAŞLAT';
      playBtn.disabled = !live;
    }

    var nb = $('btn-join');
    if (nb) nb.disabled = !!code || UI.busy;

    paintStatus();
    paintPlayButton();
    paintModeChips();
    paintOpenRooms();
  }

  function paintStatus() {
    var el = $('lobby-status');
    if (!el) return;
    if (UI.busy) { el.textContent = 'İşleniyor…'; el.className = 'lobby-status busy'; return; }
    if (!G) { el.textContent = ''; el.className = 'lobby-status'; return; }
    if (G.roomCode()) {
      el.textContent = G.playerCount() + '/' + G.squadCap() + ' oyuncu · ' +
        modeName(G.roomMode()) + (G.isHost() ? ' · host sensin' : '');
      el.className = 'lobby-status ok';
      return;
    }
    var st = G.netStatus();
    if (st === 'online') { el.textContent = 'Çok oyunculu hazır'; el.className = 'lobby-status ok'; }
    else if (st === 'connecting' || st === 'reconnecting') { el.textContent = 'Bağlanıyor…'; el.className = 'lobby-status busy'; }
    else if (st === 'error') { el.textContent = 'Bağlantı hatası · tekrar dene'; el.className = 'lobby-status err'; }
    else { el.textContent = ''; el.className = 'lobby-status'; }
  }

  function paintNetState() {
    var el = $('net-state');
    if (!el) return;
    var st = G ? G.netStatus() : 'offline';
    var map = {
      online: ['bağlı', 'ok'], connecting: ['bağlanıyor…', 'sync'],
      reconnecting: ['yeniden bağlanıyor…', 'sync'], error: ['hata', 'off'],
      offline: [C && C.user ? 'hazır' : 'misafir', 'off']
    };
    var m = map[st] || map.offline;
    el.textContent = m[0];
    el.className = 'net-state ' + m[1];
  }

  // ------------------------------------------------------------ invites
  function paintInvites() {
    if (!C) return;
    var list = C.rooms.invites || [];
    setText('invite-count', list.length);
    var cnt = $('invite-count');
    if (cnt) cnt.classList.toggle('none', list.length === 0);

    var box = $('invite-list');
    if (!box) return;
    var key = list.map(function (i) { return i.invite_id; }).join(',');
    if (key === UI.lastInvitesKey) return;
    UI.lastInvitesKey = key;

    box.innerHTML = '';
    if (!list.length) {
      box.innerHTML = '<p class="empty-hint small">Gelen davet yok.</p>';
      return;
    }
    list.forEach(function (inv) {
      var row = document.createElement('div');
      row.className = 'invite-row';
      row.innerHTML =
        '<div class="f-meta"><span class="f-name">' + esc(inv.inviter_name) + '</span>' +
        '<span class="f-sub">' + modeTag(inv.mode) + ' · oda ' + esc(inv.code) + '</span></div>';
      var ok = document.createElement('button');
      ok.type = 'button'; ok.className = 'fbtn'; ok.textContent = 'KATIL';
      ok.addEventListener('click', function () { acceptInvite(inv, ok); });
      var no = document.createElement('button');
      no.type = 'button'; no.className = 'fbtn ghost'; no.textContent = '✕';
      no.addEventListener('click', function () { declineInvite(inv, no); });
      row.appendChild(ok); row.appendChild(no);
      box.appendChild(row);
    });
  }

  // ------------------------------------------------------------ cloud actions
  function requireAuth(then) {
    if (C && C.user) { then(); return; }
    openAuth('login');
    toast('Önce hesabına giriş yap.', 'bad');
  }

  function sendRequest(id, btn) {
    requireAuth(function () {
      btn.disabled = true;
      C.friends.send(id).then(function (res) {
        btn.textContent = res && res.status === 'accepted' ? 'DOST' : 'GÖNDƏRİLDİ';
        btn.className = 'fbtn ghost';
        toast(res && res.status === 'accepted' ? 'Artık arkadaşsınız!' : 'Dostluk isteği gönderildi.', 'good');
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
      toast(accept ? 'İstek kabul edildi.' : 'İstek reddedildi.', accept ? 'good' : null);
    }).catch(function (e) {
      if (btn) btn.disabled = false;
      toast(C.errorText ? C.errorText(e) : e.message, 'bad');
    });
  }

  function removeFriend(f, btn) {
    if (btn) btn.disabled = true;
    C.friends.remove(f.id).then(function () {
      toast(f.username + ' arkadaşlıktan çıkarıldı.', null);
    }).catch(function (e) {
      if (btn) btn.disabled = false;
      toast(C.errorText ? C.errorText(e) : e.message, 'bad');
    });
  }

  function inviteFriend(f, btn) {
    if (!G.roomCode()) {
      toast('Önce oda oluştur ya da bir odaya katıl.', 'bad');
      return;
    }
    btn.disabled = true;
    C.rooms.invite(f.id).then(function () {
      toast(f.username + ' odaya davet edildi.', 'good');
      setTimeout(function () { if (btn) btn.disabled = false; }, 2500);
    }).catch(function (e) {
      btn.disabled = false;
      toast(C.errorText ? C.errorText(e) : e.message, 'bad');
    });
  }

  function acceptInvite(inv, btn) {
    if (btn) btn.disabled = true;
    C.rooms.respondInvite(inv.invite_id, true).then(function (res) {
      if (!res || !res.code) { toast('Oda artık açık değil.', 'bad'); return; }
      UI.mode = res.mode || 'zombie';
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

  // ------------------------------------------------------------ room flow
  function randomCode() {
    var abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    var s = '';
    for (var i = 0; i < 6; i++) s += abc.charAt(Math.floor(Math.random() * abc.length));
    return s;
  }

  function createRoom() {
    if (!G || UI.busy) return;
    UI.busy = true; paintRoom();
    var code = randomCode();
    var turkMode = UI.mode === 'br' ? 'br' : (UI.mode === 'dungeon' ? 'dungeon' : 'zombie');

    function startMqtt(roomId) {
      G.createRoom({ mode: turkMode, cap: UI.cap, code: code })
        .then(function (real) {
          UI.busy = false;
          UI.lastMembersKey = '';
          G.refreshLobby();
          paintRoom();
          if (roomId) toast('Oda hazır · kod ' + real, 'good');
          else toast('Oda hazır · kod ' + real, 'good');
          connectCloudRoom(false);
        })
        .catch(function (e) {
          UI.busy = false;
          paintRoom();
          toast((e && e.message) || 'Oda oluşturulamadı', 'bad');
        });
    }

    if (!C || !C.user) { startMqtt(null); return; }

    C.rooms.create(code, turkMode, UI.cap)
      .then(function (room) { startMqtt(room.room_id); })
      .catch(function (e) {
        UI.busy = false;
        paintRoom();
        toast(C.errorText ? C.errorText(e) : e.message, 'bad');
      });
  }

  // keep the Supabase room row in step with the MQTT room
  function connectCloudRoom(refresh) {
    if (C && C.user && C.rooms.current && refresh !== false) C.rooms.loadMembers();
  }

  function joinRoom(code, mode, cap) {
    if (!G || UI.busy) return;
    code = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length !== 6) { toast('Oda kodu 6 karakter olmalıdır.', 'bad'); return; }
    UI.busy = true; paintRoom();
    var turkMode = mode === 'br' ? 'br' : (mode === 'dungeon' ? 'dungeon' : 'zombie');

    G.joinRoom(code, turkMode, cap || UI.cap)
      .then(function (real) {
        UI.busy = false;
        UI.mode = turkMode;
        UI.lastMembersKey = '';
        G.refreshLobby();
        paintRoom();
        toast('Odaya katıldın · ' + real, 'good');
        if (C && C.user) {
          C.rooms.join(real).then(function () { connectCloudRoom(); }).catch(function () { });
        }
      })
      .catch(function (e) {
        UI.busy = false;
        paintRoom();
        toast((e && e.message) || 'Odaya katılınamadı', 'bad');
      });
  }

  function leaveRoom() {
    if (!G) return;
    var had = G.roomCode();
    G.leaveRoom();
    if (C && C.rooms.current) C.rooms.leave().catch(function () { });
    UI.lastMembersKey = '';
    paintRoom();
    if (had) toast('Odadan çıktın.', null);
  }

  function playNow() {
    if (!G) return;
    if (G.roomCode()) {
      if (!G.isHost()) {
        toast('Oyunu oda sahibi başlatır. Onları bekle.', 'bad');
        return;
      }
      G.playRoom();
      return;
    }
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
    if (t) t.textContent = login ? 'GİRİŞ YAP' : 'KAYIT OL';
    if (s) s.textContent = login
      ? 'Arkadaş ekle, oda kur ve birlikte oyna.'
      : 'Bir hesap oluştur: arkadaşların seni bulabilsin.';
    if (submit) submit.textContent = login ? 'GİRİŞ YAP' : 'KAYIT OL';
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
    var email = ($('auth-email') || {}).value || '';
    var pass = ($('auth-password') || {}).value || '';
    var user = ($('auth-username') || {}).value || '';

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) { authMsg('Geçerli bir e-posta gir.'); return; }
    if (pass.length < 6) { authMsg('Şifre en az 6 karakter olmalı.'); return; }
    if (UI.authMode === 'register' && !/^[a-zA-Z0-9_]{3,16}$/.test(user.trim())) {
      authMsg('Kullanıcı adı 3–16 karakter; harf, rakam ve _ olabilir.'); return;
    }

    UI.authBusy = true;
    var btn = $('btn-auth-submit');
    if (btn) { btn.disabled = true; btn.textContent = 'LÜTFEN BEKLE…'; }
    authMsg('');

    var p = UI.authMode === 'login'
      ? C.auth.signIn(email.trim(), pass)
      : C.auth.signUp(email.trim(), pass, user.trim(), 'miner', '#f2c14e');

    p.then(function (res) {
      UI.authBusy = false;
      if (btn) { btn.disabled = false; }
      paintAuth();
      if (res && res.needsConfirm) {
        authMsg('Doğrulama bağlantısı e-postana gönderildi. Onayladıktan sonra giriş yap.', true);
        return;
      }
      hide('screen-auth');
      onSignedIn();
    }).catch(function (e) {
      UI.authBusy = false;
      if (btn) { btn.disabled = false; }
      paintAuth();
      authMsg(C.errorText ? C.errorText(e.message || e) : (e.message || 'Hata'));
    });
  }

  function onSignedIn() {
    var prof = C && C.profile;
    if (prof) {
      if (G) G.setIdentity(prof.username, prof.color || '#f2c14e');
      toast('Hoş geldin, ' + prof.username + '!', 'good');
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
      toast('Çıkış yapıldı.', null);
    });
  }

  // ------------------------------------------------------------ search panel
  function runSearch() {
    var inp = $('friend-search-input');
    var q = inp ? inp.value.trim() : '';
    var box = $('friend-search-results');
    if (!box) return;
    if (q.length < 2) {
      box.innerHTML = '<p class="empty-hint small">Aramak için en az 2 karakter yaz.</p>';
      return;
    }
    box.innerHTML = '<p class="empty-hint small">Aranıyor…</p>';
    C.friends.search(q).then(function (rows) {
      box.innerHTML = '';
      if (!rows.length) {
        box.innerHTML = '<p class="empty-hint small">Kullanıcı bulunamadı.</p>';
        return;
      }
      rows.forEach(function (r) { box.appendChild(friendRow(r, { search: true })); });
    }).catch(function (e) {
      box.innerHTML = '<p class="empty-hint small">' + esc(C.errorText ? C.errorText(e) : e.message) + '</p>';
    });
  }

  // ------------------------------------------------------------ settings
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
    setText('acc-status', user ? 'Giriş yapıldı' : 'Misafir');
    setText('acc-email', user ? user.email : '—');
    setText('acc-username', prof ? prof.username : '—');
    setText('acc-id', user ? user.id : '—');
    var lo = $('btn-acc-logout');
    if (lo) lo.classList.toggle('hidden', !user);
    var li = $('btn-acc-login');
    if (li) li.textContent = user ? 'HESAP DEĞİŞTİR' : 'GİRİŞ / KAYIT';
  }

  function saveUsername() {
    if (!C || !C.user) { toast('Kullanıcı adı için giriş yapmalısın.', 'bad'); return; }
    var v = ($('set-username') || {}).value || '';
    C.client.from('profiles').update({ username: v.trim() }).eq('id', C.user.id).select('*')
      .then(function (res) {
        if (res.error) {
          toast(/duplicate|unique/i.test(res.error.message) ? 'Bu ad zaten alınmış.' : C.errorText(res.error), 'bad');
          return;
        }
        if (res.data && res.data[0]) {
          C.profile = res.data[0];
          if (G) G.setIdentity(C.profile.username, C.profile.color);
          paintIdCard();
          paintAccountPane();
          toast('Kullanıcı adı güncellendi.', 'good');
        }
      }).catch(function (e) { toast(C.errorText ? C.errorText(e) : e.message, 'bad'); });
  }

  // ------------------------------------------------------------ wiring
  function on(id, evt, fn) {
    var el = $(id);
    if (el) el.addEventListener(evt, fn);
  }

  function wire() {
    // ---- top bar
    on('btn-copy-id', 'click', function () {
      var txt = C && C.user ? C.user.id : 'misafir';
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
    on('btn-wallet-plus', 'click', function () { toast('Altın kazanmak için oyna!', null); });
    on('btn-friends-quick', 'click', function () {
      requireAuth(function () { openAddFriend(); });
    });
    on('btn-lobby-sound', 'click', function () { if (G) G.toggleMusic(); });
    on('btn-rules', 'click', function () { show('screen-rules'); });
    on('btn-settings', 'click', function () { openSettings('general'); });

    // ---- friends column
    on('btn-add-friend', 'click', function () { requireAuth(function () { openAddFriend(); }); });
    on('btn-friends-refresh', 'click', function () {
      if (!C) return;
      C.friends.refresh(); C.rooms.refreshInvites(); C.rooms.refreshOpen();
      toast('Yenilendi', null);
    });
    on('btn-refresh-rooms', 'click', function () { if (G) G.refreshLobby(); });

    // ---- mode chips
    ['zombie', 'br', 'dungeon'].forEach(function (m) {
      on('chip-' + m, 'click', function () {
        if (G && G.roomCode() && !G.isHost()) { toast('Modu oda sahibi belirler.', 'bad'); return; }
        UI.mode = m;
        if (G && G.roomCode()) G.setRoomMode(m, UI.cap);
        paintModeChips(); paintPlayButton();
      });
    });

    // ---- stage buttons
    on('btn-solo', 'click', function () { if (G) G.startSolo(UI.mode); });
    on('btn-room-toggle', 'click', function () {
      var setup = $('room-setup');
      if (setup) setup.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      var inp = $('lobby-code-input');
      if (inp && !G.roomCode()) { try { inp.focus(); } catch (e) { } }
    });
    on('btn-shop', 'click', function () { if (G) G.showScreen('shop'); });
    on('btn-play', 'click', playNow);

    // ---- room setup
    var modes = $('setup-modes');
    if (modes) {
      Array.prototype.forEach.call(modes.querySelectorAll('.mini-chip'), function (b) {
        b.addEventListener('click', function () {
          var m = b.getAttribute('data-mode');
          UI.mode = m;
          if (G && G.roomCode()) G.setRoomMode(m, UI.cap);
          paintModeChips(); paintPlayButton();
        });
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
    on('lobby-code-input', 'keydown', function (e) { if (e.key === 'Enter') { var b = $('btn-join'); if (b) b.click(); } });
    on('btn-copy-code-live', 'click', copyCode);
    on('btn-play-room', 'click', function () {
      if (!G) return;
      if (!G.isHost()) { toast('Oyunu oda sahibi başlatır.', 'bad'); return; }
      G.playRoom();
    });
    on('btn-leave-live', 'click', leaveRoom);

    // ---- footer
    on('btn-invite-panel', 'click', function () {
      if (!G || !G.roomCode()) { toast('Önce bir oda oluştur.', 'bad'); return; }
      var list = $('friend-list');
      if (list) list.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      toast('Arkadaş listesinden DAVET düğmesine bas.', 'good');
    });
    on('btn-quick-room', 'click', function () { UI.mode = 'zombie'; createRoom(); });
    on('btn-menu-help', 'click', function () { show('screen-rules'); });
    on('btn-fullscreen', 'click', function () { if (G) G.toggleFullscreen(); });

    // ---- rules modal
    on('btn-rules-close', 'click', function () { hide('screen-rules'); });
    on('btn-rules-ok', 'click', function () { hide('screen-rules'); });

    // ---- add friend modal
    on('btn-addfriend-close', 'click', function () { hide('screen-addfriend'); });
    on('btn-friend-search', 'click', runSearch);
    on('friend-search-input', 'keydown', function (e) {
      if (e.key === 'Enter') runSearch();
      else clearTimeout(UI._st);
      UI._st = setTimeout(runSearch, 420);
    });

    // ---- auth modal
    on('tab-login', 'click', function () { UI.authMode = 'login'; paintAuth(); });
    on('tab-register', 'click', function () { UI.authMode = 'register'; paintAuth(); });
    on('btn-auth-submit', 'click', submitAuth);
    on('auth-password', 'keydown', function (e) { if (e.key === 'Enter') submitAuth(); });
    on('btn-auth-skip', 'click', function () { hide('screen-auth'); });
    on('btn-auth-reset', 'click', function () {
      var email = ($('auth-email') || {}).value || '';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) { authMsg('Önce e-posta adresini gir.'); return; }
      C.auth.resetPassword(email.trim()).then(function () {
        authMsg('Sıfırlama bağlantısı e-postana gönderildi.', true);
      }).catch(function (e) { authMsg(C.errorText ? C.errorText(e) : e.message); });
    });

    // ---- settings modal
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
    on('set-username', 'change', saveUsername);
    on('btn-open-rules', 'click', function () { hide('screen-settings'); show('screen-rules'); });
    on('btn-acc-login', 'click', function () { hide('screen-settings'); openAuth(C && C.user ? 'login' : 'register'); });
    on('btn-acc-logout', 'click', signOut);

    // ESC closes the modals the game does not own
    window.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      var closed = false;
      ['screen-auth', 'screen-settings', 'screen-rules', 'screen-addfriend'].forEach(function (id) {
        if (isOpen(id)) { hide(id); closed = true; }
      });
      if (closed) e.stopPropagation();
    }, true);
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
    if (r) r.innerHTML = '<p class="empty-hint small">Aramak için en az 2 karakter yaz.</p>';
    var i = $('friend-search-input');
    if (i) setTimeout(function () { try { i.focus(); } catch (e) { } }, 80);
  }

  function copyCode() {
    var code = G ? G.roomCode() : '';
    if (!code) { toast('Önce oda oluştur.', 'bad'); return; }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(code).then(function () { toast('Kod kopyalandı: ' + code, 'good'); })
        .catch(function () { toast('Oda kodu: ' + code); });
    } else toast('Oda kodu: ' + code);
  }

  // ------------------------------------------------------------ public refresh
  function refresh() {
    if (!G) return;
    paintIdCard();
    paintNetState();
    paintRoom();
    paintPlayButton();
  }

  function boot() {
    C = global.SZCloud || null;
    G = global.SZGame || null;
    if (!G) { console.warn('[lobi] SZGame tapılmadı'); return; }

    try {
      G.loadSettings();
      G.applySettings();
    } catch (e) { }

    wire();
    paintAuth();
    paintSettings();
    paintIdCard();
    paintNetState();
    paintRoom();
    paintInvites();
    paintModeChips();
    paintPlayButton();
    paintSettings();

    // live game -> lobby arrows
    global.addEventListener('sz:lobby-refresh', refresh);
    setInterval(function () {
      if (!G || G.mode() !== 'menu') return;
      paintIdCard();
      paintNetState();
    }, 2500);

    if (C) {
      C.on('auth', function () {
        paintIdCard(); paintAccountPane();
        if (C.user) { onSignedIn(); } else { paintFriends(); }
      });
      C.on('friends', function () { if (G.mode() === 'menu') paintFriends(); });
      C.on('requests', function () {
        if (G.mode() !== 'menu') return;
        paintFriends();
      });
      C.on('invites', function () { paintInvites(); });
      C.on('rooms', function () { if (G.mode() === 'menu') paintOpenRooms(); });
      C.on('profile', function () { paintIdCard(); paintAccountPane(); });
      C.on('toast', function (t) { if (t && t.text) toast(t.text, t.kind); });
      C.on('status', function (s) {
        if (s && s.ready === false && s.error) {
          toast('Bulut bağlantısı yok — misafir olarak devam.', 'bad');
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
        } else if (G.mode() === 'menu') {
          // first visit: point at the account panel, but never block the game
          var seen = false;
          try { seen = localStorage.getItem('sonzona.authSeen.v1') === '1'; } catch (e) { }
          if (!seen) {
            setTimeout(function () {
              if (G.mode() === 'menu') {
                openAuth('register');
                try { localStorage.setItem('sonzona.authSeen.v1', '1'); } catch (e) { }
              }
            }, 700);
          }
        }
      }).catch(function () { paintIdCard(); });
    } else {
      toast('Bulut kitabxanası yüklenmedi — misafir modu.', 'bad');
    }
  }

  function paintCapPicker() {
    var box = $('setup-cap');
    if (!box) return;
    box.innerHTML = '';
    [2, 3, 4, 5, 6, 8, 10].forEach(function (n) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'cap-btn' + (n === UI.cap ? ' active' : '');
      b.textContent = String(n);
      b.addEventListener('click', function () {
        UI.cap = n;
        if (G && G.roomCode() && G.isHost()) G.setRoomMode(UI.mode, n);
        paintCapPicker();
      });
      box.appendChild(b);
    });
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
