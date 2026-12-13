/* ============================================================
   SON ZONA — izometrik sağ qalma oyunu (canvas, 2D)
   ------------------------------------------------------------
   Statik oyun məntiqi + Supabase Realtime ko-op (net.js).
   Bütün vizuallar /assets qovluğundaki atlaslardan gəlir.

   Prinsiplər
   - Toxumlu xəritə: otaqdaki hər oyunçu eyni dünyanı görür.
   - Otağın host-u canlıları simulyasiya edir və snapshot yayımlayır.
   - Hər canlı özünəməxsus ov üsulu ilə hərəkət edir.
   ============================================================ */
(function () {
  'use strict';

  // İki dil dəstəyi: bütün dinamik mətn bu köməkçidən keçir. Sözlük
  // yüklənməyibsə və ya açar yoxdursa, mətn olduğu kimi qalır.
  function T(s) {
    try {
      if (window.SZI18N && typeof window.SZI18N.t === 'function') return window.SZI18N.t(s);
    } catch (e) { }
    return s;
  }

  // ---------------------------------------------------------- geometry
  var SRC = 128;
  var UI_SRC = 64;
  var HW = 64;            // iso half-tile width
  var HH = 32;            // iso half-tile height
  var WALL_H = 74;        // wall extrusion height
  // Base pace for one tile. The player can fine-tune this in AYARLAR → Oyun
  // (qaçış sürəti slayderi), so the constant is only the 100% reference.
  var MOVE_MS = 250;
  var PLAYER_SCALE = 0.80;
  // Hero atlas geometry: 10 poses × 4 skins, 128 px cells.
  var HERO_CELL = 128;
  var HERO_POSE = { idle: 0, walkA: 1, walkB: 2, walkC: 3, walkD: 4, backA: 5, backB: 6, fire: 7, hit: 8 };
  var HERO_WALK = [1, 2, 3, 4];
  var MELEE_ARC = -0.42;  // dot(direction to beast, facing) below this = behind us

  var DIRV = {
    up: { x: 0, y: -1 }, down: { x: 0, y: 1 },
    left: { x: -1, y: 0 }, right: { x: 1, y: 0 }
  };
  var DIR_IDX = { down: 0, up: 1, right: 2, left: 3 };
  var DIR_ANG = { right: 0.4636, down: 2.6779, left: -2.6779, up: -0.4636 };
  var OPP = { up: 'down', down: 'up', left: 'right', right: 'left' };
  var DIRS = ['up', 'down', 'left', 'right'];

  // ---------------------------------------------------------- atlas cells
  var P = {
    barrel: [0, 0], crate: [1, 0], barrelBroken: [2, 0], crateBroken: [3, 0],
    statue: [4, 0], gargoyle: [5, 0], pillar: [6, 0], rubble: [7, 0],
    bones: [0, 1], moss: [1, 1], puddle: [2, 1], cobweb: [3, 1],
    grate: [4, 1], spikeFloor: [5, 1], brazier: [6, 1], brazierOff: [7, 1],
    skulls: [0, 2], skullsBig: [1, 2], torch: [2, 2], torchOut: [3, 2],
    chainWall: [4, 2], chainH: [5, 2], barricade: [6, 2], gateBars: [7, 2],
    rubbleSmall: [0, 3], chestFull: [1, 3]
  };
  var I = {
    key: [0, 0], keyGlow: [1, 0], keySilver: [2, 0], chest: [3, 0],
    chestLocked: [4, 0], chestOpen: [5, 0], battery: [6, 0], batteryPack: [7, 0],
    potionRed: [0, 1], potionGold: [1, 1], compass: [2, 1], coinBag: [3, 1],
    gem: [4, 1], skullItem: [5, 1], lantern: [6, 1], torchItem: [7, 1],
    amulet: [0, 2], scroll: [1, 2]
  };
  // Trap sprite cells. NOTE: this table used to be named `T`, which collided
  // with the translation helper `T(s)` defined at the top of this file. A var
  // declaration overwrote the function, so every T(...) call threw
  // "T is not a function" inside the render/update loop — which killed the
  // requestAnimationFrame chain and froze the whole game. Kept under a
  // distinct name now.
  var TRAPS = { plate: 0, plateDown: 1, spikes: 2, spikesMid: 3, pit: 4, pitDark: 5, gas: 6, gasVent: 7 };
  var U = {
    heartFull: [0, 0], heartHalf: [1, 0], heartEmpty: [2, 0], heartDead: [3, 0],
    battFull: [4, 0], battMid: [5, 0], battLow: [6, 0], battDead: [7, 0],
    keyIcon: [0, 1], slot: [1, 1], torch: [2, 1], compass: [3, 1],
    lock: [4, 1], warn: [5, 1], play: [6, 1], pause: [7, 1],
    coin: [0, 2], skull: [1, 2], door: [2, 2], gear: [3, 2],
    arrowUp: [4, 2], arrowLeft: [5, 2], arrowDown: [6, 2], arrowRight: [7, 2]
  };
  // nature.png cells (see assets/nature.json)
  var N = {
    treeDead: [0, 0], treeGreen: [1, 0], treeAutumn: [2, 0], treeDead2: [3, 0],
    treeDeadVine: [4, 0], treeOrange: [5, 0], stump: [6, 0], logMush: [7, 0],
    log: [0, 1], fern: [1, 1], bush: [2, 1], bushFlower: [3, 1], tallGrass: [4, 1],
    rockMoss: [5, 1], rockMoss2: [6, 1], rockCluster: [7, 1], rockCluster2: [0, 2],
    rocksFlat: [1, 2], pathStones: [2, 2],
    flowersRed: [0, 3], flowersPurple: [1, 3], flowersYellow: [2, 3],
    mushBlue: [3, 3], mushPurple: [4, 3], mushGlow: [5, 3],
    wallLow: [6, 3], wallHigh: [7, 3], pillarStone: [0, 4], ruinBase: [1, 4],
    rootBase: [2, 4], rootBase2: [3, 4],
    blockGrass: [4, 4], stoneBlock: [4, 5],
    waterTile: [6, 5], waterTile2: [7, 5], waterTile3: [0, 6], waterTile4: [1, 6],
    poolStone: [2, 6], stairs: [3, 6], stairs2: [4, 6], stairsCorner: [5, 6],
    crysCyan: [6, 6], crysPink: [7, 6], crysMix: [0, 7], crysPurple: [1, 7], crysRock: [2, 7],
    lampPost: [3, 7], lampPost2: [4, 7], jar: [5, 7], glowMushroom: [6, 7], globe: [7, 7],
    torch: [0, 8], torch2: [1, 8], sign: [4, 8], sign2: [5, 8],
    totem: [6, 8], totem2: [7, 8], totemGlow: [0, 9], runeStone: [1, 9],
    carvedPillar: [2, 9], obelisk: [3, 9], shrine: [4, 9], pillarTop: [5, 9], pillarTop2: [6, 9],
    pillarCol: [7, 9], pillarCol2: [0, 10], rubble: [1, 10], gravestone: [2, 10], gravestone2: [3, 10],
    mushPurpleSmall: [4, 10], mushRed: [5, 10], vine: [6, 10], fern2: [7, 10],
    glowMoss: [0, 11], glowMoss2: [1, 11], flowerPlant: [2, 11], glowRoots: [3, 11],
    temple: [4, 11], arch: [5, 11], arch2: [6, 11], ruinGrove: [7, 11], ruinGrove2: [0, 12]
  };
  // ground.png cells (see assets/ground.json) — full iso diamonds for the wilds
  var G = {
    grass: [0, 0], moss: [1, 0], leaf: [2, 0], leafMoss: [3, 0], dirt: [4, 0],
    flRed: [5, 0], flPurple: [0, 1], flYellow: [1, 1], stones: [2, 1],
    water: [3, 1], water2: [4, 1], fern: [5, 1],
    glowMoss: [0, 2], glowMoss2: [1, 2], stone1: [2, 2], stone2: [3, 2],
    dirtTop: [4, 2], grassTop: [5, 2]
  };

  // weapons.png cells (see assets/weapons.json)
  var W = {
    pickaxe: [0, 0], crowbar: [1, 0], mace: [2, 0], machete: [3, 0],
    crossbow: [4, 0], revolver: [5, 0], shotgun: [6, 0], flareLauncher: [7, 0],
    flintlock: [8, 0], bolt: [0, 1], shells: [1, 1], flares: [2, 1],
    molotov: [3, 1], fireFan: [4, 1], burst: [5, 1], tracer: [6, 1],
    smokePuff: [7, 1], splatter: [8, 1],
    // Muzzle flashes: the sheet's 2nd row columns 0-4 are vertical flame
    // columns that read as pale streaks on screen, so every gun flash now uses
    // the radial burst at (5,1) — direction-free, exactly how the asset pack
    // draws the shot — while the crossbow keeps its own bolt release.
    flashSmall: [5, 1], flashMed: [5, 1], flashBig: [5, 1],
    flashPistol: [5, 1], flashShort: [5, 1], gunFlash: [5, 1],
    boltRelease: [6, 2], flareBlast: [5, 1], shotgunBlast: [5, 1],
    explosionSm: [0, 3], explosionMd: [1, 3], explosionSmoke: [2, 3]
  };

  // ---------------------------------------------------------- weapons
  // ammo kinds: none | bolt | bullet | shell | flare | molotov
  var WEAPONS = {
    pickaxe: { name: 'Paslı qazma', kind: 'melee', dmg: 3, cd: 290, reach: 1.6, spr: 'pickaxe', ammo: null },
    crowbar: { name: 'Ağır loma', kind: 'melee', dmg: 3, cd: 330, reach: 1.7, spr: 'crowbar', ammo: null },
    mace: { name: 'Tikanlı gürz', kind: 'melee', dmg: 4, cd: 420, reach: 1.6, spr: 'mace', ammo: null },
    machete: { name: 'Kəşfiyyatçı palası', kind: 'melee', dmg: 4, cd: 250, reach: 1.8, spr: 'machete', ammo: null },
    crossbow: { name: 'Köhnə arbalet', kind: 'ranged', ammo: 'bolt', dmg: 4, cd: 420, speed: 620, spr: 'crossbow', proj: 'bolt', flash: 'boltRelease' },
    revolver: { name: 'Vintaj revolver', kind: 'ranged', ammo: 'bullet', dmg: 5, cd: 330, speed: 1250, spr: 'revolver', proj: 'tracer', flash: 'flashPistol' },
    shotgun: { name: 'İki lüləli tüfəng', kind: 'ranged', ammo: 'shell', dmg: 3, pellets: 6, spread: 0.22, cd: 660, speed: 1040, spr: 'shotgun', proj: 'tracer', flash: 'shotgunBlast' },
    flareLauncher: { name: 'Fişəng atan', kind: 'ranged', ammo: 'flare', dmg: 3, cd: 800, speed: 420, spr: 'flareLauncher', proj: 'flareShot', flash: 'flareBlast', splash: 1.7 },
    flintlock: { name: 'Əl tüfəngi', kind: 'ranged', ammo: 'bullet', dmg: 7, cd: 640, speed: 1100, spr: 'flintlock', proj: 'tracer', flash: 'flashBig' }
  };
  var AMMO_MAX = { bolt: 24, bullet: 36, shell: 18, flare: 6, molotov: 4 };
  var AMMO_NAME = { bolt: 'Ox', bullet: 'Güllə', shell: 'Patron', flare: 'Fişəng', molotov: 'Molotov' };
  var AMMO_ICON = { bolt: 'bolt', bullet: 'shells', shell: 'shells', flare: 'flares', molotov: 'molotov' };
  var STARTER = 'pickaxe';

  // ---------------------------------------------------------- dom
  var canvas = document.getElementById('game-canvas');
  var ctx = canvas.getContext('2d');
  var lightCanvas = document.createElement('canvas');
  var lctx = lightCanvas.getContext('2d');
  var miniCanvas = document.getElementById('minimap');
  var miniCtx = miniCanvas ? miniCanvas.getContext('2d') : null;

  var elHud = document.getElementById('hud');
  var elLevel = document.getElementById('hud-level');
  var elTime = document.getElementById('hud-time');
  var elHearts = document.getElementById('hud-hearts');
  var elBatt = document.getElementById('hud-batt');
  var elKeySlot = document.getElementById('hud-key');
  var elCoins = document.getElementById('hud-coins');
  var elPrompt = document.getElementById('prompt');
  var elCompass = document.getElementById('compass');
  var elCompassArrow = document.getElementById('compass-arrow');
  var elLoading = document.getElementById('loading');
  var elTouch = document.getElementById('touch');
  var elWeaponBar = document.getElementById('weapon-bar');
  var elAmmo = document.getElementById('ammo-readout');
  var elParty = document.getElementById('party');
  var elPartyList = document.getElementById('party-list');
  var elFeed = document.getElementById('feed');
  var elNetBadge = document.getElementById('net-badge');

  var screens = {
    start: document.getElementById('screen-start'),
    pause: document.getElementById('screen-pause'),
    clear: document.getElementById('screen-clear'),
    over: document.getElementById('screen-over'),
    shop: document.getElementById('screen-shop')
  };

  // ---------------------------------------------------------- profile / shop
  // Gold and unlocks survive a refresh; everything else is per-run.
  var SAVE_KEY = 'sonzona.save.v1';
  var SAVE = { gold: 0, owned: {}, skin: 'miner', weapon: 'pickaxe', perk: 'none', runs: 0, wins: 0, best: 0, bestWave: 0 };
  var SKINS = {
    miner: { name: 'Madənçi', row: 0, price: 0, desc: 'Fənərli kaska, köhnə karabin' },
    hazmat: { name: 'Kimyagər', row: 1, price: 450, desc: 'Qaz maskası, zəhərə davamlı' },
    hunter: { name: 'Ovçu', row: 2, price: 900, desc: 'Tünd geyim, səssiz addım' },
    military: { name: 'Hərbçi', row: 3, price: 1600, desc: 'Zirehli dəbilqə, tam kamuflaj' }
  };
  var PERKS = {
    none: { name: 'Yoxdur', price: 0, desc: 'Əlavə üstünlük yox' },
    tough: { name: 'Davamlı', price: 600, desc: '+25 maksimum can' },
    swift: { name: 'Çevik', price: 700, desc: '+12% hərəkət sürəti' },
    looter: { name: 'Quldur', price: 800, desc: 'Sandıqlar 30% çox qızıl verir' },
    medic: { name: 'Sanitar', price: 900, desc: 'Dərman 60% çox sağaldır' }
  };
  var SHOP_WEAPONS = {
    crowbar: { price: 300 }, machete: { price: 400 }, crossbow: { price: 550 },
    revolver: { price: 700 }, shotgun: { price: 950 }, flintlock: { price: 1200 },
    flareLauncher: { price: 1400 }
  };

  function loadSave() {
    try {
      var raw = window.localStorage.getItem(SAVE_KEY);
      if (!raw) return;
      var o = JSON.parse(raw);
      if (!o || typeof o !== 'object') return;
      if (typeof o.gold === 'number') SAVE.gold = Math.max(0, Math.floor(o.gold));
      if (o.owned && typeof o.owned === 'object') SAVE.owned = o.owned;
      if (o.skin && SKINS[o.skin]) SAVE.skin = o.skin;
      if (o.weapon && WEAPONS[o.weapon]) SAVE.weapon = o.weapon;
      if (o.perk && PERKS[o.perk]) SAVE.perk = o.perk;
      if (typeof o.runs === 'number') SAVE.runs = o.runs;
      if (typeof o.wins === 'number') SAVE.wins = o.wins;
      if (typeof o.best === 'number') SAVE.best = o.best;
      if (typeof o.bestWave === 'number') SAVE.bestWave = o.bestWave;
    } catch (e) { /* a corrupt save must never block the game */ }
  }
  function saveSave() {
    try { window.localStorage.setItem(SAVE_KEY, JSON.stringify(SAVE)); } catch (e) { }
  }
  function owns(id) { return SAVE.owned[id] === true; }
  function giveOwned(id) { SAVE.owned[id] = true; saveSave(); }

  function addGold(n) {
    n = Math.round(n);
    if (!n) return 0;
    SAVE.gold = Math.max(0, SAVE.gold + n);
    saveSave();
    paintWallet();
    return n;
  }
  function paintWallet() {
    var g = document.getElementById('wallet-gold');
    if (g) g.textContent = String(SAVE.gold);
    var sg = document.getElementById('shop-gold');
    if (sg) sg.textContent = String(SAVE.gold);
    var badge = document.getElementById('shop-badge');
    if (badge) badge.textContent = String(SAVE.gold);
    var hn = document.getElementById('hero-name');
    if (hn && SKINS[SAVE.skin]) hn.textContent = SKINS[SAVE.skin].name.toUpperCase();
  }

  // ---------------------------------------------------------- storm ring
  // The ring is the whole point of a battle royale: it always closes on a
  // smaller circle, and standing in the purple takes your health away until
  // there is nothing left. Ring units are grid cells.
  var ZONE = {
    active: false, cx: 0, cy: 0, r: 0, r0: 0, r1: 0,
    t0: 0, t1: 0, phase: 0, dps: 0, dpsNow: 0, tick: 0, holdMs: 0, lastLabel: ''
  };
  var ZONE_PHASES = [
    { hold: 22000, shrink: 26000, frac: 0.74, dps: 1.4 },
    { hold: 17000, shrink: 22000, frac: 0.56, dps: 2.6 },
    { hold: 14000, shrink: 19000, frac: 0.40, dps: 4.2 },
    { hold: 11000, shrink: 16000, frac: 0.26, dps: 6.5 },
    { hold: 9000, shrink: 14000, frac: 0.14, dps: 9.0 },
    { hold: 8000, shrink: 12000, frac: 0.05, dps: 13.0 }
  ];

  var heartsCtx = elHearts.getContext('2d');
  var battCtx = elBatt.getContext('2d');
  var keyCtx = elKeySlot.getContext('2d');
  var coinsCtx = elCoins.getContext('2d');

  // ---------------------------------------------------------- images
  var IMG = {
    tiles: null, traps: null, props: null, items: null, player: null,
    monsters: null, ui: null, weapons: null, nature: null, ground: null,
    brGround: null, brBuild: null, brWalls: null, brNature: null,
    brLoot: null, brWeapons: null, brUi: null, brHeroes: null, brGuns: null,
    zombies: null, zItems: null, zProps: null
  };
  // Zombie sheet: 4 columns (idle, walk A, walk B, attack) x 4 rows (types).
  var Z_SRC = 256;
  var ZI = {
    syringe: [0, 0], syringeDrip: [1, 0], syringeFull: [2, 0], vialBlue: [3, 0],
    vialVax: [4, 0], vialRed: [5, 0], jarGreen: [6, 0], canister: [7, 0],
    chainsaw: [0, 1], chainsawRed: [1, 1], batNail: [2, 1], batSpike: [3, 1],
    hammer: [4, 1], machete: [5, 1], crowbar: [6, 1], pipe: [7, 1],
    flameRifle: [0, 2], torchCan: [1, 2], molotovLit: [2, 2], molotov: [3, 2],
    revolver: [4, 2], lantern: [5, 2], flashlight: [6, 2], clockwork: [7, 2],
    beartrap: [0, 3], beartrapOpen: [1, 3], caltrops: [2, 3], barbedFence: [3, 3],
    riotShield: [4, 3], gasmask: [5, 3], backpack: [6, 3], canisterBomb: [7, 3],
    medbox: [0, 4], spray: [1, 4], geiger: [2, 4], bloodBag: [3, 4],
    toolkit: [4, 4], syringes: [5, 4], mine: [6, 4], generator: [7, 4]
  };
  // Props sheet: 6 columns x 7 rows of scene dressing.
  var ZP = {
    barrelGreen: [0, 0], barrelRust: [1, 0], barrelLeak: [2, 0], barrelGrey: [3, 0],
    barrelRed: [4, 0], barrelStack: [5, 0],
    puddle: [0, 1], puddlePink: [1, 1], toxicTile: [2, 1], mushPatch: [3, 1],
    slimeTile: [4, 1], slimeTile2: [5, 1],
    barricade: [0, 2], boards: [1, 2], crate: [2, 2], stakes: [3, 2],
    fenceBroken: [4, 2], concrete: [5, 2],
    barbPost: [0, 3], wireRoll: [1, 3], wireCross: [2, 3], wireCross2: [3, 3],
    wireGate: [4, 3], wireGateBroken: [5, 3],
    grave: [0, 4], graveOpen: [1, 4], graveBones: [2, 4], skeleton: [3, 4],
    coffin: [4, 4], coffinOpen: [5, 4],
    signWarn: [0, 5], barrierTape: [1, 5], signTripod: [2, 5], flagBio: [3, 5],
    signX: [4, 5], skullPole: [5, 5],
    mushroom: [0, 6], toxicGrid: [1, 6], rubbleWall: [2, 6], sandbag: [3, 6],
    rubbleMoss: [4, 6], toxicCanisters: [5, 6]
  };
  var TEX = { floor: [], brick: [], cap: [], dot: null, ground: [], wild: [] };

  // ---------------------------------------------------------- rng
  function mulberry32(a) {
    return function () {
      a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function hashSeed(a, b) {
    var h = (a ^ Math.imul(b + 0x9E3779B9, 0x85EBCA6B)) | 0;
    h = Math.imul(h ^ h >>> 13, 0xC2B2AE35);
    return (h ^ h >>> 16) >>> 0;
  }
  var RNG = mulberry32(1);          // active level rng
  function rnd(n) { return Math.floor(RNG() * n); }
  function rf() { return RNG(); }
  function pick(a) { return a[rnd(a.length)]; }
  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = rnd(i + 1), t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  // ---------------------------------------------------------- utils
  // NaN-safe: Math.min/max comparisons alone let a NaN slip through, which used
  // to poison step/camera math and freeze the hero mid-step (he then also stop-
  // ped being drawn because his screen position became NaN). A NaN now falls
  // back to the low bound instead of silently spreading through the frame.
  function clamp(v, a, b) {
    if (v !== v) return a;            // NaN guard
    return v < a ? a : v > b ? b : v;
  }
  function lerp(a, b, t) { return a + (b - a) * t; }
  // Even acceleration and braking on both ends of a step. The old curve shoved
  // the hero forward instantly and let it glide, which read as a stutter and
  // made the camera feel seasick; a smoothstep travels like a body walking.
  function ease(t) {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    return t * t * (3 - 2 * t);
  }
  // One quiet footfall lift per step, zero at both ends.
  function stepBob(p) {
    if (p <= 0 || p >= 1) return 0;
    return Math.sin(p * Math.PI) * 0.55;
  }
  function fmtTime(ms) {
    var s = Math.floor(ms / 1000), m = Math.floor(s / 60);
    s = s % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }
  function isoX(gx, gy) { return (gx - gy) * HW; }
  function isoY(gx, gy) { return (gx + gy) * HH; }
  function gridDist(ax, ay, bx, by) { return Math.abs(ax - bx) + Math.abs(ay - by); }
  function cellFromWorld(wx, wy) {
    var a = wx / HW, b = wy / HH;
    return { x: Math.round((a + b) / 2), y: Math.round((b - a) / 2) };
  }
  function hash2(i, j) {
    var h = (i * 374761393 + j * 668265263) | 0;
    h = (h ^ (h >> 13)) * 1274126177 | 0;
    return ((h ^ (h >> 16)) >>> 0) / 4294967295;
  }

  // ---------------------------------------------------------- state
  var S = {
    mode: 'loading', level: 1, hp: 100, maxHp: 100, battery: 100, hasKey: false,
    coins: 0, kills: 0, time: 0, totalTime: 0, soundOn: true,
    seed: 1, score: 0,
    combo: 0, comboT: 0, dmgBonus: 0, blessings: 0,
    arena: false, zombie: false, armor: 0, zombieKills: 0,
    brWave: 0, brAlive: 0, brWon: false, brStart: 0
  };
  // which mode the retry button should relaunch
  var lastMode = 'zombie';

  var maze = null, nextMaze = null, player = null;
  var monsters = [], pickups = [], chests = [], traps = [], props = [], lurkers = [];
  var wild = [];             // forest that surrounds the ruin
  var shrines = [];          // ziyarətgah: spend gold on a blessing
  var remotes = {};          // id -> remote player sprite state
  var projectiles = [], particles = [], floats = [], motes = [];
  var cam = { x: 0, y: 0 };
  var view = { w: 0, h: 0, dpr: 1, zoom: 1 };
  var lastTs = 0, flicker = 1, invuln = 0, shake = 0, flash = 0;
  var keys = {}, held = null, repeatT = 0, fireHeld = false;
  var dust = [];
  var explored = null;
  var DEBUG_LIGHT = /(?:\?|&)nolight=1/.test(location.search);

  // inventory
  var INV = { weapons: [], idx: 0, ammo: { bolt: 0, bullet: 0, shell: 0, flare: 0, molotov: 0 } };
  var shootCd = 0;
  var reloadT = 0;
  var lastWaveShown = -1;

  // ---------------------------------------------------------- maze
  function genMaze(cols, rows) {
    if (cols % 2 === 0) cols++;
    if (rows % 2 === 0) rows++;
    var g = new Uint8Array(cols * rows).fill(1);
    var idx = function (x, y) { return y * cols + x; };
    var stack = [[1, 1]];
    g[idx(1, 1)] = 0;
    var guard = 0;
    while (stack.length && guard++ < 400000) {
      var cur = stack[stack.length - 1];
      var cx = cur[0], cy = cur[1];
      var dirs = shuffle([[0, -2], [2, 0], [0, 2], [-2, 0]]);
      var moved = false;
      for (var d = 0; d < 4; d++) {
        var nx = cx + dirs[d][0], ny = cy + dirs[d][1];
        if (nx > 0 && ny > 0 && nx < cols - 1 && ny < rows - 1 && g[idx(nx, ny)] === 1) {
          g[idx(cx + dirs[d][0] / 2, cy + dirs[d][1] / 2)] = 0;
          g[idx(nx, ny)] = 0;
          stack.push([nx, ny]);
          moved = true;
          break;
        }
      }
      if (!moved) stack.pop();
    }
    return { cols: cols, rows: rows, grid: g, idx: idx };
  }

  function walkable(m, x, y) {
    if (!m || x < 0 || y < 0 || x >= m.cols || y >= m.rows) return false;
    return m.grid[m.idx(x, y)] === 0;
  }

  function bfs(m, sx, sy) {
    var dist = new Int32Array(m.cols * m.rows).fill(-1);
    var start = m.idx(sx, sy);
    var q = [start];
    dist[start] = 0;
    var head = 0;
    while (head < q.length) {
      var cur = q[head++];
      var cx = cur % m.cols, cy = (cur / m.cols) | 0;
      for (var i = 0; i < 4; i++) {
        var nx = cx + (i === 0 ? 1 : i === 1 ? -1 : 0);
        var ny = cy + (i === 2 ? 1 : i === 3 ? -1 : 0);
        if (!walkable(m, nx, ny)) continue;
        var ni = m.idx(nx, ny);
        if (dist[ni] !== -1) continue;
        dist[ni] = dist[cur] + 1;
        q.push(ni);
      }
    }
    return dist;
  }

  // A cell is a pinch point when walling it off would split its own neighbours
  // from each other. Traps are never allowed there: the player must always be
  // able to walk around a trap instead of being forced onto it.
  function cellIsChokepoint(cx, cy) {
    var m = maze;
    if (!m) return false;
    var nb = [];
    for (var i = 0; i < 4; i++) {
      var nx = cx + (i === 0 ? 1 : i === 1 ? -1 : 0);
      var ny = cy + (i === 2 ? 1 : i === 3 ? -1 : 0);
      if (walkable(m, nx, ny)) nb.push([nx, ny]);
    }
    if (nb.length <= 1) return true;                  // dead end
    var key = m.idx(cx, cy);
    var orig = m.grid[key];
    m.grid[key] = 1;                                  // pretend it is stone
    var seen = bfs(m, nb[0][0], nb[0][1]);
    m.grid[key] = orig;
    for (var j = 1; j < nb.length; j++) {
      if (seen[m.idx(nb[j][0], nb[j][1])] < 0) return true;
    }
    return false;
  }

  function carveRooms(m, n) {
    for (var k = 0; k < n; k++) {
      var rw = 3 + rnd(2) * 2, rh = 3 + rnd(2) * 2;
      var x = 2 + rnd(Math.max(1, m.cols - rw - 4));
      var y = 2 + rnd(Math.max(1, m.rows - rh - 4));
      for (var j = y; j < Math.min(y + rh, m.rows - 1); j++) {
        for (var i = x; i < Math.min(x + rw, m.cols - 1); i++) m.grid[m.idx(i, j)] = 0;
      }
    }
    var seen = bfs(m, 1, 1);
    for (var j2 = 1; j2 < m.rows - 1; j2++) {
      for (var i2 = 1; i2 < m.cols - 1; i2++) {
        if (m.grid[m.idx(i2, j2)] === 0 && seen[m.idx(i2, j2)] < 0) m.grid[m.idx(i2, j2)] = 1;
      }
    }
  }

  function openExtraDoors(m, n) {
    var tries = 0, made = 0;
    while (made < n && tries++ < 500) {
      var x = 2 + rnd(Math.max(1, m.cols - 4));
      var y = 2 + rnd(Math.max(1, m.rows - 4));
      if (m.grid[m.idx(x, y)] !== 1) continue;
      var horiz = (x % 2 === 1 && y % 2 === 0 && walkable(m, x - 1, y) && walkable(m, x + 1, y));
      var vert = (y % 2 === 1 && x % 2 === 0 && walkable(m, x, y - 1) && walkable(m, x, y + 1));
      if (horiz || vert) { m.grid[m.idx(x, y)] = 0; made++; }
    }
  }

  function hasLine(a, b, m) {
    var ax = a.x, ay = a.y, bx = b.x, by = b.y;
    var dx = Math.abs(bx - ax), dy = Math.abs(by - ay);
    var sx = ax < bx ? 1 : -1, sy = ay < by ? 1 : -1;
    var err = dx - dy, x = ax, y = ay, guard = 0;
    while (guard++ < 240) {
      if (x === bx && y === by) return true;
      if (!(x === ax && y === ay) && !walkable(m, x, y)) return false;
      var e2 = 2 * err;
      if (e2 > -dy) { err -= dy; x += sx; }
      if (e2 < dx) { err += dx; y += sy; }
    }
    return false;
  }

  function pathTo(sx, sy, tx, ty, limit) {
    var m = maze;
    if (!walkable(m, tx, ty)) return null;
    var n = m.cols * m.rows;
    var prev = new Int32Array(n).fill(-2);
    var q = [m.idx(sx, sy)];
    prev[q[0]] = -1;
    var head = 0, found = false;
    var goal = m.idx(tx, ty);
    var budget = limit || 1200;
    while (head < q.length && head < budget) {
      var cur = q[head++];
      if (cur === goal) { found = true; break; }
      var cx = cur % m.cols, cy = (cur / m.cols) | 0;
      for (var i = 0; i < 4; i++) {
        var nx = cx + (i === 0 ? 1 : i === 1 ? -1 : 0);
        var ny = cy + (i === 2 ? 1 : i === 3 ? -1 : 0);
        if (!walkable(m, nx, ny)) continue;
        var ni = m.idx(nx, ny);
        if (prev[ni] !== -2) continue;
        prev[ni] = cur;
        q.push(ni);
      }
    }
    if (!found) return null;
    var path = [];
    var walk = goal;
    while (walk !== -1 && prev[walk] !== -1) {
      path.push({ x: walk % m.cols, y: (walk / m.cols) | 0 });
      walk = prev[walk];
    }
    path.reverse();
    return path;
  }

  function dirBetween(ax, ay, bx, by) {
    if (bx > ax) return 'right';
    if (bx < ax) return 'left';
    if (by > ay) return 'down';
    return 'up';
  }

  // ---------------------------------------------------------- level
  function buildLevel(level, seed) {
    RNG = mulberry32(hashSeed(seed >>> 0, level * 7919));
    var cols = Math.min(15 + (level - 1) * 2, 35);
    var rows = Math.min(13 + (level - 1) * 2, 29);
    var m = genMaze(cols, rows);
    carveRooms(m, Math.min(4 + Math.floor(level / 2), 9));
    openExtraDoors(m, Math.floor(m.cols * m.rows / 70));
    m.grid[m.idx(1, 1)] = 0;
    var dist = bfs(m, 1, 1);

    var cells = [];
    for (var y = 1; y < m.rows - 1; y++) {
      for (var x = 1; x < m.cols - 1; x++) {
        if (!walkable(m, x, y)) continue;
        var d = dist[m.idx(x, y)];
        if (d < 0) continue;
        var open = 0;
        if (walkable(m, x + 1, y)) open++;
        if (walkable(m, x - 1, y)) open++;
        if (walkable(m, x, y + 1)) open++;
        if (walkable(m, x, y - 1)) open++;
        cells.push({ x: x, y: y, d: d, open: open });
      }
    }
    cells.sort(function (a, b) { return b.d - a.d; });

    var dead = cells.filter(function (c) { return c.open === 1 && c.d > 6; });
    var exitCell = (dead[0] || cells[0] || { x: cols - 2, y: rows - 2 });

    var far = cells.filter(function (c) {
      if (c.x === exitCell.x && c.y === exitCell.y) return false;
      if (gridDist(c.x, c.y, 1, 1) < 8) return false;
      if (gridDist(c.x, c.y, exitCell.x, exitCell.y) < 5) return false;
      return true;
    });
    var keyChestCell = far[Math.floor(far.length * 0.35)] || far[0] || cells[0];

    return {
      cols: m.cols, rows: m.rows, grid: m.grid, idx: m.idx, dist: dist,
      start: { x: 1, y: 1 }, exit: exitCell, keyChest: keyChestCell,
      level: level, cells: cells, seed: seed
    };
  }

  // ---------------------------------------------------------- populate
  function populate(lv) {
    var m = maze;
    var used = {};
    function take(minD) {
      for (var t = 0; t < 500; t++) {
        var c = m.cells[1 + rnd(m.cells.length - 1)];
        if (!c) continue;
        if (minD && c.d < minD) continue;
        var k = c.x + ',' + c.y;
        if (used[k]) continue;
        if (c.x === m.start.x && c.y === m.start.y) continue;
        if (c.x === m.exit.x && c.y === m.exit.y) continue;
        used[k] = 1;
        return c;
      }
      return null;
    }

    monsters = []; pickups = []; chests = []; traps = []; props = []; lurkers = [];
    projectiles = []; particles = []; floats = []; shrines = []; wild = [];

    used[m.keyChest.x + ',' + m.keyChest.y] = 1;
    chests.push({ id: 'k' + m.keyChest.x + '_' + m.keyChest.y, cx: m.keyChest.x, cy: m.keyChest.y, open: false, kind: 'key', openT: 0 });

    // weapon / loot chests
    var lootN = Math.min(3 + Math.floor(lv / 2), 7);
    var weaponPool = shuffle(Object.keys(WEAPONS).filter(function (k) { return k !== STARTER; }));
    for (var i = 0; i < lootN; i++) {
      var c = take(3); if (!c) break;
      var kind = 'loot';
      if (i < 3 && weaponPool.length) kind = 'weapon';
      chests.push({
        id: 'c' + c.x + '_' + c.y, cx: c.x, cy: c.y, open: false, kind: kind, openT: 0,
        weapon: kind === 'weapon' ? weaponPool.pop() : null
      });
    }

    var batN = Math.min(2 + Math.floor(lv / 2), 5);
    for (var b = 0; b < batN; b++) {
      var cb = take(3); if (!cb) break;
      pickups.push({ cx: cb.x, cy: cb.y, type: 'battery', t: rf() * 6, pop: 0 });
    }
    // ammo caches
    var ammoKinds = ['bolt', 'bullet', 'shell', 'flare', 'molotov'];
    var ammoN = Math.min(3 + Math.floor(lv / 2), 8);
    for (var a = 0; a < ammoN; a++) {
      var ca = take(2); if (!ca) break;
      pickups.push({ cx: ca.x, cy: ca.y, type: 'ammo', ammo: pick(ammoKinds), t: rf() * 6, pop: 0 });
    }
    var coinN = Math.min(4 + lv, 11);
    for (var ci = 0; ci < coinN; ci++) {
      var cc = take(2); if (!cc) break;
      pickups.push({ cx: cc.x, cy: cc.y, type: 'coin', t: rf() * 6, pop: 0 });
    }
    var cp = take(3);
    if (cp) pickups.push({ cx: cp.x, cy: cp.y, type: 'potion', t: 0, pop: 0 });

    var trapN = Math.min(2 + Math.floor(lv / 2), 12);
    for (var t2 = 0; t2 < trapN; t2++) {
      var ct = null;
      for (var ttry = 0; ttry < 70; ttry++) {
        var cand = take(3);
        if (!cand) break;
        // never within two steps of the entrance and never on a cell the
        // player has no way around
        if (gridDist(cand.x, cand.y, m.start.x, m.start.y) <= 2) continue;
        if (cellIsChokepoint(cand.x, cand.y)) continue;
        ct = cand;
        break;
      }
      if (!ct) break;
      traps.push({ cx: ct.x, cy: ct.y, cool: 0, warn: 0, seen: false });
    }

    // ---- beasts
    var spawnCells = m.cells.filter(function (c) {
      return c.d > 5 && gridDist(c.x, c.y, m.start.x, m.start.y) > 6;
    });
    shuffle(spawnCells);
    var count = Math.min(3 + Math.floor(lv / 2), 9);
    var types = ['stalker', 'prowler', 'charger'];
    var spawned = 0;
    for (var mi = 0; mi < spawnCells.length && spawned < count; mi++) {
      var cm = spawnCells[mi];
      if (used[cm.x + ',' + cm.y]) continue;
      used[cm.x + ',' + cm.y] = 1;
      monsters.push(makeMonster(types[spawned % 3], cm.x, cm.y, spawned, false));
      spawned++;
    }
    // one elite guardian per floor deep enough: tougher, richer, marked
    if (lv >= 2 && spawnCells.length > spawned) {
      for (var ei = spawned; ei < spawnCells.length; ei++) {
        var em = spawnCells[ei];
        if (used[em.x + ',' + em.y]) continue;
        used[em.x + ',' + em.y] = 1;
        monsters.push(makeMonster(types[lv % 3], em.x, em.y, spawned, true));
        break;
      }
    }

    // ---- decorations
    var decor = [P.pillar, P.brazier, P.statue, P.barrel, P.crate, P.cobweb, P.skulls,
      P.bones, P.rubble, P.moss, P.puddle, P.gargoyle, P.barrelBroken, P.crateBroken,
      P.skullsBig, P.rubbleSmall, P.chainWall, P.barricade];
    var decorN = 22 + Math.min(lv * 3, 24);
    for (var di = 0; di < decorN; di++) {
      var cd = take(2); if (!cd) break;
      var spr = pick(decor);
      var flat = (spr === P.cobweb || spr === P.moss || spr === P.puddle || spr === P.bones || spr === P.rubbleSmall);
      props.push({
        cx: cd.x, cy: cd.y, spr: spr, flat: flat,
        burn: spr === P.brazier, twinkle: rf() * 6
      });
    }
    // warm torch props along some corridors for readable light pools
    var torchN = Math.min(4 + Math.floor(lv / 2), 10);
    for (var tn = 0; tn < torchN; tn++) {
      var cw = take(3); if (!cw) break;
      props.push({ cx: cw.x, cy: cw.y, spr: P.torch, flat: false, burn: true, wallTorch: true, twinkle: rf() * 6 });
    }

    // ---- ziyarətgahlar: spend gold for a blessing (heal / battery / might)
    var shrineKinds = ['heal', 'battery', 'might'];
    var shrineN = Math.min(2 + Math.floor(lv / 4), 4);
    for (var si = 0; si < shrineN; si++) {
      var cs = take(4); if (!cs) break;
      shrines.push({
        cx: cs.x, cy: cs.y, kind: shrineKinds[si % shrineKinds.length],
        used: false, t: rf() * 6
      });
    }

    // ---- the forest that swallows the ruin. Two rings of wild ground plus
    // trees/rocks so the map never ends in a black void.
    var RING = 4;
    for (var wy = -RING; wy < m.rows + RING; wy++) {
      for (var wx = -RING; wx < m.cols + RING; wx++) {
        var inside = wx >= 0 && wy >= 0 && wx < m.cols && wy < m.rows;
        if (inside) continue;
        var edgeD = inside ? 0 : Math.max(
          wx < 0 ? -wx : (wx >= m.cols ? wx - m.cols + 1 : 0),
          wy < 0 ? -wy : (wy >= m.rows ? wy - m.rows + 1 : 0));
        if (edgeD > RING) continue;
        var hv = hash2(wx * 7 + 3, wy * 11 + 5);
        var kind = hv < 0.42 ? 0 : (hv < 0.62 ? 1 : (hv < 0.80 ? 2 : (hv < 0.92 ? 3 : 4)));
        var tile = { gx: wx, gy: wy, kind: kind, fade: edgeD > RING - 1 ? 1 : 0, seed: hv };
        wild.push(tile);
        // a tree / boulder on some of the outer cells makes a real treeline
        if (edgeD >= 2 && hash2(wx * 5 + 17, wy * 3 + 29) < 0.34) {
          var treePool = [N.treeDead, N.treeGreen, N.treeAutumn, N.treeDead2, N.treeOrange,
            N.treeDeadVine, N.rockMoss, N.rockCluster, N.rockCluster2, N.log, N.logMush, N.stump];
          var tsp = edgeD >= 3 ? pick(treePool) : pick([N.stump, N.log, N.rockMoss, N.bush, N.fern]);
          wild.push({ gx: wx, gy: wy, kind: -1, spr: tsp, flat: false, seed: hv, fade: 0 });
        } else if (edgeD >= 2 && hash2(wx * 13 + 7, wy * 17 + 3) < 0.20) {
          wild.push({ gx: wx, gy: wy, kind: -1, flat: false, seed: hv, fade: 0,
            spr: pick([N.fern, N.bush, N.bushFlower, N.tallGrass, N.flowersRed, N.mushBlue, N.mushPurple]) });
        }
      }
    }

    // ---- watchers in the void
    var per = [];
    for (var li = 0; li < 9; li++) {
      var side = li % 4, px2, py2;
      if (side === 0) { px2 = -RING - 1.4 - rf() * 3.2; py2 = rf() * m.rows; }
      else if (side === 1) { px2 = m.cols + RING + rf() * 3.2; py2 = rf() * m.rows; }
      else if (side === 2) { px2 = rf() * m.cols; py2 = -RING - 1.4 - rf() * 3.2; }
      else { px2 = rf() * m.cols; py2 = m.rows + RING + rf() * 3.2; }
      per.push({ gx: px2, gy: py2, seed: rf() * 100, scale: 0.7 + rf() * 0.5 });
    }
    lurkers = per;

    explored = new Uint8Array(m.cols * m.rows);
  }

  function makeMonster(type, cx, cy, uid, elite) {
    var cfg = {
      stalker: { step: 420, huntStep: 300, sight: 6.4, hp: 5 },
      prowler: { step: 400, huntStep: 340, sight: 4.6, hp: 4 },
      charger: { step: 450, huntStep: 355, sight: 3.8, hp: 7 }
    }[type];
    var hp = Math.max(1, Math.round(cfg.hp * (elite ? 2 : 1) * DIFF().hp));
    return {
      uid: uid, type: type, cx: cx, cy: cy,
      fx: cx, fy: cy, ax: cx, ay: cy,
      dir: pick(DIRS), moving: false, t: 0,
      stepMs: Math.round(cfg.step * DIFF().step),
      idleStep: Math.round(cfg.step * DIFF().step),
      huntStep: Math.round(cfg.huntStep * DIFF().step),
      site: cfg.sight * (elite ? 1.25 : 1), hp: hp, maxHp: hp,
      elite: !!elite,
      state: 'idle', wait: 400 + rf() * 900,
      phase: rf() * 100, anim: rf() * 4,
      anchor: { x: cx, y: cy }, patrol: [], pIdx: 0,
      huntT: 0, memory: 0, repathT: 0, restT: 0,
      attackCd: 0, strikeT: 0, hitFlash: 0, deadT: 0,
      // perception: a beast only knows what it has actually noticed. The trail
      // it follows is a remembered tile, not the hero's live position.
      senseT: rf() * 260, scent: null, scentT: 0, alert: 0,
      // a private gait offset so a pack never steps to the hero's rhythm
      gait: 0.9 + rf() * 0.24,
      tx: cx, ty: cy, rx: cx, ry: cy   // network targets (client mode)
    };
  }

  // ---------------------------------------------------------- particles
  function spawnParticle(kind, wx, wy, opts) {
    opts = opts || {};
    var p = {
      kind: kind, x: wx, y: wy,
      vx: opts.vx || 0, vy: opts.vy || 0,
      life: opts.life || 0.6, maxLife: opts.life || 0.6,
      size: opts.size || 18, rot: opts.rot || 0, spin: opts.spin || 0,
      spr: opts.spr || null, color: opts.color || '#ffcf7a',
      grav: opts.grav == null ? 0 : opts.grav,
      glow: opts.glow !== false
    };
    particles.push(p);
    if (particles.length > 320) particles.shift();
    return p;
  }

  function spawnBurst(kind, cx, cy, n) {
    var wx = isoX(cx, cy), wy = isoY(cx, cy) - 20;
    for (var i = 0; i < n; i++) {
      spawnParticle('spark', wx, wy, {
        vx: (rf() - 0.5) * 190, vy: -rf() * 150 - 20,
        life: 0.5 + rf() * 0.6, size: 3, color: kind === 'blood' ? '#c4342a' : '#ffd06a',
        grav: 300
      });
    }
  }

  function floatText(text, wx, wy, color) {
    floats.push({ text: text, x: wx, y: wy, life: 1.2, color: color || '#ffe6a8' });
    if (floats.length > 24) floats.shift();
  }
  // ---------------------------------------------------------- textures
  function buildTextures() {
    // ---- FLOOR: warm, lamp-lit sandstone. Deliberately the brightest surface
    // in the world so walkable space reads instantly against cold wall tops.
    TEX.floor = [];
    for (var i = 0; i < 8; i++) {
      var cv = document.createElement('canvas');
      cv.width = HW * 2; cv.height = HH * 2;
      var g = cv.getContext('2d');
      g.save();
      g.beginPath();
      g.moveTo(HW, 0); g.lineTo(HW * 2, HH); g.lineTo(HW, HH * 2); g.lineTo(0, HH);
      g.closePath();
      g.clip();

      g.drawImage(IMG.tiles, i * SRC, 0, SRC, SRC, 0, 0, HW * 2, HH * 2);

      // warm multiply pass — pulls the grey atlas toward torch-lit stone
      g.globalCompositeOperation = 'multiply';
      g.fillStyle = 'rgb(212,178,138)';
      g.fillRect(0, 0, HW * 2, HH * 2);

      // lift the upper-left toward the lamp, sink the far corner
      g.globalCompositeOperation = 'source-over';
      var warm = g.createLinearGradient(0, 0, HW * 1.7, HH * 2);
      warm.addColorStop(0, 'rgba(255,226,168,0.34)');
      warm.addColorStop(0.40, 'rgba(226,180,120,0.14)');
      warm.addColorStop(1, 'rgba(26,20,16,0.40)');
      g.fillStyle = warm;
      g.fillRect(0, 0, HW * 2, HH * 2);

      // saturation nudge so the moss/sand pockets stay visible
      g.globalCompositeOperation = 'overlay';
      g.fillStyle = 'rgba(196,150,96,0.14)';
      g.fillRect(0, 0, HW * 2, HH * 2);
      g.restore();

      // grout + a lit edge on the two camera-facing sides
      g.globalCompositeOperation = 'source-over';
      g.strokeStyle = 'rgba(24,17,12,0.85)';
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(HW, 0); g.lineTo(HW * 2, HH); g.lineTo(HW, HH * 2); g.lineTo(0, HH);
      g.closePath();
      g.stroke();
      g.strokeStyle = 'rgba(255,238,200,0.24)';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(HW, 1); g.lineTo(1, HH);
      g.stroke();
      TEX.floor.push(cv);
    }

    // ---- WALL FACES: opaque brickwork. Each face is flattened onto a solid
    // base colour first, so the atlas' feathered alpha cannot make the wall
    // see-through, then shaded top→bottom.
    function faceMake(cellCol, baseTint, dark, bright) {
      var cv = document.createElement('canvas');
      cv.width = HW + 2; cv.height = WALL_H;
      var g = cv.getContext('2d');

      // solid base — guarantees full opacity before anything else happens
      g.fillStyle = baseTint;
      g.fillRect(0, 0, cv.width, cv.height);

      // brick grain, slightly overscanned so the feathered edge lands off-canvas
      g.globalAlpha = 0.88;
      g.drawImage(IMG.tiles, cellCol * SRC + 2, SRC + 2, SRC - 4, SRC - 4, -2, -3, cv.width + 4, cv.height + 6);
      g.globalAlpha = 1;

      g.globalCompositeOperation = 'source-atop';
      var vg = g.createLinearGradient(0, 0, 0, WALL_H);
      vg.addColorStop(0, 'rgba(214,230,252,' + bright + ')');
      vg.addColorStop(0.16, 'rgba(0,0,0,0.05)');
      vg.addColorStop(0.72, 'rgba(0,0,0,0.18)');
      vg.addColorStop(1, 'rgba(0,0,0,0.48)');
      g.fillStyle = vg;
      g.fillRect(0, 0, cv.width, cv.height);
      if (dark > 0) {
        g.fillStyle = 'rgba(12,20,34,' + dark + ')';
        g.fillRect(0, 0, cv.width, cv.height);
      }
      g.globalCompositeOperation = 'source-over';

      // brick courses so the scale reads at a glance
      g.strokeStyle = 'rgba(9,13,21,0.38)';
      g.lineWidth = 1;
      for (var y = 12; y < WALL_H; y += 12) {
        g.beginPath(); g.moveTo(0, y); g.lineTo(cv.width, y); g.stroke();
      }
      // vertical joints, offset per course
      g.strokeStyle = 'rgba(9,13,21,0.24)';
      for (var r2 = 0, yy = 0; yy < WALL_H; yy += 12, r2++) {
        for (var xx = (r2 % 2 ? 11 : 22); xx < cv.width; xx += 22) {
          g.beginPath(); g.moveTo(xx, yy); g.lineTo(xx, Math.min(yy + 12, WALL_H)); g.stroke();
        }
      }
      return cv;
    }
    // +y face: the shadow side. +x face: catches the lamp.
    TEX.faceA = faceMake(0, '#2b3446', 0.16, 0.06);
    TEX.faceB = faceMake(1, '#3a465c', 0.00, 0.18);

    // ---- WALL CAP: an opaque, lit stone slab. Several shades are baked so
    // adjacent blocks never fuse into one flat plane.
    function capMake(shade, seed) {
      var cv = document.createElement('canvas');
      cv.width = HW * 2; cv.height = HH * 2;
      var g = cv.getContext('2d');
      g.save();
      g.beginPath();
      g.moveTo(HW, 0); g.lineTo(HW * 2, HH); g.lineTo(HW, HH * 2); g.lineTo(0, HH);
      g.closePath();
      g.clip();

      // solid, fully opaque slate — no atlas alpha can leak through
      g.fillStyle = shade;
      g.fillRect(0, 0, HW * 2, HH * 2);

      // masonry grain, kept dense enough to kill the "flat glass" look
      g.globalAlpha = 0.66;
      g.drawImage(IMG.tiles, 6 * SRC, 0, SRC, SRC, -1, -1, HW * 2 + 2, HH * 2 + 2);
      g.globalAlpha = 1;

      g.globalCompositeOperation = 'multiply';
      g.fillStyle = 'rgb(178,196,224)';
      g.fillRect(0, 0, HW * 2, HH * 2);

      g.globalCompositeOperation = 'source-over';
      var tg = g.createLinearGradient(0, 0, HW * 1.8, HH * 2);
      tg.addColorStop(0, 'rgba(214,232,255,0.22)');
      tg.addColorStop(0.36, 'rgba(130,150,180,0.06)');
      tg.addColorStop(1, 'rgba(8,12,20,0.38)');
      g.fillStyle = tg;
      g.fillRect(0, 0, HW * 2, HH * 2);

      for (var q = 0; q < 34; q++) {
        var hr = hash2(seed + q * 7, q * 13);
        g.fillStyle = 'rgba(' + (hr > 0.5 ? '12,17,26,' : '196,212,238,') + (0.04 + hr * 0.10) + ')';
        g.fillRect(hr * HW * 2, (1 - hr) * HH * 2, 1 + (q % 3), 1 + (q % 2));
      }
      g.restore();

      g.strokeStyle = 'rgba(5,8,13,0.95)';
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(HW, 0); g.lineTo(HW * 2, HH); g.lineTo(HW, HH * 2); g.lineTo(0, HH);
      g.closePath();
      g.stroke();

      // near-left edges catch the lamp: this is the cue that says "wall top"
      g.strokeStyle = 'rgba(206,228,255,0.62)';
      g.lineWidth = 1.7;
      g.beginPath();
      g.moveTo(0, HH); g.lineTo(HW, 0); g.lineTo(HW * 2, HH);
      g.stroke();
      return cv;
    }
    TEX.cap = [
      capMake('#4b596f', 11),
      capMake('#43506a', 23),
      capMake('#525f74', 37),
      capMake('#475468', 53)
    ];

    // ---- WILD GROUND: the forest floor that surrounds the ruin. Baked as full
    // iso diamonds so the outskirts line up with the dungeon tiles exactly.
    function bakeGround(img, cell, tint, lift, dark) {
      var cv = document.createElement('canvas');
      cv.width = HW * 2; cv.height = HH * 2;
      var g = cv.getContext('2d');
      g.save();
      g.beginPath();
      g.moveTo(HW, 0); g.lineTo(HW * 2, HH); g.lineTo(HW, HH * 2); g.lineTo(0, HH);
      g.closePath();
      g.clip();
      g.drawImage(img, cell[0] * SRC, cell[1] * SRC, SRC, SRC, -1, -1, HW * 2 + 2, HH * 2 + 2);
      if (tint) {
        g.globalCompositeOperation = 'multiply';
        g.fillStyle = tint;
        g.fillRect(0, 0, HW * 2, HH * 2);
        g.globalCompositeOperation = 'source-over';
      }
      if (lift) {
        g.globalCompositeOperation = 'lighter';
        g.fillStyle = lift;
        g.fillRect(0, 0, HW * 2, HH * 2);
        g.globalCompositeOperation = 'source-over';
      }
      if (dark) {
        var dg = g.createLinearGradient(0, 0, HW * 1.8, HH * 2);
        dg.addColorStop(0, 'rgba(0,0,0,0)');
        dg.addColorStop(1, 'rgba(0,0,0,' + dark + ')');
        g.fillStyle = dg;
        g.fillRect(0, 0, HW * 2, HH * 2);
      }
      g.restore();
      // soft outline keeps neighbouring diamonds readable
      g.strokeStyle = 'rgba(12,20,14,0.22)';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(HW, 0.5); g.lineTo(HW * 2 - 0.5, HH); g.lineTo(HW, HH * 2 - 0.5); g.lineTo(0.5, HH);
      g.closePath();
      g.stroke();
      return cv;
    }

    TEX.ground = [];
    if (IMG.ground) {
      var wildSets = [
        [G.grass, 'rgb(196,214,178)', 'rgba(18,34,12,0.10)'],
        [G.moss, 'rgb(196,210,170)', 'rgba(16,30,14,0.10)'],
        [G.leaf, 'rgb(224,206,176)', 'rgba(28,20,10,0.08)'],
        [G.grass, 'rgb(184,206,170)', 'rgba(14,30,12,0.12)'],
        [G.dirtTop, 'rgb(212,206,182)', 'rgba(24,20,12,0.10)']
      ];
      for (var wg = 0; wg < wildSets.length; wg++) {
        TEX.ground.push(bakeGround(IMG.ground, wildSets[wg][0], wildSets[wg][1], null, 0.10));
      }
      TEX.groundDecor = [
        bakeGround(IMG.ground, G.flRed, null, null, 0.04),
        bakeGround(IMG.ground, G.flPurple, null, null, 0.04),
        bakeGround(IMG.ground, G.flYellow, null, null, 0.04),
        bakeGround(IMG.ground, G.stones, null, null, 0.04),
        bakeGround(IMG.ground, G.glowMoss, null, 'rgba(40,90,54,0.10)', 0.02),
        bakeGround(IMG.ground, G.glowMoss2, null, 'rgba(34,80,58,0.10)', 0.02),
        bakeGround(IMG.ground, G.leafMoss, null, null, 0.06),
        bakeGround(IMG.ground, G.water, 'rgb(150,205,215)', null, 0.0)
      ];
    }

    // ---- SAND: the arena floor. Same ground atlas, baked warm so the open
    // field reads as desert instead of a green forest.
    TEX.sand = [];
    if (IMG.ground) {
      var sandSets = [
        [G.dirt, 'rgb(226,196,148)', 'rgba(255,232,190,0.10)'],
        [G.dirtTop, 'rgb(232,204,158)', 'rgba(255,238,198,0.12)'],
        [G.leaf, 'rgb(238,214,172)', 'rgba(255,240,205,0.10)'],
        [G.stones, 'rgb(224,206,176)', 'rgba(255,236,200,0.08)'],
        [G.grass, 'rgb(224,204,152)', 'rgba(255,234,186,0.12)']
      ];
      for (var sg = 0; sg < sandSets.length; sg++) {
        TEX.sand.push(bakeGround(IMG.ground, sandSets[sg][0], sandSets[sg][1], null, 0.10));
      }
    }

    // radial dot for glows
    var dot = document.createElement('canvas');
    dot.width = dot.height = 32;
    var dg = dot.getContext('2d');
    var rg = dg.createRadialGradient(16, 16, 0, 16, 16, 16);
    rg.addColorStop(0, 'rgba(255,255,255,1)');
    rg.addColorStop(0.35, 'rgba(255,255,255,0.6)');
    rg.addColorStop(1, 'rgba(255,255,255,0)');
    dg.fillStyle = rg;
    dg.fillRect(0, 0, 32, 32);
    TEX.dot = dot;

    TEX.glow = {};
    TEX.back = null;
  }

  // Gradients are expensive to build every frame. Each distinct glow colour is
  // baked once into a small sprite and then simply scaled, which keeps the
  // frame budget flat no matter how many torches and eyes are on screen.
  function glowSprite(rgb) {
    var c = TEX.glow[rgb];
    if (c) return c;
    c = document.createElement('canvas');
    c.width = c.height = 64;
    var g = c.getContext('2d');
    var rg = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    rg.addColorStop(0, 'rgba(' + rgb + ',1)');
    rg.addColorStop(0.42, 'rgba(' + rgb + ',0.40)');
    rg.addColorStop(1, 'rgba(' + rgb + ',0)');
    g.fillStyle = rg;
    g.fillRect(0, 0, 64, 64);
    TEX.glow[rgb] = c;
    return c;
  }

  // Additive glow in world space.
  function drawGlow(x, y, radius, rgb, alpha) {
    var s = glowSprite(rgb);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = alpha < 0 ? 0 : alpha > 1 ? 1 : alpha;
    ctx.drawImage(s, x - radius, y - radius, radius * 2, radius * 2);
    ctx.restore();
  }

  // Additive glow in screen space (used by the post-process passes).
  function drawGlowScreen(x, y, radius, rgb, alpha) {
    var s = glowSprite(rgb);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = alpha < 0 ? 0 : alpha > 1 ? 1 : alpha;
    ctx.drawImage(s, x - radius, y - radius, radius * 2, radius * 2);
    ctx.restore();
  }

  // ---------------------------------------------------------- camera / view
  function viewSize() { return { w: canvas.width / view.dpr, h: canvas.height / view.dpr }; }

  function resize() {
    view.dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(window.innerWidth * view.dpr);
    canvas.height = Math.floor(window.innerHeight * view.dpr);
    canvas.style.width = window.innerWidth + 'px';
    canvas.style.height = window.innerHeight + 'px';
    lightCanvas.width = Math.max(2, Math.ceil(canvas.width / 2));
    lightCanvas.height = Math.max(2, Math.ceil(canvas.height / 2));
    recomputeZoom();
    if (miniCanvas) {
      var s = miniCanvas.clientWidth || 148;
      miniCanvas.width = Math.floor(s * view.dpr);
      miniCanvas.height = Math.floor(s * view.dpr);
    }
  }

  function recomputeZoom() {
    var vs = viewSize();
    var zx = vs.w / (HW * 2 * 8.4);
    var zy = vs.h / (HH * 2 * 6.6);
    view.zoom = clamp(Math.min(zx, zy), 0.58, 1.5);
  }

  function targetCam() {
    if (!player) return { x: 0, y: 0 };
    return { x: isoX(player.fx, player.fy), y: isoY(player.fx, player.fy) - 18 };
  }
  function snapCamera() { var t = targetCam(); cam.x = t.x; cam.y = t.y; }
  function updateCamera(dt) {
    var t = targetCam();
    // A steady, frame-rate independent follow. The hero moves on a smoothstep
    // now, so the camera can chase a touch quicker without the old wobble.
    var k = 1 - Math.exp(-dt / 95);
    cam.x = lerp(cam.x, t.x, k);
    cam.y = lerp(cam.y, t.y, k);
  }

  function setWorldTransform() {
    var vs = viewSize();
    var sx = 0, sy = 0;
    if (shake > 0.2) {
      sx = (Math.random() - 0.5) * shake;
      sy = (Math.random() - 0.5) * shake;
    }
    ctx.setTransform(
      view.dpr * view.zoom, 0, 0, view.dpr * view.zoom,
      view.dpr * (vs.w / 2 - cam.x * view.zoom + sx),
      view.dpr * (vs.h / 2 - cam.y * view.zoom + sy)
    );
  }

  function visibleRange() {
    var vs = viewSize(), z = view.zoom;
    var minGX = 1e9, maxGX = -1e9, minGY = 1e9, maxGY = -1e9;
    var corners = [[0, 0], [vs.w, 0], [0, vs.h], [vs.w, vs.h]];
    for (var i = 0; i < 4; i++) {
      var wx = (corners[i][0] - vs.w / 2) / z + cam.x;
      var wy = (corners[i][1] - vs.h / 2) / z + cam.y;
      var gx = (wx / HW + wy / HH) / 2;
      var gy = (wy / HH - wx / HW) / 2;
      minGX = Math.min(minGX, gx); maxGX = Math.max(maxGX, gx);
      minGY = Math.min(minGY, gy); maxGY = Math.max(maxGY, gy);
    }
    return {
      x0: clamp(Math.floor(minGX) - 3, -6, maze.cols + 5),
      x1: clamp(Math.ceil(maxGX) + 3, -6, maze.cols + 5),
      y0: clamp(Math.floor(minGY) - 3, -6, maze.rows + 5),
      y1: clamp(Math.ceil(maxGY) + 3, -6, maze.rows + 5)
    };
  }

  // ---------------------------------------------------------- world draw
  function drawFloorTile(gx, gy) {
    var x = isoX(gx, gy), y = isoY(gx, gy);
    var h = hash2(Math.round(gx * 13 + 7), Math.round(gy * 19 + 3));
    var t = TEX.floor[Math.floor(h * TEX.floor.length) % TEX.floor.length];
    ctx.drawImage(t, x - HW, y - HH, HW * 2, HH * 2);
  }

  function isWall(gx, gy) {
    if (!maze) return true;
    if (gx < 0 || gy < 0 || gx >= maze.cols || gy >= maze.rows) return true;
    return maze.grid[maze.idx(gx, gy)] === 1;
  }

  // Walls are never see-through. The block that would cover the hero keeps its
  // full opacity and the hero gets a bright ghost repaint on top instead, so
  // stone reads as stone from every side but you can always see yourself.
  function wallOccludes() { return false; }

  // In an isometric view the painter's algorithm sorts sprites by (gx + gy).
  // A wall at (cx+1, cy+1) sits two depth units in front of the hero, so it is
  // painted AFTER the hero and its tall extrusion (WALL_H) can swallow the
  // whole sprite — that is the "personajım görünmür / görünməz olur" report.
  // The east (cx+1, cy) and south (cx, cy+1) neighbours are also drawn after
  // the hero but only cover half of it, so they are not treated as full
  // occlusion (no constant ghosting while walking a corridor).
  function heroOccluded() {
    if (!player || !maze || S.arena) return false;
    // Any of the three blocks painted after the hero can hide part of the
    // sprite. The diagonal one swallows it whole; the east/south ones cover its
    // upper body once the wall extrusion is 74px tall. All three count now, so
    // the hero is never lost behind stone (the "personaj görünmür" report).
    return isWall(player.cx + 1, player.cy + 1) ||
      isWall(player.cx + 1, player.cy) ||
      isWall(player.cx, player.cy + 1);
  }

  // Kept for older callers: same test, narrower old name.
  function heroBehindWall() { return heroOccluded(); }

  // The wall in front of the hero stays solid — the hero is never drawn through
  // stone. A small pulsing chevron above the block marks where you are.
  function drawHeroMarker() {
    if (!heroBehindWall()) return;
    var x = isoX(player.cx, player.cy), y = isoY(player.cx, player.cy);
    var top = y - WALL_H - 4;
    var t = performance.now() * 0.004;
    var lift = Math.sin(t) * 3;
    var a = 0.62 + Math.sin(t) * 0.18;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(8,10,14,0.55)';
    ctx.beginPath();
    ctx.moveTo(x - 9, top - 12 + lift);
    ctx.lineTo(x + 9, top - 12 + lift);
    ctx.lineTo(x, top + 2 + lift);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffd98a';
    ctx.strokeStyle = 'rgba(24,16,6,0.85)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x - 7, top - 13 + lift);
    ctx.lineTo(x + 7, top - 13 + lift);
    ctx.lineTo(x, top - 1 + lift);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawWallBlock(gx, gy) {
    var x = isoX(gx, gy), y = isoY(gx, gy);
    var topY = y - WALL_H;
    var occl = wallOccludes(gx, gy);
    if (occl) { ctx.save(); ctx.globalAlpha = 0.34; }

    if (!isWall(gx, gy + 1)) {
      ctx.save();
      ctx.translate(x + HW, topY);
      ctx.transform(-1, HH / HW, 0, 1, 0, 0);
      ctx.drawImage(TEX.faceA, 0, 0, HW + 1, WALL_H);
      ctx.restore();
    }
    if (!isWall(gx - 1, gy)) {
      ctx.save();
      ctx.translate(x - HW, topY);
      ctx.transform(1, HH / HW, 0, 1, 0, 0);
      ctx.drawImage(TEX.faceB, 0, 0, HW + 1, WALL_H);
      ctx.restore();
    }

    ctx.drawImage(TEX.cap[Math.floor(hash2(Math.round(gx * 31 + 5), Math.round(gy * 17 + 11)) * TEX.cap.length) % TEX.cap.length],
      x - HW, topY - HH, HW * 2, HH * 2);

    // crisp silhouettes keep the block readable against neighbours
    ctx.strokeStyle = 'rgba(5,7,12,0.9)';
    ctx.lineWidth = 1.2;
    if (!isWall(gx, gy + 1)) {
      ctx.beginPath();
      ctx.moveTo(x + HW, topY);
      ctx.lineTo(x, topY + HH);
      ctx.lineTo(x, topY + HH + WALL_H);
      ctx.lineTo(x + HW, topY + WALL_H);
      ctx.closePath();
      ctx.stroke();
    }
    if (!isWall(gx - 1, gy)) {
      ctx.beginPath();
      ctx.moveTo(x - HW, topY);
      ctx.lineTo(x, topY + HH);
      ctx.lineTo(x, topY + HH + WALL_H);
      ctx.lineTo(x - HW, topY + WALL_H);
      ctx.closePath();
      ctx.stroke();
    }
    // bright top rim — the main thing that stops walls blending together
    ctx.strokeStyle = 'rgba(198,214,236,0.22)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x - HW, topY + HH);
    ctx.lineTo(x, topY);
    ctx.lineTo(x + HW, topY + HH);
    ctx.stroke();

    if (occl) ctx.restore();
  }

  var CELL_PROP = 86;

  // ---------------------------------------------------------- wilds
  function drawWildTile(wl) {
    var x = isoX(wl.gx, wl.gy), y = isoY(wl.gx, wl.gy);
    var set = (S.arena && TEX.sand && TEX.sand.length) ? TEX.sand : TEX.ground;
    if (!set || !set.length) return;
    var t = set[Math.abs(Math.floor(wl.seed * set.length * 7)) % set.length];
    ctx.drawImage(t, x - HW, y - HH, HW * 2, HH * 2);
    // occasional flowers / glow moss / water break up the repeated grass
    var deco = S.arena ? null : TEX.groundDecor;
    if (deco && deco.length && wl.seed > 0.66) {
      var di2 = Math.abs(Math.floor(wl.seed * 1000)) % deco.length;
      ctx.save();
      ctx.globalAlpha = 0.9;
      ctx.drawImage(deco[di2], x - HW, y - HH, HW * 2, HH * 2);
      ctx.restore();
    }
    if (wl.fade) {
      // outermost ring melts into the fog instead of ending in a hard edge
      ctx.save();
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = 'rgba(18,26,20,0.55)';
      ctx.beginPath();
      ctx.moveTo(x, y - HH); ctx.lineTo(x + HW, y); ctx.lineTo(x, y + HH); ctx.lineTo(x - HW, y);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  // A ring of dead ground + rubble hugging the ruin's outer wall, so the stone
  // floor never butts straight into grass with a visible seam.
  function drawRuinEdge(R) {
    if (!IMG.ground) return;
    var side = [N.rubble, N.stump, N.log, N.rockMoss, N.fern, N.bush, N.mushPurple];
    for (var gy = R.y0; gy <= R.y1; gy++) {
      for (var gx = R.x0; gx <= R.x1; gx++) {
        var outside = (gx < 0 || gy < 0 || gx >= maze.cols || gy >= maze.rows);
        var insideFloor = !outside && maze.grid[maze.idx(gx, gy)] === 0 &&
          (gx === 0 || gy === 0 || gx === maze.cols - 1 || gy === maze.rows - 1);
        if (!insideFloor) continue;
        var h = hash2(gx * 23 + 5, gy * 29 + 7);
        var x = isoX(gx, gy), y = isoY(gx, gy);
        ctx.save();
        ctx.globalAlpha = 0.5;
        ctx.fillStyle = 'rgba(56,62,44,0.55)';
        ctx.beginPath();
        ctx.moveTo(x, y - HH); ctx.lineTo(x + HW, y); ctx.lineTo(x, y + HH); ctx.lineTo(x - HW, y);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }
  }

  function drawWildProp(wl) {
    if (!IMG.nature || !wl.spr) return;
    var x = isoX(wl.gx, wl.gy), y = isoY(wl.gx, wl.gy);
    var s = CELL_PROP * 1.42;
    drawShadow(x, y + HH * 0.06, s * 0.24, HH * 0.24, 0.26);
    ctx.save();
    ctx.globalAlpha = 0.97;
    ctx.drawImage(IMG.nature, wl.spr[0] * SRC, wl.spr[1] * SRC, SRC, SRC,
      x - s * 0.5, y - s * 0.80, s, s);
    ctx.restore();
  }

  // ---------------------------------------------------------- shrines
  var SHRINE_INFO = {
    heal: { spr: 'shrine', glow: '255,150,120', name: 'Sağlamlıq ziyarətgahı', cost: 30 },
    battery: { spr: 'jar', glow: '150,235,190', name: 'Enerji ziyarətgahı', cost: 25 },
    might: { spr: 'totemGlow', glow: '190,150,255', name: 'Qüdrət ziyarətgahı', cost: 45 }
  };

  function drawShrine(shr) {
    var info = SHRINE_INFO[shr.kind] || SHRINE_INFO.heal;
    var cell = N[info.spr] || N.shrine;
    var x = isoX(shr.cx, shr.cy), y = isoY(shr.cx, shr.cy);
    var s = CELL_PROP * 1.06;
    var t = performance.now() * 0.001;
    var pulse = 0.5 + 0.5 * Math.sin(t * 1.8 + shr.t);
    drawShadow(x, y + HH * 0.06, s * 0.28, HH * 0.28, 0.34);
    if (!shr.used) {
      drawGlow(x, y - s * 0.34, s * (0.62 + pulse * 0.16), info.glow, 0.20 + pulse * 0.16);
    }
    ctx.save();
    ctx.globalAlpha = shr.used ? 0.62 : 1;
    ctx.drawImage(IMG.nature, cell[0] * SRC, cell[1] * SRC, SRC, SRC,
      x - s * 0.44, y - s * 0.86, s * 0.88, s * 0.88);
    ctx.restore();
    if (!shr.used) {
      var bobY = y - s * 0.86 + Math.sin(t * 2.2 + shr.t) * 2.5;
      drawGlow(x, bobY, 13, info.glow, 0.55);
    }
  }

  function shrineAt(cx, cy) {
    for (var i = 0; i < shrines.length; i++) {
      if (shrines[i].cx === cx && shrines[i].cy === cy) return shrines[i];
    }
    return null;
  }

  function useShrine(shr) {
    if (!shr || shr.used) return;
    var info = SHRINE_INFO[shr.kind] || SHRINE_INFO.heal;
    if (S.coins < info.cost) {
      flashPrompt('Qızıl azdır (' + info.cost + ' lazım)', 1300);
      sfx('locked');
      return;
    }
    if (shr.kind === 'heal' && S.hp >= S.maxHp) {
      flashPrompt('Can artıq doludur', 1200);
      return;
    }
    if (shr.kind === 'battery' && S.battery >= 99) {
      flashPrompt('Batareya artıq doludur', 1200);
      return;
    }
    if (shr.kind === 'might' && S.dmgBonus) {
      flashPrompt('Qüdrət artıq səndədir', 1300);
      return;
    }
    S.coins -= info.cost;
    shr.used = true;
    spawnBurst('gold', shr.cx, shr.cy, 16);
    if (shr.kind === 'heal') {
      S.hp = Math.min(S.maxHp, S.hp + 45);
      flashPrompt('Ziyarətgah: can +45', 1700);
      floatText('+45', isoX(shr.cx, shr.cy), isoY(shr.cx, shr.cy) - 30, '#ff9a94');
      sfx('heal');
    } else if (shr.kind === 'battery') {
      S.battery = Math.min(100, S.battery + 60);
      flashPrompt('Ziyarətgah: batareya +60%', 1700);
      floatText('+60%', isoX(shr.cx, shr.cy), isoY(shr.cx, shr.cy) - 30, '#9fe6b8');
      sfx('pickup');
    } else {
      S.dmgBonus = 1;
      S.blessings++;
      flashPrompt('Ziyarətgah: zərbələr +1 (mərhələ sonuna qədər)', 2400);
      floatText('+1 ATK', isoX(shr.cx, shr.cy), isoY(shr.cx, shr.cy) - 30, '#c8a6ff');
      sfx('key');
      addFeed('Qüdrət ziyarətgahı: zərər +1', 'weapon');
    }
    netEvent({ t: 'shrine', x: shr.cx, y: shr.cy, k: shr.kind });
    updateHud();
    updatePrompt();
  }

  function drawShadow(x, y, rx, ry, a) {
    ctx.fillStyle = 'rgba(4,5,9,' + (a == null ? 0.34 : a) + ')';
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawProp(pr) {
    var x = isoX(pr.cx, pr.cy), y = isoY(pr.cx, pr.cy);
    var s = CELL_PROP;
    if (pr.br || pr.brNat) {
      var bimg = pr.br ? IMG.brBuild : IMG.brNature;
      var bcell = pr.br || pr.brNat;
      if (!bimg) return;
      var bs = CELL_PROP * (pr.brScale || 1.3);
      if (pr.flat) {
        ctx.save();
        ctx.globalAlpha = 0.95;
        ctx.drawImage(bimg, bcell[0] * 128, bcell[1] * 128, 128, 128,
          x - bs * 0.5, y - bs * 0.34, bs, bs * 0.72);
        ctx.restore();
        return;
      }
      drawShadow(x, y + HH * 0.08, bs * 0.26, HH * 0.26, 0.28);
      ctx.drawImage(bimg, bcell[0] * 128, bcell[1] * 128, 128, 128,
        x - bs * 0.46, y - bs * 0.76, bs * 0.92, bs * 0.92);
      return;
    }
    if (pr.sprNature) {
      if (!IMG.nature) return;
      var ns = CELL_PROP * (pr.flat ? 0.86 : 0.98);
      if (pr.flat) {
        ctx.save();
        ctx.globalAlpha = 0.92;
        ctx.drawImage(IMG.nature, pr.sprNature[0] * SRC, pr.sprNature[1] * SRC, SRC, SRC,
          x - ns * 0.5, y - ns * 0.30, ns, ns * 0.66);
        ctx.restore();
        return;
      }
      drawShadow(x, y + HH * 0.08, ns * 0.26, HH * 0.28, 0.28);
      ctx.drawImage(IMG.nature, pr.sprNature[0] * SRC, pr.sprNature[1] * SRC, SRC, SRC,
        x - ns * 0.44, y - ns * 0.80, ns * 0.88, ns * 0.88);
      return;
    }
    if (pr.flat) {
      ctx.save();
      ctx.globalAlpha = 0.85;
      ctx.drawImage(IMG.props, pr.spr[0] * SRC, pr.spr[1] * SRC, SRC, SRC,
        x - s * 0.5, y - s * 0.30, s, s * 0.66);
      ctx.restore();
      return;
    }
    drawShadow(x, y + HH * 0.08, s * 0.27, HH * 0.30, 0.30);
    ctx.drawImage(IMG.props, pr.spr[0] * SRC, pr.spr[1] * SRC, SRC, SRC,
      x - s * 0.42, y - s * 0.74, s * 0.84, s * 0.84);
    // small flame flicker above lit props
    if (pr.burn) {
      var t = performance.now() * 0.001;
      var fl = 0.55 + Math.sin(t * 7 + pr.twinkle) * 0.18 + Math.sin(t * 13.7 + pr.twinkle) * 0.1;
      var fy = y - s * 0.56;
      drawGlow(x, fy + 3, 22 + fl * 10, '255,180,90', 0.50 * fl);
      drawGlow(x, fy, 11 + fl * 5, '255,242,200', 0.80 * fl);
    }
  }

  function drawChest(ch) {
    var x = isoX(ch.cx, ch.cy), y = isoY(ch.cx, ch.cy);
    var s = 74;
    var cell = ch.open ? I.chestOpen : (ch.kind === 'key' ? I.chestLocked : I.chest);
    var bob = (ch.kind === 'key' && !ch.open) ? Math.sin(performance.now() * 0.0026) * 2 : 0;
    drawShadow(x, y + HH * 0.08, s * 0.26, HH * 0.30, 0.34);

    if (!ch.open && ch.kind === 'key') {
      var pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.003);
      drawGlow(x, y - s * 0.2, s * 0.9, '255,180,80', 0.22 + pulse * 0.24);
    } else if (!ch.open && ch.kind === 'weapon') {
      // weapon chests get a cool steel glimmer so players spot them
      var pw = 0.5 + 0.5 * Math.sin(performance.now() * 0.004 + ch.cx);
      drawGlow(x, y - s * 0.18, s * 0.8, '150,205,255', 0.14 + pw * 0.16);
    }

    ctx.drawImage(IMG.items, cell[0] * SRC, cell[1] * SRC, SRC, SRC,
      x - s * 0.42, y - s * 0.66 + bob, s * 0.84, s * 0.84);

    if (ch.open && ch.openT < 900) {
      var a = 1 - ch.openT / 900;
      drawGlow(x, y - s * 0.3, s * 0.95, '255,228,150', a * 0.55);
    }
  }

  function pickupSprite(it) {
    if (it.type === 'battery') return I.battery;
    if (it.type === 'potion') return I.potionRed;
    if (it.type === 'coin') return I.coinBag;
    if (it.type === 'ammo') {
      if (it.ammo === 'bolt') return I.keySilver; // handled by weapon atlas fallback below
      return I.batteryPack;
    }
    return I.coinBag;
  }

  function drawPickup(it) {
    var x = isoX(it.cx, it.cy), y = isoY(it.cx, it.cy);
    var now = performance.now() * 0.001;
    var bob = Math.sin(now * 2.3 + it.t) * 3.2;
    var glowCol = '255,200,90';
    var size = 52;

    if (it.type === 'ammo') {
      glowCol = '255,176,90';
      size = 46;
    } else if (it.type === 'battery') {
      glowCol = '150,230,180';
    } else if (it.type === 'potion') {
      glowCol = '255,120,120';
    }

    drawGlow(x, y, size * 1.15, glowCol, 0.30);

    if (it.type === 'ammo' && IMG.weapons) {
      var cellA = W[AMMO_ICON[it.ammo]] || W.shells;
      ctx.drawImage(IMG.weapons, cellA[0] * SRC, cellA[1] * SRC, SRC, SRC,
        x - size * 0.38, y - size * 0.74 + bob, size * 0.76, size * 0.76);
    } else {
      var spr = pickupSprite(it);
      var sz = it.type === 'coin' ? 42 : 52;
      ctx.drawImage(IMG.items, spr[0] * SRC, spr[1] * SRC, SRC, SRC,
        x - sz * 0.35, y - sz * 0.7 + bob, sz * 0.7, sz * 0.7);
    }
  }

  function drawTrap(tr) {
    var x = isoX(tr.cx, tr.cy), y = isoY(tr.cx, tr.cy);
    var armed = tr.cool > 0;
    ctx.save();
    ctx.globalAlpha = 0.95;
    ctx.drawImage(IMG.traps, TRAPS.plate * SRC, 0, SRC, SRC,
      x - HW * 0.9, y - HH * 0.9, HW * 1.8, HH * 1.8);
    if (armed) {
      var a = clamp((tr.cool - 0.9) / 1.1, 0, 1);
      ctx.globalAlpha = 0.4 + Math.min(1, tr.cool) * 0.5;
      ctx.drawImage(IMG.traps, TRAPS.spikes * SRC, 0, SRC, SRC,
        x - HW * 0.9, y - HH * 1.55, HW * 1.8, HH * 1.95);
      ctx.restore();
      // warning shimmer
      var shim = 0.35 + Math.sin(performance.now() * 0.02) * 0.15;
      drawGlow(x, y - 6, HW * 0.9, '255,90,60', 0.5 * a * shim);
      return;   // restore() above already balanced the save() at the top
    }
    ctx.restore();
  }

  function drawExitGate(gx, gy) {
    if (gx == null || gy == null) return;
    var x = isoX(gx, gy), y = isoY(gx, gy);
    var open = S.hasKey;
    var w = HW * 2 * 0.95;
    ctx.save();
    ctx.globalAlpha = open ? 0.98 : 0.9;
    ctx.drawImage(IMG.tiles, 2 * SRC, 2 * SRC, SRC, SRC, x - w / 2, y - w * 0.86, w, w);
    ctx.restore();

    var t = performance.now() * 0.001;
    var pulse = open ? 0.40 + Math.sin(t * 2.4) * 0.12 : 0.16;
    drawGlow(x, y + HH * 0.15, HW * 1.5, '255,198,110', pulse);
  }

  // ---------------------------------------------------------- actors
  // The arena hero comes from the shop sheet: whatever skin is equipped is the
  // body you walk around in. Row = skin, and the sheet is 4 poses wide.
  // Picks the pose from the new 10-column hero atlas:
  //   0 idle · 1-4 walk · 5-6 walk away · 7 fire · 8 hurt · 9 extra stride
  // Walking now steps through a real 4-pose cycle, which is what makes the
  // hero read as alive instead of sliding across the ground.
  function heroSheetFrame(p, skinRow) {
    if (!S.arena || !IMG.brHeroes) return null;
    var row = skinRow == null ? (SKINS[SAVE.skin] || SKINS.miner).row : skinRow;
    var pose = 0;
    if (p.hurtT > 0) pose = HERO_POSE.hit;
    else if (p.attackAnim > 0.45) pose = HERO_POSE.fire;
    else if (p.moving) {
      var idx = Math.floor((p.walk || 0) * HERO_WALK.length) % HERO_WALK.length;
      pose = HERO_WALK[idx];
      if (p.dir === 'up' && idx % 2 === 1) pose = HERO_POSE.backA;
      else if (p.dir === 'up' && idx % 2 === 0) pose = HERO_POSE.backB;
    } else {
      pose = HERO_POSE.idle;
    }
    return { img: IMG.brHeroes, sx: pose * HERO_CELL, sy: row * HERO_CELL, s: HERO_CELL };
  }

  function drawPlayerSprite(p, isSelf) {
    var x = isoX(p.fx, p.fy), y = isoY(p.fx, p.fy);
    var sz = SRC * PLAYER_SCALE;
    var hero = heroSheetFrame(p);
    if (hero) sz = 118;                            // arena sprites are 128px cells
    var px = x - sz / 2, py = y - sz * 0.70;
    // footfall bounce: the body lifts and settles with each step. The new
    // atlas already carries a real stride, so the bob is only a subtle accent.
    var bob = p.walk ? stepBob(p.walk) * 2.1 : 0;
    py -= bob;
    // a soft lean into the direction of travel — cheap, but the hero stops
    // looking like a sticker sliding around the floor
    var lean = 0;
    if (p.moving) {
      if (p.dir === 'left') lean = -0.035;
      else if (p.dir === 'right') lean = 0.035;
    }
    if (p.bump > 0) {
      var bv = DIRV[p.dir];
      px -= bv.x * p.bump * 0.7;
      py -= bv.y * p.bump * 0.7;
    }
    // shadow squashes as the hero lifts, which sells the weight of the step
    var shW = SRC * 0.14 * (1 - Math.abs(bob) * 0.06);
    drawShadow(x, y + HH * 0.02, shW, HH * 0.26, 0.42);

    ctx.save();
    if (p.invuln > 0 && Math.floor(p.invuln * 12) % 2 === 0) ctx.globalAlpha = 0.45;
    var col = clamp(p.frame, 0, 5);
    var row = DIR_IDX[p.dir] || 0;
    var sx = hero ? hero.sx : col * SRC;
    var sy = hero ? hero.sy : row * SRC;
    var ss = hero ? hero.s : SRC;
    var img = hero ? hero.img : IMG.player;
    if (!isSelf) drawGlow(x, y - sz * 0.4, sz * 0.62, rgbOf(p.color), 0.34);
    ctx.save();
    // mirror for "left" and lean into horizontal travel
    if (p.dir === 'left' || lean) {
      var flip = p.dir === 'left';
      if (flip) { ctx.translate(x + sz / 2, 0); ctx.scale(-1, 1); }
      else ctx.translate(x, 0);
      if (lean) {
        ctx.translate(0, py + sz * 0.62);
        ctx.rotate(lean);
        ctx.translate(0, -(py + sz * 0.62));
      }
      ctx.drawImage(img, sx, sy, ss, ss, flip ? -sz / 2 : px, py, sz, sz);
    } else {
      ctx.drawImage(img, sx, sy, ss, ss, px, py, sz, sz);
    }
    ctx.restore();
    ctx.restore();

    // headlamp rim light
    drawGlow(x, y - sz * 0.52, sz * 0.5, '255,210,146', 0.20);

    // floating name plate for allies
    if (!isSelf) {
      ctx.save();
      ctx.font = '600 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      var ty = py - 8;
      ctx.fillStyle = 'rgba(4,6,10,0.62)';
      var tw = ctx.measureText(p.name).width + 14;
      roundRect(ctx, x - tw / 2, ty - 8, tw, 16, 8);
      ctx.fill();
      ctx.fillStyle = p.color;
      ctx.fillText(p.name, x, ty);
      // tiny hp pips
      var pipW = 5, gap = 3, total = 3 * pipW + 2 * gap;
      for (var i = 0; i < 3; i++) {
        ctx.fillStyle = i < (p.hp || 0) ? '#ff6b5a' : 'rgba(255,255,255,0.16)';
        roundRect(ctx, x - total / 2 + i * (pipW + gap), ty + 10, pipW, 3, 1.5);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // When stone blocks in front would hide the hero, a semi-transparent copy of
  // the hero is repainted on top of everything. The world still reads as solid
  // stone (walls keep full opacity) but the player is NEVER invisible — you can
  // always see exactly where you stand, which was the core complaint.
  function drawPlayerGhost() {
    if (!player || !heroOccluded()) return;
    var p = player;
    var x = isoX(p.fx, p.fy), y = isoY(p.fx, p.fy);
    var sz = SRC * PLAYER_SCALE;
    var hero = heroSheetFrame(p);
    if (hero) sz = 118;
    var px = x - sz / 2, py = y - sz * 0.70;
    var bob = p.walk ? stepBob(p.walk) * 2.1 : 0;
    py -= bob;
    var col = clamp(p.frame, 0, 5);
    var row = DIR_IDX[p.dir] || 0;
    var sx = hero ? hero.sx : col * SRC;
    var sy = hero ? hero.sy : row * SRC;
    var ss = hero ? hero.s : SRC;
    var img = hero ? hero.img : IMG.player;
    if (!img) return;
    // Higher floor than before: even at the darkest point of the pulse the
    // silhouette stays clearly readable against cold stone.
    var pulse = 0.80 + 0.10 * Math.sin(performance.now() * 0.005);

    ctx.save();
    ctx.globalAlpha = pulse;
    // soft glow so the ghost pops even over dark stone
    drawGlow(x, y - sz * 0.42, sz * 0.62, '255,214,150', 0.24);
    ctx.save();
    if (p.dir === 'left') {
      ctx.translate(x + sz / 2, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(img, sx, sy, ss, ss, -sz / 2, py, sz, sz);
    } else {
      ctx.drawImage(img, sx, sy, ss, ss, px, py, sz, sz);
    }
    ctx.restore();
    // crisp outline of the hero's cell so the position is unmistakable
    ctx.globalAlpha = 0.30;
    ctx.strokeStyle = 'rgba(255,226,168,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y - HH * 0.62);
    ctx.lineTo(x + HW * 0.62, y);
    ctx.lineTo(x, y + HH * 0.62);
    ctx.lineTo(x - HW * 0.62, y);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  function roundRect(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  function hexA(hex, a) {
    var h = (hex || '#f2c14e').replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  // '#67d5c1' -> '103,213,193' so a colour can key a cached glow sprite
  function rgbOf(hex) {
    var h = String(hex || '#f2c14e').replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    if (isNaN(n)) return '242,193,78';
    return ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255);
  }

  function monsterRow(m) {
    if (m.state === 'dead') return 3;
    if (m.state === 'windup' || m.state === 'dash' || m.state === 'strike') return 2;
    if (m.state === 'hunt' || m.state === 'retreat' || m.state === 'search') return 1;
    return 0;
  }

  function drawMonsterSprite(m) {
    var x = isoX(m.fx, m.fy), y = isoY(m.fx, m.fy);
    if (m.zombie) { drawZombieSprite(m, x, y); return; }
    var base = SRC * (m.type === 'charger' ? 0.82 : 0.9);
    var row = monsterRow(m);
    var col = Math.floor(m.anim) % 4;
    var scl = base * (m.state === 'windup' ? 1 + Math.sin(performance.now() * 0.02) * 0.07 : 1);
    var px = x - scl / 2;
    var py = y - scl * 0.70;

    if (m.state !== 'dead') drawShadow(x, y + HH * 0.04, scl * 0.18, HH * 0.26, 0.4);

    ctx.save();
    if (m.state === 'dead') ctx.globalAlpha = clamp(1 - m.deadT / 700, 0, 1);
    if (m.dir === 'left') {
      ctx.translate(x + scl / 2, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(IMG.monsters, col * SRC, row * SRC, SRC, SRC, -scl / 2, py, scl, scl);
    } else {
      ctx.drawImage(IMG.monsters, col * SRC, row * SRC, SRC, SRC, px, py, scl, scl);
    }
    if (m.hitFlash > 0) {
      ctx.globalCompositeOperation = 'source-atop';
      ctx.globalAlpha = clamp(m.hitFlash * 0.7, 0, 0.75);
      ctx.fillStyle = '#fff3d0';
      ctx.fillRect(px, py, scl, scl);
    }
    ctx.restore();

    // an elite guardian is visibly bigger news than the pack
    if (m.elite && m.state !== 'dead') {
      var ep = 0.5 + 0.5 * Math.sin(performance.now() * 0.003 + m.phase);
      drawGlow(x, y - scl * 0.34, scl * (0.5 + ep * 0.12), '255,120,90', 0.22 + ep * 0.14);
      ctx.save();
      ctx.font = '700 10px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(255,196,150,0.9)';
      ctx.fillText('NƏHƏNG', x, py - (m.hp < m.maxHp ? 16 : 4));
      ctx.restore();
    }

    // hp bar once damaged
    if (m.hp < m.maxHp && m.state !== 'dead') {
      var bw = 34, bh = 4;
      var bx = x - bw / 2, by = py - 6;
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(bx, by, bw, bh);
      ctx.fillStyle = '#e0563f';
      ctx.fillRect(bx, by, bw * clamp(m.hp / m.maxHp, 0, 1), bh);
    }
  }

  // Zombies come from the 4x4 sheet: row = archetype, col = idle / walk A / walk B / attack.
  // Walking cycles col 1 -> 2 -> 1 -> 0 (a real 4-frame shuffle), attack holds col 3.
  function drawZombieSprite(m, x, y) {
    if (!IMG.zombies) return;
    var dead = m.state === 'dead';
    var scl = 118 * (m.zScale || 1) * (dead ? 1 : 1);
    var px = x - scl / 2;
    var py = y - scl * 0.78;

    // footfall bob keeps the walk readable at low frame counts
    if (m.moving) py -= Math.abs(Math.sin(m.anim * 7)) * 2.6;

    if (!dead) drawShadow(x, y + HH * 0.05, scl * 0.20, HH * 0.24, 0.42);

    var row = clamp(m.zRow || 0, 0, 3);
    var col;
    if (dead) col = 0;
    else if (m.state === 'strike' || m.state === 'windup') col = 3;
    else if (m.moving) col = (Math.floor(m.anim * 5) % 2) ? 2 : 1;
    else col = 0;

    ctx.save();
    if (dead) ctx.globalAlpha = clamp(1 - m.deadT / 620, 0, 1);
    var flip = (m.dir === 'left');
    if (flip) {
      ctx.translate(x + scl / 2, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(IMG.zombies, col * Z_SRC, row * Z_SRC, Z_SRC, Z_SRC,
        -scl / 2, py, scl, scl);
    } else {
      ctx.drawImage(IMG.zombies, col * Z_SRC, row * Z_SRC, Z_SRC, Z_SRC,
        px, py, scl, scl);
    }
    if (m.hitFlash > 0.02) {
      ctx.globalCompositeOperation = 'source-atop';
      ctx.globalAlpha = clamp(m.hitFlash * 0.75, 0, 0.8);
      ctx.fillStyle = '#fff8dc';
      ctx.fillRect(px, py, scl, scl);
    }
    ctx.restore();

    if (dead) return;

    // toxic zombies bleed a green haze, brutes glow red
    var pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.004 + m.phase);
    if (m.elite) {
      drawGlow(x, y - scl * 0.3, scl * (0.46 + pulse * 0.1), '255,90,60', 0.30 + pulse * 0.16);
    } else if (row === 3) {
      drawGlow(x, y - scl * 0.28, scl * 0.34, '140,255,90', 0.20 + pulse * 0.12);
    } else if (row === 0) {
      // the miner's helmet lamp still burns
      drawGlow(x + (flip ? -1 : 1) * scl * 0.12, y - scl * 0.62, scl * 0.16, '255,214,120', 0.34 + pulse * 0.14);
    }

    if (m.elite) {
      ctx.save();
      ctx.font = '800 10px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(255,150,110,0.95)';
      ctx.fillText('NƏHƏNG ZOMBİ', x, py - 6);
      ctx.restore();
    }

    if (m.hp < m.maxHp) {
      var bw = m.elite ? 48 : 32, bh = m.elite ? 5 : 4;
      var bx = x - bw / 2, by = py - (m.elite ? 10 : 5);
      ctx.fillStyle = 'rgba(6,10,8,0.72)';
      roundRect(ctx, bx, by, bw, bh, 2);
      ctx.fill();
      var frac = clamp(m.hp / m.maxHp, 0, 1);
      ctx.fillStyle = frac > 0.5 ? '#8fe027' : (frac > 0.22 ? '#f2c14e' : '#e2453a');
      roundRect(ctx, bx, by, bw * frac, bh, 2);
      ctx.fill();
    }
  }

  function drawWatchers() {
    var t = performance.now() * 0.001;
    for (var i = 0; i < lurkers.length; i++) {
      var w = lurkers[i];
      var x = isoX(w.gx, w.gy), y = isoY(w.gx, w.gy);
      var sway = Math.sin(t * 0.9 + w.seed) * 7;
      var sz = 96 * w.scale;
      ctx.save();
      ctx.globalAlpha = 0.30;
      ctx.drawImage(IMG.monsters, (Math.floor(t * 0.5 + w.seed) % 2) * SRC, 0, SRC, SRC,
        x - sz / 2 + sway, y - sz * 0.72 + Math.sin(t * 1.3 + w.seed) * 5, sz, sz);
      ctx.restore();
      var ex = x + sway + sz * 0.03, ey = y - sz * 0.42;
      var blink = (Math.sin(t * 1.7 + w.seed * 5) > -0.93) ? 1 : 0.12;
      var r = 9 * w.scale;
      drawGlow(ex, ey, r, '255,70,25', 0.5 * blink);
    }
  }

  // ---------------------------------------------------------- projectiles
  function drawProjectile(p) {
    var x = isoX(p.gx, p.gy) + p.ox, y = isoY(p.gx, p.gy) + p.oy - p.z;
    var ang = p.ang || Math.atan2(isoY(p.ty, p.tx) - isoY(p.fx, p.fy), isoX(p.ty, p.tx) - isoX(p.fx, p.fy));
    ctx.save();
    ctx.translate(x, y);
    // tracer line
    if (p.kind === 'bullet' || p.kind === 'bolt') {
      ctx.globalCompositeOperation = 'lighter';
      var tl = p.kind === 'bullet' ? 58 : 62;
      var grd = ctx.createLinearGradient(-Math.cos(ang) * tl, -Math.sin(ang) * tl, 0, 0);
      grd.addColorStop(0, 'rgba(255,190,90,0)');
      grd.addColorStop(0.7, 'rgba(255,214,140,0.55)');
      grd.addColorStop(1, 'rgba(255,246,214,0.95)');
      ctx.strokeStyle = grd;
      ctx.lineWidth = p.kind === 'bullet' ? 2.4 : 3;
      ctx.beginPath();
      ctx.moveTo(-Math.cos(ang) * tl, -Math.sin(ang) * tl);
      ctx.lineTo(0, 0);
      ctx.stroke();
      ctx.globalCompositeOperation = 'source-over';
    }
    if (p.kind === 'bolt') {
      ctx.rotate(ang);
      ctx.drawImage(IMG.weapons, W.bolt[0] * SRC, W.bolt[1] * SRC, SRC, SRC, -34, -17, 68, 34);
    } else if (p.kind === 'flare') {
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(glowSprite('255,150,60'), -26, -26, 52, 52);
      ctx.drawImage(glowSprite('255,246,214'), -13, -13, 26, 26);
    } else if (p.kind === 'molotov') {
      ctx.rotate(ang);
      ctx.drawImage(IMG.weapons, W.molotov[0] * SRC, W.molotov[1] * SRC, SRC, SRC, -22, -22, 44, 44);
    }
    ctx.restore();
  }

  function drawParticles() {
    for (var i = 0; i < particles.length; i++) {
      var p = particles[i];
      var a = clamp(p.life / p.maxLife, 0, 1);
      ctx.save();
      if (p.glow) ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = a;
      if (p.spr) {
        var sz = p.size * (0.6 + (1 - a) * 0.7);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.drawImage(IMG.weapons, p.spr[0] * SRC, p.spr[1] * SRC, SRC, SRC, -sz / 2, -sz / 2, sz, sz);
      } else if (p.kind === 'slash') {
        // a thin crescent, never a solid block
        ctx.strokeStyle = 'rgba(255,246,214,' + (a * 0.85) + ')';
        ctx.lineWidth = 3 * a + 1;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 0.5, p.rot - 0.9, p.rot + 0.9);
        ctx.stroke();
      } else {
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      }
      ctx.restore();
    }
  }

  function drawFloats() {
    for (var i = 0; i < floats.length; i++) {
      var f = floats[i];
      var a = clamp(f.life, 0, 1);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.font = '700 14px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(4,6,10,0.8)';
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
      ctx.restore();
    }
  }

  // ---------------------------------------------------------- lighting
  // Light-canvas glow: same cached sprite, painted with additive blending.
  function drawLightGlow(x, y, radius, rgb, alpha) {
    var s = glowSprite(rgb);
    lctx.globalAlpha = alpha < 0 ? 0 : alpha > 1 ? 1 : alpha;
    lctx.drawImage(s, x - radius, y - radius, radius * 2, radius * 2);
    lctx.globalAlpha = 1;
  }

  function drawLighting() {
    var vs = viewSize();
    var z = view.zoom;
    var t = performance.now() * 0.001;
    flicker = 1 + Math.sin(t * 8.7) * 0.022 + Math.sin(t * 15.3) * 0.014 + Math.sin(t * 2.9) * 0.018;

    var lw = lightCanvas.width, lh = lightCanvas.height;
    var sc = lw / vs.w;
    lctx.setTransform(1, 0, 0, 1, 0, 0);
    lctx.globalCompositeOperation = 'source-over';
    // Ambient floor for the darkness: never pure black — the dungeon and the
    // forest around it must always stay readable.
    lctx.fillStyle = '#4b5a70';
    lctx.fillRect(0, 0, lw, lh);

    var pw = clamp(S.battery / 100, 0, 1);
    var px = (vs.w / 2) * sc;
    var py = (vs.h / 2 - 8 * z) * sc;
    var R = (4.2 + pw * 3.0) * HW * z * flicker * sc;
    var base = DIR_ANG[player.dir];
    var cone = 0.50 + (1 - pw) * 0.08;

    lctx.globalCompositeOperation = 'lighter';

    function conePass(spread, radius, alpha, c0, c1, c2) {
      var g = lctx.createRadialGradient(px, py, radius * 0.03, px, py, radius);
      g.addColorStop(0, c0);
      g.addColorStop(0.5, c1);
      g.addColorStop(1, c2);
      lctx.beginPath();
      lctx.moveTo(px, py);
      lctx.arc(px, py, radius, base - spread, base + spread);
      lctx.closePath();
      lctx.fillStyle = g;
      lctx.fill();
    }
    var a = 0.6 + pw * 0.32;
    conePass(cone * 2.2, R * 1.32, a, 'rgba(255,206,138,' + (0.18 * a) + ')', 'rgba(214,138,64,0.09)', 'rgba(90,44,14,0)');
    conePass(cone * 1.28, R * 1.02, a, 'rgba(255,236,196,' + (0.58 * a) + ')', 'rgba(248,176,94,' + (0.32 * a) + ')', 'rgba(120,56,16,0)');
    conePass(cone * 0.6, R * 0.72, a, 'rgba(255,253,242,' + (0.92 * a) + ')', 'rgba(255,222,156,' + (0.56 * a) + ')', 'rgba(160,78,22,0)');

    // headlamp bubble
    var ambR = HW * (1.9 + pw * 1.25) * z * flicker * sc;
    var amb = lctx.createRadialGradient(px, py, 0, px, py, ambR);
    amb.addColorStop(0, 'rgba(255,220,170,' + (0.58 + pw * 0.26) + ')');
    amb.addColorStop(0.55, 'rgba(214,148,86,0.18)');
    amb.addColorStop(1, 'rgba(90,50,20,0)');
    lctx.fillStyle = amb;
    lctx.beginPath();
    lctx.arc(px, py, ambR, 0, Math.PI * 2);
    lctx.fill();

    // exit gate light
    if (maze && maze.exit) {
      var gx = (isoX(maze.exit.x, maze.exit.y) - cam.x) * z + vs.w / 2;
      var gy = (isoY(maze.exit.x, maze.exit.y) - cam.y) * z + vs.h / 2;
      var gr = HW * (S.hasKey ? 2.6 : 1.4) * z * sc;
      drawLightGlow(gx * sc, gy * sc, gr, '255,175,90', S.hasKey ? 0.6 : 0.24);
    }

    // braziers / torches — these make the dark feel inhabited
    for (var i = 0; i < props.length; i++) {
      var pr = props[i];
      if (!pr.burn) continue;
      var bx = (isoX(pr.cx, pr.cy) - cam.x) * z + vs.w / 2;
      var by = (isoY(pr.cx, pr.cy) - cam.y) * z + vs.h / 2 - 26 * z;
      var br = HW * 2.0 * z * sc * (0.92 + Math.sin(t * 5.4 + pr.twinkle) * 0.09);
      drawLightGlow(bx * sc, by * sc, br, '255,150,60', 0.46);
    }

    // muzzle flashes briefly light the hall
    for (var f = 0; f < particles.length; f++) {
      var pf = particles[f];
      if (!pf.spr) continue;
      var fa = clamp(pf.life / pf.maxLife, 0, 1);
      var fr = 90 * z * sc * (0.5 + fa);
      drawLightGlow(pf.x * z * sc, pf.y * z * sc, fr, '255,200,130', 0.5 * fa);
    }

    // edge falloff: gentle. The lamp lights the room, not a keyhole — the old
    // 0.62 multiply turned every map edge into a black wall.
    var fall = lctx.createRadialGradient(px, py, R * 1.15, px, py, R * 2.9);
    fall.addColorStop(0, 'rgba(0,0,0,0)');
    fall.addColorStop(1, 'rgba(0,0,0,0.34)');
    lctx.globalCompositeOperation = 'multiply';
    lctx.fillStyle = fall;
    lctx.fillRect(0, 0, lw, lh);

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'multiply';
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(lightCanvas, 0, 0, canvas.width, canvas.height);
    ctx.restore();
  }

  function drawGlows() {
    var vs = viewSize();
    var z = view.zoom;
    var t = performance.now() * 0.001;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'lighter';

    // monster eyes burn through the dark. Uses the baked glow sprite instead of
    // building a radial gradient per beast per frame — with a horde on screen
    // that was the single most expensive part of the frame and made long waves
    // stutter.
    if (!S.arena) {
      for (var i = 0; i < monsters.length; i++) {
        var m = monsters[i];
        if (m.state === 'dead') continue;
        var mx = (isoX(m.fx, m.fy) - cam.x) * z + vs.w / 2;
        var my = (isoY(m.fx, m.fy) - cam.y) * z + vs.h / 2 - 32 * z;
        var hunting = (m.state === 'hunt' || m.state === 'dash' || m.state === 'windup');
        var pul = 0.62 + 0.38 * Math.sin(t * (hunting ? 8 : 4.2) + i * 1.7);
        var r = 24 * z * (hunting ? 1.3 : 1);
        drawGlowScreen(mx, my, r, hunting ? '255,120,60' : '255,72,30',
          (hunting ? 0.46 : 0.28) * pul);
      }
    }

    // lens flare in front of the lamp
    if (player && S.battery > 0.6 && !S.arena) {
      var fv = DIRV[player.dir];
      var lx = (isoX(player.fx, player.fy) + fv.x * 26 - cam.x) * z + vs.w / 2;
      var ly = (isoY(player.fx, player.fy) + fv.y * 13 - 30 - cam.y) * z + vs.h / 2;
      var fr2 = 18 * z * flicker;
      var pg = ctx.createRadialGradient(lx, ly, 0, lx, ly, fr2);
      pg.addColorStop(0, 'rgba(255,250,226,0.72)');
      pg.addColorStop(0.36, 'rgba(255,208,128,0.26)');
      pg.addColorStop(1, 'rgba(255,160,60,0)');
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.arc(lx, ly, fr2, 0, Math.PI * 2);
      ctx.fill();
    }

    // dust motes — baked sprite again, no per-mote gradient
    if (!S.arena) {
      for (var d = 0; d < dust.length; d++) {
        var p = dust[d];
        var dx = (isoX(p.gx, p.gy) - cam.x) * z + vs.w / 2;
        var dy = (isoY(p.gx, p.gy) - cam.y) * z + vs.h / 2 - p.z * z - Math.sin(t * 0.7 + p.ph) * 12 * z;
        var dd = Math.hypot(dx - vs.w / 2, dy - vs.h / 2);
        if (dd > HW * 4.6 * z) continue;
        drawGlowScreen(dx, dy, 5 * z, '255,230,186', p.a * 0.5);
      }
    }

    if (flash > 0) {
      ctx.fillStyle = 'rgba(190,30,20,' + (flash * 0.42) + ')';
      ctx.fillRect(0, 0, vs.w, vs.h);
    }
    ctx.restore();
  }

  // Open-field lighting: no lamp cone, no darkness. Bright warm sun, a soft
  // cool shade on the far side and drifting cloud shadow so the sand still has
  // depth instead of looking like a flat texture.
  function drawDaylight() {
    var vs = viewSize();
    var z = view.zoom;
    var lw = lightCanvas.width, lh = lightCanvas.height;
    var sc = lw / vs.w;
    var t = performance.now() * 0.001;
    lctx.setTransform(1, 0, 0, 1, 0, 0);
    lctx.globalCompositeOperation = 'source-over';
    lctx.fillStyle = '#ffffff';
    lctx.fillRect(0, 0, lw, lh);

    lctx.globalCompositeOperation = 'multiply';
    // warm sunwash from the upper left, cooler haze toward the far corner
    var sun = lctx.createLinearGradient(0, 0, lw, lh);
    sun.addColorStop(0, 'rgba(255,246,214,1)');
    sun.addColorStop(0.5, 'rgba(246,236,214,1)');
    sun.addColorStop(1, 'rgba(206,206,206,1)');
    lctx.fillStyle = sun;
    lctx.fillRect(0, 0, lw, lh);

    // slow moving cloud shadows
    lctx.globalCompositeOperation = 'multiply';
    for (var i = 0; i < 3; i++) {
      var cx = ((t * (6 + i * 4) + i * 420) % (lw + 600)) - 300;
      var cy = lh * (0.22 + i * 0.26) + Math.sin(t * 0.3 + i) * 40;
      var cr = 300 * sc;
      var g = lctx.createRadialGradient(cx * sc, cy * sc, 0, cx * sc, cy * sc, cr * sc);
      g.addColorStop(0, 'rgba(150,150,160,0.16)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      lctx.fillStyle = g;
      lctx.fillRect(0, 0, lw, lh);
    }

    // the hero still casts a warm pool so they read against the sand
    var px = (vs.w / 2) * sc;
    var py = (vs.h / 2 - 8 * z) * sc;
    lctx.globalCompositeOperation = 'lighter';
    var pool = lctx.createRadialGradient(px, py, 0, px, py, HW * 1.9 * z * sc);
    pool.addColorStop(0, 'rgba(58,42,20,0)');
    pool.addColorStop(1, 'rgba(58,42,20,0)');
    lctx.fillStyle = pool;
    lctx.fillRect(0, 0, lw, lh);

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'multiply';
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(lightCanvas, 0, 0, canvas.width, canvas.height);
    ctx.restore();
  }

  function drawVignette() {
    var vs = viewSize();
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    var g = ctx.createRadialGradient(vs.w / 2, vs.h / 2, Math.min(vs.w, vs.h) * 0.46,
      vs.w / 2, vs.h / 2, Math.max(vs.w, vs.h) * 0.92);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.6, S.arena ? 'rgba(0,0,0,0.02)' : 'rgba(0,0,0,0.06)');
    g.addColorStop(1, S.arena ? 'rgba(20,14,6,0.22)' : 'rgba(0,0,0,0.42)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, vs.w, vs.h);
    ctx.restore();
  }

  // ---------------------------------------------------------- backdrop
  function drawBackdrop() {
    if (S.arena) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      var sky = ctx.createLinearGradient(0, 0, 0, canvas.height);
      sky.addColorStop(0, '#7e9dbc');
      sky.addColorStop(0.45, '#c9c0a4');
      sky.addColorStop(1, '#dcc79c');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      return;
    }
    // Soft atmospheric void behind the dungeon: drifting fog + distant glow
    var vs = viewSize();
    var t = performance.now() * 0.0002;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    var bg = ctx.createLinearGradient(0, 0, 0, canvas.height);
    bg.addColorStop(0, '#22303f');
    bg.addColorStop(0.45, '#1b2632');
    bg.addColorStop(1, '#131b24');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < 4; i++) {
      var ph = t * (1.1 + i * 0.4) + i * 1.9;
      var cx = (0.5 + Math.sin(ph) * 0.34) * canvas.width;
      var cy = (0.42 + Math.cos(ph * 1.3) * 0.26) * canvas.height;
      var rr = Math.max(canvas.width, canvas.height) * (0.30 + i * 0.09);
      var col = i % 2 ? '86,140,206' : '166,124,86';
      var g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rr);
      g.addColorStop(0, 'rgba(' + col + ',0.075)');
      g.addColorStop(1, 'rgba(' + col + ',0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.restore();
  }

  // ---------------------------------------------------------- mini map
  function drawMinimap() {
    if (!miniCtx || !maze || !player) return;
    var m = maze;
    var w = miniCanvas.width, h = miniCanvas.height;
    var dpr = view.dpr;
    miniCtx.setTransform(1, 0, 0, 1, 0, 0);
    miniCtx.clearRect(0, 0, w, h);
    miniCtx.fillStyle = 'rgba(6,9,14,0.72)';
    miniCtx.fillRect(0, 0, w, h);

    var pad = 4 * dpr;
    var cs = Math.min((w - pad * 2) / m.cols, (h - pad * 2) / m.rows);
    var ox = (w - cs * m.cols) / 2, oy = (h - cs * m.rows) / 2;

    for (var y = 0; y < m.rows; y++) {
      for (var x = 0; x < m.cols; x++) {
        var walk = m.grid[m.idx(x, y)] === 0;
        if (!walk) continue;
        var seen = explored && explored[m.idx(x, y)];
        if (!seen) continue;
        miniCtx.fillStyle = 'rgba(150,178,214,0.42)';
        miniCtx.fillRect(ox + x * cs, oy + y * cs, cs * 0.94, cs * 0.94);
      }
    }
    // exit
    if (m.exit) {
      miniCtx.fillStyle = S.hasKey ? '#7ee08f' : '#d8a33a';
      miniCtx.fillRect(ox + m.exit.x * cs - 1, oy + m.exit.y * cs - 1, cs + 2, cs + 2);
    }

    // allies
    var peers = NET.peerList();
    for (var i = 0; i < peers.length; i++) {
      var pr = remotes[peers[i].id];
      if (!pr) continue;
      miniCtx.fillStyle = pr.color;
      miniCtx.beginPath();
      miniCtx.arc(ox + pr.cx * cs + cs / 2, oy + pr.cy * cs + cs / 2, cs * 0.62, 0, Math.PI * 2);
      miniCtx.fill();
    }
    drawZoneMinimap(ox, oy, cs);
    // self
    miniCtx.fillStyle = '#ffe9b0';
    miniCtx.beginPath();
    miniCtx.arc(ox + player.cx * cs + cs / 2, oy + player.cy * cs + cs / 2, cs * 0.75, 0, Math.PI * 2);
    miniCtx.fill();
  }

  // ---------------------------------------------------------- main render
  function markExplored(cx, cy, radius) {
    if (!explored || !maze) return;
    var r = radius || 3;
    for (var y = cy - r; y <= cy + r; y++) {
      for (var x = cx - r; x <= cx + r; x++) {
        if (x < 0 || y < 0 || x >= maze.cols || y >= maze.rows) continue;
        if (gridDist(x, y, cx, cy) > r) continue;
        // only reveal what the lamp could plausibly reach
        if (gridDist(x, y, cx, cy) > 1 && !hasLine({ x: cx, y: cy }, { x: x, y: y }, maze)) continue;
        explored[maze.idx(x, y)] = 1;
      }
    }
  }

  function render() {
    if (!maze || !player) return;

    drawBackdrop();

    setWorldTransform();
    var R = visibleRange();

    // ---- wild ground first: the forest floor under everything
    for (var wi = 0; wi < wild.length; wi++) {
      var wl = wild[wi];
      if (wl.kind < 0) continue;
      if (wl.gx < R.x0 - 1 || wl.gx > R.x1 + 1 || wl.gy < R.y0 - 1 || wl.gy > R.y1 + 1) continue;
      drawWildTile(wl);
    }

    // ---- floor (the arena is open sand, so the wild pass already covers it)
    if (!S.arena) {
      for (var gy = R.y0; gy <= R.y1; gy++) {
        for (var gx = R.x0; gx <= R.x1; gx++) {
          if (gx < 0 || gy < 0 || gx >= maze.cols || gy >= maze.rows) continue;
          if (maze.grid[maze.idx(gx, gy)] === 0) drawFloorTile(gx, gy);
        }
      }

      // ---- stone lip where the ruin meets the forest
      drawRuinEdge(R);
    }

    // ---- ground decals + traps
    for (var ti = 0; ti < traps.length; ti++) {
      var tr = traps[ti];
      if (tr.cx < R.x0 || tr.cx > R.x1 || tr.cy < R.y0 || tr.cy > R.y1) continue;
      drawTrap(tr);
    }
    for (var pi = 0; pi < props.length; pi++) {
      var pr = props[pi];
      if (!pr.flat) continue;
      if (pr.cx < R.x0 || pr.cx > R.x1 || pr.cy < R.y0 || pr.cy > R.y1) continue;
      drawProp(pr);
    }

    // ---- exit gate (the arena has none)
    if (maze.exit) drawExitGate(maze.exit.x, maze.exit.y);

    // ---- painter's algorithm over everything with height
    var drawables = [];

    // forest props live under the ruin walls in depth order too
    for (var wq = 0; wq < wild.length; wq++) {
      var wpr = wild[wq];
      if (wpr.kind >= 0) continue;
      if (wpr.gx < R.x0 - 4 || wpr.gx > R.x1 + 4 || wpr.gy < R.y0 - 4 || wpr.gy > R.y1 + 4) continue;
      drawables.push({ d: wpr.gx + wpr.gy + 0.01, k: 7, o: wpr });
    }
    for (var sh = 0; sh < shrines.length; sh++) {
      var shr = shrines[sh];
      if (shr.cx < R.x0 - 1 || shr.cx > R.x1 + 1 || shr.cy < R.y0 - 1 || shr.cy > R.y1 + 1) continue;
      drawables.push({ d: shr.cx + shr.cy + 0.025, k: 8, o: shr });
    }

    for (var wy = R.y0; wy <= R.y1; wy++) {
      for (var wx = R.x0; wx <= R.x1; wx++) {
        if (wx < 0 || wy < 0 || wx >= maze.cols || wy >= maze.rows) continue;
        if (maze.grid[maze.idx(wx, wy)] !== 1) continue;
        drawables.push({ d: wx + wy, k: 0, wx: wx, wy: wy });
      }
    }
    for (var pp = 0; pp < props.length; pp++) {
      var prop = props[pp];
      if (prop.flat) continue;
      if (prop.cx < R.x0 || prop.cx > R.x1 || prop.cy < R.y0 || prop.cy > R.y1) continue;
      drawables.push({ d: prop.cx + prop.cy + 0.02, k: 1, o: prop });
    }
    for (var cc = 0; cc < chests.length; cc++) {
      var ch = chests[cc];
      if (ch.cx < R.x0 - 1 || ch.cx > R.x1 + 1 || ch.cy < R.y0 - 1 || ch.cy > R.y1 + 1) continue;
      drawables.push({ d: ch.cx + ch.cy + 0.03, k: 2, o: ch });
    }
    for (var pk = 0; pk < pickups.length; pk++) {
      var pu = pickups[pk];
      if (pu.cx < R.x0 - 1 || pu.cx > R.x1 + 1 || pu.cy < R.y0 - 1 || pu.cy > R.y1 + 1) continue;
      drawables.push({ d: pu.cx + pu.cy + 0.04, k: 3, o: pu });
    }
    for (var mo = 0; mo < monsters.length; mo++) {
      var mn = monsters[mo];
      drawables.push({ d: mn.fx + mn.fy + 0.05, k: 4, o: mn });
    }
    for (var rid in remotes) {
      if (!Object.prototype.hasOwnProperty.call(remotes, rid)) continue;
      var rp = remotes[rid];
      drawables.push({ d: rp.fx + rp.fy + 0.055, k: 6, o: rp });
    }
    for (var bi = 0; bi < BOTS.length; bi++) {
      if (BOTS[bi].alive) drawables.push({ d: BOTS[bi].fx + BOTS[bi].fy + 0.057, k: 9, o: BOTS[bi] });
    }
    drawables.push({ d: player.fx + player.fy + 0.06, k: 5 });

    drawables.sort(function (a, b) { return a.d - b.d || a.k - b.k; });

    for (var di = 0; di < drawables.length; di++) {
      var it = drawables[di];
      if (it.k === 0) drawWallBlock(it.wx, it.wy);
      else if (it.k === 1) drawProp(it.o);
      else if (it.k === 2) drawChest(it.o);
      else if (it.k === 3) drawPickup(it.o);
      else if (it.k === 4) drawMonsterSprite(it.o);
      else if (it.k === 6) drawPlayerSprite(it.o, false);
      else if (it.k === 7) drawWildProp(it.o);
      else if (it.k === 8) drawShrine(it.o);
      else if (it.k === 9) drawBot(it.o);
      else { player.invuln = invuln; drawPlayerSprite(player, true); }
    }

    drawHeroMarker();
    // repaint the hero on top when a front wall would hide it
    drawPlayerGhost();

    // projectiles + particles live in world space too
    for (var pj = 0; pj < projectiles.length; pj++) drawProjectile(projectiles[pj]);
    drawParticles();
    drawWatchers();
    drawZone();

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (!DEBUG_LIGHT) {
      if (S.arena) drawDaylight();
      else drawLighting();
      drawGlows();
      drawVignette();
    }

    // floats are screen-space so text never gets squashed by zoom
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    var vs = viewSize();
    ctx.save();
    ctx.translate(vs.w / 2 - cam.x * view.zoom, vs.h / 2 - cam.y * view.zoom);
    ctx.scale(view.zoom, view.zoom);
    drawFloats();
    ctx.restore();

    drawMinimap();
  }

  // ---------------------------------------------------------- player input
  var KEYMAP = {
    w: 'up', W: 'up', ArrowUp: 'up', 'ц': 'up', 'Ц': 'up',
    s: 'down', S: 'down', ArrowDown: 'down', 'ы': 'down', 'Ы': 'down',
    a: 'left', A: 'left', ArrowLeft: 'left', 'ф': 'left', 'Ф': 'left',
    d: 'right', D: 'right', ArrowRight: 'right', 'в': 'right', 'В': 'right'
  };

  // Text fields own their keys. Without this guard the movement handler ate
  // W/A/S/D and Space while typing, so a player literally could not type those
  // letters into the login form.
  function typingInField(e) {
    var t = e.target;
    if (!t) return false;
    var tag = (t.tagName || '').toLowerCase();
    return tag === 'input' || tag === 'textarea' || tag === 'select' || t.isContentEditable === true;
  }

  function onKeyDown(e) {
    if (typingInField(e)) return;
    if (e.repeat) {
      // let held movement repeat through the game loop only
      if (KEYMAP[e.key] || e.code === 'KeyQ' || e.code === 'Space') e.preventDefault();
      return;
    }
    var d = KEYMAP[e.key];
    if (d) {
      e.preventDefault();
      if (S.mode !== 'playing') return;
      keys[d] = true;
      held = d;
      repeatT = 0;
      if (player && !player.moving) tryStep(d);
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      if (S.mode === 'playing') pauseGame();
      else if (S.mode === 'paused') resumeGame();
      return;
    }
    if (e.key === 'm' || e.key === 'M') { toggleSound(); return; }
    if (e.key === 'r' || e.key === 'R') {
      if (S.mode === 'playing' || S.mode === 'paused') restartLevel();
      return;
    }
    if (e.key === 'e' || e.key === 'E' || e.key === 'Enter') {
      e.preventDefault();
      if (S.mode === 'playing') interact();
      return;
    }
    if (e.key === 'q' || e.key === 'Q') {
      e.preventDefault();
      if (S.mode === 'playing') cycleWeapon();
      return;
    }
    if (e.key >= '1' && e.key <= '5') {
      if (S.mode === 'playing') selectWeapon(parseInt(e.key, 10) - 1);
      return;
    }
    if (e.key === ' ') {
      e.preventDefault();
      if (S.mode === 'menu') { /* lobby handles start */ }
      else if (S.mode === 'clear') nextLevel();
      else if (S.mode === 'over') retryLastMode();
      else if (S.mode === 'playing') fireHeld = true, doAttack();
      return;
    }
  }

  function onKeyUp(e) {
    if (typingInField(e)) return;
    var d = KEYMAP[e.key];
    if (d) {
      keys[d] = false;
      if (held === d) {
        held = null;
        var rest = DIRS.filter(function (k) { return keys[k]; });
        if (rest.length) held = rest[0];
      }
    }
    if (e.key === ' ') fireHeld = false;
  }

  // Live walking pace: MOVE_MS is the 100% reference, SET.runSpeed is the
  // player's own multiplier from AYARLAR → Oyun.
  function playerStepMs() {
    var pct = (typeof SET !== 'undefined' && SET.runSpeed) ? SET.runSpeed : 100;
    pct = clamp(pct, 60, 160);
    var ms = Math.round(MOVE_MS * (100 / pct));
    if (SAVE.perk === 'swift') ms = Math.round(ms * 0.92);
    return clamp(ms, 120, 460);
  }

  function tryStep(dir) {
    if (!player || S.mode !== 'playing' || player.moving) return;
    var v = DIRV[dir];
    var nx = player.cx + v.x, ny = player.cy + v.y;
    if (player.dir !== dir) netDirty = true;
    player.dir = dir;
    if (!walkable(maze, nx, ny)) {
      player.bump = 6;
      sfx('bump');
      return;
    }
    player.moving = true;
    player.t = 0;
    player.stepMs = playerStepMs();
    player.ax = player.cx; player.ay = player.cy;
    player.cx = nx; player.cy = ny;
    player.lastDir = dir;
  }

  function updatePlayer(dt) {
    if (!player) return;
    if (player.bump > 0) player.bump = Math.max(0, player.bump - dt * 0.05);

    if (player.moving) {
      player.t += dt;
      var p = clamp(player.t / player.stepMs, 0, 1);
      var e = ease(p);
      player.fx = lerp(player.ax, player.cx, e);
      player.fy = lerp(player.ay, player.cy, e);
      player.walk = p;
      player.anim += dt;
      // 3 walk frames spread across the whole step so feet always move
      player.frame = 1 + (Math.floor(p * 3) % 3);
      if (p >= 1) {
        player.moving = false;
        player.fx = player.cx; player.fy = player.cy;
        player.frame = 0;
        player.walk = 0;
        onArrive();
      }
    } else {
      player.anim = 0;
      player.frame = 0;
      player.walk = 0;
      if (held && keys[held] && S.mode === 'playing') {
        repeatT += dt;
        // keep walking immediately after arrival so held keys never feel sticky
        if (repeatT > 6) { repeatT = 0; tryStep(held); }
      }
    }
    if (!player.moving) {
      for (var i = 0; i < DIRS.length; i++) {
        if (keys[DIRS[i]] && DIRS[i] !== held) { held = DIRS[i]; break; }
      }
    }
    // weapon auto-fire while holding (settings → Oyun → avtomatik atəş)
    if (fireHeld && SET.autofire && S.mode === 'playing' && !player.moving) doAttack();
  }
  function onArrive() {
    var picked = false;
    for (var i = pickups.length - 1; i >= 0; i--) {
      var it = pickups[i];
      if (it.cx === player.cx && it.cy === player.cy) {
        collect(it);
        pickups.splice(i, 1);
        picked = true;
        netEvent({ t: 'pick', x: it.cx, y: it.cy });
      }
    }
    for (var t = 0; t < traps.length; t++) {
      var tr = traps[t];
      if (tr.cx === player.cx && tr.cy === player.cy && tr.cool <= 0) {
        tr.cool = 2.6;
        tr.seen = true;
        damage(11, 'Tikan tələsi!');
        sfx('spike');
        netEvent({ t: 'trap', x: tr.cx, y: tr.cy });
      }
    }
    if (!S.arena && maze.exit && maze.exit.x === player.cx && maze.exit.y === player.cy) {
      if (S.hasKey) levelClear();
      else { flashPrompt('Qapı bağlıdır, açarı tap', 1700); sfx('locked'); }
    }
    markExplored(player.cx, player.cy, 4);
    updatePrompt();
    netDirty = true;
  }

  function collect(it) {
    if (it.type === 'battery') {
      S.battery = Math.min(100, S.battery + 40);
      flashPrompt('Batareya +40%', 1200);
      sfx('pickup');
      floatText('+40%', isoX(it.cx, it.cy), isoY(it.cx, it.cy) - 24, '#9fe6b8');
    } else if (it.type === 'coin') {
      S.coins += 5;
      sfx('coin');
      floatText('+5', isoX(it.cx, it.cy), isoY(it.cx, it.cy) - 20, '#ffd98a');
    } else if (it.type === 'potion') {
      if (S.hp < S.maxHp) { S.hp = Math.min(S.maxHp, S.hp + 30); flashPrompt('Can +30', 1200); }
      else { S.coins += 10; flashPrompt('Can doludur, qızıl +10', 1200); }
      sfx('heal');
    } else if (it.type === 'ammo') {
      var k = it.ammo;
      var add = k === 'bolt' ? 6 : (k === 'bullet' ? 9 : (k === 'shell' ? 5 : (k === 'flare' ? 2 : 1)));
      INV.ammo[k] = Math.min(AMMO_MAX[k], (INV.ammo[k] || 0) + add);
      flashPrompt(AMMO_NAME[k] + ' +' + add, 1100);
      sfx('pickup');
      floatText('+' + add, isoX(it.cx, it.cy), isoY(it.cx, it.cy) - 22, '#ffc98a');
    }
    updateHud();
  }

  function chestAt(cx, cy) {
    for (var i = 0; i < chests.length; i++) {
      var c = chests[i];
      if (!c.open && c.cx === cx && c.cy === cy) return c;
    }
    return null;
  }

  function interact() {
    if (!player || S.mode !== 'playing' || player.moving) return;
    var sh = shrineAt(player.cx, player.cy);
    if (!sh) {
      var sv = DIRV[player.dir];
      sh = shrineAt(player.cx + sv.x, player.cy + sv.y);
    }
    if (sh) { useShrine(sh); return; }
    var c = chestAt(player.cx, player.cy);
    if (!c) {
      var v = DIRV[player.dir];
      c = chestAt(player.cx + v.x, player.cy + v.y);
    }
    if (!c) return;
    openChest(c, true);
  }

  function openChest(c, byMe) {
    if (c.open) return;
    c.open = true;
    c.openT = 0;
    sfx('open');
    var wx = isoX(c.cx, c.cy), wy = isoY(c.cx, c.cy) - 20;

    if (c.kind === 'key') {
      S.hasKey = true;
      flashPrompt('AÇAR TAPILDI! Çıxış qapısı açıldı.', 2600);
      sfx('key');
      cameraShake(5);
      spawnBurst('gold', c.cx, c.cy, 22);
      for (var i = 0; i < 18; i++) {
        spawnParticle('gold', wx, wy, {
          vx: (rf() - 0.5) * 160, vy: -rf() * 170 - 40,
          life: 0.7 + rf() * 0.7, size: 16, spr: W.burst, grav: 240, spin: (rf() - 0.5) * 4
        });
      }
      if (byMe) netEvent({ t: 'key', x: c.cx, y: c.cy });
      addFeed('Qızıl açar tapıldı', 'key');
    } else if (c.kind === 'weapon' && c.weapon) {
      giveWeapon(c.weapon);
      spawnBurst('gold', c.cx, c.cy, 12);
      addFeed(c.weapon ? WEAPONS[c.weapon].name + ' tapıldı' : 'Silah tapıldı', 'weapon');
      if (byMe) netEvent({ t: 'chest', x: c.cx, y: c.cy, w: c.weapon });
    } else {
      var roll = rf();
      if (roll < 0.34) { S.battery = Math.min(100, S.battery + 32); flashPrompt('Sandıq: batareya +32%', 1500); sfx('pickup'); }
      else if (roll < 0.62) {
        var kinds = Object.keys(AMMO_MAX);
        var kk = pick(kinds);
        INV.ammo[kk] = Math.min(AMMO_MAX[kk], (INV.ammo[kk] || 0) + (kk === 'bullet' ? 12 : kk === 'bolt' ? 8 : 4));
        flashPrompt('Sandıq: ' + AMMO_NAME[kk], 1500); sfx('coin');
      }
      else if (roll < 0.85) { S.coins += 15; flashPrompt('Sandıq: qızıl +15', 1500); sfx('coin'); }
      else if (S.hp < S.maxHp) { S.hp = Math.min(S.maxHp, S.hp + 30); flashPrompt('Sandıq: can +30', 1500); sfx('heal'); }
      else { S.coins += 25; flashPrompt('Sandıq: qızıl +25', 1500); sfx('coin'); }
      spawnBurst('gold', c.cx, c.cy, 10);
      if (byMe) netEvent({ t: 'chest', x: c.cx, y: c.cy });
    }
    updateHud();
    updatePrompt();
  }

  function updatePrompt() {
    if (!player || !elPrompt) return;
    var shrineNear = shrineAt(player.cx, player.cy);
    if (!shrineNear) {
      var sv = DIRV[player.dir];
      shrineNear = shrineAt(player.cx + sv.x, player.cy + sv.y);
    }
    if (shrineNear) {
      var si = SHRINE_INFO[shrineNear.kind] || SHRINE_INFO.heal;
      elPrompt.textContent = shrineNear.used
        ? si.name + ': istifadə olunub'
        : 'E: ' + si.name + ' (' + si.cost + ' qızıl)';
      elPrompt.classList.add('show');
      return;
    }
    var near = chestAt(player.cx, player.cy);
    if (!near) {
      var v = DIRV[player.dir];
      near = chestAt(player.cx + v.x, player.cy + v.y);
    }
    if (near) {
      var label = near.kind === 'key' ? 'E: açar sandığını aç'
        : (near.kind === 'weapon' ? 'E: silah sandığını aç' : 'E: sandığı aç');
      elPrompt.textContent = label;
      elPrompt.classList.add('show');
    } else if (!elPrompt.dataset.temp) {
      elPrompt.classList.remove('show');
    }
  }

  // ---------------------------------------------------------- weapons
  function curWeaponKey() {
    var key = INV.weapons[INV.idx];
    return key && WEAPONS[key] ? key : STARTER;
  }
  function curWeapon() { return WEAPONS[curWeaponKey()]; }
  function hasAmmo(kind) { return kind === null || (INV.ammo[kind] || 0) > 0; }
  // Shrine blessings and the kill combo both feed the same damage channel.
  function bonusDmg() {
    return (S.dmgBonus ? 1 : 0) + (S.combo >= 6 ? 1 : 0);
  }

  function giveWeapon(key) {
    if (!WEAPONS[key]) return;
    for (var i = 0; i < INV.weapons.length; i++) {
      if (INV.weapons[i] === key) {
        // duplicate — convert to ammo instead of wasting the pickup
        var w = WEAPONS[key];
        if (w.ammo) {
          var add = w.ammo === 'bolt' ? 8 : w.ammo === 'bullet' ? 12 : 4;
          INV.ammo[w.ammo] = Math.min(AMMO_MAX[w.ammo], (INV.ammo[w.ammo] || 0) + add);
          flashPrompt(w.name + ' artıq var, ' + AMMO_NAME[w.ammo] + ' +' + add, 1500);
        } else {
          S.coins += 20;
          flashPrompt(w.name + ' artıq var, qızıl +20', 1500);
        }
        updateHud();
        return;
      }
    }
    INV.weapons.push(key);
    INV.idx = INV.weapons.length - 1;
    var w2 = WEAPONS[key];
    if (w2.ammo && (INV.ammo[w2.ammo] || 0) <= 0) {
      INV.ammo[w2.ammo] = w2.ammo === 'bullet' ? 12 : w2.ammo === 'bolt' ? 8 : 4;
    }
    flashPrompt(w2.name + ' götürüldü', 1700);
    sfx('key');
    updateHud();
    netPresence();
  }

  function cycleWeapon() {
    if (INV.weapons.length < 2) return;
    INV.idx = (INV.idx + 1) % INV.weapons.length;
    sfx('bump');
    updateHud();
    netPresence();
  }

  function selectWeapon(i) {
    if (i < 0 || i >= INV.weapons.length) return;
    if (INV.idx === i) return;
    INV.idx = i;
    sfx('bump');
    updateHud();
    netPresence();
  }

  function doAttack() {
    if (!player || S.mode !== 'playing' || shootCd > 0 || player.moving) return;
    var w = curWeapon();
    var key = curWeaponKey();

    if (w.ammo && !hasAmmo(w.ammo)) {
      // Out of rounds: fall back to the last weapon that still has ammo (or a
      // melee tool) instead of standing there clicking a dead trigger.
      var fallback = -1;
      for (var bi = INV.idx - 1; bi >= 0; bi--) {
        var bw = WEAPONS[INV.weapons[bi]];
        if (bw && (!bw.ammo || (INV.ammo[bw.ammo] || 0) > 0)) { fallback = bi; break; }
      }
      if (fallback < 0) {
        for (var fi = INV.idx + 1; fi < INV.weapons.length; fi++) {
          var fw = WEAPONS[INV.weapons[fi]];
          if (fw && (!fw.ammo || (INV.ammo[fw.ammo] || 0) > 0)) { fallback = fi; break; }
        }
      }
      if (fallback >= 0) {
        INV.idx = fallback;
        flashPrompt(AMMO_NAME[w.ammo] + ' bitdi — ' + WEAPONS[INV.weapons[fallback]].name, 1200);
        sfx('bump');
        updateHud();
        netPresence();
        return;
      }
      if (shootCd <= 0) {
        sfx('locked');
        flashPrompt(AMMO_NAME[w.ammo] + ' yoxdur', 900);
        shootCd = 380;
      }
      return;
    }

    shootCd = w.cd;
    player.attackAnim = 1;

    if (w.kind === 'melee') {
      sfx('swing');
      var v = DIRV[player.dir];
      var tx = player.cx + v.x, ty = player.cy + v.y;
      // Arm's length, not tile precision: anything within reach that sits in
      // front of us (or is already on top of us) takes the hit. The old version
      // only tested exact grid cells, so a beast sharing the player's tile was
      // impossible to hit — the exact complaint this fixes.
      var reach = w.reach || 1.6;
      var hitAny = false;
      for (var i = 0; i < monsters.length; i++) {
        var m = monsters[i];
        if (m.state === 'dead') continue;
        var dx = (m.fx != null ? m.fx : m.cx) - player.fx;
        var dy = (m.fy != null ? m.fy : m.cy) - player.fy;
        var d = Math.max(Math.abs(dx), Math.abs(dy));
        if (d > reach) continue;
        if (d > 0.001) {
          var len = Math.hypot(dx, dy) || 1;
          var facing = (dx / len) * v.x + (dy / len) * v.y;
          if (facing < MELEE_ARC) continue;   // behind us: no free hit
        }
        hurtMonster(m, w.dmg + bonusDmg(), player.cx, player.cy);
        hitAny = true;
        // a shove makes the exchange readable instead of two sprites overlapping
        if (d < 0.9 && m.state !== 'stagger') {
          m.state = 'stagger';
          m.staggerT = 210;
          m.path = null;
          m.moving = false;
        }
      }
      // melee also shatters crates / barrels in the arc
      var arcCells = [{ x: tx, y: ty }, { x: player.cx, y: player.cy }];
      if (v.x !== 0) { arcCells.push({ x: tx, y: ty - 1 }, { x: tx, y: ty + 1 }); }
      else { arcCells.push({ x: tx - 1, y: ty }, { x: tx + 1, y: ty }); }
      for (var p2 = 0; p2 < props.length; p2++) {
        var pr = props[p2];
        if (pr.spr === P.crate) {
          for (var t2 = 0; t2 < arcCells.length; t2++) {
            if (pr.cx === arcCells[t2].x && pr.cy === arcCells[t2].y) {
              pr.spr = P.crateBroken; pr.flat = true; hitAny = true;
              spawnBurst('gold', pr.cx, pr.cy, 5);
              if (rf() < 0.5) { S.coins += 3; sfx('coin'); }
            }
          }
        }
      }
      // --- arena battle royale: bots are real targets too. Before this they
      // lived in a separate array that neither the melee arc nor the bullets
      // ever looked at, which is exactly why they felt unkillable.
      if (S.arena && BOTS.length) {
        for (var bt = 0; bt < BOTS.length; bt++) {
          var bot = BOTS[bt];
          if (!bot.alive) continue;
          var bdx = bot.fx - player.fx, bdy = bot.fy - player.fy;
          var bd = Math.max(Math.abs(bdx), Math.abs(bdy));
          if (bd > (w.reach || 1.6)) continue;
          if (bd > 0.001) {
            var bl = Math.hypot(bdx, bdy) || 1;
            if ((bdx / bl) * v.x + (bdy / bl) * v.y < MELEE_ARC) continue;
          }
          hurtBot(bot, w.dmg + bonusDmg(), 'melee');
          hitAny = true;
        }
      }

      // arena PvP: other players take melee hits too
      if (S.arena && NET && NET.isOnline()) {
        for (var pid in remotes) {
          if (!Object.prototype.hasOwnProperty.call(remotes, pid)) continue;
          var rp2 = remotes[pid];
          if (rp2.hpRem <= 0) continue;
          var rdx = rp2.fx - player.fx, rdy = rp2.fy - player.fy;
          var rd = Math.max(Math.abs(rdx), Math.abs(rdy));
          if (rd > (w.reach || 1.6)) continue;
          if (rd > 0.001) {
            var rl = Math.hypot(rdx, rdy) || 1;
            if ((rdx / rl) * v.x + (rdy / rl) * v.y < MELEE_ARC) continue;
          }
          netEvent({ t: 'pvp', tg: pid, dmg: w.dmg + bonusDmg() });
          hitAny = true;
        }
      }

      var wxs = isoX(tx, ty), wys = isoY(tx, ty) - 16;
      spawnParticle('slash', wxs, wys, {
        life: 0.26, size: 78, glow: false,
        vx: v.x * 40, vy: v.y * 20
      });
      if (hitAny) { cameraShake(3.4); sfx('hit'); }
      netEvent({ t: 'melee', d: player.dir, k: key, hit: hitAny });
    } else {
      // ---- ranged
      var dv = DIRV[player.dir];
      var pellets = w.pellets || 1;
      for (var pi = 0; pi < pellets; pi++) {
        var spread = pellets > 1 ? (pi / (pellets - 1) - 0.5) * w.spread * 2 : 0;
        fireProjectile(w, dv, spread);
      }
      INV.ammo[w.ammo] = Math.max(0, (INV.ammo[w.ammo] || 0) - 1);
      sfx(w.ammo === 'flare' ? 'flare' : (w.ammo === 'shell' ? 'shotgun' : 'shot'));
      cameraShake(w.ammo === 'shell' ? 4.5 : 2.4);
      flash = Math.max(flash, 0.14);
      // muzzle flash particles
      var mx = isoX(player.cx, player.cy) + dv.x * 34;
      var my = isoY(player.cx, player.cy) + dv.y * 17 - 30;
      spawnParticle('flash', mx, my, {
        spr: W[w.flash] || W.flashMed, life: 0.13, size: 74,
        rot: DIR_ANG[player.dir] + (dv.x ? 0 : Math.PI / 2)
      });
      spawnParticle('flash', mx, my, {
        spr: W.smokePuff, life: 0.5, size: 54, glow: false,
        vx: dv.x * 26, vy: dv.y * 13 - 12
      });
      netEvent({ t: 'shot', d: player.dir, k: key, p: pellets });
    }
    updateHud();
  }

  // Nişan yardımı: atış xəttinə ən yaxın canlını tapır. Sıfırdan hədəf
  // seçmir — yalnız istiqaməti bir az "yapışdırır" ki, döyüş ədalətli
  // qalsın, amma boşa atış azalsın (settings → Oyun → Nişan yardımı).
  function aimAssistTarget(ang) {
    if (!AIM.assist || !monsters.length) return null;
    var best = null, bestScore = AIM.arc;
    var px = isoX(player.fx, player.fy), py = isoY(player.fx, player.fy) - 22;
    for (var i = 0; i < monsters.length; i++) {
      var m = monsters[i];
      if (m.state === 'dead') continue;
      var mx = isoX(m.fx != null ? m.fx : m.cx, m.fy != null ? m.fy : m.cy) - px;
      var my = (isoY(m.fx != null ? m.fx : m.cx, m.fy != null ? m.fy : m.cy) - 22) - py;
      var dist = Math.hypot(mx, my);
      if (dist < 1) return { ang: ang, dist: dist };
      if (dist > AIM.range) continue;
      var a = Math.atan2(my, mx);
      var diff = Math.atan2(Math.sin(a - ang), Math.cos(a - ang));
      var score = Math.abs(diff);
      if (score < bestScore) { bestScore = score; best = { ang: a, dist: dist, diff: diff }; }
    }
    return best;
  }

  function fireProjectile(w, dv, spread) {
    var baseAng = DIR_ANG[player.dir];
    // spread is authored in "screen" degrees; shrink it so shots land where the
    // hero is pointing instead of scattering across half a tile
    var jitter = spread * 0.55;
    var ang = baseAng + jitter;

    var assist = (spread === 0) ? aimAssistTarget(baseAng) : null;
    if (assist && Math.abs(assist.diff) > 0.0001) {
      // blend, never snap: the closer the beast, the stronger the pull
      var pull = AIM.pull * clamp(1 - assist.dist / AIM.range, 0.2, 1);
      ang = baseAng + assist.diff * pull;
    }

    var speed = w.speed;
    var vx = Math.cos(ang) * speed;
    var vy = Math.sin(ang) * speed * (HH / HW); // keep iso foreshortening
    projectiles.push({
      kind: w.proj === 'flareShot' ? 'flare' : (w.ammo === 'bolt' ? 'bolt' : (w.ammo === 'molotov' ? 'molotov' : 'bullet')),
      fx: player.cx, fy: player.cy, tx: player.cx, ty: player.cy,
      gx: player.fx, gy: player.fy,
      wx: isoX(player.fx, player.fy), wy: isoY(player.fx, player.fy) - 22,
      vx: vx, vy: vy, ang: ang,
      home: assist ? { on: true } : null,
      ox: 0, oy: 0, z: 22,
      dmg: w.dmg + bonusDmg(), splash: w.splash || 0,
      life: w.ammo === 'bolt' ? 1.5 : (w.proj === 'flareShot' ? 1.9 : 0.9),
      owner: 'me'
    });
  }

  function updateProjectiles(dt) {
    var dts = dt / 1000;
    for (var i = projectiles.length - 1; i >= 0; i--) {
      var p = projectiles[i];
      p.life -= dts;
      if (p.life <= 0) {
        if (p.kind === 'flare') explode(p, p.splash);
        projectiles.splice(i, 1);
        continue;
      }
      // step through world coords in short hops so nothing tunnels a wall
      var travel = Math.hypot(p.vx, p.vy) * dts;
      var steps = Math.max(1, Math.ceil(travel / 20));
      var hitWall = false, hitMonster = null, hitPlayer = false, hitBot = null;
      for (var st = 0; st < steps && !hitWall && !hitMonster && !hitPlayer && !hitBot; st++) {
        p.wx += (p.vx * dts) / steps;
        p.wy += (p.vy * dts) / steps;
        var sc = cellFromWorld(p.wx, p.wy);
        if (!walkable(maze, sc.x, sc.y)) { hitWall = true; p.gx = sc.x; p.gy = sc.y; break; }
        p.gx = sc.x; p.gy = sc.y;
        for (var q = 0; q < monsters.length; q++) {
          var qm = monsters[q];
          if (qm.state === 'dead') continue;
          if (qm.cx === sc.x && qm.cy === sc.y) { hitMonster = qm; break; }
        }
        // BR solo: a bullet that reaches a bot lands
        if (!hitMonster && S.arena && BOTS.length) {
          for (var bq = 0; bq < BOTS.length; bq++) {
            var qb = BOTS[bq];
            if (!qb.alive) continue;
            if (Math.round(qb.fx) === sc.x && Math.round(qb.fy) === sc.y) { hitBot = qb; break; }
          }
        }
        // arena PvP: a bullet that reaches an enemy player lands
        if (!hitMonster && !hitBot && S.arena && NET && NET.isOnline()) {
          for (var pid2 in remotes) {
            if (!Object.prototype.hasOwnProperty.call(remotes, pid2)) continue;
            var rp3 = remotes[pid2];
            if (rp3.hpRem <= 0) continue;
            if (gridDist(Math.round(rp3.fx), Math.round(rp3.fy), sc.x, sc.y) <= 0.7) {
              netEvent({ t: 'pvp', tg: pid2, dmg: p.dmg });
              hitPlayer = true;
              break;
            }
          }
        }
      }
      // vertical arc for thrown things
      if (p.kind === 'molotov') { p.z = Math.max(0, p.z - 40 * dts); p.vy += 12 * dts; }

      var dgz = { x: p.gx, y: p.gy };

      // wall collision
      if (hitWall) {
        spawnParticle('flash', p.wx, p.wy, {
          spr: W.sparkHit || W.flashSmall, life: 0.22, size: 42, rot: rf() * 6.28
        });
        for (var s = 0; s < 4; s++) {
          spawnParticle('spark', p.wx, p.wy, {
            vx: (rf() - 0.5) * 150, vy: -rf() * 90, life: 0.3 + rf() * 0.3, size: 3,
            color: '#ffd9a0', grav: 260
          });
        }
        if (p.kind === 'flare') explode(p, p.splash);
        projectiles.splice(i, 1);
        continue;
      }

      if (hitPlayer) {
        spawnParticle('flash', p.wx, p.wy, { spr: W.splatter, life: 0.3, size: 46, rot: rf() * 6.28 });
        projectiles.splice(i, 1);
        continue;
      }

      if (hitBot) {
        hurtBot(hitBot, p.dmg, 'shot');
        spawnParticle('flash', p.wx, p.wy, { spr: W.splatter, life: 0.3, size: 48, rot: rf() * 6.28 });
        projectiles.splice(i, 1);
        continue;
      }

      if (hitMonster) {
        hurtMonster(hitMonster, p.dmg, p.gx, p.gy);
        if (p.kind === 'flare') explode(p, p.splash);
        else spawnParticle('flash', p.wx, p.wy, { spr: W.splatter, life: 0.3, size: 48, rot: rf() * 6.28 });
        projectiles.splice(i, 1);
        continue;
      }
    }
  }

  function explode(p, radius) {
    spawnParticle('flash', p.wx, p.wy, { spr: W.explosionMd, life: 0.42, size: 120, rot: rf() * 6.28 });
    spawnParticle('flash', p.wx, p.wy, { spr: W.explosionSmoke, life: 0.8, size: 96, glow: false });
    cameraShake(7);
    sfx('boom');
    var r = radius || 1.7;
    for (var m = 0; m < monsters.length; m++) {
      var mo = monsters[m];
      if (mo.state === 'dead') continue;
      if (gridDist(mo.cx, mo.cy, p.gx, p.gy) <= r) {
        hurtMonster(mo, Math.max(2, Math.round(p.dmg * 0.8)), p.gx, p.gy);
      }
    }
    for (var i = 0; i < 14; i++) {
      spawnParticle('spark', p.wx, p.wy, {
        vx: (rf() - 0.5) * 260, vy: -rf() * 180, life: 0.45 + rf() * 0.5,
        size: 4, color: '#ffb24a', grav: 320
      });
    }
  }

  function hurtMonster(m, dmg, fromX, fromY) {
    if (m.state === 'dead') return;
    m.hp -= dmg;
    m.hitFlash = 1;
    var wx = isoX(m.cx, m.cy), wy = isoY(m.cx, m.cy) - 26;
    floatText('-' + dmg, wx, wy, '#ffd0a0');
    spawnBurst('blood', m.cx, m.cy, 7);
    // being hit provokes the beast: it now knows a tile to investigate
    m.memory = Math.max(m.memory, 2400);
    m.scent = { x: player.cx, y: player.cy };
    m.scentT = performance.now();
    m.alert = 1;
    if (m.state === 'idle' || m.state === 'search') {
      m.state = 'hunt';
      m.repathT = 0;
      m.path = null;
    }
    if (m.hp <= 0) {
      m.state = 'dead';
      m.deadT = 0;
      m.moving = false;
      S.kills++;
      if (m.zombie) ZW.kills = (ZW.kills || 0) + 1;
      // kill streak: chaining kills keeps the swing heavier for a few seconds
      S.combo++;
      S.comboT = 5200;
      var gold = m.zombie ? Math.max(3, Math.round(m.zGold || 5)) : (m.elite ? 34 : 8);
      var pts = m.zombie ? (m.elite ? 160 : 30) : (m.elite ? 120 : 25);
      var dropCoin = m.elite || rf() < 0.30;
      S.coins += gold;
      S.score += pts;
      if (dropCoin) {
        pickups.push({
          cx: m.cx, cy: m.cy, type: 'coin', elite: !!m.elite,
          t: rf() * 6, pop: 0
        });
      }
      if (m.elite) {
        for (var eq = 0; eq < 3; eq++) spawnBurst('gold', m.cx, m.cy, 12);
        cameraShake(7);
        addFeed('Nəhəng canlı məhv edildi! +' + gold + ' qızıl', 'key');
        flashPrompt('NƏHƏNG MƏHV EDİLDİ! +' + gold + ' qızıl', 2200);
      }
      if (S.combo >= 3) {
        floatText('x' + S.combo, wx, wy - 26, '#ffb45c');
        if (S.combo === 3) addFeed('3-lük seriya! Zərbələr gücləndi', 'level');
      }
      sfx('kill');
      spawnBurst('blood', m.cx, m.cy, 18);
      spawnParticle('flash', isoX(m.cx, m.cy), isoY(m.cx, m.cy) - 18,
        { spr: W.splatter, life: 0.6, size: 84, rot: rf() * 6.28 });
      floatText('+' + pts, wx, wy - 14, '#a8e07a');
      netEvent({ t: 'kill', u: m.uid, x: m.cx, y: m.cy });
      updateHud();
    }
  }

  // ---------------------------------------------------------- monster AI
  function seedPatrol(m) {
    var cells = maze.cells;
    var out = [];
    for (var i = 0; i < 7; i++) {
      for (var t = 0; t < 70; t++) {
        var c = cells[rnd(cells.length)];
        if (!c) continue;
        if (gridDist(c.x, c.y, m.anchor.x, m.anchor.y) > 9) continue;
        if (gridDist(c.x, c.y, m.anchor.x, m.anchor.y) < 2) continue;
        out.push({ x: c.x, y: c.y });
        break;
      }
    }
    m.patrol = out;
    m.pIdx = 0;
  }

  function monsterCanSee(m, t) {
    if (S.mode !== 'playing' || !player) return false;
    t = t || player;
    var d = gridDist(m.cx, m.cy, t.cx, t.cy);
    if (d > m.site) return false;
    if (m.type === 'prowler') return d <= m.site;
    return hasLine({ x: m.cx, y: m.cy }, { x: t.cx, y: t.cy }, maze);
  }

  // ---- perception -------------------------------------------------------
  // A beast notices the hero on its own clock and remembers a tile, never the
  // hero's live position. That is what keeps a pack from moving like a mirror:
  // each hunter notices late or early, walks to where it last sensed you, and
  // arrives from its own direction.
  var SENSE_MS = 210;

  function senseTarget(m, tgt, dt) {
    var vis = monsterCanSee(m, tgt);
    m.senseT -= dt;
    if (m.senseT > 0) return vis;
    m.senseT = SENSE_MS + rf() * 190;
    if (vis) {
      m.alert = 1;
      m.scent = { x: tgt.cx, y: tgt.cy };
      m.scentT = performance.now();
      m.memory = m.zombie ? 6000 : 2800;
    } else if (m.memory > 0) {
      m.memory -= SENSE_MS + 90;
      if (m.memory <= 0) { m.scent = null; m.alert = 0; m.path = null; }
    }
    return vis;
  }

  // How often a hunter is willing to reconsider its route. Slower than a hero
  // step on purpose: the beast commits to a plan and can be outplayed.
  function huntCadence(m) {
    if (m.zombie) return 640 + rnd(460);
    if (m.type === 'charger') return 480 + rnd(300);
    if (m.type === 'prowler') return 560 + rnd(360);
    return 700 + rnd(460);
  }

  // Walk to the remembered tile, but often pick a neighbouring tile instead:
  // that is how a stalker cuts a corner or a prowler tries to head you off
  // rather than trailing your exact footprints.
  function scentGoal(m) {
    var s = m.scent;
    if (!s) return null;
    var cut = m.zombie ? 0.30 : (m.type === 'prowler' ? 0.64 : (m.type === 'charger' ? 0.22 : 0.38));
    if (rf() < cut) {
      var opts = [];
      for (var i = 0; i < 4; i++) {
        var v = DIRV[DIRS[i]];
        var gx = s.x + v.x, gy = s.y + v.y;
        if (walkable(maze, gx, gy)) opts.push({ x: gx, y: gy });
      }
      if (opts.length) return opts[rnd(opts.length)];
    }
    return { x: s.x, y: s.y };
  }

  // Zombies in a co-op room spread across the whole party: whoever is closest
  // wins, so they never all pile onto the host. Solo keeps the old behaviour.
  function monsterTarget(m) {
    if (!m.zombie || !NET || !NET.isOnline()) return player;
    var best = player, bestD = gridDist(m.cx, m.cy, player.cx, player.cy);
    if (S.hp <= 0) bestD = 9999;
    for (var id in remotes) {
      if (!Object.prototype.hasOwnProperty.call(remotes, id)) continue;
      var r = remotes[id];
      if (r.dead) continue;
      var rc = Math.round(r.fx != null ? r.fx : r.cx);
      var rr = Math.round(r.fy != null ? r.fy : r.cy);
      var d = gridDist(m.cx, m.cy, rc, rr);
      if (d < bestD) { bestD = d; best = { cx: rc, cy: rr, id: id, remote: true }; }
    }
    return best;
  }

  function monsterStep(m, nx, ny, speedMs) {
    // Walls block EVERY mode. Previously this walkability test only ran for
    // online zombies, so a stale path or a rounding edge in a solo labyrinth
    // run could park a beast inside solid stone — the "divarların içindən
    // keçir" report. Player tiles are always open cells, so this check never
    // stops a legitimate bite step.
    if (!walkable(maze, nx, ny)) {
      m.path = null;
      m.moving = false;
      return;
    }
    if (m.zombie && NET && NET.isOnline()) {
      var blocked = false;
      for (var rid in remotes) {
        if (!Object.prototype.hasOwnProperty.call(remotes, rid)) continue;
        var rr0 = remotes[rid];
        if (rr0.dead) continue;
        if (Math.round(rr0.fx != null ? rr0.fx : rr0.cx) === nx &&
            Math.round(rr0.fy != null ? rr0.fy : rr0.cy) === ny) { blocked = true; break; }
      }
      if (blocked) {
        // another player is standing there: wait, never overlap them
        m.path = null;
        return;
      }
    }
    if (player && player.cx === nx && player.cy === ny) {
      // Landing on the hero is a wind-up, not an instant kill: this is the
      // window where the player gets to swing first.
      m.dir = dirBetween(m.cx, m.cy, nx, ny);
      m.state = 'strike';
      m.strikeT = 420;
      m.moving = false;
      m.path = null;
      return;
    }
    m.dir = dirBetween(m.cx, m.cy, nx, ny);
    m.ax = m.cx; m.ay = m.cy;
    m.cx = nx; m.cy = ny;
    m.moving = true;
    m.t = 0;
    // Every beast walks on its own rhythm (m.gait), so a pack circling the
    // hero never steps in lockstep with them or with each other.
    m.speedMs = Math.max(90, (speedMs || m.idleStep) * (m.gait || 1));
  }

  function followPath(m, speedMs) {
    if (!m.path || !m.path.length) return false;
    var nxt = m.path[0];
    if (!walkable(maze, nxt.x, nxt.y)) { m.path = null; return false; }
    if (gridDist(m.cx, m.cy, nxt.x, nxt.y) > 1) {
      m.path = pathTo(m.cx, m.cy, nxt.x, nxt.y);
      return false;
    }
    m.path.shift();
    monsterStep(m, nxt.x, nxt.y, speedMs);
    return true;
  }

  function chooseWander(m) {
    var opts = [];
    for (var i = 0; i < 4; i++) {
      var d = DIRS[i], v = DIRV[d];
      if (walkable(maze, m.cx + v.x, m.cy + v.y)) opts.push({ d: d, x: m.cx + v.x, y: m.cy + v.y });
    }
    if (!opts.length) return false;
    var back = OPP[m.dir];
    var fwd = opts.filter(function (o) { return o.d === m.dir; });
    var noBack = opts.filter(function (o) { return o.d !== back; });
    var pool = fwd.length && rf() < 0.55 ? fwd : (noBack.length ? noBack : opts);
    var o2 = pool[rnd(pool.length)];
    monsterStep(m, o2.x, o2.y, m.idleStep);
    return true;
  }

  function updateMonsters(dt) {
    if (!player) return;
    for (var i = 0; i < monsters.length; i++) {
      var m = monsters[i];

      m.anim += dt * 0.005;
      if (m.hitFlash > 0) m.hitFlash = Math.max(0, m.hitFlash - dt * 0.005);

      if (m.state === 'dead') {
        // Corpse fade is short. Once it is over the body must leave the array:
        // it used to stay forever, so every wave piled invisible monsters into
        // the render + AI loops (measured 311 -> 1213 over a few waves). That
        // growth is what made long runs stutter and eventually freeze.
        m.deadT += dt;
        if (m.deadT > 900) { monsters.splice(i, 1); i--; }
        continue;
      }

      // A body that somehow sits inside solid stone is pushed back out instead
      // of being rendered through the wall (the "divardan keçir" report).
      if (maze && !walkable(maze, Math.round(m.cx), Math.round(m.cy))) {
        var bx = m.ax != null ? m.ax : m.cx, by = m.ay != null ? m.ay : m.cy;
        if (walkable(maze, Math.round(bx), Math.round(by))) {
          m.cx = m.ax; m.cy = m.ay; m.fx = m.ax; m.fy = m.ay;
        } else {
          var spot = null;
          for (var nd = 0; nd < 4 && !spot; nd++) {
            var dv = DIRV[DIRS[nd]];
            if (walkable(maze, Math.round(m.cx) + dv.x, Math.round(m.cy) + dv.y)) {
              spot = { x: Math.round(m.cx) + dv.x, y: Math.round(m.cy) + dv.y };
            }
          }
          if (spot) { m.cx = spot.x; m.cy = spot.y; m.fx = spot.x; m.fy = spot.y; }
        }
        m.moving = false;
        m.path = null;
      }

      if (m.moving) {
        m.t += dt;
        var p = clamp(m.t / m.speedMs, 0, 1);
        m.fx = lerp(m.ax, m.cx, ease(p));
        m.fy = lerp(m.ay, m.cy, ease(p));
        if (p >= 1) {
          m.moving = false;
          m.fx = m.cx; m.fy = m.cy;
          if (m.state === 'dash') dashStep(m);
        }
        continue;
      }

      if (m.state === 'rest') {
        m.restT -= dt;
        if (m.restT <= 0) { m.state = 'idle'; m.wait = 200; }
        continue;
      }
      if (m.state === 'stagger') {
        // knocked back by a hit: brief, readable, stops the double-kill race
        m.staggerT -= dt;
        m.hitFlash = Math.max(m.hitFlash, 0.4);
        if (m.staggerT <= 0) { m.state = 'rest'; m.restT = 260; }
        continue;
      }
      if (m.state === 'strike') {
        m.strikeT -= dt;
        if (m.strikeT <= 0) { m.state = 'rest'; m.restT = 600; }
        continue;
      }
      if (m.attackCd > 0) m.attackCd -= dt;
      if (m.state === 'windup') {
        m.windT -= dt;
        if (m.windT <= 0) startCharge(m);
        continue;
      }
      if (m.state === 'dash') continue;

      var tgt = monsterTarget(m);
      var dPlayer = gridDist(m.cx, m.cy, tgt.cx, tgt.cy);
      var lit = !m.zombie && inBeam(m.cx, m.cy, dPlayer) && hasLine({ x: player.cx, y: player.cy }, { x: m.cx, y: m.cy }, maze);
      if (lit && m.type !== 'charger' && dPlayer <= 4.2) {
        m.dazzle = 850;
        m.memory = 0;
        if (m.state === 'hunt' || m.state === 'search') {
          m.state = 'retreat';
          m.retreatT = 700;
          m.path = pathTo(m.cx, m.cy, m.anchor.x, m.anchor.y);
        }
      }
      if (m.dazzle > 0) {
        m.dazzle -= dt;
        if (m.dazzle > 0) continue;
      }
      if (m.state === 'retreat') {
        m.retreatT -= dt;
        if (!m.path || m.retreatT <= 0) { m.state = 'search'; m.searchT = 1500; m.path = null; }
        else followPath(m, m.idleStep);
        continue;
      }

      var sees = senseTarget(m, tgt, dt);
      if (sees) {
        if (m.type === 'charger') {
          var aligned = (m.cx === tgt.cx || m.cy === tgt.cy);
          if (aligned && m.state !== 'windup' && m.state !== 'dash' && dPlayer <= 8 && dPlayer > 1) {
            m.state = 'windup';
            m.windT = 700;
            m.chargeDir = dirBetween(m.cx, m.cy, tgt.cx, tgt.cy);
            sfx('growl');
            continue;
          }
        }
        if (m.state !== 'hunt' && dPlayer > 1) {
          m.state = 'hunt';
          m.repathT = 0;
          m.path = null;
        }
      } else if (m.memory <= 0) {
        m.scent = null;
        m.alert = 0;
      }

      if (m.state === 'hunt') {
        // Adjoining the hero: face them and trade blows, never slide onto
        // their tile. A pack converging this close is the only moment the
        // beasts ever line up with the hero, and it lasts one beat.
        if (sees && dPlayer <= 1) {
          m.dir = dirBetween(m.cx, m.cy, tgt.cx, tgt.cy);
          m.path = null;
          continue;
        }
        m.repathT -= dt;
        if (m.repathT <= 0 || !m.path || !m.path.length) {
          var goal = m.scent ? scentGoal(m) : (sees ? { x: tgt.cx, y: tgt.cy } : null);
          m.path = goal ? pathTo(m.cx, m.cy, goal.x, goal.y) : null;
          m.repathT = huntCadence(m);
        }
        if (!followPath(m, m.huntStep)) {
          // no route to the remembered tile: sniff around like a confused animal
          if (m.scent && m.scentT && performance.now() - m.scentT > 2400) m.scent = null;
          chooseWander(m);
        }
        continue;
      }

      if (m.state === 'search') {
        m.searchT -= dt;
        m.lookT -= dt;
        if (m.lookT <= 0) { m.dir = pick(DIRS); m.lookT = 400 + rf() * 340; }
        if (m.searchT <= 0) {
          m.state = 'idle';
          m.anchor = { x: m.cx, y: m.cy };
          seedPatrol(m);
          m.path = null;
          m.wait = 300;
        }
        continue;
      }

      m.wait -= dt;
      if (m.wait > 0) continue;
      m.wait = m.type === 'prowler' ? 240 + rf() * 500 : 400 + rf() * 900;

      if ((m.type === 'prowler' || rf() < 0.45) && m.patrol.length) {
        if (!m.path || !m.path.length) {
          m.pIdx = (m.pIdx + 1) % m.patrol.length;
          var wp = m.patrol[m.pIdx];
          m.path = pathTo(m.cx, m.cy, wp.x, wp.y);
        }
        if (!followPath(m, m.idleStep)) chooseWander(m);
      } else {
        chooseWander(m);
      }
    }
  }

  function startCharge(m) {
    var v = DIRV[m.chargeDir];
    var nx = m.cx + v.x, ny = m.cy + v.y;
    if (!walkable(maze, nx, ny)) { m.state = 'rest'; m.restT = 700; return; }
    m.state = 'dash';
    m.dashLeft = 6;
    m.dashDir = m.chargeDir;
    sfx('dash');
    dashStep(m);
  }

  function dashStep(m) {
    var v = DIRV[m.dashDir];
    var nx = m.cx + v.x, ny = m.cy + v.y;
    if (!walkable(maze, nx, ny) || m.dashLeft <= 0 || (player && player.cx === nx && player.cy === ny)) {
      m.state = 'rest';
      m.restT = 800;
      cameraShake(3);
      return;
    }
    m.path = null;
    m.moving = true;
    m.t = 0;
    m.speedMs = 90;
    m.dir = m.dashDir;
    m.ax = m.cx; m.ay = m.cy;
    m.cx = nx; m.cy = ny;
    m.dashLeft--;
  }

  function inBeam(cx, cy, dist) {
    if (!player || S.battery <= 1) return false;
    if (dist > 5.4) return false;
    var ang = Math.atan2(isoY(cx, cy) - isoY(player.fx, player.fy), isoX(cx, cy) - isoX(player.fx, player.fy));
    var base = DIR_ANG[player.dir];
    var diff = Math.atan2(Math.sin(ang - base), Math.cos(ang - base));
    return Math.abs(diff) < 0.66;
  }

  // The host resolves zombie bites for the whole party; every player still
  // owns their own HP, so a remote hit is announced over the wire as 'dmg'.
  function checkRemoteBites() {
    if (!NET || !NET.isOnline() || !NET.isHost()) return;
    for (var i = 0; i < monsters.length; i++) {
      var m = monsters[i];
      if (m.state === 'dead' || m.state === 'stagger') continue;
      if (!m.zombie) continue;
      for (var id in remotes) {
        if (!Object.prototype.hasOwnProperty.call(remotes, id)) continue;
        var r = remotes[id];
        if (r.dead || r.hpRem <= 0) continue;
        var rx = Math.round(r.fx != null ? r.fx : r.cx);
        var ry = Math.round(r.fy != null ? r.fy : r.cy);
        var d = gridDist(m.cx, m.cy, rx, ry);
        var lunging = (m.state === 'dash' || m.state === 'strike' || m.state === 'windup');
        if (!(d <= 1 && (lunging || m.attackCd <= 0))) continue;
        netEvent({
          t: 'dmg', tg: id, dmg: Math.max(3, Math.round(m.zDmg || 6)),
          msg: (m.zName || 'Zombi') + ' səni dişlədi!'
        });
        m.attackCd = 3400 + rf() * 900;
        break;
      }
    }
  }

  function checkMonsters() {
    if (!player) return;
    // The host announces bites for the whole party, so this must run even when
    // the host itself is inside its own hit-immunity window — otherwise a
    // teammate standing next to a zombie never got hit.
    checkRemoteBites();
    if (invuln > 0 || S.hp <= 0) return;
    for (var i = 0; i < monsters.length; i++) {
      var m = monsters[i];
      if (m.state === 'dead' || m.state === 'stagger') continue;
      // A co-op guest owns its own HP, but the host is the only one that
      // resolves zombie bites — it announces them with a 'dmg' event. Running
      // the bite locally as well would double every hit.
      if (m.zombie && !isAuthority()) continue;
      var d = gridDist(m.cx, m.cy, player.cx, player.cy);
      var lunging = (m.state === 'dash' || m.state === 'strike' || m.state === 'windup');
      // A beast that merely shares the tile now gets a beat to be punished
      // instead of dealing a free, unavoidable hit the instant it lands.
      var touching = (d === 1 && (lunging || m.attackCd <= 0)) || (d === 0 && (lunging || m.attackCd <= 0));
      if (!touching) continue;
      var facing = true;
      if (d === 1) {
        var v = DIRV[m.dir];
        facing = (m.cx + v.x === player.cx && m.cy + v.y === player.cy);
      }
      if (!facing && !lunging) continue;
      var hitDmg = m.zombie ? Math.max(3, Math.round((m.zDmg || 6) * DIFF().dmg))
        : Math.round((m.elite ? 22 : 13) * DIFF().dmg);
      var hitMsg = m.zombie ? (m.zName + ' səni dişlədi!')
        : (m.type === 'charger' ? 'Zərbə endirdi!' : 'Qaranlıq canlısı!');
      damage(hitDmg, hitMsg);
      m.attackCd = 3400 + rf() * 900;
      m.moving = false;
      if (m.ax !== undefined) { m.cx = m.ax; m.cy = m.ay; m.fx = m.ax; m.fy = m.ay; }
      m.state = 'rest';
      m.restT = 1500 + rf() * 600;
      m.hitFlash = 0.5;
      m.path = null;
      cameraShake(9);
      return;
    }
  }

  function damage(amount, msg) {
    if (invuln > 0) return;
    invuln = 1.15;
    if (player) { player.invuln = invuln; player.hurtT = 0.22; }
    S.hp = Math.max(0, S.hp - amount);
    cameraShake(11);
    flash = 0.6;
    updateHud();
    addFeed(msg || 'Zərbə aldın', 'hurt');
    netEvent({ t: 'hurt', hp: S.hp });
    netPresence();
    floatText('-' + Math.round(amount), isoX(player.cx, player.cy), isoY(player.cx, player.cy) - 46, '#ff8f7a');
    if (S.hp <= 0) gameOver();
    else flashPrompt(msg || 'Diqqətli ol!', 1100);
  }

  // Difficulty is a live setting, so every spawn/damage call reads it here
  // instead of baking numbers in at load time.
  function DIFF() { return (typeof DIFFICULTY !== 'undefined' && DIFFICULTY[SET.difficulty]) || { hp: 1, dmg: 1, step: 1, spawn: 1 }; }

  function cameraShake(v) {
    if (SET && SET.shake === false) return;   // settings → ekran sarsıntısı
    shake = Math.max(shake, v);
  }

  // ---------------------------------------------------------- authority
  // In a room exactly one client simulates the beasts: the host. Everyone else
  // renders the host's snapshots. Offline play is always authoritative.
  function isAuthority() {
    if (!NET || !NET.isOnline()) return true;
    return NET.isHost();
  }

  // The room code *is* the seed, so every client walks the same dungeon with
  // zero negotiation. Solo runs get a random seed.

  // ---------------------------------------------------------- multiplayer glue
  var NET = window.SZNet || null;
  var netDirty = false, netPosT = 0, netSnapT = 0, netSlide = 0, netWorldT = 0;
  var lastBroadcast = { x: -1, y: -1, d: '', m: 0 };
  var pendingWorld = null;   // a joiner keeps the host's level/seed until play starts

  function netEvent(payload) {
    if (!NET || !NET.isOnline()) return;
    payload.i = NET.selfId;
    NET.sendEv(payload);
  }
  function netPresence() {
    if (!NET || !NET.isOnline()) return;
    NET.updatePresence({
      hp: Math.max(0, Math.round(S.hp)), lv: S.level,
      w: curWeaponKey(), dead: S.hp <= 0
    });
  }
  function addFeed(text, kind) {
    if (!elFeed) return;
    var d = document.createElement('div');
    d.className = 'feed-item' + (kind ? ' ' + kind : '');
    // callers may pass a pre-escaped <b> tag for the highlighted name, so the
    // feed uses innerHTML — every dynamic value in the string is escaped first
    d.innerHTML = text;
    elFeed.appendChild(d);
    while (elFeed.children.length > 5) elFeed.removeChild(elFeed.firstChild);
    setTimeout(function () {
      d.classList.add('fading');
      setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 600);
    }, 4200);
  }

  function ensureRemote(id, prof) {
    var r = remotes[id];
    if (r) {
      if (prof) {
        r.name = prof.name || r.name;
        r.color = prof.color || r.color;
        r.hp = typeof prof.hp === 'number' ? prof.hp : r.hp;
        r.hpRem = r.hp;
      }
      return r;
    }
    r = remotes[id] = {
      id: id,
      name: (prof && prof.name) || 'Oyunçu',
      color: (prof && prof.color) || '#67d5c1',
      hp: (prof && prof.hp) || 3,
      cx: maze ? maze.start.x : 1, cy: maze ? maze.start.y : 1,
      fx: maze ? maze.start.x : 1, fy: maze ? maze.start.y : 1,
      ax: maze ? maze.start.x : 1, ay: maze ? maze.start.y : 1,
      dir: 'down', frame: 0, anim: 0, moving: false, t: 0, walk: 0,
      stepMs: MOVE_MS, bump: 0, invuln: 0, lastAt: 0,
      hpRem: (prof && typeof prof.hp === 'number') ? prof.hp : 100
    };
    addFeed(r.name + ' qoşuldu', 'join');
    return r;
  }

  function onNetPos(d) {
    if (!d || !maze) return;
    var r = ensureRemote(d.i);
    if (d.i === NET.selfId) return;
    r.name = d.n || r.name;
    r.color = d.c || r.color;
    if (typeof d.h === 'number') r.hp = d.h;

    var nx = d.x | 0, ny = d.y | 0;
    if (nx === r.cx && ny === r.cy) {
      if (d.d) r.dir = d.d;
      return;
    }
    // only accept moves onto walkable neighbour cells (cheap sanity check)
    if (!walkable(maze, nx, ny)) return;
    if (gridDist(nx, ny, r.cx, r.cy) > 2) {
      r.cx = nx; r.cy = ny; r.fx = nx; r.fy = ny; r.moving = false;
    } else {
      r.ax = r.fx; r.ay = r.fy;
      r.cx = nx; r.cy = ny;
      r.moving = true;
      r.t = 0;
      r.stepMs = clamp(d.ms || MOVE_MS, 90, 400);
    }
    if (d.d) r.dir = d.d;
    r.lastAt = performance.now();
  }

  function onNetEv(d) {
    if (!d || !NET) return;
    if (d.i === NET.selfId) return;
    switch (d.t) {
      case 'chest':
        var c = null;
        for (var i = 0; i < chests.length; i++) {
          if (chests[i].cx === d.x && chests[i].cy === d.y) { c = chests[i]; break; }
        }
        if (c && !c.open) {
          c.open = true; c.openT = 0;
          spawnBurst('gold', c.cx, c.cy, 8);
        }
        break;
      case 'key':
        S.hasKey = true;
        sfx('key');
        flashPrompt('Komanda yoldaşı açarı tapdı!', 2200);
        addFeed('Açar tapıldı (komanda)', 'key');
        updateHud();
        break;
      case 'pick':
        for (var p = pickups.length - 1; p >= 0; p--) {
          if (pickups[p].cx === d.x && pickups[p].cy === d.y) { pickups.splice(p, 1); break; }
        }
        break;
      case 'trap':
        for (var t2 = 0; t2 < traps.length; t2++) {
          if (traps[t2].cx === d.x && traps[t2].cy === d.y) {
            traps[t2].cool = 2.2;
            traps[t2].seen = true;
            break;
          }
        }
        break;
      case 'kill':
        for (var m = 0; m < monsters.length; m++) {
          if (monsters[m].uid === d.u && monsters[m].state !== 'dead') {
            monsters[m].hp = 0;
            monsters[m].state = 'dead';
            monsters[m].deadT = 0;
            monsters[m].moving = false;
            spawnBurst('blood', monsters[m].cx, monsters[m].cy, 10);
            break;
          }
        }
        break;
      case 'hurt':
        addFeed('Komanda yoldaşı yaralandı', 'hurt');
        break;
      case 'shrine':
        var sx = shrineAt(d.x, d.y);
        if (sx && !sx.used) {
          sx.used = true;
          spawnBurst('gold', sx.cx, sx.cy, 12);
          addFeed('Komanda yoldaşı ziyarətgahdan istifadə etdi', 'level');
          updatePrompt();
        }
        break;
      case 'shot':
      case 'melee':
        var rr = remotes[d.i];
        if (rr) {
          rr.dir = d.d || rr.dir;
          var dv = DIRV[rr.dir];
          if (d.t === 'shot') {
            var mx2 = isoX(rr.fx, rr.fy) + dv.x * 32;
            var my2 = isoY(rr.fx, rr.fy) + dv.y * 16 - 28;
            spawnParticle('flash', mx2, my2, {
              spr: W[(WEAPONS[d.k] && WEAPONS[d.k].flash) || 'flashMed'],
              life: 0.13, size: 62, rot: DIR_ANG[rr.dir] + (dv.x ? 0 : Math.PI / 2)
            });
          }
        }
        break;
      case 'level':
        if (d.lv && d.lv !== S.level) {
          startLevel(d.lv, true);
          addFeed('Mərhələ ' + d.lv + ': komanda irəlilədi', 'level');
        }
        break;
      case 'req':
        if (NET.isHost()) broadcastSnapshot();
        break;
      case 'wreq':
        // a newcomer wants to know which floor the team is on
        if (NET.isHost() && S.mode === 'playing') {
          NET.sendEv({ t: 'world', i: NET.selfId, lv: S.level, seed: S.seed, key: S.hasKey ? 1 : 0 });
        }
        break;
      case 'world':
        pendingWorld = { level: d.lv || 1, seed: d.seed, hasKey: !!d.key };
        // if we are already walking a mismatched floor, follow the host now
        if (S.mode === 'playing' && d.lv && d.lv !== S.level) {
          startLevel(d.lv, true);
          addFeed('Mərhələ ' + d.lv + ': komanda irəlilədi', 'level');
        }
        zsLobbyChanged();
        break;
      case 'down':
        addFeed('Komanda yoldaşı yıxıldı', 'hurt');
        break;
      case 'pvp':
        if (d.tg === NET.selfId) {
          // someone else's hit landed on us: apply it locally, we own our HP
          var attacker = remotes[d.i];
          damage(Math.max(1, Math.round(d.dmg || 6)),
            (attacker ? attacker.name : 'Oyunçu') + ' səni vurdu!');
          cameraShake(6);
        } else if (remotes[d.tg] && d.tg !== NET.selfId) {
          remotes[d.tg].hpRem = Math.max(0, (remotes[d.tg].hpRem || S.maxHp) - (d.dmg || 6));
          spawnBurst('blood', remotes[d.tg].cx, remotes[d.tg].cy, 6);
        }
        break;
      case 'start':
        if (d && d.seed != null && S.mode !== 'playing' && S.mode !== 'paused') {
          beginRoomWorld(d);
          addFeed('Oyun başladı', 'level');
        } else if (d && d.seed != null) {
          // host relaunched while we were still on a finished run: follow
          beginRoomWorld(d);
        }
        break;
      case 'wave':
        if (S.zombie) {
          ZW.wave = Math.max(ZW.wave, d.n || 0);
          ZW.pending = d.c || ZW.pending;
          ZW.state = 'spawning';
          if (elLevel) elLevel.textContent = String(ZW.wave);
          showBanner('DALĞA ' + (d.n || 1) + (d.boss ? ' — HORD BAŞÇISI' : ''), 2600, true);
          sfx('wave');
          paintZombieHud(true);
        } else if (S.arena) {
          ARENA.wave = Math.max(ARENA.wave, d.n || 0);
          showBanner('DALĞA ' + (d.n || 1) + ' — sürü gəlir', 2600, true);
          paintArenaHud();
        }
        break;
      case 'wbreak':
        if (S.zombie) {
          ZW.state = 'break';
          ZW.breakUntil = performance.now() + (d.ms || Z_WAVE_BREAK_MS);
          showBanner('DALĞA ' + (d.n || 1) + ' TƏMİZLƏNDİ', 2400);
          paintZombieHud(true);
        }
        break;
      case 'zspawn':
        if (S.zombie && !isAuthority()) spawnRemoteZombie(d);
        break;
      case 'dmg':
        // authority reports a zombie landed on us: only we may change our HP
        if (S.zombie && d.dmg) {
          damage(Math.max(1, Math.round(d.dmg)), d.msg || 'Zombi səni dişlədi!');
        }
        break;
    }
  }

  function applySnapshot(d) {
    if (!d || !d.m || !Array.isArray(d.m)) return;
    for (var i = 0; i < d.m.length; i++) {
      var sm = d.m[i];
      var target = null;
      for (var j = 0; j < monsters.length; j++) {
        if (monsters[j].uid === sm.u) { target = monsters[j]; break; }
      }
      if (!target) continue;
      if (target.state === 'dead') continue;
      target.rx = sm.x; target.ry = sm.y;
      target.state = sm.s;
      target.hp = sm.h;
      if (sm.d) target.dir = sm.d;
      target.netTarget = true;
    }
  }

  function broadcastSnapshot() {
    if (!NET || !NET.isOnline() || !NET.isHost()) return;
    var out = [];
    for (var i = 0; i < monsters.length; i++) {
      var m = monsters[i];
      out.push({ u: m.uid, x: Math.round(m.cx * 100) / 100, y: Math.round(m.cy * 100) / 100, s: m.state, h: m.hp, d: m.dir });
    }
    NET.sendSnap({ m: out, lv: S.level });
  }

  function updateRemotes(dt) {
    for (var id in remotes) {
      if (!Object.prototype.hasOwnProperty.call(remotes, id)) continue;
      var r = remotes[id];
      if (r.moving) {
        r.t += dt;
        var p = clamp(r.t / r.stepMs, 0, 1);
        r.fx = lerp(r.ax, r.cx, ease(p));
        r.fy = lerp(r.ay, r.cy, ease(p));
        r.anim += dt;
        r.walk = p;
        r.frame = 1 + (Math.floor(p * 3) % 3);
        if (p >= 1) { r.moving = false; r.fx = r.cx; r.fy = r.cy; r.frame = 0; r.walk = 0; }
      } else {
        r.anim = 0;
        r.frame = 0;
        r.walk = 0;
      }
      // drop allies that went silent for a long time
      if (r.lastAt && performance.now() - r.lastAt > 20000) {
        addFeed(r.name + ' əlaqəni itirdi', 'leave');
        delete remotes[id];
      }
    }
  }

  function updateMonsterNetwork(dt) {
    if (!NET || !NET.isOnline()) return;
    if (NET.isHost()) {
      netSnapT += dt;
      if (netSnapT > 110) { netSnapT = 0; broadcastSnapshot(); }
    }
  }

  // Non-authority clients keep beasts alive visually but never step them:
  // positions come only from the host's snapshots.
  function updateClientMonsterAnim(dt) {
    for (var i = 0; i < monsters.length; i++) {
      var m = monsters[i];
      m.anim += dt * 0.005;
      if (m.hitFlash > 0) m.hitFlash = Math.max(0, m.hitFlash - dt * 0.005);
      if (m.state === 'dead') {
        m.deadT += dt;
        if (m.deadT > 900) { monsters.splice(i, 1); i--; }
        continue;
      }
      if (m.rx === undefined) continue;
      var k = 1 - Math.pow(0.0006, dt / 1000);
      m.fx = lerp(m.fx, m.rx, k);
      m.fy = lerp(m.fy, m.ry, k);
      m.cx = Math.round(m.fx);
      m.cy = Math.round(m.fy);
    }
  }

  function netTick(dt) {
    if (!NET || !NET.isOnline() || !player) return;
    netPosT += dt;
    var now = performance.now();
    var moved = lastBroadcast.x !== player.cx || lastBroadcast.y !== player.cy || lastBroadcast.d !== player.dir || lastBroadcast.m !== INV.idx;
    if (netPosT >= 95 && (moved || netDirty)) {
      netPosT = 0;
      netDirty = false;
      lastBroadcast = { x: player.cx, y: player.cy, d: player.dir, m: INV.idx };
      NET.sendPos({
        i: NET.selfId, x: player.cx, y: player.cy, d: player.dir,
        m: INV.idx, h: S.hp, ms: playerStepMs(),
        n: NET.name, c: NET.selfColor()
      });
    }
    if (now - netSlide > 2000) { netSlide = now; }
  }

  // ---------------------------------------------------------- open-field arena
  // Battle Royale: a wide desert field ringed by cliffs. Everyone spawns on a
  // different point of a circle, loots weapons out in the open, fights the other
  // players and, every so often, a horde that walks in from the cliffs.
  var ARENA = {
    wave: 0, nextWaveAt: 0, alive: 1, total: 1, over: false,
    spawns: [], waveN: 0, practice: false, win: false
  };
  var ARENA_SIZE = 45;          // cells per side, roughly three dungeon floors wide
  var WAVE_FIRST_MS = 40000;
  var WAVE_GAP_MS = 34000;
  var PRACTICE_WAVES = 6;
  var ARENA_WAVE_OVERRIDE = 0;   // QA only (?wavems=)

  function buildArena(seed) {
    RNG = mulberry32(hashSeed(seed >>> 0, 9187));
    var cols = ARENA_SIZE, rows = ARENA_SIZE;
    var g = new Uint8Array(cols * rows);
    var idx = function (x, y) { return y * cols + x; };
    var x, y;

    // ---- jagged cliff rim: two solid cells, then a broken third so the edge
    // reads as stone instead of a straight line
    for (y = 0; y < rows; y++) {
      for (x = 0; x < cols; x++) {
        var edge = Math.min(x, y, cols - 1 - x, rows - 1 - y);
        if (edge < 2) g[idx(x, y)] = 1;
        else if (edge < 4 && hash2(x * 3 + 1, y * 5 + 2) < 0.45) g[idx(x, y)] = 1;
      }
    }

    // ---- ruined compounds: short broken walls, always with a doorway
    var mid = cols >> 1;
    for (var c = 0; c < 34; c++) {
      var ax = 6 + rnd(cols - 13), ay = 6 + rnd(rows - 13);
      if (gridDist(ax, ay, mid, mid) < 3) continue;
      var len = 3 + rnd(5);
      var horiz = rf() < 0.5;
      var gapAt = 1 + rnd(len - 2);
      for (var s = 0; s < len; s++) {
        if (s === gapAt) continue;
        var wx = ax + (horiz ? s : 0), wy = ay + (horiz ? 0 : s);
        if (wx < 4 || wy < 4 || wx >= cols - 4 || wy >= rows - 4) continue;
        g[idx(wx, wy)] = 1;
      }
    }

    // ---- a broken aqueduct crossing the field, with two crossings
    var acRow = 8 + rnd(rows - 16);
    for (x = 6; x < cols - 6; x++) {
      if (x % 11 === 0 || x % 11 === 1) continue;   // broken spans: walk through
      if (hash2(x * 7 + 3, acRow * 11 + 5) < 0.16) continue;
      g[idx(x, acRow)] = 1;
    }

    // ---- one closed ring is never allowed to strand anybody: keep only what
    // the centre can reach
    var seen = bfsRaw(g, cols, rows, mid, mid);
    for (y = 1; y < rows - 1; y++) {
      for (x = 1; x < cols - 1; x++) {
        if (g[idx(x, y)] === 0 && seen[idx(x, y)] < 0) g[idx(x, y)] = 1;
      }
    }
    g[idx(mid, mid)] = 0;

    // ---- spawn ring: ten points around the middle, snapped onto open ground
    var spawns = [];
    for (var i = 0; i < 10; i++) {
      var ang = (i / 10) * Math.PI * 2 - Math.PI / 2;
      var sx = Math.round(mid + Math.cos(ang) * (cols * 0.33));
      var sy = Math.round(mid + Math.sin(ang) * (rows * 0.33));
      var spot = null;
      for (var rad = 0; rad < 7 && !spot; rad++) {
        for (var oy = -rad; oy <= rad && !spot; oy++) {
          for (var ox = -rad; ox <= rad && !spot; ox++) {
            var px = sx + ox, py = sy + oy;
            if (px > 3 && py > 3 && px < cols - 4 && py < rows - 4 && g[idx(px, py)] === 0) spot = { x: px, y: py };
          }
        }
      }
      spawns.push(spot || { x: mid, y: mid });
    }

    var dist = bfs(mkMaze(g, cols, rows, idx), mid, mid);
    var cells = [];
    for (y = 1; y < rows - 1; y++) {
      for (x = 1; x < cols - 1; x++) {
        if (g[idx(x, y)] !== 0) continue;
        var open = 0;
        if (g[idx(x + 1, y)] === 0) open++;
        if (g[idx(x - 1, y)] === 0) open++;
        if (g[idx(x, y + 1)] === 0) open++;
        if (g[idx(x, y - 1)] === 0) open++;
        cells.push({ x: x, y: y, d: dist[idx(x, y)], open: open });
      }
    }

    return {
      cols: cols, rows: rows, grid: g, idx: idx, dist: dist,
      start: spawns[0], exit: null, keyChest: null, arena: true,
      level: 0, cells: cells, seed: seed, spawns: spawns
    };
  }

  function mkMaze(g, cols, rows, idx) {
    return { cols: cols, rows: rows, grid: g, idx: idx };
  }

  function bfsRaw(g, cols, rows, sx, sy) {
    var idx = function (x, y) { return y * cols + x; };
    var d = new Int32Array(cols * rows).fill(-1);
    var q = [idx(sx, sy)];
    d[q[0]] = 0;
    var head = 0;
    while (head < q.length) {
      var cur = q[head++], cx = cur % cols, cy = (cur / cols) | 0;
      for (var i = 0; i < 4; i++) {
        var nx = cx + (i === 0 ? 1 : i === 1 ? -1 : 0);
        var ny = cy + (i === 2 ? 1 : i === 3 ? -1 : 0);
        if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
        var ni = idx(nx, ny);
        if (g[ni] !== 0 || d[ni] !== -1) continue;
        d[ni] = d[cur] + 1;
        q.push(ni);
      }
    }
    return d;
  }

  function populateArena() {
    var m = maze;
    var used = {};
    function take(minD, avoidSpawns) {
      for (var t = 0; t < 400; t++) {
        var c = m.cells[rnd(m.cells.length)];
        if (!c) continue;
        var k = c.x + ',' + c.y;
        if (used[k]) continue;
        if (avoidSpawns) {
          var nearSpawn = false;
          for (var s = 0; s < m.spawns.length; s++) {
            if (gridDist(c.x, c.y, m.spawns[s].x, m.spawns[s].y) < 3) { nearSpawn = true; break; }
          }
          if (nearSpawn) continue;
        }
        used[k] = 1;
        return c;
      }
      return null;
    }

    monsters = []; pickups = []; chests = []; traps = []; props = [];
    lurkers = []; projectiles = []; particles = []; floats = []; shrines = [];
    wild = [];

    // ---- ground: the whole field is open sand, all of it walkable-looking
    for (var gy = -5; gy < m.rows + 5; gy++) {
      for (var gx = -5; gx < m.cols + 5; gx++) {
        var inside = gx >= 0 && gy >= 0 && gx < m.cols && gy < m.rows;
        var h = hash2(gx * 7 + 3, gy * 11 + 5);
        if (inside) {
          wild.push({ gx: gx, gy: gy, kind: h < 0.72 ? 0 : (h < 0.86 ? 1 : 3), seed: h, fade: 0 });
        } else {
          var dEdge = Math.max(
            gx < 0 ? -gx : (gx >= m.cols ? gx - m.cols + 1 : 0),
            gy < 0 ? -gy : (gy >= m.rows ? gy - m.rows + 1 : 0));
          if (dEdge > 5) continue;
          wild.push({ gx: gx, gy: gy, kind: h < 0.5 ? 2 : 3, seed: h, fade: dEdge > 4 ? 1 : 0 });
        }
      }
    }

    // ---- palms, rocks and rubble out on the sand (walk-through, for looks)
    var natureProps = [N.treeGreen, N.treeAutumn, N.treeOrange, N.rockMoss, N.rockCluster,
      N.rockCluster2, N.rocksFlat, N.bush, N.fern, N.tallGrass, N.pillarStone,
      N.carvedPillar, N.rubble, N.stump, N.log, N.totem, N.obelisk];
    for (var np = 0; np < 150; np++) {
      var cp = take(1, true);
      if (!cp) break;
      var spr = pick(natureProps);
      var flat = (spr === N.rocksFlat || spr === N.rubble || spr === N.fern || spr === N.tallGrass);
      props.push({ cx: cp.x, cy: cp.y, sprNature: spr, flat: flat, twinkle: rf() * 6, arenaProp: true });
    }
    // a few lit braziers mark the compounds
    for (var br = 0; br < 6; br++) {
      var cb = take(2, true);
      if (!cb) break;
      props.push({ cx: cb.x, cy: cb.y, spr: P.brazier, flat: false, burn: true, twinkle: rf() * 6 });
    }

    // ---- loot: weapons everywhere, ammo and medkits between them
    var pool = shuffle(Object.keys(WEAPONS).filter(function (k) { return k !== STARTER; }));
    for (var i = 0; i < 16; i++) {
      var c = take(2, true); if (!c) break;
      chests.push({
        id: 'a' + c.x + '_' + c.y, cx: c.x, cy: c.y, open: false,
        kind: i < 11 ? 'weapon' : 'loot',
        weapon: i < 11 ? pool[i % pool.length] : null, openT: 0
      });
    }
    var ammoKinds = ['bolt', 'bullet', 'shell', 'flare'];
    for (var a = 0; a < 18; a++) {
      var ca = take(1, true); if (!ca) break;
      pickups.push({ cx: ca.x, cy: ca.y, type: 'ammo', ammo: pick(ammoKinds), t: rf() * 6, pop: 0 });
    }
    for (var p = 0; p < 12; p++) {
      var cq = take(1, true); if (!cq) break;
      pickups.push({ cx: cq.x, cy: cq.y, type: 'potion', t: rf() * 6, pop: 0 });
    }
    for (var b = 0; b < 6; b++) {
      var cbt = take(1, true); if (!cbt) break;
      pickups.push({ cx: cbt.x, cy: cbt.y, type: 'battery', t: rf() * 6, pop: 0 });
    }

    // ---- a handful of beasts already out on the sand
    var spawnCells = m.cells.filter(function (c) {
      return c.d > 6 && gridDist(c.x, c.y, m.spawns[0].x, m.spawns[0].y) > 6;
    });
    shuffle(spawnCells);
    var types = ['stalker', 'prowler', 'charger'];
    for (var mi = 0; mi < 4 && mi < spawnCells.length; mi++) {
      var cm = spawnCells[mi];
      if (used[cm.x + ',' + cm.y]) continue;
      used[cm.x + ',' + cm.y] = 1;
      monsters.push(makeMonster(types[mi % 3], cm.x, cm.y, mi, false));
    }

    explored = new Uint8Array(m.cols * m.rows);
    for (var e = 0; e < explored.length; e++) explored[e] = 1;   // no fog out in the open
  }

  // Wave spawning stays on the authority; clients get the snapshots.
  function spawnWave(n) {
    if (!maze || !maze.arena) return 0;
    var m = maze;
    var edges = m.cells.filter(function (c) {
      return c.x <= 5 || c.y <= 5 || c.x >= m.cols - 6 || c.y >= m.rows - 6;
    });
    shuffle(edges);
    var count = Math.min(2 + n, 9);
    var types = ['stalker', 'prowler', 'charger'];
    var made = 0;
    var baseUid = 9000 + n * 20;
    for (var i = 0; i < edges.length && made < count; i++) {
      var c = edges[i];
      var occupied = false;
      for (var j = 0; j < monsters.length; j++) {
        if (monsters[j].state !== 'dead' && monsters[j].cx === c.x && monsters[j].cy === c.y) { occupied = true; break; }
      }
      if (occupied) continue;
      var mm = makeMonster(types[(n + made) % 3], c.x, c.y, baseUid + made, n >= 3 && made === 0);
      mm.hp = Math.round(mm.hp * (1 + n * 0.14));
      mm.maxHp = mm.hp;
      mm.huntStep = Math.max(210, mm.huntStep - n * 8);
      monsters.push(mm);
      made++;
    }
    return made;
  }

  function arenaSpawnFor(slot) {
    if (!maze || !maze.spawns) return { x: 1, y: 1 };
    var pts = maze.spawns;
    return pts[((slot % pts.length) + pts.length) % pts.length];
  }

  function arenaSlot() {
    if (!NET || !NET.isOnline()) return 0;
    var ids = Object.keys(NET.players).concat([NET.selfId]).sort();
    var i = ids.indexOf(NET.selfId);
    return i < 0 ? 0 : i;
  }

  function startArena(opts) {
    opts = opts || {};
    audioCtx();
    S.arena = true;
    S.maxHp = 100;
    S.hp = 100;
    S.battery = 100;
    S.coins = 0;
    S.kills = 0;
    S.score = 0;
    S.time = 0;
    S.totalTime = 0;
    S.hasKey = false;
    S.combo = 0; S.comboT = 0; S.dmgBonus = 0; S.blessings = 0;
    S.level = 0;
    S.seed = opts.seed != null ? opts.seed : Math.floor(Math.random() * 2147483647);

    INV.weapons = [STARTER];
    INV.idx = 0;
    INV.ammo = { bolt: 0, bullet: 0, shell: 0, flare: 0, molotov: 0 };
    shootCd = 0;
    fireHeld = false;
    projectiles = []; particles = []; floats = [];
    remotes = {};

    maze = buildArena(S.seed);
    populateArena();
    BOTS = []; AIDROPS = [];
    populatePois();
    initZone();

    var slot = arenaSlot();
    var sp = arenaSpawnFor(slot);
    player = {
      cx: sp.x, cy: sp.y, fx: sp.x, fy: sp.y, ax: sp.x, ay: sp.y,
      dir: 'down', moving: false, t: 0, frame: 0, anim: 0, bump: 0, walk: 0,
      stepMs: MOVE_MS, invuln: 0, hurtT: 0
    };

    ARENA.practice = !(opts.online && NET && NET.isOnline());
    ARENA.wave = 0;
    ARENA.waveN = 0;
    ARENA.over = false;
    ARENA.win = false;
    ARENA.startAt = performance.now();
    ARENA.nextWaveAt = performance.now() + (ARENA_WAVE_OVERRIDE || WAVE_FIRST_MS);
    ARENA.total = Math.max(1, NET && NET.isOnline() ? NET.playerCount() : 1);
    ARENA.alive = ARENA.total;
    ARENA.eliminations = 0;

    for (var i = 0; i < monsters.length; i++) seedPatrol(monsters[i]);

    S.mode = 'playing';
    held = null; keys = {};
    invuln = 1.6;
    if (elHud) elHud.classList.add('visible');
    if (elTouch) elTouch.classList.remove('hidden');
    showScreen(null);
    if (elLevel) elLevel.textContent = '—';
    if (elTime) elTime.textContent = '0:00';
    updateHud();
    snapCamera();
    makeDust();
    updatePrompt();
    paintArenaHud();
    showBanner('Səhraya düşdün — silah tap və sağ qal', 3200);
    sfx('clear');
    if (NET && NET.isOnline() && !NET.isHost()) NET.requestSnapshot();
    netPresence();
    netDirty = true;
    pendingWorld = null;
  }

  var lastArenaLabel = '';
  function paintArenaHud() {
    var pill = document.getElementById('alive-pill');
    if (!pill) return;
    if (!S.arena || S.zombie) {
      if (lastArenaLabel !== '') { lastArenaLabel = ''; pill.classList.add('hidden'); }
      return;
    }
    if (pill.classList.contains('hidden')) pill.classList.remove('hidden');
    var alive = arenaAliveCount();
    var label = ARENA.practice
      ? ('Dalğa <b>' + Math.max(ARENA.wave, 0) + '/' + PRACTICE_WAVES + '</b>')
      : ('Sağ qalan: <b>' + alive + '</b> / ' + ARENA.total);
    if (label === lastArenaLabel) return;      // no layout work when nothing changed
    lastArenaLabel = label;
    pill.innerHTML = label;
  }

  function arenaAliveCount() {
    var alive = (S.mode === 'playing' || S.mode === 'paused') && S.hp > 0 ? 1 : 0;
    if (NET && NET.isOnline()) {
      NET.peerList().forEach(function (p) { if (!p.dead && (p.hp || 0) > 0) alive++; });
    }
    return alive;
  }

  var bannerTimer = null;
  function showBanner(text, ms, danger) {
    var b = document.getElementById('banner');
    if (!b) return;
    b.textContent = T(text);
    b.classList.remove('hidden');
    b.classList.toggle('danger', !!danger);
    requestAnimationFrame(function () { b.classList.add('show'); });
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(function () {
      b.classList.remove('show');
      setTimeout(function () { b.classList.add('hidden'); }, 260);
    }, ms || 2200);
  }

  function updateArena(dt) {
    if (!S.arena) return;
    var now = performance.now();

    // ---- waves (authority only: it owns the beasts)
    if (isAuthority() && !ARENA.over && now >= ARENA.nextWaveAt) {
      var n = ARENA.wave + 1;
      var made = spawnWave(n);
      ARENA.wave = n;
      ARENA.waveN = n;
      ARENA.nextWaveAt = now + (ARENA_WAVE_OVERRIDE ? ARENA_WAVE_OVERRIDE + 4000 : WAVE_GAP_MS);
      if (made > 0) {
        showBanner('DALĞA ' + n + ' — sürü gəlir', 3000, true);
        sfx('growl');
        addFeed('Dalğa ' + n + ': ' + made + ' canlı səhraya girdi', 'hurt');
        if (NET && NET.isOnline()) netEvent({ t: 'wave', n: n, c: made });
      }
      paintArenaHud();
    }

    // ---- practice run: surviving the last wave is the win
    if (ARENA.practice && !ARENA.over && ARENA.wave >= PRACTICE_WAVES) {
      var pending = 0;
      for (var i = 0; i < monsters.length; i++) {
        if (monsters[i].state !== 'dead') pending++;
      }
      if (!pending) arenaWin();
    }

    // ---- online: last one standing
    if (!ARENA.practice && !ARENA.over && NET && NET.isOnline() && ARENA.total > 1) {
      var alive = arenaAliveCount();
      if (S.hp <= 0) return;
      if (alive <= 1) arenaWin();
    }

    // ---- BR solo vs bots: the match is won when every bot is down.
    // The old build never checked this, so a solo Battle Royale could not be
    // finished no matter how many bots you killed.
    if (BR.solo && !ARENA.over && S.hp > 0) {
      if (BOTS.length && botsAlive() === 0) arenaWin();
    }

    paintArenaHud();
  }

  function arenaWin() {
    if (ARENA.over) return;
    ARENA.over = true;
    ARENA.win = true;
    S.mode = 'clear';
    sfx('clear');
    setText('clear-title', ARENA.practice ? 'SÜRÜ DƏF EDİLDİ' : 'SON SAĞ QALAN');
    setText('clear-sub', ARENA.practice
      ? 'Bütün dalğaları dəf etdin. Daha çox oyunçu ilə onlayn cəhd et.'
      : 'Səhrada tək sən qaldın.');
    setText('clear-level', ARENA.practice ? (PRACTICE_WAVES + ' dalğa') : (ARENA.total + ' oyunçu'));
    setText('clear-time', fmtTime(S.time));
    setText('clear-hp', Math.round(S.hp));
    setText('clear-coins', S.kills + ' öldürmə');
    var btn = document.getElementById('btn-next');
    if (btn) btn.textContent = 'ANA MENYU';
    if (BR.solo) brFinish(true);
    showScreen('clear');
    if (elHud) elHud.classList.remove('visible');
    if (elPrompt) elPrompt.classList.remove('show');
    fireHeld = false;
    if (NET && NET.isOnline()) netPresence();
  }

  function arenaEliminate(msg) {
    if (ARENA.over) return;
    ARENA.over = true;
    ARENA.win = false;
    S.mode = 'over';
    S.hp = 0;
    lastMode = S.zombie ? 'zombie' : 'br';
    setText('over-title', 'SƏHRADA YIXILDIN');
    setText('over-sub', msg || 'Səhra səni uddu.');
    setText('over-stat1-label', 'Dalğa');
    setText('over-level', ARENA.wave);
    setText('over-time', fmtTime(S.time));
    setText('over-stat3-label', 'Öldürmə');
    setText('over-coins', S.kills);
    if (BR.solo) brFinish(false, msg);
    showScreen('over');
    if (elHud) elHud.classList.remove('visible');
    if (elPrompt) elPrompt.classList.remove('show');
    fireHeld = false;
    sfx('hurt');
    netEvent({ t: 'down' });
    netPresence();
  }

  // ============================================================
  //  ZOMBİ DALĞALARI — endless survival waves on the battle royale map
  //  Each wave is larger, tougher and faster than the last; every fifth
  //  wave sends a brute (elite) and every tenth a horde boss.
  // ============================================================
  var ZW = {
    active: false, wave: 0, alive: 0, spawned: 0, pending: 0,
    waveStart: 0, breakUntil: 0, state: 'idle', kills: 0, best: 0,
    nextSpawn: 0, batch: 0, lastLabel: '', dmgBonus: 0, authority: true
  };
  // row = zombie archetype; cols = idle / walk A / walk B / attack
  // A walker must always be a beat slower than the hero (hero = MOVE_MS per
  // tile). Even the fastest archetype chases at ~1.6× the hero's step time, so
  // a player who keeps moving can always break away.
  var ZOMBIE_TYPES = [
    { key: 'miner', name: 'Mədənçi', row: 0, hp: 22, step: 470, dmg: 7, sight: 9, scale: 1.00, gold: 6 },
    { key: 'rotter', name: 'Çürük', row: 1, hp: 16, step: 440, dmg: 5, sight: 10, scale: 0.96, gold: 5 },
    { key: 'trooper', name: 'Zirehli', row: 2, hp: 46, step: 560, dmg: 10, sight: 8, scale: 1.02, gold: 11 },
    { key: 'toxic', name: 'Toksik', row: 3, hp: 32, step: 500, dmg: 8, sight: 9, scale: 0.98, gold: 8 }
  ];
  var Z_WAVE_BREAK_MS = 5200;

  function zombieType(i) { return ZOMBIE_TYPES[((i % ZOMBIE_TYPES.length) + ZOMBIE_TYPES.length) % ZOMBIE_TYPES.length]; }

  // wave n -> how many walkers, how hard each one hits
  function zombieWaveSize(n) { return Math.round(Math.min(9 + n * 4, 38) * DIFF().spawn); }
  function zombieWaveHpMul(n) { return Math.pow(1.135, n - 1); }
  function zombieWaveSpeed(n) { return Math.max(0.82, 1 - (n - 1) * 0.012); }

  function spawnZombie(dir) {
    if (!maze || !player) return null;
    var m = maze;
    var px = player.cx, py = player.cy;
    var cx = 0, cy = 0, ok = false;
    for (var tries = 0; tries < 90 && !ok; tries++) {
      var ang = rf() * Math.PI * 2;
      // spawn on a ring around the player: close enough to matter, far enough to see
      var rad = 7.5 + rf() * 5.5;
      cx = Math.round(px + Math.cos(ang) * rad);
      cy = Math.round(py + Math.sin(ang) * rad * 0.92);
      if (cx < 3 || cy < 3 || cx >= m.cols - 3 || cy >= m.rows - 3) continue;
      if (!walkable(m, cx, cy)) continue;
      var occupied = false;
      for (var q = 0; q < monsters.length; q++) {
        if (monsters[q].state !== 'dead' && monsters[q].cx === cx && monsters[q].cy === cy) { occupied = true; break; }
      }
      if (occupied) continue;
      ok = true;
    }
    if (!ok) return null;

    var n = Math.max(1, ZW.wave);
    var tp = zombieType(ZW.batch + ZW.spawned);
    var brute = (n % 5 === 0) && (ZW.spawned === 0);
    var hp = Math.round(tp.hp * zombieWaveHpMul(n) * (brute ? 4.2 : 1));
    var mons = makeMonster('stalker', cx, cy, 40000 + (ZW.spawned += 1), brute);
    // repurpose the entity for a walking zombie
    mons.zombie = true;
    mons.zRow = tp.row;
    mons.zName = tp.name;
    mons.zScale = tp.scale * (brute ? 1.42 : 1);
    mons.zDmg = Math.round(tp.dmg * (1 + (n - 1) * 0.13) * (brute ? 1.9 : 1));
    mons.zGold = tp.gold + Math.floor(n * 0.7);
    mons.hp = hp;
    mons.maxHp = hp;
    mons.site = Math.max(6, tp.sight + n * 0.12);
    mons.idleStep = tp.step * zombieWaveSpeed(n);
    mons.huntStep = tp.step * 0.82 * zombieWaveSpeed(n) * (brute ? 1.1 : 1);
    mons.state = 'hunt';                 // zombies always know roughly where you are
    mons.memory = 4000;
    mons.scent = { x: px, y: py };
    mons.scentT = performance.now();
    mons.alert = 1;
    mons.dir = dirBetween(cx, cy, px, py);
    mons.anim = rf() * 4;
    monsters.push(mons);
    // the host owns the horde: tell every client to add the same walker
    if (NET && NET.isOnline() && NET.isHost()) {
      netEvent({ t: 'zspawn', u: mons.uid, x: cx, y: cy, r: tp.row, nm: tp.name, sc: mons.zScale });
    }
    return mons;
  }

  // Client side of 'zspawn': build a purely visual walker that follows the
  // host's snapshots (it never steps, never deals damage locally).
  function spawnRemoteZombie(d) {
    if (!maze || !d) return null;
    for (var i = 0; i < monsters.length; i++) {
      if (monsters[i].uid === d.u) return monsters[i];
    }
    var mons = makeMonster('stalker', d.x | 0, d.y | 0, d.u, false);
    mons.zombie = true;
    mons.zRow = clamp(d.r || 0, 0, 3);
    mons.zName = d.nm || 'Zombi';
    mons.zScale = d.sc || 1;
    mons.state = 'hunt';
    mons.rx = mons.cx; mons.ry = mons.cy;
    mons.netTarget = true;
    monsters.push(mons);
    return mons;
  }

  function countZombies() {
    var n = 0;
    for (var i = 0; i < monsters.length; i++) {
      if (monsters[i].zombie && monsters[i].state !== 'dead') n++;
    }
    return n;
  }

  function startZombieRun(opts) {
    opts = opts || {};
    lastMode = 'zombie';
    var onlineRun = !!(opts.online && NET && NET.isOnline());
    startArena({
      seed: opts.seed != null ? opts.seed : Math.floor(Math.random() * 2147483647),
      online: onlineRun
    });
    ARENA.practice = false;
    BR.solo = false;
    BR.bots = 0;
    BOTS = [];
    AIDROPS = [];
    // survival, not a shrinking ring: the whole map stays open
    ARENA.nextWaveAt = performance.now() + 1e9;
    ZONE.active = false;
    S.arena = true;
    S.zombie = true;
    S.armor = 0;
    S.maxHp = 100;
    S.hp = 100;
    S.armor = 0;
    S.zombieKills = 0;
    monsters = [];
    ZW.active = true;
    ZW.wave = 0;
    ZW.alive = 0;
    ZW.spawned = 0;
    ZW.pending = 0;
    ZW.state = 'break';
    ZW.kills = 0;
    ZW.dmgBonus = 0;
    ZW.breakUntil = performance.now() + 3400;
    ZW.nextSpawn = 0;
    ZW.batch = 0;
    ZW.lastLabel = '';
    ZW.authority = isAuthority();

    // a starting loadout so wave 1 is a fight, not a scramble
    if (SAVE.perk === 'tough') { S.maxHp = 125; S.hp = 125; }
    if (SAVE.perk === 'swift' && player) player.stepMs = Math.round(MOVE_MS * 0.9);
    var startWeapon = (SAVE.weapon && WEAPONS[SAVE.weapon]) ? SAVE.weapon : 'machete';
    INV.weapons = [startWeapon];
    INV.idx = 0;
    INV.ammo = { bolt: 0, bullet: 0, shell: 0, flare: 0, molotov: 0 };
    if (WEAPONS[startWeapon].ammo) INV.ammo[WEAPONS[startWeapon].ammo] = 18;
    giveWeapon('revolver');
    INV.ammo.bullet = Math.max(INV.ammo.bullet || 0, 24);
    updateWeaponBar();

    if (elLevel) elLevel.textContent = '0';
    showBanner('ZOMBİ DALĞALARI — hazır ol', 2600);
    addFeed('Dalğalar başlayır. Sağ qal!', 'level');
    paintZombieHud();
    playMusic('battle');
  }

  function startZombieWave() {
    if (!ZW.active || ARENA.over) return;
    ZW.wave += 1;
    ZW.state = 'spawning';
    ZW.spawned = 0;
    ZW.pending = zombieWaveSize(ZW.wave);
    ZW.batch = ZW.wave * 7;
    ZW.nextSpawn = 0;
    ZW.waveStart = performance.now();
    if (elLevel) elLevel.textContent = String(ZW.wave);
    var boss = ZW.wave % 10 === 0;
    showBanner(boss ? ('DALĞA ' + ZW.wave + ' — HORD BAŞÇISI') : ('DALĞA ' + ZW.wave), boss ? 3400 : 2200, true);
    addFeed('Dalğa ' + ZW.wave + ': ' + ZW.pending + ' zombi', 'hurt');
    sfx('wave');
    playMusic('battle');
    paintZombieHud(true);
    if (NET && NET.isOnline() && NET.isHost()) {
      netEvent({ t: 'wave', n: ZW.wave, c: ZW.pending, boss: boss });
    }
  }

  function endZombieWave() {
    ZW.state = 'break';
    ZW.breakUntil = performance.now() + Z_WAVE_BREAK_MS;
    // surviving a wave is worth something: partial heal + ammo top-up
    var heal = Math.min(S.maxHp - S.hp, 18 + ZW.wave * 2);
    if (heal > 0) {
      S.hp += heal;
      floatText('+' + Math.round(heal), isoX(player.cx, player.cy), isoY(player.cx, player.cy) - 46, '#a6ea4a');
    }
    INV.ammo.bullet = Math.min(AMMO_MAX.bullet, (INV.ammo.bullet || 0) + 10);
    S.coins += 20 + ZW.wave * 6;
    if (ZW.wave > ZW.best) ZW.best = ZW.wave;
    if (ZW.wave > (SAVE.bestWave || 0)) { SAVE.bestWave = ZW.wave; saveSave(); }
    showBanner('DALĞA ' + ZW.wave + ' TƏMİZLƏNDİ — ' + Math.ceil(Z_WAVE_BREAK_MS / 1000) + 's fasilə', 2600);
    addFeed('Dalğa ' + ZW.wave + ' bitdi. Can bərpa olundu.', 'level');
    sfx('clear');
    updateHud();
    paintZombieHud(true);
    var best = document.getElementById('best-wave');
    if (best) best.textContent = String(Math.max(ZW.best, SAVE.bestWave || 0));
    if (NET && NET.isOnline() && NET.isHost()) {
      netEvent({ t: 'wbreak', n: ZW.wave, ms: Z_WAVE_BREAK_MS });
    }
  }

  function updateZombies(dt) {
    if (!ZW.active || !S.zombie || ARENA.over) return;
    var now = performance.now();
    ZW.authority = isAuthority();

    // A guest in a co-op room never invents waves: the host announces them
    // ('wave' / 'wbreak' / 'zspawn') and snapshots keep positions in step.
    if (!ZW.authority) {
      ZW.alive = countZombies();
      paintZombieHud();
      return;
    }

    if (ZW.state === 'break') {
      if (now >= ZW.breakUntil) startZombieWave();
      paintZombieHud();
      return;
    }

    if (ZW.state === 'spawning') {
      ZW.nextSpawn -= dt;
      if (ZW.nextSpawn <= 0 && ZW.spawned < ZW.pending) {
        spawnZombie();
        ZW.nextSpawn = Math.max(90, 340 - ZW.wave * 8);
      }
      if (ZW.spawned >= ZW.pending) ZW.state = 'fighting';
    }

    ZW.alive = countZombies();
    if (ZW.state === 'fighting' && ZW.alive === 0) endZombieWave();
    paintZombieHud();
  }

  function paintZombieHud() {
    var pill = document.getElementById('zombie-pill');
    if (!pill) return;
    if (!S.zombie) {
      if (!pill.classList.contains('hidden')) pill.classList.add('hidden');
      return;
    }
    if (pill.classList.contains('hidden')) pill.classList.remove('hidden');
    var rem = ZW.state === 'break' ? 0 : Math.max(0, ZW.alive);
    var label = 'D' + ZW.wave + '|' + rem + '|' + ZW.state;
    if (label === ZW.lastLabel) return;
    ZW.lastLabel = label;
    var cnt = document.getElementById('zombie-count');
    if (cnt) cnt.textContent = String(ZW.state === 'break' ? '—' : rem);
    pill.classList.toggle('spike', ZW.state === 'break' || ZW.alive > 22);
    pill.title = ZW.state === 'break'
      ? ('Dalğa ' + (ZW.wave + 1) + ' gəlir')
      : ('Qalan zombi: ' + rem);
  }

  function stopZombieRun() {
    ZW.active = false;
    S.zombie = false;
    ZW.state = 'idle';
    var pill = document.getElementById('zombie-pill');
    if (pill) pill.classList.add('hidden');
  }

  function zombieGameOver(msg) {
    if (ARENA.over) return;
    ARENA.over = true;
    ARENA.win = false;
    S.mode = 'over';
    S.hp = 0;
    lastMode = 'zombie';
    stopZombieRun();
    var wave = Math.max(1, ZW.wave);
    var gold = 30 + ZW.kills * 12 + wave * 14;
    BR.reward = gold;
    addGold(gold);
    SAVE.runs = (SAVE.runs || 0) + 1;
    if (wave > (SAVE.bestWave || 0)) SAVE.bestWave = wave;
    saveSave();
    setText('over-title', 'ZOMBİLƏR SƏNİ UDDU');
    setText('over-sub', msg || 'Dalğa ' + wave + ' səni dayandırdı.');
    setText('over-stat1-label', 'Dalğa');
    setText('over-level', wave);
    setText('over-stat3-label', 'Öldürmə');
    setText('over-coins', ZW.kills);
    showReward('over-reward', gold);
    showScreen('over');
    if (elHud) elHud.classList.remove('visible');
    if (elPrompt) elPrompt.classList.remove('show');
    fireHeld = false;
    sfx('hurt');
    playMusic('menu');
  }

  // ---------------------------------------------------------- audio
  var AC = null;
  function audioCtx() {
    if (!AC) {
      try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { AC = null; }
    }
    return AC;
  }
  function tone(f0, f1, dur, type, gain, delay) {
    var ac = audioCtx();
    if (!ac) return;
    if (ac.state === 'suspended') ac.resume();
    var now = ac.currentTime + (delay || 0);
    var o = ac.createOscillator(), g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, now);
    o.frequency.exponentialRampToValueAtTime(Math.max(30, f1), now + dur);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(gain, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    o.connect(g); g.connect(ac.destination);
    o.start(now);
    o.stop(now + dur + 0.03);
  }
  function noiseBurst(dur, gain, filterHz) {
    var ac = audioCtx();
    if (!ac) return;
    var len = Math.floor(ac.sampleRate * dur);
    var buf = ac.createBuffer(1, len, ac.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = ac.createBufferSource();
    src.buffer = buf;
    var bp = ac.createBiquadFilter();
    bp.type = 'lowpass';
    bp.frequency.value = filterHz || 1200;
    var g = ac.createGain();
    g.gain.value = gain;
    src.connect(bp); bp.connect(g); g.connect(ac.destination);
    src.start();
  }
  function sfx(kind) {
    if (!S.soundOn) return;
    switch (kind) {
      case 'key': tone(660, 990, 0.16, 'triangle', 0.15); tone(990, 1320, 0.26, 'triangle', 0.11, 0.11); break;
      case 'pickup': tone(720, 1180, 0.16, 'sine', 0.12); break;
      case 'coin': tone(1180, 1560, 0.09, 'square', 0.05); tone(1560, 1980, 0.1, 'square', 0.04, 0.06); break;
      case 'heal': tone(520, 880, 0.28, 'sine', 0.11); break;
      case 'hurt': tone(240, 70, 0.32, 'sawtooth', 0.12); break;
      case 'spike': tone(320, 90, 0.18, 'square', 0.085); break;
      case 'clear': tone(420, 660, 0.2, 'triangle', 0.12); tone(660, 990, 0.3, 'triangle', 0.1, 0.14); tone(880, 1320, 0.36, 'triangle', 0.085, 0.28); break;
      case 'locked': tone(150, 110, 0.18, 'square', 0.085); break;
      case 'bump': tone(88, 58, 0.07, 'sine', 0.04); break;
      case 'open': tone(180, 300, 0.22, 'sawtooth', 0.06); break;
      case 'growl': tone(120, 62, 0.42, 'sawtooth', 0.07); break;
      case 'dash': tone(420, 120, 0.22, 'sawtooth', 0.065); break;
      case 'swing': noiseBurst(0.14, 0.05, 900); break;
      case 'hit': noiseBurst(0.13, 0.09, 500); tone(180, 70, 0.14, 'square', 0.06); break;
      case 'shot': noiseBurst(0.16, 0.1, 2600); tone(420, 90, 0.15, 'sawtooth', 0.07); break;
      case 'shotgun': noiseBurst(0.28, 0.14, 1800); tone(220, 60, 0.28, 'sawtooth', 0.09); break;
      case 'flare': noiseBurst(0.2, 0.07, 3000); tone(900, 1400, 0.2, 'sine', 0.06); break;
      case 'boom': noiseBurst(0.42, 0.16, 700); tone(150, 40, 0.4, 'sawtooth', 0.1); break;
      case 'kill': tone(300, 80, 0.3, 'triangle', 0.09); break;
      case 'wave':
        tone(70, 44, 0.55, 'sawtooth', 0.13);
        tone(140, 88, 0.4, 'square', 0.06, 0.08);
        tone(210, 120, 0.3, 'triangle', 0.05, 0.16);
        break;
      default: noiseBurst(0.1, 0.04, 800);
    }
  }
  function toggleSound() {
    S.soundOn = !S.soundOn;
    var b = document.getElementById('btn-sound');
    if (b) b.classList.toggle('off', !S.soundOn);
    if (b) b.textContent = S.soundOn ? '♪' : '✕';
    if (S.soundOn) { sfx('pickup'); startMusic(); }
    else stopMusic();
  }

  function toggleFullscreen() {
    var el = document.documentElement;
    var active = document.fullscreenElement || document.webkitFullscreenElement;
    try {
      if (!active) {
        if (el.requestFullscreen) el.requestFullscreen();
        else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
      } else {
        if (document.exitFullscreen) document.exitFullscreen();
        else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
      }
    } catch (e) { /* an unfocused tab may refuse: never break the lobby for it */ }
  }

  // ============================================================
  //  MUSIC — a small procedural score, no audio files.
  //  Two moods (menu / battle) built from a bass line, an arpeggio and a
  //  soft pad. Everything is scheduled a bar ahead so it never stutters.
  // ============================================================
  var MUS = {
    on: false, mood: 'menu', timer: null, master: null, nextBar: 0, step: 0,
    vol: 0.16, ready: false
  };
  var MUS_SCALE = [0, 3, 5, 7, 10];             // minor pentatonic
  var MUS_ROOTS = { menu: 55, battle: 46 };      // A1 / A#1-ish roots

  function musicMaster() {
    var ac = audioCtx();
    if (!ac) return null;
    if (!MUS.master) {
      MUS.master = ac.createGain();
      MUS.master.gain.value = 0;
      var comp = ac.createDynamicsCompressor();
      comp.threshold.value = -18;
      comp.knee.value = 22;
      comp.ratio.value = 6;
      comp.connect(ac.destination);
      MUS.master.connect(comp);
    }
    return MUS.master;
  }

  function noteFreq(semitone, root) {
    return root * Math.pow(2, semitone / 12);
  }

  // A single synthesised voice with its own envelope — cheap and always in tune
  function musVoice(ac, out, freq, dur, type, gain, attack, release, detune) {
    var o = ac.createOscillator();
    var g = ac.createGain();
    o.type = type || 'sine';
    o.frequency.value = freq;
    if (detune) o.detune.value = detune;
    var t = ac.currentTime;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + (attack || 0.01));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + (release || 0.2));
    o.connect(g); g.connect(out);
    o.start(t);
    o.stop(t + dur + (release || 0.2) + 0.05);
  }

  function musNoise(ac, out, dur, gain, hz, q) {
    var len = Math.max(1, Math.floor(ac.sampleRate * dur));
    var buf = ac.createBuffer(1, len, ac.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = ac.createBufferSource();
    src.buffer = buf;
    var bp = ac.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = hz || 1200;
    bp.Q.value = q || 1.1;
    var g = ac.createGain();
    g.gain.value = gain;
    src.connect(bp); bp.connect(g); g.connect(out);
    src.start();
    return src;
  }

  // one 2-second bar; drums + bass + arp
  function musBar(mood) {
    var ac = audioCtx();
    var out = musicMaster();
    if (!ac || !out) return;
    var battle = mood === 'battle';
    var root = battle ? 43.65 : 55.0;             // F1 / A1
    var bpm = battle ? 132 : 88;
    var beat = 60 / bpm;
    var bar = beat * 4;
    var t0 = ac.currentTime + 0.04;

    // ---- bass: root, root, fifth, minor seventh
    var bassSeq = battle ? [0, 0, 7, 0, 3, 0, 5, 7] : [0, 0, 0, 3, 0, 0, 5, 3];
    var div = bar / bassSeq.length;
    for (var b = 0; b < bassSeq.length; b++) {
      var f = noteFreq(bassSeq[b], root);
      var g = battle ? 0.22 : 0.14;
      var o = ac.createOscillator(), gn = ac.createGain();
      o.type = battle ? 'sawtooth' : 'triangle';
      o.frequency.value = f;
      gn.gain.setValueAtTime(0.0001, t0 + b * div);
      gn.gain.linearRampToValueAtTime(g, t0 + b * div + 0.02);
      gn.gain.exponentialRampToValueAtTime(0.0001, t0 + b * div + div * 0.92);
      // gentle low-pass keeps the saw from biting
      var lp = ac.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = battle ? 420 : 300;
      o.connect(lp); lp.connect(gn); gn.connect(out);
      o.start(t0 + b * div);
      o.stop(t0 + b * div + div);
    }

    // ---- arp / melody: pentatonic sparkle on top
    var arp = battle ? [12, 15, 19, 22, 19, 15, 12, 10] : [12, 15, 19, 15, 12, 10, 12, 15];
    var astep = bar / arp.length;
    for (var a = 0; a < arp.length; a++) {
      if (!battle && a % 2) continue;             // sparser in the menu
      var af = noteFreq(arp[a], root * 2);
      var ag = ac.createGain();
      ag.gain.setValueAtTime(0.0001, t0 + a * astep);
      ag.gain.linearRampToValueAtTime(battle ? 0.045 : 0.035, t0 + a * astep + 0.01);
      ag.gain.exponentialRampToValueAtTime(0.0001, t0 + a * astep + astep * 1.5);
      var ao = ac.createOscillator();
      ao.type = battle ? 'square' : 'sine';
      ao.frequency.value = af;
      var af2 = ac.createBiquadFilter();
      af2.type = 'lowpass';
      af2.frequency.value = 2600;
      ao.connect(af2); af2.connect(ag); ag.connect(out);
      ao.start(t0 + a * astep);
      ao.stop(t0 + a * astep + astep * 1.8);
    }

    // ---- pad: two detuned sines holding the chord
    if (MUS.pad !== false) {
      var padNotes = battle ? [0, 3, 7] : [0, 7, 12];
      for (var p = 0; p < padNotes.length; p++) {
        var po = ac.createOscillator(), pg = ac.createGain();
        po.type = 'sine';
        po.frequency.value = noteFreq(padNotes[p] + 12, root);
        po.detune.value = (p - 1) * 6;
        pg.gain.setValueAtTime(0.0001, t0);
        pg.gain.linearRampToValueAtTime(battle ? 0.030 : 0.026, t0 + 0.6);
        pg.gain.linearRampToValueAtTime(0.0001, t0 + bar);
        po.connect(pg); pg.connect(out);
        po.start(t0); po.stop(t0 + bar + 0.1);
      }
    }

    // ---- percussion
    var kicks = battle ? [0, 0.75, 1.5, 2.25, 3, 3.5] : [0, 1.5];
    for (var k = 0; k < kicks.length; k++) {
      var kt = t0 + kicks[k] * beat;
      var ko = ac.createOscillator(), kg = ac.createGain();
      ko.type = 'sine';
      ko.frequency.setValueAtTime(120, kt);
      ko.frequency.exponentialRampToValueAtTime(38, kt + 0.16);
      kg.gain.setValueAtTime(battle ? 0.34 : 0.22, kt);
      kg.gain.exponentialRampToValueAtTime(0.0001, kt + 0.22);
      ko.connect(kg); kg.connect(out);
      ko.start(kt); ko.stop(kt + 0.26);
    }
    if (battle) {
      for (var h = 0; h < 8; h++) {
        var ht = t0 + h * (beat / 2);
        var hg = ac.createGain();
        hg.gain.setValueAtTime(h % 2 ? 0.035 : 0.05, ht);
        hg.gain.exponentialRampToValueAtTime(0.0001, ht + 0.05);
        var hf = ac.createBiquadFilter();
        hf.type = 'highpass';
        hf.frequency.value = 5200;
        var hn = ac.createBufferSource();
        var hlen = Math.floor(ac.sampleRate * 0.05);
        var hbuf = ac.createBuffer(1, hlen, ac.sampleRate);
        var hd = hbuf.getChannelData(0);
        for (var z = 0; z < hlen; z++) hd[z] = Math.random() * 2 - 1;
        hn.buffer = hbuf;
        hn.connect(hf); hf.connect(hg); hg.connect(out);
        hn.start(ht);
      }
    }
    MUS.step++;
  }

  function musicLoop() {
    if (!MUS.on) return;
    var ac = audioCtx();
    if (!ac) { MUS.timer = setTimeout(musicLoop, 1000); return; }
    // schedule while there is headroom in the audio clock
    if (ac.state === 'running') {
      if (perfNow() >= MUS.nextBar) {
        musBar(MUS.mood);
        MUS.nextBar = perfNow() + (MUS.mood === 'battle' ? 1820 : 2500);
      }
    }
    MUS.timer = setTimeout(musicLoop, 220);
  }

  function perfNow() { return (window.performance && performance.now) ? performance.now() : Date.now(); }

  function startMusic() {
    if (!S.soundOn) return;
    var ac = audioCtx();
    if (!ac) return;
    if (ac.state === 'suspended') ac.resume();
    var out = musicMaster();
    if (!out) return;
    MUS.on = true;
    try {
      out.gain.cancelScheduledValues(ac.currentTime);
      out.gain.setValueAtTime(Math.max(0.0001, out.gain.value), ac.currentTime);
      out.gain.linearRampToValueAtTime(MUS.vol, ac.currentTime + 1.2);
    } catch (e) { }
    if (!MUS.timer) {
      MUS.nextBar = 0;
      musicLoop();
    }
    var b = document.getElementById('btn-lobby-sound');
    if (b) b.classList.remove('off');
  }

  function stopMusic() {
    MUS.on = false;
    if (MUS.timer) { clearTimeout(MUS.timer); MUS.timer = null; }
    var ac = audioCtx();
    if (MUS.master && ac) {
      try {
        MUS.master.gain.cancelScheduledValues(ac.currentTime);
        MUS.master.gain.setValueAtTime(MUS.master.gain.value, ac.currentTime);
        MUS.master.gain.linearRampToValueAtTime(0.0001, ac.currentTime + 0.35);
      } catch (e) { }
    }
    var b = document.getElementById('btn-lobby-sound');
    if (b) b.classList.add('off');
  }

  function playMusic(mood) {
    MUS.mood = mood === 'battle' ? 'battle' : 'menu';
    if (!S.soundOn) return;
    startMusic();
  }

  function toggleMusic() {
    if (MUS.on) { stopMusic(); S.musicWanted = false; }
    else { S.musicWanted = true; S.soundOn = true; startMusic(); }
  }

  // ---------------------------------------------------------- HUD
  function uiBlit(c, img, pos, dx, dy, w, h) {
    if (!img || !pos) return;
    c.drawImage(img, pos[0] * UI_SRC, pos[1] * UI_SRC, UI_SRC, UI_SRC, dx, dy, w, h);
  }
  function wBlit(c, img, pos, dx, dy, w, h) {
    if (!img || !pos) return;
    c.drawImage(img, pos[0] * SRC, pos[1] * SRC, SRC, SRC, dx, dy, w, h);
  }

  function updateHud() {
    updateHearts();
    updateBatt();
    updateKeySlot();
    updateCoins();
    updateWeaponBar();
    updateParty();
  }

  function updateHearts() {
    var w = elHearts.width, h = elHearts.height;
    heartsCtx.clearRect(0, 0, w, h);
    var pct = clamp(S.hp / S.maxHp, 0, 1);

    heartsCtx.fillStyle = 'rgba(6,8,12,0.92)';
    roundRect(heartsCtx, 0, 0, w, h, 7);
    heartsCtx.fill();
    heartsCtx.strokeStyle = 'rgba(118,130,146,0.5)';
    heartsCtx.lineWidth = 1;
    roundRect(heartsCtx, 0.5, 0.5, w - 1, h - 1, 7);
    heartsCtx.stroke();

    var iw = (w - 6) * pct;
    if (iw > 0.6) {
      var col = pct > 0.55 ? ['#95d873', '#4a8b32']
        : (pct > 0.25 ? ['#f4c65a', '#b1761c'] : ['#e8564a', '#8b2018']);
      var g = heartsCtx.createLinearGradient(0, 3, 0, h - 3);
      g.addColorStop(0, col[0]);
      g.addColorStop(1, col[1]);
      heartsCtx.fillStyle = g;
      roundRect(heartsCtx, 3, 3, iw, h - 6, 5);
      heartsCtx.fill();
      heartsCtx.fillStyle = 'rgba(255,255,255,0.17)';
      roundRect(heartsCtx, 3, 3, iw, (h - 6) * 0.42, 4);
      heartsCtx.fill();
    }
    heartsCtx.strokeStyle = 'rgba(6,8,12,0.42)';
    heartsCtx.lineWidth = 1;
    for (var t = 1; t < 4; t++) {
      var tx = 3 + (w - 6) * t / 4;
      heartsCtx.beginPath(); heartsCtx.moveTo(tx, 3); heartsCtx.lineTo(tx, h - 3); heartsCtx.stroke();
    }
    var label = Math.ceil(S.hp) + ' / ' + S.maxHp;
    heartsCtx.font = '700 12px system-ui, sans-serif';
    heartsCtx.textAlign = 'center';
    heartsCtx.textBaseline = 'middle';
    heartsCtx.fillStyle = 'rgba(6,8,12,0.6)';
    heartsCtx.fillText(label, w / 2 + 1, h / 2 + 1);
    heartsCtx.fillStyle = pct > 0.25 ? '#fff7de' : '#ffd6ce';
    heartsCtx.fillText(label, w / 2, h / 2);
    if (elHearts.parentNode) elHearts.parentNode.setAttribute('aria-label', 'Can ' + label);
  }

  function updateBatt() {
    if (!IMG.ui) return;
    var w = elBatt.width, h = elBatt.height;
    battCtx.clearRect(0, 0, w, h);
    var b = S.battery;
    var pos = b > 60 ? U.battFull : (b > 28 ? U.battMid : (b > 0.5 ? U.battLow : U.battDead));
    uiBlit(battCtx, IMG.ui, pos, 0, 0, w, h);
    if (elBatt.parentNode) elBatt.parentNode.setAttribute('aria-label', 'Batareya ' + Math.round(b) + '%');
  }

  function updateKeySlot() {
    if (!IMG.ui) return;
    var w = elKeySlot.width, h = elKeySlot.height;
    keyCtx.clearRect(0, 0, w, h);
    uiBlit(keyCtx, IMG.ui, U.slot, 0, 0, w, h);
    keyCtx.globalAlpha = S.hasKey ? 1 : 0.24;
    uiBlit(keyCtx, IMG.ui, U.keyIcon, w * 0.12, h * 0.12, w * 0.76, h * 0.76);
    keyCtx.globalAlpha = 1;
    if (elKeySlot.parentNode) elKeySlot.parentNode.classList.toggle('has', S.hasKey);
  }

  function updateCoins() {
    if (!IMG.ui) return;
    var w = elCoins.width, h = elCoins.height;
    coinsCtx.clearRect(0, 0, w, h);
    uiBlit(coinsCtx, IMG.ui, U.coin, 0, 0, h, h);
    coinsCtx.fillStyle = '#ffd98a';
    coinsCtx.font = 'bold 15px system-ui, sans-serif';
    coinsCtx.textBaseline = 'middle';
    coinsCtx.fillText(String(S.coins), h + 6, h / 2 + 1);
  }

  function updateWeaponBar() {
    if (!elWeaponBar) return;
    elWeaponBar.innerHTML = '';
    for (var i = 0; i < INV.weapons.length; i++) {
      var key = INV.weapons[i];
      var w = WEAPONS[key];
      if (!w) continue;
      var slot = document.createElement('button');
      slot.className = 'wslot' + (i === INV.idx ? ' active' : '');
      slot.setAttribute('type', 'button');
      slot.setAttribute('aria-label', w.name);
      slot.innerHTML = '<canvas width="44" height="44"></canvas>' +
        '<span class="wnum">' + (i + 1) + '</span>' +
        (w.ammo ? '<span class="wammo">' + (INV.ammo[w.ammo] || 0) + '</span>' : '');
      var c = slot.querySelector('canvas');
      var cc = c.getContext('2d');
      cc.imageSmoothingEnabled = true;
      wBlit(cc, IMG.weapons, W[w.spr], 0, 0, 44, 44);
      (function (idx) {
        slot.addEventListener('click', function (e) { e.preventDefault(); selectWeapon(idx); });
      })(i);
      elWeaponBar.appendChild(slot);
    }
    // empty slots keep the bar from jumping around
    for (var e = INV.weapons.length; e < 3; e++) {
      var empty = document.createElement('div');
      empty.className = 'wslot empty';
      elWeaponBar.appendChild(empty);
    }
    if (elAmmo) {
      var cw = curWeapon();
      elAmmo.innerHTML = cw.ammo
        ? '<b>' + (INV.ammo[cw.ammo] || 0) + '</b> ' + AMMO_NAME[cw.ammo]
        : '<b>∞</b> yaxın döyüş';
    }
  }

  function updateParty() {
    if (!elParty || !elPartyList) return;
    var peers = NET ? NET.peerList() : [];
    if (!NET || !NET.isOnline()) {
      elParty.classList.add('hidden');
      if (elPartyList.dataset.html) { elPartyList.dataset.html = ''; elPartyList.innerHTML = ''; }
      return;
    }
    elParty.classList.remove('hidden');
    var html = '';
    // self
    html += '<div class="prow self' + (S.mode === 'over' ? ' dead' : '') + '"><i style="background:' + (NET.selfColor()) + '"></i>' +
      '<span class="pname">' + esc(NET.name) + '</span><span class="php">' + Math.max(0, Math.round(S.hp)) + '</span></div>';
    for (var i = 0; i < peers.length; i++) {
      var p = peers[i];
      html += '<div class="prow' + (p.dead ? ' dead' : '') + '"><i style="background:' + esc(p.color) + '"></i>' +
        '<span class="pname">' + esc(p.name) + '</span><span class="php">' + (p.dead ? '—' : Math.max(0, Math.round(p.hp || 0))) + '</span></div>';
    }
    if (elPartyList.dataset.html !== html) {
      elPartyList.dataset.html = html;
      elPartyList.innerHTML = html;
    }
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function flashPrompt(text, ms) {
    if (!elPrompt) return;
    elPrompt.textContent = T(text);
    elPrompt.classList.add('show');
    elPrompt.dataset.temp = '1';
    clearTimeout(flashPrompt._t);
    flashPrompt._t = setTimeout(function () {
      delete elPrompt.dataset.temp;
      updatePrompt();
    }, ms || 1200);
  }

  function updateCompass() {
    if (!elCompass) return;
    if (S.arena || !S.hasKey || !maze || !maze.exit || !player) { elCompass.classList.add('hidden'); return; }
    elCompass.classList.remove('hidden');
    var dx = isoX(maze.exit.x, maze.exit.y) - isoX(player.fx, player.fy);
    var dy = isoY(maze.exit.x, maze.exit.y) - isoY(player.fx, player.fy);
    var ang = Math.atan2(dy, dx) * 180 / Math.PI + 90;
    elCompassArrow.style.transform = 'rotate(' + ang + 'deg)';
    var d = Math.round(Math.sqrt(dx * dx + dy * dy) / HW);
    elCompass.title = 'Çıxış ~' + d + ' addım';
  }

  // ---------------------------------------------------------- flow
  function showScreen(name) {
    Object.keys(screens).forEach(function (k) {
      if (screens[k]) screens[k].classList.toggle('hidden', k !== name);
    });
  }

  // Restart only what the player was actually playing. The old retry button
  // launched the dungeon no matter which mode had just ended, which is the
  // "my modes get mixed up" bug players hit after losing in BR or Zombies.
  function retryLastMode() {
    if (lastMode === 'zombie') { startZombieRun({ online: !!inRoom() }); return; }
    if (lastMode === 'br') {
      if (inRoom()) { toMenu(); playRoomGame(); return; }
      startBrSolo();
      return;
    }
    if (lastMode === 'dungeon') { playSolo(); return; }
    toMenu();
  }

  function startGame(opts) {
    opts = opts || {};
    if (!opts.keepMode) { lastMode = opts.mode || lastMode; }
    stopZombieRun();
    audioCtx();
    S.hp = S.maxHp;
    S.battery = 100;
    S.coins = 0;
    S.kills = 0;
    S.score = 0;
    S.totalTime = 0;
    S.combo = 0; S.comboT = 0; S.dmgBonus = 0; S.blessings = 0;
    // The room code is the seed, so every client builds the same dungeon.
    S.seed = opts.seed != null ? opts.seed : Math.floor(Math.random() * 2147483647);
    INV.weapons = [STARTER];
    INV.idx = 0;
    INV.ammo = { bolt: 0, bullet: 0, shell: 0, flare: 0, molotov: 0 };
    shootCd = 0; fireHeld = false;
    projectiles = []; particles = []; floats = [];
    remotes = {};
    startLevel(opts.level || 1, false);
    S.mode = 'playing';
    held = null; keys = {};
    if (elHud) elHud.classList.add('visible');
    if (elTouch) elTouch.classList.remove('hidden');
    showScreen(null);
    snapCamera();
    updatePrompt();
    markExplored(player.cx, player.cy, 4);
    sfx('clear');
    if (NET && NET.isOnline() && !NET.isHost()) NET.requestSnapshot();
    netPresence();
    netDirty = true;
    pendingWorld = null;
  }

  function startLevel(lv, keepStats) {
    S.arena = false;
    S.level = lv;
    var seed = (S.seed + lv * 977) >>> 0;
    maze = buildLevel(lv, seed);
    S.hasKey = false;
    S.time = 0;
    // blessings last one floor only; the kill streak always resets
    S.dmgBonus = 0;
    S.combo = 0; S.comboT = 0;
    invuln = 1.1;
    if (!keepStats) { S.battery = 100; }
    S.battery = Math.max(S.battery, 55);
    populate(lv);
    player = {
      cx: maze.start.x, cy: maze.start.y,
      fx: maze.start.x, fy: maze.start.y,
      ax: maze.start.x, ay: maze.start.y,
      dir: 'down', moving: false, t: 0,
      frame: 0, anim: 0, bump: 0, walk: 0, stepMs: MOVE_MS, invuln: 0
    };
    for (var i = 0; i < monsters.length; i++) seedPatrol(monsters[i]);
    if (elLevel) elLevel.textContent = String(S.level);
    if (elTime) elTime.textContent = '0:00';
    netSnapT = 0;
    updateHud();
    snapCamera();
    makeDust();
    markExplored(player.cx, player.cy, 4);
    // every client needs every ally to exist in the new maze
    for (var id in remotes) {
      if (!Object.prototype.hasOwnProperty.call(remotes, id)) continue;
      remotes[id].cx = maze.start.x; remotes[id].cy = maze.start.y;
      remotes[id].fx = maze.start.x; remotes[id].fy = maze.start.y;
      remotes[id].moving = false;
    }
    lastBroadcast = { x: -1, y: -1, d: '', m: -1 };
  }

  function makeDust() {
    dust = [];
    var cols = maze ? maze.cols : 12, rows = maze ? maze.rows : 12;
    for (var i = 0; i < 40; i++) {
      dust.push({
        gx: rf() * cols, gy: rf() * rows,
        z: rf() * 56, sp: 4 + rf() * 10,
        ph: rf() * 6.28, a: 0.10 + rf() * 0.24
      });
    }
    motes = [];
    for (var e = 0; e < 18; e++) {
      motes.push({
        gx: rf() * cols, gy: rf() * rows,
        z: rf() * 40, life: rf(), sp: 0.3 + rf() * 0.6
      });
    }
  }

  function pauseGame() {
    if (S.mode !== 'playing') return;
    S.mode = 'paused';
    if (MUS.master && audioCtx()) {
      try { MUS.master.gain.linearRampToValueAtTime(0.045, audioCtx().currentTime + 0.25); } catch (e) { }
    }
    setText('pause-level', S.arena ? ('Dalğa ' + ARENA.wave) : S.level);
    setText('pause-time', fmtTime(S.time));
    setText('pause-hp', S.hp);
    setText('pause-batt', Math.round(S.battery) + '%');
    showScreen('pause');
    if (elHud) elHud.classList.remove('visible');
    if (elPrompt) elPrompt.classList.remove('show');
    fireHeld = false;
  }

  function setText(id, v) {
    var el = document.getElementById(id);
    if (el) el.textContent = String(T(v));
  }

  function resumeGame() {
    if (S.mode !== 'paused') return;
    S.mode = 'playing';
    if (MUS.master && audioCtx()) {
      try { MUS.master.gain.linearRampToValueAtTime(MUS.vol, audioCtx().currentTime + 0.35); } catch (e) { }
    }
    showScreen(null);
    if (elHud) elHud.classList.add('visible');
  }

  function restartLevel() {
    if (S.zombie) { startZombieRun(); return; }
    if (S.arena) {
      startArena({ seed: S.seed, online: !!(NET && NET.isOnline()) });
      return;
    }
    S.hp = S.maxHp;
    S.battery = Math.max(S.battery, 60);
    startLevel(S.level, true);
    S.mode = 'playing';
    held = null; keys = {};
    fireHeld = false;
    showScreen(null);
    if (elHud) elHud.classList.add('visible');
    updatePrompt();
    netEvent({ t: 'level', lv: S.level });
  }

  function levelClear() {
    S.mode = 'clear';
    sfx('clear');
    setText('clear-level', S.level);
    setText('clear-time', fmtTime(S.time));
    setText('clear-hp', S.hp);
    setText('clear-coins', S.coins);
    showScreen('clear');
    if (elHud) elHud.classList.remove('visible');
    if (elPrompt) elPrompt.classList.remove('show');
    fireHeld = false;
    addFeed('Mərhələ ' + S.level + ' tamamlandı', 'level');
  }

  function nextLevel() {
    if (S.arena) { toMenu(); return; }
    S.score += 100;
    startLevel(S.level + 1, true);
    S.mode = 'playing';
    held = null; keys = {};
    fireHeld = false;
    showScreen(null);
    if (elHud) elHud.classList.add('visible');
    updatePrompt();
    netEvent({ t: 'level', lv: S.level });
  }

  function gameOver() {
    if (S.zombie) { zombieGameOver(S.hp <= 0 ? null : 'Oyun dayandırıldı.'); return; }
    if (S.arena) { arenaEliminate(S.hp <= 0 ? 'Səhrada yıxıldın.' : 'Oyun bitdi.'); return; }
    S.mode = 'over';
    setText('over-level', S.level);
    setText('over-time', fmtTime(S.totalTime));
    setText('over-coins', S.coins);
    showScreen('over');
    if (elHud) elHud.classList.remove('visible');
    if (elPrompt) elPrompt.classList.remove('show');
    fireHeld = false;
    sfx('hurt');
    netEvent({ t: 'down' });
  }

  function toMenu() {
    S.mode = 'menu';
    stopZombieRun();
    if (MUS.mode !== 'menu') playMusic('menu');
    var pill = document.getElementById('alive-pill');
    if (pill) pill.classList.add('hidden');
    var ban = document.getElementById('banner');
    if (ban) { ban.classList.remove('show'); ban.classList.add('hidden'); }
    if (NET && NET.isOnline()) watchRooms(true);
    showScreen('start');
    if (elHud) elHud.classList.remove('visible');
    if (elTouch) elTouch.classList.add('hidden');
    if (elPrompt) elPrompt.classList.remove('show');
    fireHeld = false;
  }

  // ---------------------------------------------------------- touch
  function touchStart(e) {
    var b = e.target.closest('[data-dir]');
    if (!b) return;
    e.preventDefault();
    var dir = b.getAttribute('data-dir');
    if (S.mode !== 'playing') return;
    if (dir === 'act') { interact(); return; }
    if (dir === 'fire') { fireHeld = true; doAttack(); return; }
    if (dir === 'swap') { cycleWeapon(); return; }
    keys[dir] = true;
    held = dir;
    repeatT = 0;
    if (player && !player.moving) tryStep(dir);
  }
  function touchEnd(e) {
    var b = e.target.closest('[data-dir]');
    if (!b) return;
    var dir = b.getAttribute('data-dir');
    if (dir === 'fire') { fireHeld = false; return; }
    if (dir && dir !== 'act' && dir !== 'swap') {
      keys[dir] = false;
      if (held === dir) held = null;
    }
  }

  // ---------------------------------------------------------- lobby <-> game bridge
  // The lobby itself lives in lobby.js (Supabase auth, friends, rooms).
  // This block only exposes the game-side actions the lobby calls.
  var LOBBY = {
    name: '', color: '#f2c14e', code: '', role: 'create',
    mode: 'coop', cap: 4, busy: false, err: '', wantPlay: false
  };
  var PALETTE = ['#f2c14e', '#67d5c1', '#8fb8ff', '#ff8fa8', '#b6e06a', '#d9a3ff', '#ffb46b', '#7ee0f0'];
  var CAP_CHOICES = [2, 3, 4, 5, 6, 7, 8, 9, 10];

  function inRoom() {
    return !!(LOBBY.code && NET && NET.isOnline());
  }

  function roomIsBR() {
    return (NET && NET.roomMode === 'br') || LOBBY.mode === 'br';
  }

  function safeName(raw) {
    var s = String(raw || '').replace(/[<>&"'`]/g, '').trim().slice(0, 14);
    return s || ('Oyuncu' + (1 + Math.floor(Math.random() * 99)));
  }

  function lobbyProfile() {
    return { name: safeName(LOBBY.name), color: LOBBY.color, hp: S.maxHp, level: 1, weapon: STARTER, skin: SAVE.skin };
  }

  // Every client derives the map from the room code, so a joiner only needs the
  // code to walk the exact same world.
  function roomSeedFrom(code) {
    if (!code) return Math.floor(Math.random() * 2147483647);
    var s = 0;
    for (var i = 0; i < code.length; i++) s = (Math.imul(s, 31) + code.charCodeAt(i)) >>> 0;
    return s;
  }

  function watchRooms(on) {
    if (!NET) return;
    NET.watchRooms(on);
  }

  // Ask whoever is authoritative for the live floor number.
  function broadcastWorldRequest() {
    if (!NET || !NET.isOnline() || NET.isHost()) return;
    NET.sendEv({ t: 'wreq', i: NET.selfId });
  }

  function roomStartPayload() {
    return {
      t: 'start',
      mode: NET.roomMode === 'br' ? 'br' : (NET.roomMode === 'zombie' ? 'zombie' : 'coop'),
      seed: roomSeedFrom(LOBBY.code),
      lv: (pendingWorld && pendingWorld.level) ? pendingWorld.level : 1,
      cap: NET.squadCap()
    };
  }

  function beginRoomWorld(p) {
    if (p.mode === 'br') startArena({ seed: p.seed, online: true });
    else if (p.mode === 'zombie') startZombieRun({ seed: p.seed, online: true });
    else startGame({ seed: p.seed, level: p.lv || 1 });
  }

  function playRoomGame() {
    if (!inRoom()) { flashPrompt('Əvvəlcə otağa qoşul', 1800); return; }
    if (NET.roomMode !== 'coop' && NET.playerCount() > NET.squadCap()) {
      flashPrompt('Otaq doludur (' + NET.squadCap() + ' nəfər)', 2200);
      return;
    }
    var p = roomStartPayload();
    if (NET.isHost()) {
      // repeat it a couple of times so a packet loss cannot strand a peer
      NET.sendEv(p);
      setTimeout(function () { if (NET && NET.isOnline()) NET.sendEv(p); }, 420);
      setTimeout(function () { if (NET && NET.isOnline()) NET.sendEv(p); }, 1100);
    }
    beginRoomWorld(p);
  }

  function playSolo() {
    lastMode = 'dungeon';
    stopZombieRun();
    if (inRoom()) zsLeaveRoom();
    startGame({ seed: Math.floor(Math.random() * 2147483647), level: 1 });
  }

  function playSoloArena() {
    lastMode = 'br';
    stopZombieRun();
    if (inRoom()) zsLeaveRoom();
    startBrSolo();
  }

  function playSoloZombie() {
    if (inRoom()) zsLeaveRoom();
    startZombieRun({ online: false, seed: Math.floor(Math.random() * 2147483647) });
  }

  function zsStartSolo(mode) {
    if (mode === 'br') playSoloArena();
    else if (mode === 'dungeon') playSolo();
    else playSoloZombie();
  }

  // ---- room lifecycle (MQTT transport kept, codes now come from Supabase) ----
  function zsCreateRoom(opts) {
    opts = opts || {};
    if (!NET || !NET.supported) return Promise.reject(new Error('Bu brauzer WebSocket dəstəkləmir'));
    LOBBY.busy = true; LOBBY.err = '';
    LOBBY.mode = opts.mode || LOBBY.mode;
    LOBBY.cap = opts.cap || LOBBY.cap;
    var code = opts.code || null;
    if (!code) {
      var alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      code = '';
      for (var i = 0; i < 6; i++) code += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
    return NET.createRoom(lobbyProfile(), { mode: LOBBY.mode, cap: LOBBY.cap, code: code })
      .then(function (real) {
        LOBBY.busy = false;
        LOBBY.code = real;
        LOBBY.role = 'create';
        pendingWorld = null;
        updateParty();
        return real;
      })
      .catch(function (e) {
        LOBBY.busy = false;
        LOBBY.err = (e && e.message) || 'Otaq yaradıla bilmədi';
        LOBBY.code = '';
        throw e;
      });
  }

  function zsJoinRoom(code, mode, cap) {
    code = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!NET || !NET.supported) return Promise.reject(new Error('Bu brauzer WebSocket dəstəkləmir'));
    if (code.length !== 6) return Promise.reject(new Error('Kod 6 simvol olmalıdır'));
    LOBBY.busy = true; LOBBY.err = '';
    return NET.joinRoom(code, lobbyProfile(), { mode: mode || LOBBY.mode, cap: cap || LOBBY.cap })
      .then(function (real) {
        LOBBY.busy = false;
        LOBBY.code = real;
        LOBBY.role = 'join';
        LOBBY.mode = NET.roomMode;
        LOBBY.cap = NET.squadCap();
        pendingWorld = null;
        watchRooms(false);
        updateParty();
        setTimeout(function () { if (NET) { NET.requestSnapshot(); broadcastWorldRequest(); } }, 400);
        return real;
      })
      .catch(function (e) {
        LOBBY.busy = false;
        LOBBY.err = (e && e.message) || 'Otağa qoşulmadı';
        LOBBY.code = '';
        throw e;
      });
  }

  function zsLeaveRoom() {
    if (NET) NET.leave();
    LOBBY.code = '';
    LOBBY.err = '';
    LOBBY.busy = false;
    pendingWorld = null;
    remotes = {};
    watchRooms(true);
    updateParty();
  }

  function zsSetRoomMode(mode, cap) {
    if (!NET) return;
    if (LOBBY.cap && !cap) cap = LOBBY.cap;
    if (NET.isOnline()) NET.setRoomMode(mode, cap);
    LOBBY.mode = mode;
    if (cap) LOBBY.cap = cap;
  }

  function zsSetIdentity(name, color) {
    LOBBY.name = name || LOBBY.name;
    LOBBY.color = color || LOBBY.color;
    if (NET && NET.isOnline()) NET.updatePresence({ name: safeName(LOBBY.name), color: LOBBY.color });
    NET.name = safeName(LOBBY.name);
  }

  function zsRoomCode() { return LOBBY.code || ''; }
  function zsRoomMode() { return NET && NET.isOnline() ? NET.roomMode : LOBBY.mode; }
  function zsPlayerCount() { return NET ? NET.playerCount() : 1; }
  function zsSquadCap() { return NET ? NET.squadCap() : LOBBY.cap; }
  function zsIsHost() { return NET ? NET.isHost() : true; }
  function zsPeers() { return NET ? NET.peerList() : []; }
  function zsOpenRooms() { return NET ? NET.roomList() : []; }
  function zsNetStatus() { return NET ? NET.status : 'offline'; }
  function zsConnectLobby() { if (NET && NET.connectLobby) NET.connectLobby(); }

  // Called by the lobby when the player leaves a running game back to the menu.
  function zsBackToMenu() { toMenu(); }

  function zsGameMode() { return lastMode; }

  // Live values the lobby shows in the hero panel
  function zsSnapshotForLobby() {
    return {
      mode: S.mode,
      skin: SAVE.skin,
      weapon: SAVE.weapon,
      perk: SAVE.perk,
      gold: SAVE.gold,
      bestWave: Math.max(SAVE.bestWave || 0, ZW.best || 0),
      inRoom: inRoom(),
      roomCode: LOBBY.code,
      roomMode: zsRoomMode(),
      players: zsPlayerCount(),
      cap: zsSquadCap(),
      host: zsIsHost()
    };
  }

  // ---------------------------------------------------------- net wiring
  function wireNet() {
    if (!NET) return;
    NET.on('status', function (s) {
      if (elNetBadge) {
        var label = 'Oflayn';
        var cls = 'off';
        if (s.status === 'online') { label = 'Onlayn'; cls = 'on'; }
        else if (s.status === 'connecting') { label = 'Qoşulur…'; cls = 'sync'; }
        else if (s.status === 'reconnecting') { label = 'Bərpa olunur…'; cls = 'sync'; }
        else if (s.status === 'error') { label = 'Xəta'; cls = 'err'; }
        elNetBadge.textContent = label;
        elNetBadge.className = 'net-badge ' + cls;
        elNetBadge.classList.toggle('hidden', s.status === 'offline');
      }
      if (s.status === 'offline' || s.status === 'error') updateParty();
      zsLobbyChanged();
    });
    NET.on('roster', function (r) {
      if (r.type === 'join' && r.player) {
        if (maze && S.mode === 'playing') ensureRemote(r.id, r.player);
      } else if (r.type === 'leave') {
        if (remotes[r.id]) {
          addFeed(remotes[r.id].name + ' ayrıldı', 'leave');
          delete remotes[r.id];
        }
      } else if (r.type === 'sync') {
        for (var id in r.players) {
          if (!Object.prototype.hasOwnProperty.call(r.players, id)) continue;
          if (id === NET.selfId) continue;
          if (maze && (S.mode === 'playing' || S.mode === 'paused')) ensureRemote(id, r.players[id]);
        }
        updateParty();
        zsLobbyChanged();
      } else if (r.type === 'host') {
        if (r.isHost) addFeed('Sən otağın hostusan', 'level');
        zsLobbyChanged();
      }
    });
    NET.on('rooms', function () {
      zsLobbyChanged();
    });
    NET.on('pos', onNetPos);
    NET.on('ev', onNetEv);
    NET.on('snap', applySnapshot);
  }

  function zsLobbyChanged() {
    if (window.SZLobby && typeof window.SZLobby.refresh === 'function') {
      try { window.SZLobby.refresh(); } catch (e) { }
    }
  }

  // ---------------------------------------------------------- loop
  // The whole tick is wrapped in try/catch. Any unexpected exception used to
  // abort frame() before its requestAnimationFrame() call, which stopped the
  // loop for good: the screen froze, the hero vanished mid-frame and no input
  // worked any more. Now a failing subsystem can never kill the loop.
  function frame(ts) {
    try {
      frameBody(ts);
    } catch (e) {
      if (window.console && console.error) console.error('[SZ] frame error:', e && e.stack ? e.stack : e);
      // Reset transform so a half-drawn frame can't leave the canvas squashed
      try { ctx.setTransform(1, 0, 0, 1, 0, 0); } catch (e2) { }
      try { ctx.globalAlpha = 1; } catch (e3) { }
      try { ctx.globalCompositeOperation = 'source-over'; } catch (e4) { }
    }
    requestAnimationFrame(frame);
  }

  function frameBody(ts) {
    var dt = lastTs ? Math.min(Math.max(0, ts - lastTs), 60) : 16;
    lastTs = ts;

    if (S.mode === 'playing') {
      S.time += dt;
      S.totalTime += dt;
      if (player && player.attackAnim > 0) player.attackAnim = Math.max(0, player.attackAnim - dt / 260);
      if (player && player.hurtT > 0) player.hurtT = Math.max(0, player.hurtT - dt / 1000);
      if (shake > 0) shake = Math.max(0, shake - dt * 0.06);
      if (flash > 0) flash = Math.max(0, flash - dt * 0.0024);
      if (shootCd > 0) shootCd -= dt;
      // BUGFIX (kritik): the hit-immunity timer used by damage() lives on the
      // module scope, but only the render-time copy on `player` was ticking
      // down. After the very first hit `invuln` stayed above zero forever, so
      // zombies, bots and traps could never hurt the player again. Both timers
      // are decremented here now.
      if (invuln > 0) invuln = Math.max(0, invuln - dt / 1000);
      if (player && player.invuln > 0) player.invuln = Math.max(0, player.invuln - dt / 1000);

      var drain = player.moving ? 0.052 : 0.026;
      S.battery = Math.max(0, S.battery - dt * drain * 0.05);
      if (S.battery <= 0.05 && !S.battDead) {
        S.battDead = true;
        flashPrompt('Batareya bitdi. Qaranlıq!', 1800);
      }
      if (S.battery > 1) S.battDead = false;

      for (var t = 0; t < traps.length; t++) {
        var tr = traps[t];
        if (tr.cool > 0) tr.cool -= dt / 1000;
        if (tr.cool <= 0) tr.warn = 0;
      }
      for (var c = 0; c < chests.length; c++) {
        if (chests[c].open) chests[c].openT += dt;
      }

      updatePlayer(dt);
      if (isAuthority()) updateMonsters(dt);
      else updateClientMonsterAnim(dt);
      checkMonsters();
      updateArena(dt);
      updateZombies(dt);
      updateZone(dt);
      updateBots(dt);
      updateAirdrops(dt);
      updateProjectiles(dt);
      updateRemotes(dt);
      updateMonsterNetwork(dt);
      updateCamera(dt);
      updateCompass();
      updateBatt();
      updateParty();
      elTime.textContent = fmtTime(S.time);
      netTick(dt);
      if (S.arena && (ARENA.wave || 0) !== lastWaveShown) {
        lastWaveShown = ARENA.wave || 0;
        if (elLevel) elLevel.textContent = String(lastWaveShown);
      }

      // particles
      for (var pi = particles.length - 1; pi >= 0; pi--) {
        var p = particles[pi];
        p.life -= dt / 1000;
        if (p.life <= 0) { particles.splice(pi, 1); continue; }
        p.x += p.vx * (dt / 1000);
        p.y += p.vy * (dt / 1000);
        p.vy += p.grav * (dt / 1000);
        p.rot += p.spin * (dt / 1000);
      }
      for (var fi = floats.length - 1; fi >= 0; fi--) {
        var fl = floats[fi];
        fl.life -= dt / 1000;
        fl.y -= dt * 0.028;
        if (fl.life <= 0) floats.splice(fi, 1);
      }
    }

    if (S.mode !== 'menu' && S.mode !== 'loading') render();
  }

  // ============================================================
  //  SON ZONA — storm ring, bots, airdrops, POIs, shop, hero stage
  // ============================================================

  // ---- new-atlas cell maps (verified against labelled grids)
  var BRB = {
    tower: [0, 0], towerCamo: [1, 0], tentGreen: [2, 0], tentSmall: [3, 0],
    campfire: [4, 0], cauldronFire: [5, 0], tentCamo: [6, 0], logsCrates: [7, 0],
    sandbags: [0, 1], fire: [1, 1], tentBrown: [2, 1], cookpot: [3, 1], campSmall: [4, 1],
    colosseum: [0, 2], colosseumSide: [1, 2], ruinArches: [2, 2], ruinColonnade: [3, 2],
    stakes: [0, 3], fence: [1, 3], sandbagWall: [2, 3], barbed: [3, 3],
    stakeWall: [0, 4], watchSmall: [1, 4], fenceRow: [2, 4], barbedLong: [3, 4],
    hut: [0, 5], towerHut: [1, 5], canopyTower: [2, 5], canopySand: [3, 5],
    shack: [0, 6], crates: [1, 6], stoneHut: [2, 6], sandbagRing: [3, 6],
    keepA: [4, 6], keepB: [5, 6]
  };
  var BRN = {
    oak: [0, 0], oak2: [1, 0], pine: [2, 0], deadTree: [3, 0], deadTree2: [4, 0],
    stump: [6, 0], log: [3, 1], bush: [3, 3], fern: [4, 4], rock: [0, 4], rock2: [1, 4],
    outcrop: [2, 5], stones: [3, 5]
  };
  var BRL = {
    airdrop: [0, 0], airdropCrate: [0, 1], chestWood: [0, 2], chestGold: [2, 2],
    chestMilitary: [4, 2], medkit: [0, 3], armor: [2, 7], ammoBox: [0, 6]
  };
  var BRU = {
    ring: [0, 0], panel: [3, 0], radar: [6, 0], shield: [7, 2], skull: [0, 3],
    slot: [4, 4], ammo: [6, 4], backpack: [7, 4], hpBar: [0, 5],
    parachute: [0, 6], crown: [2, 7], star: [7, 7]
  };

  var BOTS = [];
  var AIDROPS = [];
  var BR = { solo: false, bots: 0, killsBots: 0, placement: 0, nextDrop: 0, reward: 0, damageDealt: 0 };

  // ---------------------------------------------------------- storm ring
  function initZone() {
    if (!maze || !maze.arena) return;
    ZONE.active = true;
    ZONE.over = false;
    ZONE.cx = (maze.cols - 1) / 2;
    ZONE.cy = (maze.rows - 1) / 2;
    ZONE.base = Math.hypot(maze.cols, maze.rows) * 0.44;
    ZONE.r = ZONE.base;
    ZONE.phase = 0;
    ZONE.state = 'hold';
    ZONE.shrinkFrom = ZONE.base;
    ZONE.shrinkTo = ZONE.base;
    ZONE.t0 = ZONE.t1 = performance.now();
    ZONE.dpsNow = ZONE_PHASES[0].dps * 0.55;
    ZONE.moveAt = performance.now() + ZONE_PHASES[0].hold;
    ZONE.tick = 0;
    ZONE.inside = true;
    ZONE.lastLabel = '';
  }

  function zoneDamage(amount) {
    if (S.hp <= 0) return;
    S.hp = Math.max(0, S.hp - amount);
    flash = Math.max(flash, 0.30);
    cameraShake(5);
    updateHud();
    netEvent({ t: 'hurt', hp: S.hp });
    netPresence();
    if (player) floatText('-' + Math.round(amount), isoX(player.cx, player.cy), isoY(player.cx, player.cy) - 50, '#c79bff');
    if (S.hp <= 0) {
      if (S.arena) arenaEliminate('Fırtına halqası səni uddu.');
      else gameOver();
    } else {
      flashPrompt('Fırtınadasan! Halqaya qayıt', 1200);
    }
  }

  function updateZone(dt) {
    if (!S.arena || !ZONE.active || ARENA.over) return;
    var now = performance.now();
    var ph = ZONE_PHASES[ZONE.phase] || ZONE_PHASES[ZONE_PHASES.length - 1];

    if (ZONE.state === 'hold') {
      ZONE.dpsNow = ph.dps * 0.55;
      if (now >= ZONE.moveAt) {
        ZONE.state = 'shrink';
        ZONE.shrinkFrom = ZONE.r;
        ZONE.shrinkTo = ZONE.base * ph.frac;
        ZONE.t0 = now;
        ZONE.t1 = now + ph.shrink;
        showBanner('HALQA DARALIR — içəri qaç', 2400, true);
        sfx('growl');
        addFeed('Fırtına halqası daralmağa başladı', 'hurt');
      }
    } else if (ZONE.state === 'shrink') {
      var k = clamp((now - ZONE.t0) / Math.max(1, ZONE.t1 - ZONE.t0), 0, 1);
      ZONE.r = lerp(ZONE.shrinkFrom, ZONE.shrinkTo, ease(k));
      ZONE.dpsNow = ph.dps;
      if (k >= 1) {
        ZONE.r = ZONE.shrinkTo;
        ZONE.state = 'hold';
        if (ZONE.phase < ZONE_PHASES.length - 1) ZONE.phase++;
        ZONE.moveAt = now + (ZONE_PHASES[ZONE.phase] || ph).hold;
        sfx('trap');
      }
    }

    if (!player) return;
    var d = Math.hypot(player.cx - ZONE.cx, player.cy - ZONE.cy);
    ZONE.inside = d <= ZONE.r;
    if (!ZONE.inside) {
      ZONE.tick += dt;
      if (ZONE.tick >= 650) { ZONE.tick = 0; zoneDamage(ZONE.dpsNow); }
    } else {
      ZONE.tick = Math.min(ZONE.tick + dt, 650);
    }
    paintZoneHud(now);
  }

  function paintZoneHud(now) {
    var pill = document.getElementById('zone-pill');
    var tEl = document.getElementById('zone-time');
    var lEl = document.getElementById('zone-label');
    if (!pill) return;
    if (!S.arena || !ZONE.active) {
      if (!pill.classList.contains('hidden')) pill.classList.add('hidden');
      return;
    }
    if (pill.classList.contains('hidden')) pill.classList.remove('hidden');
    var left = Math.max(0, (ZONE.state === 'hold' ? ZONE.moveAt : ZONE.t1) - now);
    var txt = fmtTime(left / 1000);
    if (tEl && tEl.textContent !== txt) tEl.textContent = txt;
    var label = ZONE.state === 'hold' ? 'Daralır' : 'Daralır!';
    if (ZONE.inside) label = ZONE.state === 'hold' ? 'Təhlükəsiz' : 'Daralır';
    if (lEl && lEl.textContent !== label) lEl.textContent = label;
    pill.classList.toggle('danger', !ZONE.inside || ZONE.state === 'shrink');
  }

  // the purple wall, painted in world space over everything else
  function drawZone() {
    if (!S.arena || !ZONE.active || !player) return;
    var cx = isoX(ZONE.cx, ZONE.cy), cy = isoY(ZONE.cx, ZONE.cy);
    var rx = ZONE.r * HW * Math.SQRT2, ry = ZONE.r * HH * Math.SQRT2;
    var t = performance.now() * 0.001;
    var pulse = 0.5 + 0.5 * Math.sin(t * 1.6);

    ctx.save();
    // purple storm outside the ring: even-odd fill keeps the inside clear
    ctx.beginPath();
    ctx.rect(cx - 6000, cy - 6000, 12000, 12000);
    ctx.moveTo(cx + rx, cy);
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2, true);
    ctx.fillStyle = 'rgba(74,32,128,' + (0.34 + pulse * 0.06) + ')';
    ctx.fill('evenodd');

    // inner haze right at the edge so the danger line reads clearly
    var g = ctx.createRadialGradient(cx, cy, Math.max(1, rx * 0.86), cx, cy, Math.max(2, rx * 1.02));
    g.addColorStop(0, 'rgba(150,90,255,0)');
    g.addColorStop(0.55, 'rgba(160,100,255,' + (0.16 + pulse * 0.08) + ')');
    g.addColorStop(1, 'rgba(90,40,160,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx * 1.02, ry * 1.02, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(196,148,255,' + (0.72 + pulse * 0.2) + ')';
    ctx.lineWidth = 3.5;
    ctx.shadowColor = 'rgba(160,100,255,0.9)';
    ctx.shadowBlur = 18;
    ctx.stroke();
    ctx.restore();

    // next ring preview while holding, so players can plan the rotation
    if (ZONE.state === 'hold') {
      var ph = ZONE_PHASES[ZONE.phase] || ZONE_PHASES[0];
      var nr = ZONE.base * ph.frac;
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(cx, cy, nr * HW * Math.SQRT2, nr * HH * Math.SQRT2, 0, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,255,255,0.30)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([10, 9]);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawZoneMinimap(ox, oy, cs) {
    if (!S.arena || !ZONE.active) return;
    miniCtx.save();
    miniCtx.beginPath();
    miniCtx.rect(ox, oy, cs * maze.cols, cs * maze.rows);
    miniCtx.arc(ox + ZONE.cx * cs + cs / 2, oy + ZONE.cy * cs + cs / 2, ZONE.r * cs, 0, Math.PI * 2, true);
    miniCtx.fillStyle = 'rgba(88,40,150,0.42)';
    miniCtx.fill('evenodd');
    miniCtx.restore();
    miniCtx.beginPath();
    miniCtx.arc(ox + ZONE.cx * cs + cs / 2, oy + ZONE.cy * cs + cs / 2, ZONE.r * cs, 0, Math.PI * 2);
    miniCtx.strokeStyle = 'rgba(198,150,255,0.95)';
    miniCtx.lineWidth = 1.6;
    miniCtx.stroke();
  }

  // ---------------------------------------------------------- bots
  var BOT_NAMES = ['Qurd', 'Kölgə', 'Tufan', 'Cekal', 'Vahşi', 'Sırtlan', 'Qartal',
    'Bozqurd', 'Şahin', 'Qara', 'Dəmir', 'Tikan', 'Qaya', 'Çöl', 'Kəşfiyyat'];

  function spawnBots(n) {
    BOTS = [];
    if (!maze || !maze.spawns) return;
    for (var i = 0; i < n; i++) {
      var sp = maze.spawns[(i + 3) % maze.spawns.length];
      var cx = clamp(sp.x + (rnd(7) - 3), 2, maze.cols - 3);
      var cy = clamp(sp.y + (rnd(7) - 3), 2, maze.rows - 3);
      if (!walkable(maze, cx, cy)) { cx = sp.x; cy = sp.y; }
      BOTS.push({
        cx: cx, cy: cy, fx: cx, fy: cy, hp: 100, maxHp: 100, alive: true, t: rf() * 6,
        name: BOT_NAMES[i % BOT_NAMES.length] + ' ' + (1 + rnd(89)),
        shootT: 0, skin: rnd(4), moving: false, target: null, retarget: 0,
        kills: 0, dir: 'down', stepMs: 340 + rnd(70), walk: 0, frame: 0, hitFlash: 0
      });
    }
    BR.bots = BOTS.length;
    BR.killsBots = 0;
  }

  function botsAlive() {
    var n = 0;
    for (var i = 0; i < BOTS.length; i++) if (BOTS[i].alive) n++;
    return n;
  }

  // A bot takes damage from the player's melee swing or bullet. It has real
  // HP now, flashes, is knocked back a tile on a melee hit and dies when the
  // bar empties — the exact feedback the player was missing.
  function hurtBot(b, dmg, src) {
    if (!b.alive) return;
    dmg = Math.max(1, Math.round(dmg));
    b.hp -= dmg;
    b.hitFlash = 1;
    b.lastHitAt = performance.now();
    var x = isoX(b.cx, b.cy), y = isoY(b.cx, b.cy) - 26;
    floatText('-' + dmg, x, y, '#ffd0a0');
    spawnBurst('blood', b.cx, b.cy, 6);
    sfx('hit');
    if (src === 'melee') {
      // shove them a tile back so the exchange reads instead of overlapping
      var dx = b.cx - player.cx, dy = b.cy - player.cy;
      var sx = Math.abs(dx) >= Math.abs(dy) ? Math.sign(dx) : 0;
      var sy = sx === 0 ? Math.sign(dy) : 0;
      if ((sx || sy) && walkable(maze, b.cx + sx, b.cy + sy)) {
        b.cx += sx; b.cy += sy;
      }
    }
    if (b.hp <= 0) killBot(b, 'player');
    else if (src === 'shot' && ZONE.active) {
      // being shot provokes them into hunting the shooter
      b.retarget = 0;
    }
  }

  function killBot(b, why) {
    if (!b.alive) return;
    b.alive = false;
    b.hp = 0;
    var x = isoX(b.cx, b.cy), y = isoY(b.cx, b.cy);
    spawnBurst('dust', b.cx, b.cy, 10);
    floatText(why === 'storm' ? 'fırtına' : 'öldü', x, y - 30, why === 'storm' ? '#c79bff' : '#ff9a86');
    if (why === 'player') {
      BR.killsBots++;
      S.kills++;
      S.coins += 25;
      addFeed('<b>' + esc((NET && NET.name) || 'Sən') + '</b> → ' + esc(b.name), 'kill');
      sfx('kill');
    } else {
      addFeed(esc(b.name) + ' fırtınada qaldı', 'hurt');
    }
    updateHud();
  }

  function updateBots(dt) {
    if (!S.arena || !BOTS.length || ARENA.over) return;
    for (var i = 0; i < BOTS.length; i++) {
      var b = BOTS[i];
      if (!b.alive) continue;
      b.t += dt / 1000;

      // the storm always pushes them toward the middle
      if (ZONE.active) {
        var zd = Math.hypot(b.cx - ZONE.cx, b.cy - ZONE.cy);
        if (zd > ZONE.r * 0.92) {
          b.hp -= ZONE.dpsNow * 0.55 * (dt / 1000) * 3.2;
          if (b.hp <= 0) { killBot(b, 'storm'); continue; }
        }
      }
      if (b.retarget <= 0) {
        b.retarget = 900 + rnd(1500);
        var ang = rf() * Math.PI * 2;
        var dist = 5 + rnd(12);
        var tx = clamp(Math.round(ZONE.cx + Math.cos(ang) * Math.min(dist, ZONE.r)), 2, maze.cols - 3);
        var ty = clamp(Math.round(ZONE.cy + Math.sin(ang) * Math.min(dist, ZONE.r)), 2, maze.rows - 3);
        b.target = walkable(maze, tx, ty) ? { x: tx, y: ty } : null;
      } else b.retarget -= dt;

      if (b.target) {
        var dx = b.target.x - b.cx, dy = b.target.y - b.cy;
        if (dx === 0 && dy === 0) b.target = null;
        else if (b.t > b.stepMs / 1000) {
          b.t = 0;
          var stepX = dx !== 0 ? Math.sign(dx) : 0;
          var stepY = dx === 0 ? Math.sign(dy) : 0;
          var nx = b.cx + stepX, ny = b.cy + stepY;
          if (walkable(maze, nx, ny)) { b.cx = nx; b.cy = ny; b.moving = true; }
          else b.target = null;
        }
      }
      if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - dt / 190);
      // a bot that has stood still for a step is simply idle: without this the
      // walk cycle froze on the same frame and they looked like statues
      if (b.moving && b.t * 1000 >= b.stepMs) b.moving = false;
      b.walk = b.moving ? clamp((b.t * 1000) / b.stepMs, 0, 1) : 0;
      b.fx = lerp(b.fx, b.cx, 1 - Math.exp(-dt / (b.stepMs * 0.45)));
      b.fy = lerp(b.fy, b.cy, 1 - Math.exp(-dt / (b.stepMs * 0.45)));

      // shoot at the player when close enough and roughly in sight
      if (player && S.hp > 0) {
        var pd = Math.hypot(player.cx - b.cx, player.cy - b.cy);
        if (pd < 6.5 && hasLine({ x: b.cx, y: b.cy }, { x: player.cx, y: player.cy }, maze)) {
          b.shootT -= dt;
          if (b.shootT <= 0) {
            b.shootT = 1500 + rnd(1200);
            var dmg = 4 + rnd(4);
            if (S.arena && S.battery > 0) {
              var abs = Math.min(S.battery, dmg * 0.6);
              S.battery -= abs; dmg -= abs;
            }
            damage(Math.max(1, Math.round(dmg)), b.name + ' atəş açdı');
            sfx('shot');
          }
        }
      }
    }
  }

  function drawBot(b) {
    if (!IMG.brHeroes) return;
    var x = isoX(b.fx, b.fy), y = isoY(b.fx, b.fy);
    var siz = 112;
    var row = clamp(b.skin, 0, 3);
    // real 4-pose walk cycle from the new atlas (idle / 1-4 walk / fire)
    var pose = HERO_POSE.idle;
    if (b.hitFlash > 0) pose = HERO_POSE.hit;
    else if (b.moving) pose = HERO_WALK[Math.floor((b.walk || 0) * HERO_WALK.length) % HERO_WALK.length];
    drawShadow(x, y + HH * 0.04, siz * 0.20, HH * 0.20, 0.30);
    ctx.save();
    if (b.hitFlash > 0.02) ctx.globalAlpha = 0.82 + 0.18 * Math.sin(performance.now() * 0.05);
    ctx.drawImage(IMG.brHeroes, pose * HERO_CELL, row * HERO_CELL, HERO_CELL, HERO_CELL,
      x - siz * 0.5, y - siz * 0.80, siz, siz);
    if (b.hitFlash > 0.02) {
      ctx.globalCompositeOperation = 'source-atop';
      ctx.globalAlpha = clamp(b.hitFlash * 0.6, 0, 0.7);
      ctx.fillStyle = '#fff8dc';
      ctx.fillRect(x - siz * 0.5, y - siz * 0.80, siz, siz);
    }
    ctx.restore();

    // Name + health bar. Enemy health is always red so it reads instantly.
    var frac = clamp(b.hp / (b.maxHp || 100), 0, 1);
    ctx.save();
    ctx.font = '600 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,214,208,0.86)';
    ctx.fillText(b.name, x, y - siz * 0.80 - 10);
    ctx.restore();
    var w = 34, bh = 4;
    var bx = x - w / 2, by = y - siz * 0.80 - 5;
    ctx.fillStyle = 'rgba(6,8,12,0.74)';
    roundRect(ctx, bx - 1, by - 1, w + 2, bh + 2, 2.5);
    ctx.fill();
    ctx.fillStyle = '#d8352a';
    roundRect(ctx, bx, by, w * frac, bh, 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    roundRect(ctx, bx, by, w * frac, bh * 0.45, 2);
    ctx.fill();
  }

  // ---------------------------------------------------------- airdrops
  function spawnAirdrop(forced) {
    if (!maze || !maze.arena) return null;
    var tries = 0, cx = 0, cy = 0, ok = false;
    while (tries++ < 60 && !ok) {
      var ang = rf() * Math.PI * 2;
      var rr = rf() * Math.max(2, ZONE.active ? ZONE.r * 0.8 : maze.cols * 0.3);
      cx = clamp(Math.round(ZONE.cx + Math.cos(ang) * rr), 3, maze.cols - 4);
      cy = clamp(Math.round(ZONE.cy + Math.sin(ang) * rr), 3, maze.rows - 4);
      ok = walkable(maze, cx, cy);
    }
    if (!ok) return null;
    var rare = rf() < 0.34 || !!forced;
    var ch = {
      id: 'drop' + cx + '_' + cy + '_' + (AIDROPS.length + 1),
      cx: cx, cy: cy, open: false, kind: 'airdrop', openT: 0,
      weapon: rare ? pick(['shotgun', 'flintlock', 'flareLauncher', 'revolver']) : null,
      rare: rare, fall: 1, drop: true
    };
    chests.push(ch);
    AIDROPS.push(ch);
    addFeed('<b>AIRDROP</b> düşdü — ' + (rare ? 'legendary' : 'hərbi sandıq'), 'level');
    showBanner('AIRDROP DÜŞDÜ', 2600);
    sfx('clear');
    return ch;
  }

  function updateAirdrops(dt) {
    if (!S.arena) return;
    var now = performance.now();
    if (!BR.nextDrop) BR.nextDrop = now + 26000;
    if (!ARENA.over && now >= BR.nextDrop) {
      BR.nextDrop = now + 34000 + rnd(12000);
      spawnAirdrop(false);
    }
    for (var i = AIDROPS.length - 1; i >= 0; i--) {
      var a = AIDROPS[i];
      if (a.fall > 0) a.fall = Math.max(0, a.fall - dt / 2200);
    }
  }

  // ---------------------------------------------------------- POIs
  // Every POI is a cluster of the new building sprites, placed on open cells.
  function populatePois() {
    if (!maze || !maze.arena || !IMG.brBuild) return;
    var m = maze;
    var idx = m.idx;
    var blocked = function (x, y) {
      if (x < 2 || y < 2 || x >= m.cols - 3 || y >= m.rows - 3) return true;
      return m.grid[idx(x, y)] !== 0;
    };
    function areaFree(cx, cy, r) {
      for (var y = cy - r; y <= cy + r; y++) {
        for (var x = cx - r; x <= cx + r; x++) if (blocked(x, y)) return false;
      }
      return true;
    }
    function put(cx, cy, cell, scale, flat) {
      if (!cell) return;
      props.push({ cx: cx, cy: cy, br: cell, brScale: scale || 1.42, flat: !!flat, twinkle: rf() * 6, poi: true });
    }
    var placed = 0;

    // ---- military camp: watchtowers, tents, sandbag walls, a lit fire
    for (var mc = 0; mc < 2 && placed < 8; mc++) {
      var mx = 7 + rnd(m.cols - 16), my = 7 + rnd(m.rows - 16);
      if (!areaFree(mx, my, 3)) continue;
      placed++;
      put(mx - 2, my - 2, BRB.tower, 1.7);
      put(mx + 2, my - 2, BRB.tentGreen, 1.6);
      put(mx + 2, my + 2, BRB.tentCamo, 1.5);
      put(mx, my, BRB.campfire, 1.0, true);
      put(mx - 2, my + 2, BRB.sandbagWall, 1.3);
      put(mx + 1, my, BRB.crates, 1.1);
      // a supply chest inside the camp
      chests.push({ id: 'poi' + mx + '_' + my, cx: mx + 1, cy: my + 1, open: false, kind: 'weapon', weapon: pick(Object.keys(WEAPONS)), openT: 0 });
      // sandbag divarları yalnız dekorativdir — keçid bağlanmır (xəritə bloklanmasın)
    }

    // ---- ruined colosseum: a big landmark in the middle of the field
    var cxo = Math.round(m.cols / 2), cyo = Math.round(m.rows / 2);
    if (areaFree(cxo, cyo, 2)) {
      put(cxo - 1, cyo - 1, BRB.colosseum, 2.1);
      put(cxo + 1, cyo + 1, BRB.ruinArches, 1.7);
      props.push({ cx: cxo + 2, cy: cyo - 2, flat: true, br: [3, 7], brScale: 1.1, twinkle: rf() * 6, poi: true });
    }

    // ---- village: shacks, huts and fences
    for (var v = 0; v < 3; v++) {
      var vx = 6 + rnd(m.cols - 14), vy = 6 + rnd(m.rows - 14);
      if (!areaFree(vx, vy, 2)) continue;
      put(vx, vy, v % 2 ? BRB.hut : BRB.shack, 1.5);
      put(vx + 2, vy, BRB.fenceRow, 1.2);
      put(vx, vy + 2, BRB.stoneHut, 1.3);
      chests.push({ id: 'vil' + vx + '_' + vy, cx: vx + 1, cy: vy + 1, open: false, kind: 'loot', weapon: null, openT: 0 });
    }

    // ---- ruins of the old keep: broken arches + columns
    for (var r2 = 0; r2 < 3; r2++) {
      var rx = 6 + rnd(m.cols - 14), ry = 6 + rnd(m.rows - 14);
      if (!areaFree(rx, ry, 2)) continue;
      put(rx, ry, BRB.keepA, 1.8);
      put(rx + 2, ry + 1, BRB.keepB, 1.7);
      put(rx - 1, ry + 2, BRB.ruinColonnade, 1.4);
    }

    // ---- a shallow lake with a wooden bridge: purely visual, still walkable
    var lx = Math.round(m.cols * (rf() < 0.5 ? 0.24 : 0.76));
    var ly = Math.round(m.rows * (rf() < 0.5 ? 0.26 : 0.74));
    for (var oy = -3; oy <= 3; oy++) {
      for (var ox = -4; ox <= 4; ox++) {
        var tx2 = lx + ox, ty2 = ly + oy;
        if (tx2 < 2 || ty2 < 2 || tx2 >= m.cols - 2 || ty2 >= m.rows - 2) continue;
        if (Math.abs(ox) + Math.abs(oy) > 5) continue;
        if (m.grid[idx(tx2, ty2)] !== 0) continue;
        var water = oy === 0 && Math.abs(ox) < 3;
        wild.push({ gx: tx2, gy: ty2, kind: water ? 5 : 4, seed: rf(), fade: 0 });
      }
    }
    // bridge planks across the middle
    for (var bo = -2; bo <= 2; bo++) put(lx + bo, ly, [4 + (bo & 1), 6], 1.0, true);

    // ---- scattered nature around the field so it does not look empty
    var trees = [BRN.oak, BRN.oak2, BRN.pine, BRN.deadTree, BRN.deadTree2, BRN.bush, BRN.rock, BRN.outcrop];
    for (var tr = 0; tr < 26; tr++) {
      var txx = 4 + rnd(m.cols - 8), tyy = 4 + rnd(m.rows - 8);
      if (blocked(txx, tyy)) continue;
      var cellN = pick(trees);
      props.push({ cx: txx, cy: tyy, brNat: cellN, brScale: 1.35, flat: false, twinkle: rf() * 6, poi: true });
    }
  }

  // ---------------------------------------------------------- shop
  var shopTab = 'skins';

  function shopItems(tab) {
    var out = [];
    if (tab === 'skins') {
      Object.keys(SKINS).forEach(function (k) {
        out.push({ id: k, tab: 'skins', name: SKINS[k].name, desc: SKINS[k].desc, price: SKINS[k].price, cell: [k === 'miner' ? 0 : SKINS[k].row, 0], hero: SKINS[k].row });
      });
    } else if (tab === 'weapons') {
      Object.keys(SHOP_WEAPONS).forEach(function (k) {
        var w = WEAPONS[k];
        out.push({ id: k, tab: 'weapons', name: w.name, desc: (w.kind === 'melee' ? 'Yaxın döyüş' : 'Atəşli silah') + ' · başlanğıc silahı', price: SHOP_WEAPONS[k].price, gun: k });
      });
    } else {
      Object.keys(PERKS).forEach(function (k) {
        out.push({ id: k, tab: 'perks', name: PERKS[k].name, desc: PERKS[k].desc, price: PERKS[k].price, icon: k === 'none' ? [7, 1] : [6, 7] });
      });
    }
    return out;
  }

  function renderShop() {
    var grid = document.getElementById('shop-grid');
    if (!grid) return;
    var items = shopItems(shopTab);
    grid.innerHTML = '';
    items.forEach(function (it) {
      var owned = it.price === 0 || owns(it.tab + ':' + it.id);
      var equipped = (it.tab === 'skins' && SAVE.skin === it.id) ||
        (it.tab === 'weapons' && SAVE.weapon === it.id) ||
        (it.tab === 'perks' && SAVE.perk === it.id);
      var card = document.createElement('button');
      card.type = 'button';
      card.className = 'shop-card' + (equipped ? ' equipped' : '') + (owned ? ' owned' : '');
      card.innerHTML =
        '<canvas class="shop-art" width="96" height="96"></canvas>' +
        '<span class="shop-name">' + esc(it.name) + '</span>' +
        '<span class="shop-desc">' + esc(it.desc) + '</span>' +
        '<span class="shop-price">' + (equipped ? 'SEÇİLİB' : (owned ? 'SEÇ' : '<i class="c-ico"></i>' + it.price)) + '</span>';
      var c = card.querySelector('canvas');
      var cc = c.getContext('2d');
      cc.imageSmoothingEnabled = true;
      if (it.hero != null && IMG.brHeroes) {
        cc.drawImage(IMG.brHeroes, 0, it.hero * HERO_CELL, HERO_CELL, HERO_CELL, 4, 0, 88, 88);
      } else if (it.gun && IMG.brGuns) {
        var gi = it.gun === 'crowbar' ? 12 : it.gun === 'machete' ? 20 : it.gun === 'crossbow' ? 7 :
          it.gun === 'revolver' ? 5 : it.gun === 'shotgun' ? 8 : it.gun === 'flintlock' ? 6 : 18;
        cc.drawImage(IMG.brGuns, (gi % 8) * 128, Math.floor(gi / 8) * 128, 128, 128, 4, 8, 88, 74);
      } else if (it.icon && IMG.brUi) {
        cc.drawImage(IMG.brUi, it.icon[0] * 128, it.icon[1] * 128, 128, 128, 8, 8, 80, 80);
      }
      card.addEventListener('click', function () { buyShop(it); });
      grid.appendChild(card);
    });
  }

  function buyShop(it) {
    var msg = document.getElementById('shop-msg');
    var owned = it.price === 0 || owns(it.tab + ':' + it.id);
    if (!owned) {
      if (SAVE.gold < it.price) {
        if (msg) { msg.textContent = 'Kifayət qızıl yoxdur — daha çox oyna.'; msg.className = 'shop-msg bad'; }
        return;
      }
      SAVE.gold -= it.price;
      giveOwned(it.tab + ':' + it.id);
      if (msg) { msg.textContent = it.name + ' açıldı!'; msg.className = 'shop-msg good'; }
      sfx('clear');
    } else if (msg) {
      msg.textContent = it.name + ' seçildi.';
      msg.className = 'shop-msg good';
    }
    if (it.tab === 'skins') SAVE.skin = it.id;
    else if (it.tab === 'weapons') SAVE.weapon = it.id;
    else SAVE.perk = it.id;
    saveSave();
    paintWallet();
    renderShop();
    paintHeroPreview(true);
  }

  function openShop() {
    if (S.mode === 'playing') pauseGame();
    renderShop();
    paintWallet();
    showScreen('shop');
  }

  // ---------------------------------------------------------- hero preview
  function paintHeroPreview(force) {
    var cv = document.getElementById('hero-preview');
    if (!cv || !IMG.brHeroes) return;
    var c = cv.getContext('2d');
    var w = cv.width, h = cv.height;
    c.clearRect(0, 0, w, h);
    var t = performance.now() * 0.001;
    var row = (SKINS[SAVE.skin] || SKINS.miner).row;
    var bob = Math.sin(t * 1.8) * 5;

    // ground light pool
    var g = c.createRadialGradient(w / 2, h * 0.86, 4, w / 2, h * 0.86, w * 0.36);
    g.addColorStop(0, 'rgba(255,206,120,0.28)');
    g.addColorStop(1, 'rgba(255,180,80,0)');
    c.fillStyle = g;
    c.beginPath();
    c.ellipse(w / 2, h * 0.86, w * 0.34, w * 0.11, 0, 0, Math.PI * 2);
    c.fill();

    // storm rim glow behind the hero
    var rg = c.createRadialGradient(w / 2, h * 0.46, 8, w / 2, h * 0.46, w * 0.46);
    rg.addColorStop(0, 'rgba(150,100,255,0.22)');
    rg.addColorStop(1, 'rgba(120,70,220,0)');
    c.fillStyle = rg;
    c.beginPath();
    c.arc(w / 2, h * 0.46, w * 0.46, 0, Math.PI * 2);
    c.fill();

    var s = w * 0.80;
    c.imageSmoothingEnabled = true;
    c.drawImage(IMG.brHeroes, 0, row * HERO_CELL, HERO_CELL, HERO_CELL, (w - s) / 2, h * 0.16 + bob, s, s);

    // light cone from the helmet lamp
    c.save();
    c.globalCompositeOperation = 'lighter';
    var lx = w / 2 - s * 0.03, ly = h * 0.16 + bob + s * 0.17;
    var lg = c.createRadialGradient(lx, ly, 0, lx, ly, s * 0.22);
    lg.addColorStop(0, 'rgba(255,244,196,0.55)');
    lg.addColorStop(1, 'rgba(255,200,90,0)');
    c.fillStyle = lg;
    c.fillRect(lx - s * 0.25, ly - s * 0.25, s * 0.5, s * 0.5);
    c.restore();

    // a dust mote or two drifting past for life
    for (var i = 0; i < 5; i++) {
      var px = (w * 0.2 + ((t * 14 + i * 71) % (w * 0.6)));
      var py = h * 0.30 + Math.sin(t * 1.1 + i) * 26 + i * 12;
      c.fillStyle = 'rgba(255,232,190,' + (0.10 + 0.10 * Math.sin(t * 2 + i)) + ')';
      c.beginPath();
      c.arc(px, py, 1.8, 0, Math.PI * 2);
      c.fill();
    }
  }

  // ---------------------------------------------------------- BR solo flow
  function startBrSolo() {
    lastMode = 'br';
    stopZombieRun();
    if (inRoom()) { flashPrompt('Otaqdasınız — əvvəlcə odadan çıxın', 2200); return; }
    if (inRoom()) zsLeaveRoom();
    startArena({ seed: Math.floor(Math.random() * 2147483647), online: false });
    ARENA.practice = false;
    BR.solo = true;
    BR.nextDrop = 0;
    BR.reward = 0;
    ARENA.nextWaveAt = performance.now() + 1e9;   // no monster waves in BR solo
    initZone();
    spawnBots(11);
    AIDROPS = [];
    S.armor = 0;
    if (SAVE.perk === 'tough') { S.maxHp = 125; S.hp = 125; }
    if (SAVE.perk === 'swift') player.stepMs = Math.round(MOVE_MS * 0.88);
    if (SAVE.weapon && WEAPONS[SAVE.weapon]) {
      INV.weapons = [SAVE.weapon];
      INV.idx = 0;
      if (WEAPONS[SAVE.weapon].ammo) INV.ammo[WEAPONS[SAVE.weapon].ammo] = 12;
      updateWeaponBar();
    }
    setTimeout(function () { spawnAirdrop(true); }, 9000);
    showBanner('SON ZONA — 12 oyunçu, bir qalib', 3200);
  }

  function brPlacement() {
    // you placed just above everyone still alive
    return Math.max(1, botsAlive() + (S.hp > 0 ? 1 : 1));
  }

  function brReward(win) {
    var gold = 40 + BR.killsBots * 35 + Math.round(S.time / 4000);
    if (win) gold += 250;
    BR.reward = gold;
    addGold(gold);
    SAVE.runs++;
    if (win) SAVE.wins++;
    saveSave();
    return gold;
  }

  function showReward(id, gold) {
    var el = document.getElementById(id);
    if (!el) return;
    el.classList.remove('hidden');
    el.innerHTML = 'Ödül: <b>+' + gold + '</b> qızıl &nbsp;·&nbsp; Cəmi: <b>' + SAVE.gold + '</b>';
  }

  // ---------------------------------------------------------- rewards hook
  function brFinish(win, msg) {
    var gold = brReward(win);
    if (win) {
      setText('clear-title', 'SON ZONA QALİBİ');
      setText('clear-sub', 'Halqa səni udmadı — səhranın son sağ qalanı sənsən.');
      setText('clear-stat1-label', 'Yer');
      setText('clear-level', '1 / ' + (BR.bots + 1));
      setText('clear-stat3-label', 'Can');
      setText('clear-hp', Math.round(S.hp));
      setText('clear-stat4-label', 'Öldürmə');
      setText('clear-coins', BR.killsBots);
      showReward('clear-reward', gold);
      var rb = document.getElementById('btn-next');
      if (rb) rb.textContent = 'YENİDƏN OYNA';
    } else {
      setText('over-title', 'ZONADAN ÇIXDIN');
      setText('over-sub', msg || 'Fırtına halqası səni uddu.');
      setText('over-stat1-label', 'Yer');
      setText('over-level', '#' + brPlacement() + ' / ' + (BR.bots + 1));
      setText('over-stat3-label', 'Öldürmə');
      setText('over-coins', BR.killsBots);
      showReward('over-reward', gold);
    }
  }

  function wireSonZona() {
    var b = function (id) { return document.getElementById(id); };

    // ---- headline mode: endless zombie waves
    var zombie = b('btn-zombie');
    if (zombie) zombie.addEventListener('click', function () { startZombieRun(); });

    // ---- battle royale vs 11 bots
    var play = b('btn-start');
    if (play) play.addEventListener('click', startBrSolo);

    // ---- the dungeon crawler ("LABİRİNT")
    var dun = b('btn-solo-br');
    if (dun) dun.addEventListener('click', function () { playSolo(); });

    // ---- lobby utilities
    var mus = b('btn-lobby-sound');
    if (mus) mus.addEventListener('click', function () {
      S.soundOn = true;
      toggleMusic();
    });
    var fs = b('btn-fullscreen');
    if (fs) fs.addEventListener('click', toggleFullscreen);
    var help = b('btn-menu-help');
    if (help) help.addEventListener('click', function () {
      flashPrompt('WASD hərəkət · Space atəş · E sandıq · Q silah · Esc fasilə', 3200);
    });
    var bestEl = b('best-wave');
    if (bestEl) bestEl.textContent = String(SAVE.bestWave || 0);

    var shop = b('btn-shop');
    if (shop) shop.addEventListener('click', openShop);
    var close = b('btn-shop-close');
    if (close) close.addEventListener('click', function () {
      if (S.mode === 'paused') { resumeGame(); return; }
      showScreen('start');
    });
    var tabs = document.querySelectorAll('[data-shop-tab]');
    for (var i = 0; i < tabs.length; i++) {
      (function (tab) {
        tab.addEventListener('click', function () {
          shopTab = tab.getAttribute('data-shop-tab');
          for (var j = 0; j < tabs.length; j++) tabs[j].classList.toggle('active', tabs[j] === tab);
          renderShop();
        });
      })(tabs[i]);
    }
    loadSave();
    paintWallet();
    paintHeroPreview(true);

    // the hero stage keeps breathing while the menu is up
    (function loop() {
      if (S.mode === 'menu' || S.mode === 'loading') paintHeroPreview();
      requestAnimationFrame(loop);
    })();
  }

  // ---------------------------------------------------------- boot
  function loadImage(src) {
    return new Promise(function (resolve) {
      var im = new Image();
      im.onload = function () { resolve(im); };
      im.onerror = function () { resolve(null); };
      im.src = src;
    });
  }

  function bootWiring() {
    var b = function (id) { return document.getElementById(id); };
    wireSonZona();
    if (b('btn-clear-menu')) b('btn-clear-menu').addEventListener('click', toMenu);
    if (b('btn-pause')) b('btn-pause').addEventListener('click', function () {
      if (S.mode === 'playing') pauseGame();
      else if (S.mode === 'paused') resumeGame();
    });
    if (b('btn-sound')) b('btn-sound').addEventListener('click', toggleSound);
    if (b('btn-resume')) b('btn-resume').addEventListener('click', resumeGame);
    if (b('btn-restart')) b('btn-restart').addEventListener('click', restartLevel);
    if (b('btn-quit')) b('btn-quit').addEventListener('click', toMenu);
    if (b('btn-next')) b('btn-next').addEventListener('click', nextLevel);
    if (b('btn-retry')) b('btn-retry').addEventListener('click', retryLastMode);
    if (b('btn-restart')) b('btn-restart').addEventListener('click', retryLastMode);
    if (b('btn-menu')) b('btn-menu').addEventListener('click', toMenu);

    // browsers only allow audio after a gesture: the first click starts the score
    var kickAudio = function () {
      if (kickAudio.done) return;
      kickAudio.done = true;
      var ac = audioCtx();
      if (ac && ac.state === 'suspended') ac.resume();
      if (S.soundOn && (S.mode === 'menu' || S.mode === 'loading')) playMusic('menu');
    };
    window.addEventListener('pointerdown', kickAudio, { once: false });
    window.addEventListener('keydown', kickAudio, { once: false });

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('resize', resize);
    window.addEventListener('blur', function () {
      keys = {}; held = null; fireHeld = false;
      if (S.mode === 'playing') pauseGame();
    });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden && S.mode === 'playing') pauseGame();
    });
    window.addEventListener('wheel', function (e) {
      if (S.mode === 'playing') e.preventDefault();
    }, { passive: false });

    if (elTouch) {
      elTouch.addEventListener('pointerdown', touchStart);
      elTouch.addEventListener('pointerup', touchEnd);
      elTouch.addEventListener('pointercancel', touchEnd);
      elTouch.addEventListener('pointerleave', touchEnd);
      elTouch.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    }
  }

  function boot() {
    resize();
    bootWiring();
    wireNet();
    LOBBY.name = 'Oyuncu' + (1 + Math.floor(Math.random() * 99));
    LOBBY.color = PALETTE[Math.floor(Math.random() * PALETTE.length)];
    if (NET && NET.name) NET.name = LOBBY.name;
    zsLobbyChanged();
    if (NET && NET.connectLobby) setTimeout(function () { NET.connectLobby(); }, 300);

    var srcs = [
      'assets/tiles.png', 'assets/traps.png', 'assets/props.png', 'assets/items.png',
      'assets/player.png', 'assets/monsters.png', 'assets/ui.png', 'assets/weapons.png',
      'assets/nature.png', 'assets/ground.png',
      'assets/br_ground.png', 'assets/br_build.png', 'assets/br_walls.png',
      'assets/br_nature.png', 'assets/br_loot.png', 'assets/br_weapons.png',
      'assets/br_ui.png', 'assets/br_heroes.png', 'assets/br_guns.png',
      'assets/zombies.png', 'assets/z_items.png', 'assets/z_props.png'
    ];
    Promise.all(srcs.map(loadImage)).then(function (r) {
      IMG.tiles = r[0]; IMG.traps = r[1]; IMG.props = r[2]; IMG.items = r[3];
      IMG.player = r[4]; IMG.monsters = r[5]; IMG.ui = r[6]; IMG.weapons = r[7];
      IMG.nature = r[8]; IMG.ground = r[9];
      IMG.brGround = r[10]; IMG.brBuild = r[11]; IMG.brWalls = r[12];
      IMG.brNature = r[13]; IMG.brLoot = r[14]; IMG.brWeapons = r[15];
      IMG.brUi = r[16]; IMG.brHeroes = r[17]; IMG.brGuns = r[18];
      IMG.zombies = r[19]; IMG.zItems = r[20]; IMG.zProps = r[21];
      var missing = [];
      ['tiles', 'traps', 'props', 'items', 'player', 'monsters', 'ui', 'weapons'].forEach(function (k) {
        if (!IMG[k]) missing.push(k);
      });
      if (missing.length) {
        elLoading.innerHTML = '<span style="color:#ff8a6a">Şəkil yüklənmədi: ' + missing.join(', ') + '</span>';
        return;
      }
      buildTextures();
      // a tiny dummy level so HUD canvases can paint their sprites
      RNG = mulberry32(12345);
      updateWeaponBar();
      updateHud();
      S.mode = 'menu';
      elLoading.classList.add('done');
      showScreen('start');
      lastTs = 0;
      requestAnimationFrame(frame);

      var qs = location.search;
      var wm = /wavems=(\d+)/.exec(qs);
      if (wm) ARENA_WAVE_OVERRIDE = parseInt(wm[1], 10);
      if (/[?&]selftest=1/.test(qs)) setTimeout(function () { selfTest(); }, 60);
      var as = /autostart=([a-z]+)/.exec(qs);
      if (as) {
        setTimeout(function () {
          if (as[1] === 'zombie') startZombieRun();
          else if (as[1] === 'arena') playSoloArena();
          else if (as[1] === 'solo') playSolo();
          else if (as[1] === 'menu') toMenu();
        }, 120);
      }
    }).catch(function (err) {
      elLoading.innerHTML = '<span style="color:#ff8a6a">Yükləmə xətası: ' + (err && err.message ? err.message : err) + '</span>';
    });
  }

  // ---------------------------------------------------------- self check (?selftest=1)
  // Runs a scripted smoke test in the browser and prints the result to the
  // console: map connectivity, trap fairness, arena setup, wave spawning.
  function selfTest() {
    var out = [];
    var fail = 0;
    function check(name, ok, extra) {
      out.push((ok ? 'PASS ' : 'FAIL ') + name + (extra == null ? '' : ' :: ' + extra));
      if (!ok) fail++;
    }
    function reachableCount() {
      var seen = bfs(maze, player.cx, player.cy);
      var n = 0;
      for (var i = 0; i < seen.length; i++) if (seen[i] >= 0) n++;
      return n;
    }

    // ---- dungeon mode
    S.arena = false;
    startGame({ seed: 424242, level: 1 });
    var walkableTotal = 0;
    for (var i2 = 0; i2 < maze.grid.length; i2++) if (maze.grid[i2] === 0) walkableTotal++;
    check('dungeon: all walkable cells reachable', reachableCount() === walkableTotal,
      reachableCount() + '/' + walkableTotal);
    check('dungeon: hp pool', S.hp === 100 && S.maxHp === 100, S.hp + '/' + S.maxHp);
    check('dungeon: player spawned on open tile', walkable(maze, player.cx, player.cy));

    var badTraps = 0;
    for (var t = 0; t < traps.length; t++) {
      if (cellIsChokepoint(traps[t].cx, traps[t].cy)) badTraps++;
    }
    check('traps: none on a forced chokepoint', badTraps === 0, badTraps + ' bad of ' + traps.length);

    // walking around a trap must exist: remove every trap cell and re-check
    var trapKey = {};
    for (var t3 = 0; t3 < traps.length; t3++) trapKey[traps[t3].cx + ',' + traps[t3].cy] = 1;
    var saved = {};
    for (var k in trapKey) {
      var pr = k.split(',');
      var ix = maze.idx(+pr[0], +pr[1]);
      saved[k] = maze.grid[ix];
      maze.grid[ix] = 1;
    }
    var noTrapReach = reachableCount();
    for (var k2 in saved) maze.grid[maze.idx(+k2.split(',')[0], +k2.split(',')[1])] = saved[k2];
    check('traps: every objective still reachable without stepping on one',
      noTrapReach === walkableTotal - Object.keys(trapKey).length,
      noTrapReach + '/' + (walkableTotal - Object.keys(trapKey).length));

    check('dungeon: has key chest + exit', !!maze.keyChest && !!maze.exit);
    check('dungeon: monsters present', monsters.length > 0, monsters.length);
    check('dungeon: key chest is walkable', walkable(maze, maze.keyChest.x, maze.keyChest.y));

    // ---- arena mode
    startArena({ seed: 777001, online: false });
    check('arena: map is wide', maze.cols >= 40 && maze.rows >= 40, maze.cols + 'x' + maze.rows);
    check('arena: 10 spawn points', maze.spawns.length === 10, maze.spawns.length);
    var spawnOk = true;
    for (var sp = 0; sp < maze.spawns.length; sp++) {
      if (!walkable(maze, maze.spawns[sp].x, maze.spawns[sp].y)) spawnOk = false;
    }
    check('arena: every spawn point is open ground', spawnOk);
    var aWalk = 0;
    for (var a = 0; a < maze.grid.length; a++) if (maze.grid[a] === 0) aWalk++;
    check('arena: whole field connected', reachableCount() === aWalk, reachableCount() + '/' + aWalk);
    check('arena: loot chests placed', chests.length >= 10, chests.length);
    check('arena: weapon chets carry weapons',
      chests.filter(function (c) { return c.kind === 'weapon' && !!c.weapon; }).length >= 5);
    check('arena: ammo + medkits on the ground', pickups.length >= 20, pickups.length);
    check('arena: no traps outdoors', traps.length === 0, traps.length);
    check('arena: practice mode flagged', ARENA.practice === true);

    var before = monsters.length;
    var made = spawnWave(1);
    check('arena: wave spawns beasts', made > 0 && monsters.length === before + made, made + ' made');

    var killed = 0;
    while (monsters.length && killed < 400) {
      hurtMonster(monsters[0], 999, player.cx, player.cy);
      monsters.shift();
      killed++;
    }
    check('arena: beasts can be killed', killed > 0, killed);

    // ---- network layer presence
    check('net: room code generator ready', typeof window.SZNet === 'object' && window.SZNet.supported === true);

    var line = 'SELFTEST ' + (fail === 0 ? 'ALL PASS' : (fail + ' FAILED')) + ' | ' + out.join(' | ');
    console.log(line);
    return { fail: fail, results: out };
  }

  // ---------------------------------------------------------- player settings
  // These are the switches the AYARLAR panel drives. They persist locally so a
  // returning player keeps the same feel for the game.
  var SETTINGS_KEY = 'sonzona.settings.v1';
  var SET = {
    music: true, sfx: true, volume: 70,
    aim: true, autofire: true, touch: true,
    shake: true, lowfx: false,
    difficulty: 'normal',
    // 100 = the reference pace. Below 100 the hero walks slower, above it he
    // runs. Exposed in AYARLAR → Oyun as a slider.
    runSpeed: 100,
    // 'az' (Azərbaycan) or 'tr' (Türkçe)
    lang: 'az'
  };
  // aim assist tuning: only ever bends the shot inside a narrow cone
  var AIM = { assist: true, arc: 0.40, range: 520, pull: 0.88 };
  var DIFFICULTY = {
    easy:   { hp: 0.80, dmg: 0.75, step: 1.15, spawn: 1.15 },
    normal: { hp: 1.00, dmg: 1.00, step: 1.00, spawn: 1.00 },
    hard:   { hp: 1.30, dmg: 1.25, step: 0.90, spawn: 0.88 }
  };

  function loadSettings() {
    try {
      var raw = window.localStorage.getItem(SETTINGS_KEY);
      if (!raw) return;
      var o = JSON.parse(raw);
      if (!o || typeof o !== 'object') return;
      ['music', 'sfx', 'aim', 'autofire', 'touch', 'shake', 'lowfx'].forEach(function (k) {
        if (typeof o[k] === 'boolean') SET[k] = o[k];
      });
      if (typeof o.volume === 'number') SET.volume = clamp(Math.round(o.volume), 0, 100);
      if (typeof o.runSpeed === 'number') SET.runSpeed = clamp(Math.round(o.runSpeed), 60, 160);
      if (o.lang === 'tr' || o.lang === 'az') SET.lang = o.lang;
      if (DIFFICULTY[o.difficulty]) SET.difficulty = o.difficulty;
    } catch (e) { /* a broken settings blob must never block boot */ }
  }
  function saveSettings() {
    try { window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(SET)); } catch (e) { }
  }

  function applySettings() {
    AIM.assist = !!SET.aim;
    S.soundOn = !!(SET.music || SET.sfx);
    MUS.vol = 0.16 * (SET.volume / 70);
    if (SET.music) {
      if (SET.sfx === false && S.soundOn) { /* music only: sfx() checks SET.sfx */ }
    } else {
      stopMusic();
    }
    var vol = document.getElementById('set-volume');
    if (vol) vol.value = String(SET.volume);
    var spd = document.getElementById('set-speed');
    if (spd) spd.value = String(SET.runSpeed);
    var spdOut = document.getElementById('set-speed-out');
    if (spdOut) spdOut.textContent = SET.runSpeed + '%';
    if (player && !player.moving) player.stepMs = playerStepMs();
    if (window.SZI18N && window.SZI18N.apply) {
      try { window.SZI18N.setLang(SET.lang); } catch (e) { }
    }
  }

  function setSetting(key, value) {
    if (!(key in SET)) return SET;
    SET[key] = value;
    saveSettings();
    applySettings();
    if (key === 'touch' && elTouch) {
      elTouch.classList.toggle('hidden', !SET.touch || S.mode !== 'playing');
    }
    if (key === 'music' && !SET.music) stopMusic();
    if (key === 'music' && SET.music && (S.mode === 'menu' || S.mode === 'loading')) playMusic('menu');
    if (key === 'runSpeed' && player && !player.moving) player.stepMs = playerStepMs();
    return SET;
  }

  function settingsSnapshot() {
    return {
      music: SEC(SET.music), sfx: SEC(SET.sfx), volume: SET.volume,
      aim: SEC(SET.aim), autofire: SEC(SET.autofire), touch: SEC(SET.touch),
      shake: SEC(SET.shake), lowfx: SEC(SET.lowfx), difficulty: SET.difficulty,
      runSpeed: SET.runSpeed, lang: SET.lang
    };
  }
  function SEC(v) { return !!v; }

  // sound effects respect their own switch
  var _sfxBase = sfx;
  sfx = function (kind) {
    if (!SET.sfx) return;
    _sfxBase(kind);
  };

  // ---------------------------------------------------------- public bridge
  // lobby.js drives the game through this object only.
  window.SZGame = {
    startSolo: zsStartSolo,
    createRoom: zsCreateRoom,
    joinRoom: zsJoinRoom,
    leaveRoom: zsLeaveRoom,
    playRoom: playRoomGame,
    setRoomMode: zsSetRoomMode,
    setIdentity: zsSetIdentity,
    roomCode: zsRoomCode,
    roomMode: zsRoomMode,
    playerCount: zsPlayerCount,
    squadCap: zsSquadCap,
    isHost: zsIsHost,
    peers: zsPeers,
    openRooms: zsOpenRooms,
    netStatus: zsNetStatus,
    connectLobby: zsConnectLobby,
    backToMenu: zsBackToMenu,
    gameMode: zsGameMode,
    snapshot: zsSnapshotForLobby,
    refreshLobby: zsLobbyChanged,
    toMenu: toMenu,
    toggleFullscreen: toggleFullscreen,
    settings: settingsSnapshot,
    setSetting: setSetting,
    applySettings: applySettings,
    loadSettings: loadSettings,
    save: function () { return SAVE; },
    paintWallet: paintWallet,
    paintHero: paintHeroPreview,
    playMusic: playMusic,
    stopMusic: stopMusic,
    toggleMusic: toggleMusic,
    setSound: function (on) {
      var b = document.getElementById('btn-sound');
      S.soundOn = !!on;
      if (b) { b.classList.toggle('off', !S.soundOn); b.textContent = S.soundOn ? '♪' : '✕'; }
      if (S.soundOn) startMusic(); else stopMusic();
    },
    isSoundOn: function () { return !!S.soundOn; },
    heroesImage: function () { return IMG.brHeroes; },
    skinRow: function (skin) { return (SKINS[skin] || SKINS.miner).row; },
    skinName: function (skin) { return (SKINS[skin] || SKINS.miner).name; },
    weaponName: function (w) { return (WEAPONS[w] || {}).name || ''; },
    perkName: function (perk) { return (PERKS[perk] || {}).name || ''; },
    syncStats: function () { return { gold: SAVE.gold, bestWave: Math.max(SAVE.bestWave || 0, ZW.best || 0), level: 1 }; },
    showScreen: showScreen,
    mode: function () { return S.mode; }
  };

  // debug helpers (?debug=1)
  if (/[?&]debug=1/.test(location.search)) {
    window.__sz = {
      state: S, net: NET, maze: function () { return maze; }, player: function () { return player; },
      monsters: function () { return monsters; }, chests: function () { return chests; },
      inv: INV, weapons: WEAPONS, start: startGame, arena: function () { return ARENA; },
      startArena: startArena, spawnWave: spawnWave, selfTest: selfTest,
      startZombie: startZombieRun, zombies: function () { return ZW; },
      spawnZombie: spawnZombie,
      give: function (k) { giveWeapon(k); },
      ammo: function (k, n) { INV.ammo[k] = n; updateHud(); },
      gotoKey: function () {
        if (!player) return;
        player.cx = maze.keyChest.x; player.cy = maze.keyChest.y;
        player.fx = player.cx; player.fy = player.cy;
        snapCamera(); updatePrompt();
      },
      teleport: function (x, y, arrive) {
        if (!walkable(maze, x, y)) return false;
        player.cx = x; player.cy = y; player.fx = x; player.fy = y;
        player.moving = false;
        snapCamera();
        if (arrive) onArrive();
        return true;
      }
    };
  }

  boot();
})();
