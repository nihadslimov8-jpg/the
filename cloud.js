/* ============================================================
   SON ZONA — bulut qatı (Supabase)
   ------------------------------------------------------------
   Bu fayl yalnız "publishable" açarı istifadə edir: brauzerdə
   işləyən kod əsla service_role açarı daşımır. Bütün hüquqlar
   Postgres RLS siyasətləri + SECURITY DEFINER RPC-lər ilə
   qorunur (bax: sql/supabase_schema.sql).

   İctimai API:
     SZCloud.init()
     SZCloud.auth.signUp / signIn / signOut / user / profile
     SZCloud.friends.list / search / send / respond / remove
     SZCloud.rooms.create / join / leave / open / members / invite ...
     SZCloud.on(event, fn)
   ============================================================ */
(function (global) {
  'use strict';

  var SUPABASE_URL = 'https://wpmczqvwuwdtpzzqflss.supabase.co';
  var SUPABASE_KEY = 'sb_publishable_Sms84M_t60lazdhQkyA7NA_GSicIDAo';

  var PRESENCE_MS = 25000;      // heartbeat: "onlayn" = son 70 saniyə
  var POLL_MS = 12000;          // realtime işləməsə də siyahı təzə qalsın
  // Dəvətlər və dostluq sorğuları "anlıq" olmalıdır: realtime kanalı düşsə
  // belə, 3 saniyəlik yüngül sorğu onları qaçılmaz şəkildə çatdırır.
  var FAST_MS = 3000;

  var listeners = {
    auth: [], profile: [], friends: [], requests: [], invites: [],
    rooms: [], room: [], status: [], toast: []
  };

  var S = {
    client: null,
    ready: false,
    session: null,
    user: null,
    profile: null,
    error: null,
    friendsTimer: null,
    pollTimer: null,
    fastTimer: null,
    channels: [],
    roomId: null
  };

  // ------------------------------------------------------------- helpers
  function emit(type, payload) {
    var arr = listeners[type] || [];
    for (var i = 0; i < arr.length; i++) {
      try { arr[i](payload); } catch (e) { /* bir nasaz dinləyici qalanları dayandırmasın */ }
    }
  }

  function slug(s) {
    return String(s == null ? '' : s).trim();
  }

  // Supabase xətalarını insan dilinə çevir
  var ERRORS = {
    invalid_credentials: 'E-poçt və ya şifrə yanlışdır.',
    email_not_confirmed: 'E-poçtun hələ təsdiqlənməyib. Gələn qutusundakı linkə klik et.',
    email_exists: 'Bu e-poçt ilə artıq hesab var. Daxil ol.',
    user_already_exists: 'Bu e-poçt ilə artıq hesab var. Daxil ol.',
    weak_password: 'Şifrə çox zəifdir. Ən azı 6 simvol, daha yaxşısı 8+ istifadə et.',
    over_email_send_rate_limit: 'Çox sayda cəhd. Bir neçə dəqiqə sonra yenidən yoxla.',
    signup_disabled: 'Qeydiyyat hazırda bağlıdır.',
    validation_failed: 'Məlumatlar düzgün deyil. E-poçt və şifrəni yoxla.',
    same_password: 'Yeni şifrə köhnəsi ilə eynidir.',
    not_found: 'Otaq tapılmadı. Kodu yoxla.',
    code_taken: 'Bu kod artıq istifadə olunur. Bir az sonra təkrar cəhd et.',
    full: 'Otaq doludur.',
    bad_code: 'Otaq kodu 6 simvol olmalıdır.',
    already_friends: 'Bu istifadəçi artıq dostundur.',
    self: 'Özünə sorğu göndərə bilməzsən.',
    not_friends: 'Yalnız dostlarını dəvət edə bilərsən.',
    no_room: 'Əvvəlcə otaq yarat.',
    already_in: 'Bu oyunçu artıq otaqdadır.',
    room_closed: 'Otaq bağlanıb.',
    auth: 'Əvvəlcə hesabına daxil ol.',
    forbidden: 'Bu əməliyyat üçün icazən yoxdur.',
    network: 'Şəbəkə xətası. İnternet bağlantını yoxla.',
    supabase_missing: 'Bulud kitabxanası yüklənmədi. Səhifəni yenilə.'
  };

  function errorText(err) {
    if (!err) return 'Naməlum xəta.';
    var code = err.code || err.error_code || '';
    if (ERRORS[code]) return ERRORS[code];
    var msg = err.message || err.msg || '';
    if (/Failed to fetch|NetworkError|load failed/i.test(msg)) return ERRORS.network;
    if (/Invalid login credentials/i.test(msg)) return ERRORS.invalid_credentials;
    if (/Email not confirmed/i.test(msg)) return ERRORS.email_not_confirmed;
    if (/User already registered/i.test(msg)) return ERRORS.email_exists;
    if (/Password should be/i.test(msg)) return ERRORS.weak_password;
    if (/For security purposes|rate limit/i.test(msg)) return ERRORS.over_email_send_rate_limit;
    if (/duplicate key/i.test(msg) && /username/i.test(msg)) return 'Bu istifadəçi adı artıq götürülüb.';
    return msg || 'Xəta baş verdi.';
  }

  // RPC nəticələri { ok, error } qaytarır
  function checkRpc(data) {
    if (data && typeof data === 'object' && data.ok === false) {
      var e = new Error(ERRORS[data.error] || ('Xəta: ' + data.error));
      e.code = data.error;
      throw e;
    }
    return data;
  }

  // ------------------------------------------------------------- state paint
  function paintAuth() {
    emit('auth', { user: S.user, profile: S.profile });
    if (S.profile) emit('profile', S.profile);
  }

  // ------------------------------------------------------------- auth
  var Auth = {
    get user() { return S.user; },
    get profile() { return S.profile; },
    get session() { return S.session; },

    async signUp(email, password, username, avatar, color) {
      if (!S.client) throw new Error(ERRORS.supabase_missing);
      var res = await S.client.auth.signUp({
        email: slug(email),
        password: String(password || ''),
        options: { data: { username: slug(username), avatar: avatar || 'miner', color: color || '#f2c14e' } }
      });
      if (res.error) throw new Error(errorText(res.error));
      var user = res.data && res.data.user;
      if (!res.data || !res.data.session) {
        return { needsConfirm: true, user: user };
      }
      await Auth.refresh();
      return { needsConfirm: false, user: S.user };
    },

    async signIn(email, password) {
      if (!S.client) throw new Error(ERRORS.supabase_missing);
      var res = await S.client.auth.signInWithPassword({
        email: slug(email),
        password: String(password || '')
      });
      if (res.error) throw new Error(errorText(res.error));
      await Auth.refresh();
      return S.user;
    },

    async signOut() {
      try { await S.client.auth.signOut(); } catch (e) { }
      S.session = null; S.user = null; S.profile = null;
      S.roomId = null;
      stopTimers();
      paintAuth();
    },

    async refresh() {
      var res = await S.client.auth.getUser();
      if (res.error || !res.data || !res.data.user) {
        S.user = null; S.profile = null; S.session = null;
        paintAuth();
        return null;
      }
      S.user = res.data.user;
      var sres = await S.client.auth.getSession();
      S.session = sres.data ? sres.data.session : null;
      await loadProfile();
      paintAuth();
      startTimers();
      return S.user;
    },

    async resetPassword(email) {
      var res = await S.client.auth.resetPasswordForEmail(slug(email), {
        redirectTo: global.location.origin + global.location.pathname
      });
      if (res.error) throw new Error(errorText(res.error));
      return true;
    }
  };

  async function loadProfile() {
    if (!S.user) { S.profile = null; return null; }
    var res = await S.client.from('profiles').select('*').eq('id', S.user.id).maybeSingle();
    if (res.error) { S.profile = null; return null; }
    if (!res.data) {
      // trigger işləməyibsə: profili özümüz yaradırıq
      var meta = S.user.user_metadata || {};
      var fallback = 'oyuncu' + String(S.user.id).replace(/-/g, '').slice(0, 6);
      var ins = await S.client.from('profiles').insert({
        id: S.user.id,
        username: slug(meta.username) || fallback,
        username_lower: (slug(meta.username) || fallback).toLowerCase(),
        avatar: meta.avatar || 'miner',
        color: meta.color || '#f2c14e'
      }).select('*').maybeSingle();
      S.profile = ins.data || null;
    } else {
      S.profile = res.data;
    }
    return S.profile;
  }

  async function updateProfile(patch) {
    if (!S.user) throw new Error(ERRORS.auth);
    var clean = {};
    if (patch.username != null) {
      var name = slug(patch.username);
      if (!/^[a-zA-Z0-9_]{3,16}$/.test(name)) {
        throw new Error('İstifadəçi adı 3–16 simvol olmalı, yalnız hərf, rəqəm və _ ola bilər.');
      }
      clean.username = name;
      clean.username_lower = name.toLowerCase();
    }
    if (patch.avatar != null) clean.avatar = patch.avatar;
    if (patch.color != null) clean.color = patch.color;
    var res = await S.client.from('profiles').update(clean).eq('id', S.user.id).select('*').maybeSingle();
    if (res.error) {
      if (/duplicate|unique/i.test(res.error.message || '')) throw new Error('Bu istifadəçi adı artıq götürülüb.');
      throw new Error(errorText(res.error));
    }
    S.profile = res.data || S.profile;
    emit('profile', S.profile);
    return S.profile;
  }

  // ------------------------------------------------------------- presence
  async function heartbeat() {
    if (!S.user) return;
    try { await S.client.rpc('touch_presence'); } catch (e) { }
  }

  function startTimers() {
    stopTimers();
    if (!S.user) return;
    heartbeat();
    S.friendsTimer = setInterval(function () {
      heartbeat();
      Friends.refresh();
    }, PRESENCE_MS);
    S.pollTimer = setInterval(function () {
      Friends.refresh();
      Rooms.refreshOpen();
    }, POLL_MS);
    // sürətli zolaq: yalnız dəvət + sorğu (yüngül RPC-lər)
    S.fastTimer = setInterval(function () {
      if (!S.user) return;
      if (document.hidden) return;         // gizli tabda şəbəkəni yorma
      Rooms.refreshInvites();
      Friends.refreshRequests();
    }, FAST_MS);
  }

  function stopTimers() {
    if (S.friendsTimer) { clearInterval(S.friendsTimer); S.friendsTimer = null; }
    if (S.pollTimer) { clearInterval(S.pollTimer); S.pollTimer = null; }
    if (S.fastTimer) { clearInterval(S.fastTimer); S.fastTimer = null; }
  }

  // ------------------------------------------------------------- friends
  var Friends = {
    list: [],
    requests: [],

    async refresh() {
      if (!S.user) { this.list = []; this.requests = []; emit('friends', this.list); emit('requests', this.requests); return; }
      await Promise.all([this.refreshList(), this.refreshRequests()]);
    },

    async refreshList() {
      var res = await S.client.rpc('list_friends');
      if (res.error) return this.list;
      this.list = res.data || [];
      emit('friends', this.list);
      return this.list;
    },

    async refreshRequests() {
      var res = await S.client.rpc('list_friend_requests');
      if (res.error) return this.requests;
      this.requests = res.data || [];
      emit('requests', this.requests);
      return this.requests;
    },

    async search(query) {
      if (!S.user) return [];
      var res = await S.client.rpc('search_profiles', { p_query: slug(query), p_limit: 12 });
      if (res.error) throw new Error(errorText(res.error));
      return res.data || [];
    },

    async send(targetId) {
      var res = await S.client.rpc('send_friend_request', { p_target: targetId });
      if (res.error) throw new Error(errorText(res.error));
      checkRpc(res.data);
      await this.refresh();
      return res.data;
    },

    async respond(requestId, accept) {
      var res = await S.client.rpc('respond_friend_request', { p_request: requestId, p_accept: !!accept });
      if (res.error) throw new Error(errorText(res.error));
      checkRpc(res.data);
      await this.refresh();
      return res.data;
    },

    async remove(friendId) {
      var res = await S.client.rpc('remove_friend', { p_other: friendId });
      if (res.error) throw new Error(errorText(res.error));
      checkRpc(res.data);
      await this.refresh();
      return true;
    },

    online: function () {
      return this.list.filter(function (f) { return f.online; });
    }
  };

  // ------------------------------------------------------------- rooms
  var Rooms = {
    current: null,       // { room_id, code, mode, max_players, is_host }
    members: [],
    open: [],
    invites: [],

    async create(code, mode, max) {
      var res = await S.client.rpc('create_game_room', {
        p_code: code, p_mode: mode || 'zombie', p_max: max || 4
      });
      if (res.error) throw new Error(errorText(res.error));
      var data = checkRpc(res.data);
      this.current = {
        room_id: data.room_id, code: data.code, mode: data.mode,
        max_players: data.max_players, is_host: true
      };
      S.roomId = data.room_id;
      emit('room', this.current);
      this.loadMembers();
      return this.current;
    },

    async join(code) {
      var res = await S.client.rpc('join_game_room', { p_code: code });
      if (res.error) throw new Error(errorText(res.error));
      var data = checkRpc(res.data);
      this.current = {
        room_id: data.room_id, code: data.code, mode: data.mode,
        max_players: data.max_players, is_host: !!data.is_host
      };
      S.roomId = data.room_id;
      emit('room', this.current);
      this.loadMembers();
      return this.current;
    },

    async leave() {
      var cur = this.current;
      this.current = null;
      this.members = [];
      S.roomId = null;
      emit('room', null);
      emit('members', []);
      if (!cur) return;
      try { await S.client.rpc('leave_game_room', { p_room: cur.room_id }); } catch (e) { }
    },

    async refreshOpen() {
      if (!S.user) { this.open = []; emit('rooms', this.open); return; }
      var res = await S.client.rpc('list_open_rooms');
      if (res.error) return this.open;
      this.open = res.data || [];
      emit('rooms', this.open);
      return this.open;
    },

    async loadMembers() {
      if (!this.current) return [];
      var res = await S.client.rpc('list_room_members', { p_room: this.current.room_id });
      if (res.error) return this.members;
      this.members = res.data || [];
      emit('members', this.members);
      return this.members;
    },

    async invite(friendId) {
      if (!this.current) throw new Error(ERRORS.no_room);
      // heç bir gözləmə olmadan siyahını təzələ
      setTimeout(function () { Rooms.refreshInvites(); }, 0);
      var res = await S.client.rpc('invite_friend_to_room', {
        p_room: this.current.room_id, p_invitee: friendId
      });
      if (res.error) throw new Error(errorText(res.error));
      checkRpc(res.data);
      return true;
    },

    async refreshInvites() {
      if (!S.user) { this.invites = []; emit('invites', this.invites); return; }
      var res = await S.client.rpc('list_room_invites');
      if (res.error) return this.invites;
      var next = res.data || [];
      // yalnız həqiqətən dəyişəndə yayımla — 3 saniyəlik sorğu DOM-u titrətməsin
      var key = function (a) {
        return a.map(function (x) { return x.invite_id + '|' + x.code; }).join(',');
      };
      if (key(next) === key(this.invites)) return this.invites;
      this.invites = next;
      emit('invites', this.invites);
      return this.invites;
    },

    async respondInvite(inviteId, accept) {
      var res = await S.client.rpc('respond_room_invite', {
        p_invite: inviteId, p_accept: !!accept
      });
      if (res.error) throw new Error(errorText(res.error));
      var data = checkRpc(res.data);
      await this.refreshInvites();
      return data;
    }
  };

  // ------------------------------------------------------------- realtime
  function dropChannels() {
    for (var i = 0; i < S.channels.length; i++) {
      try { S.client.removeChannel(S.channels[i]); } catch (e) { }
    }
    S.channels = [];
  }

  function subscribe() {
    if (!S.client || !S.user) return;
    dropChannels();
    var uid = S.user.id;

    function ch(name, table, filter, handler) {
      var opt = { event: '*', schema: 'public', table: table };
      if (filter) opt.filter = filter;
      var c = S.client.channel(name)
        .on('postgres_changes', opt, handler)
        .subscribe(function (status) {
          if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
            // realtime əlçatmazsa polling artıq işləyir — heç nə pozulmur
            emit('status', { realtime: status });
          }
        });
      S.channels.push(c);
    }

    ch('sz_freq_' + uid, 'friend_requests', 'receiver_id=eq.' + uid, function () {
      Friends.refresh();
      emit('toast', { kind: 'info', text: 'Yeni dostluq sorğusu!' });
    });
    ch('sz_freq2_' + uid, 'friend_requests', 'sender_id=eq.' + uid, function () {
      Friends.refresh();
    });
    ch('sz_friends_' + uid, 'friends', 'user_id=eq.' + uid, function () { Friends.refresh(); });
    ch('sz_friends2_' + uid, 'friends', 'friend_id=eq.' + uid, function () { Friends.refresh(); });
    ch('sz_invites_' + uid, 'room_invites', 'invitee_id=eq.' + uid, function () {
      Rooms.refreshInvites();
    });
    ch('sz_rooms', 'game_rooms', null, function () { Rooms.refreshOpen(); });
    ch('sz_profiles', 'profiles', null, function () { Friends.refreshList(); });
    ch('sz_roomplayers', 'room_players', null, function () {
      if (Rooms.current) Rooms.loadMembers();
    });
  }

  // ------------------------------------------------------------- init
  var SZCloud = {
    config: { url: SUPABASE_URL, key: SUPABASE_KEY },
    auth: Auth,
    friends: Friends,
    rooms: Rooms,
    errorText: errorText,
    errors: ERRORS,

    get ready() { return S.ready; },
    get user() { return S.user; },
    get profile() { return S.profile; },
    get lastError() { return S.error; },
    get client() { return S.client; },

    on: function (type, fn) {
      if (listeners[type] && typeof fn === 'function') listeners[type].push(fn);
      return this;
    },
    emit: emit,

    init: async function () {
      if (S.ready) return S.user;
      if (!global.supabase || typeof global.supabase.createClient !== 'function') {
        S.error = ERRORS.supabase_missing;
        emit('status', { ready: false, error: S.error });
        return null;
      }
      S.client = global.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
      });

      S.client.auth.onAuthStateChange(function (event) {
        if (event === 'SIGNED_OUT') {
          S.user = null; S.profile = null; stopTimers(); dropChannels();
          paintAuth();
        }
      });

      try {
        await Auth.refresh();
      } catch (e) {
        S.error = errorText(e);
      }

      if (S.user) {
        subscribe();
        Friends.refresh();
        Rooms.refreshOpen();
        Rooms.refreshInvites();
        // köhnə otaqları yığışdır (səssizcə)
        try { S.client.rpc('cleanup_stale_rooms'); } catch (e) { }
      }

      S.ready = true;
      emit('status', { ready: true, user: S.user });
      return S.user;
    },

    refresh: function () {
      return Auth.refresh().then(function () {
        if (S.user) { subscribe(); Friends.refresh(); Rooms.refreshOpen(); Rooms.refreshInvites(); }
      });
    },

    heartbeat: heartbeat,

    subscribe: subscribe,

    stop: function () {
      stopTimers();
      dropChannels();
    }
  };

  global.SZCloud = SZCloud;
})(window);
