/* ============================================================
   EMBER LABYRINTH — isometric pixel dungeon crawler
   Pure static canvas game. All art comes from the sprite atlases.
   ============================================================ */
(function () {
  'use strict';

  // ---------------------------------------------------------- geometry
  var SRC = 128;          // atlas cell size (world sprites)
  var UI_SRC = 64;        // atlas cell size (ui icons)
  var HW = 64;            // iso half-tile width
  var HH = 32;            // iso half-tile height
  var WALL_H = 78;        // wall extrusion height (px)
  var MOVE_MS = 205;      // player ms per step  (slower, weightier)
  var EQUIP = 0.86;       // sprite draw scale

  var DIRV = {
    up: { x: 0, y: -1 }, down: { x: 0, y: 1 },
    left: { x: -1, y: 0 }, right: { x: 1, y: 0 }
  };
  var DIR_IDX = { down: 0, up: 1, right: 2, left: 3 };
  // iso screen angles for each logical direction
  var DIR_ANG = { right: 0.4636, down: 2.6779, left: -2.6779, up: -0.4636 };
  var OPP = { up: 'down', down: 'up', left: 'right', right: 'left' };

  // tile atlas rows
  var FLOORS = [0, 1, 2, 3, 4, 5];

  // prop cell indices in props.png
  var P = {
    barrel: [0, 0], crate: [1, 0], barrelBroken: [2, 0], crateBroken: [3, 0],
    statue: [4, 0], gargoyle: [5, 0], pillar: [6, 0], rubble: [7, 0],
    bones: [0, 1], moss: [1, 1], puddle: [2, 1], cobweb: [3, 1],
    grate: [4, 1], spikeFloor: [5, 1], brazier: [6, 1], brazierOff: [7, 1],
    skulls: [0, 2], skullsBig: [1, 2], torch: [2, 2], torchOut: [3, 2],
    chainWall: [4, 2], chainH: [5, 2], barricade: [6, 2], gateBars: [7, 2],
    rubbleSmall: [0, 3], chestFull: [1, 3]
  };
  // item cell indices in items.png
  var I = {
    key: [0, 0], keyGlow: [1, 0], keySilver: [2, 0], chest: [3, 0],
    chestLocked: [4, 0], chestOpen: [5, 0], battery: [6, 0], batteryPack: [7, 0],
    potionRed: [0, 1], potionGold: [1, 1], compass: [2, 1], coinBag: [3, 1],
    gem: [4, 1], skullItem: [5, 1], lantern: [6, 1], torchItem: [7, 1],
    amulet: [0, 2], scroll: [1, 2]
  };
  // trap cells in traps.png
  var T = { plate: 0, plateDown: 1, spikes: 2, spikesMid: 3, pit: 4, pitDark: 5, gas: 6, gasVent: 7 };
  // ui cells in ui.png
  var U = {
    heartFull: [0, 0], heartHalf: [1, 0], heartEmpty: [2, 0], heartDead: [3, 0],
    battFull: [4, 0], battMid: [5, 0], battLow: [6, 0], battDead: [7, 0],
    keyIcon: [0, 1], slot: [1, 1], torch: [2, 1], compass: [3, 1],
    lock: [4, 1], warn: [5, 1], play: [6, 1], pause: [7, 1],
    coin: [0, 2], skull: [1, 2], door: [2, 2], gear: [3, 2],
    arrowUp: [4, 2], arrowLeft: [5, 2], arrowDown: [6, 2], arrowRight: [7, 2]
  };

  // ---------------------------------------------------------- dom
  var canvas = document.getElementById('game-canvas');
  var ctx = canvas.getContext('2d');
  var lightCanvas = document.createElement('canvas');
  var lctx = lightCanvas.getContext('2d');
  var texCanvas = document.createElement('canvas');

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

  var screens = {
    start: document.getElementById('screen-start'),
    pause: document.getElementById('screen-pause'),
    clear: document.getElementById('screen-clear'),
    over: document.getElementById('screen-over')
  };

  var heartsCtx = elHearts.getContext('2d');
  var battCtx = elBatt.getContext('2d');
  var keyCtx = elKeySlot.getContext('2d');
  var coinsCtx = elCoins.getContext('2d');

  // ---------------------------------------------------------- images & textures
  var IMG = { tiles: null, traps: null, props: null, items: null, player: null, monsters: null, ui: null };
  var TEX = { floor: [], wallL: null, wallR: null, cap: null };

  // ---------------------------------------------------------- state
  var S = {
    mode: 'loading', level: 1, hp: 3, maxHp: 3, battery: 100, hasKey: false,
    coins: 0, time: 0, totalTime: 0, soundOn: true, run: 0, kills: 0
  };

  var maze = null, nextMaze = null, player = null;
  var monsters = [], pickups = [], chests = [], traps = [], props = [], lurkers = [];
  var cam = { x: 0, y: 0 };
  var view = { w: 0, h: 0, dpr: 1, zoom: 1 };
  var lastTs = 0, flicker = 1, invuln = 0, shake = 0, flash = 0;
  var keys = {};
  var buckets = {};       // per-frame entity buckets by cell
  var dust = [];
  var noise = { t: 0, level: 0 };
  var DEBUG_LIGHT = /(?:\?|&)nolight=1/.test(location.search);

  // ---------------------------------------------------------- utils
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function ease(t) { return t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t; }
  function rnd(n) { return Math.floor(Math.random() * n); }
  function pick(a) { return a[rnd(a.length)]; }
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = rnd(i + 1), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function hash2(i, j) {
    var h = (i * 374761393 + j * 668265263) | 0;
    h = (h ^ (h >> 13)) * 1274126177 | 0;
    return ((h ^ (h >> 16)) >>> 0) / 4294967295;
  }
  function fmtTime(ms) {
    var s = Math.floor(ms / 1000), m = Math.floor(s / 60);
    s = s % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }
  function isoX(gx, gy) { return (gx - gy) * HW; }
  function isoY(gx, gy) { return (gx + gy) * HH + HH; }
  function gridDist(ax, ay, bx, by) { return Math.abs(ax - bx) + Math.abs(ay - by); }

  // ---------------------------------------------------------- maze
  function genMaze(cols, rows) {
    if (cols % 2 === 0) cols++;
    if (rows % 2 === 0) rows++;
    var g = new Uint8Array(cols * rows).fill(1);
    var idx = function (x, y) { return y * cols + x; };
    var stack = [[1, 1]];
    g[idx(1, 1)] = 0;
    var guard = 0;
    while (stack.length && guard++ < 300000) {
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

  function carveRooms(m, n) {
    for (var k = 0; k < n; k++) {
      var rw = 3 + rnd(2) * 2, rh = 3 + rnd(2) * 2;
      var x = 2 + rnd(Math.max(1, m.cols - rw - 4));
      var y = 2 + rnd(Math.max(1, m.rows - rh - 4));
      for (var j = y; j < Math.min(y + rh, m.rows - 1); j++) {
        for (var i = x; i < Math.min(x + rw, m.cols - 1); i++) {
          m.grid[m.idx(i, j)] = 0;
        }
      }
    }
    // guarantee connectivity of everything reachable from (1,1)
    var seen = bfs(m, 1, 1);
    for (var j2 = 1; j2 < m.rows - 1; j2++) {
      for (var i2 = 1; i2 < m.cols - 1; i2++) {
        if (m.grid[m.idx(i2, j2)] === 0 && seen[m.idx(i2, j2)] < 0) {
          m.grid[m.idx(i2, j2)] = 1;
        }
      }
    }
  }

  function openExtraDoors(m, n) {
    var tries = 0;
    var made = 0;
    while (made < n && tries++ < 400) {
      var x = 2 + rnd(Math.max(1, m.cols - 4));
      var y = 2 + rnd(Math.max(1, m.rows - 4));
      if (m.grid[m.idx(x, y)] !== 1) continue;
      // only remove a wall that separates two floors (a doorway, not a hole)
      var horiz = (x % 2 === 1 && y % 2 === 0 && walkable(m, x - 1, y) && walkable(m, x + 1, y));
      var vert = (y % 2 === 1 && x % 2 === 0 && walkable(m, x, y - 1) && walkable(m, x, y + 1));
      if (horiz || vert) { m.grid[m.idx(x, y)] = 0; made++; }
    }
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

  function hasLine(a, b, m) {
    // grid supercover check
    var ax = a.x, ay = a.y, bx = b.x, by = b.y;
    var dx = Math.abs(bx - ax), dy = Math.abs(by - ay);
    var sx = ax < bx ? 1 : -1, sy = ay < by ? 1 : -1;
    var err = dx - dy, x = ax, y = ay, guard = 0;
    while (guard++ < 200) {
      if (x === bx && y === by) return true;
      if (!(x === ax && y === ay) && !walkable(m, x, y)) return false;
      var e2 = 2 * err;
      if (e2 > -dy) { err -= dy; x += sx; }
      if (e2 < dx) { err += dx; y += sy; }
    }
    return false;
  }

  // ---------------------------------------------------------- level
  function buildLevel(level) {
    var cols = Math.min(17 + (level - 1) * 2, 37);
    var rows = Math.min(15 + (level - 1) * 2, 31);
    var m = genMaze(cols, rows);
    carveRooms(m, Math.min(4 + Math.floor(level / 2), 8));
    // knock out extra doorways so the halls connect instead of dead-ending
    openExtraDoors(m, Math.floor(m.cols * m.rows / 90));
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
      level: level, cells: cells
    };
  }

  function populate(lv) {
    var m = maze;
    var used = {};
    function take(minD) {
      for (var t = 0; t < 400; t++) {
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

    used[m.keyChest.x + ',' + m.keyChest.y] = 1;
    chests.push({ cx: m.keyChest.x, cy: m.keyChest.y, open: false, kind: 'key', openT: 0 });

    var lootN = Math.min(2 + Math.floor(lv / 2), 5);
    for (var i = 0; i < lootN; i++) {
      var c = take(4); if (!c) break;
      chests.push({ cx: c.x, cy: c.y, open: false, kind: 'loot', openT: 0 });
    }

    var batN = Math.min(2 + Math.floor(lv / 2), 5);
    for (var b = 0; b < batN; b++) {
      var cb = take(3); if (!cb) break;
      pickups.push({ cx: cb.x, cy: cb.y, type: 'battery', t: Math.random() * 6, pop: 0 });
    }
    var coinN = Math.min(3 + lv, 9);
    for (var ci = 0; ci < coinN; ci++) {
      var cc = take(2); if (!cc) break;
      pickups.push({ cx: cc.x, cy: cc.y, type: 'coin', t: Math.random() * 6, pop: 0 });
    }
    var cp = take(3);
    if (cp) pickups.push({ cx: cp.x, cy: cp.y, type: 'potion', t: 0, pop: 0 });

    var trapN = Math.min(2 + Math.floor(lv / 2), 11);
    for (var t2 = 0; t2 < trapN; t2++) {
      var ct = take(4); if (!ct) break;
      traps.push({ cx: ct.x, cy: ct.y, cool: 0, armed: true, warn: 0, t: Math.random() * 3 });
    }

    // ---- monsters: three distinct archetypes
    var spawnCells = m.cells.filter(function (c) {
      return c.d > 5 && gridDist(c.x, c.y, m.start.x, m.start.y) > 5;
    });
    shuffle(spawnCells);
    var count = Math.min(3 + Math.floor(lv / 2), 8);
    var types = ['stalker', 'prowler', 'charger'];
    var spawned = 0;
    for (var mi = 0; mi < spawnCells.length && spawned < count; mi++) {
      var cm = spawnCells[mi];
      if (used[cm.x + ',' + cm.y]) continue;
      if (gridDist(cm.x, cm.y, m.start.x, m.start.y) < 5) continue;
      used[cm.x + ',' + cm.y] = 1;
      monsters.push(makeMonster(types[spawned % 3], cm.x, cm.y));
      spawned++;
    }
    // fallback: if the map is very tight, still guarantee at least two beasts
    if (spawned < 2) {
      for (var fi = 0; fi < m.cells.length && spawned < 2; fi++) {
        var fc = m.cells[fi];
        if (fc.x === m.start.x && fc.y === m.start.y) continue;
        if (monsters.some(function (o) { return o.cx === fc.x && o.cy === fc.y; })) continue;
        monsters.push(makeMonster(types[spawned % 3], fc.x, fc.y));
        spawned++;
      }
    }

    // ---- decorations
    var decor = [P.pillar, P.brazier, P.statue, P.barrel, P.crate, P.cobweb, P.skulls,
      P.bones, P.rubble, P.moss, P.puddle, P.gargoyle, P.barrelBroken, P.crateBroken,
      P.skullsBig, P.rubbleSmall];
    var decorN = 20 + Math.min(lv * 3, 22);
    for (var di = 0; di < decorN; di++) {
      var cd = take(2); if (!cd) break;
      var spr = pick(decor);
      var flat = (spr === P.cobweb || spr === P.moss || spr === P.puddle || spr === P.bones);
      props.push({ cx: cd.x, cy: cd.y, spr: spr, flat: flat, burn: spr === P.brazier });
    }

    // ---- watchers lurking in the void outside the dungeon
    var per = [];
    for (var li = 0; li < 10; li++) {
      var side = li % 4, px2, py2;
      if (side === 0) { px2 = -1.2 - Math.random() * 2.4; py2 = Math.random() * m.rows; }
      else if (side === 1) { px2 = m.cols + Math.random() * 2.4; py2 = Math.random() * m.rows; }
      else if (side === 2) { px2 = Math.random() * m.cols; py2 = -1.2 - Math.random() * 2.4; }
      else { px2 = Math.random() * m.cols; py2 = m.rows + Math.random() * 2.4; }
      per.push({
        gx: px2, gy: py2, seed: Math.random() * 100,
        blink: Math.random() * 3, scale: 0.85 + Math.random() * 0.55
      });
    }
    lurkers = per;
  }

  function makeMonster(type, cx, cy) {
    // huntStep is deliberately slower than the player's MOVE_MS (205),
    // so a running player always out-paces a beast in a straight corridor.
    var cfg = {
      stalker: { step: 360, huntStep: 268, sight: 6.2 },
      prowler: { step: 340, huntStep: 300, sight: 4.2 },
      charger: { step: 400, huntStep: 330, sight: 3.4 }
    }[type];
    return {
      type: type, cx: cx, cy: cy,
      x: isoX(cx, cy), y: isoY(cx, cy),
      fx: cx, fy: cy,
      dir: pick(['up', 'down', 'left', 'right']),
      moving: false, t: 0, from: null, to: null,
      stepMs: cfg.step, idleStep: cfg.step, huntStep: cfg.huntStep,
      site: cfg.sight, state: 'idle', wait: 400 + Math.random() * 900,
      phase: Math.random() * 100, anim: Math.random() * 4,
      anchor: { x: cx, y: cy }, patrol: [], pIdx: 0,
      huntT: 0, target: null, repathT: 0, restT: 0, alive: true, hitBob: 0,
      attackCd: 0, strikeT: 0
    };
  }

  function startLevel(lv, keepStats) {
    maze = (nextMaze && nextMaze.level === lv) ? nextMaze : buildLevel(lv);
    nextMaze = buildLevel(lv + 1);
    S.level = lv;
    S.hasKey = false;
    S.time = 0;
    invuln = 1.1;
    if (!keepStats) { S.battery = 100; S.coins = 0; S.hp = S.maxHp; }
    S.battery = Math.max(S.battery, 55);
    populate(lv);
    player = {
      cx: maze.start.x, cy: maze.start.y,
      fx: maze.start.x, fy: maze.start.y,
      x: isoX(maze.start.x, maze.start.y), y: isoY(maze.start.x, maze.start.y),
      dir: 'down', moving: false, t: 0, from: null, to: null,
      fromG: null, toG: null, frame: 0, anim: 0, bump: 0, stepMs: MOVE_MS
    };
    for (var i = 0; i < monsters.length; i++) seedPatrol(monsters[i]);
    elLevel.textContent = String(S.level);
    elTime.textContent = '0:00';
    updateHud();
    snapCamera();
    makeDust();
  }

  function rebuuildNext() { /* kept for clarity of level flow */ }

  // ---------------------------------------------------------- pathfinding
  function pathTo(sx, sy, tx, ty, limit) {
    var m = maze;
    if (!walkable(m, tx, ty)) return null;
    var n = m.cols * m.rows;
    var prev = new Int32Array(n).fill(-2);
    var q = [m.idx(sx, sy)];
    prev[q[0]] = -1;
    var head = 0, found = false;
    var goal = m.idx(tx, ty);
    var budget = limit || 900;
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

  // ---------------------------------------------------------- camera
  function viewSize() { return { w: canvas.width / view.dpr, h: canvas.height / view.dpr }; }

  function recomputeZoom() {
    var vs = viewSize();
    // keep roughly 11-13 tiles visible horizontally on desktop, fewer on phones
    var zx = vs.w / (HW * 2 * 9.2);
    var zy = vs.h / (HH * 2 * 7.4);
    view.zoom = clamp(Math.min(zx, zy), 0.62, 1.55);
  }

  function worldToScreen(wx, wy) {
    var vs = viewSize();
    return {
      x: (wx - cam.x) * view.zoom + vs.w / 2,
      y: (wy - cam.y) * view.zoom + vs.h / 2
    };
  }

  function targetCam() {
    if (!player) return { x: 0, y: 0 };
    return { x: isoX(player.fx, player.fy), y: isoY(player.fx, player.fy) - 12 };
  }
  function snapCamera() {
    var t = targetCam();
    cam.x = t.x; cam.y = t.y;
  }
  function updateCamera(dt) {
    var t = targetCam();
    var k = 1 - Math.pow(0.0009, dt / 1000);
    cam.x = lerp(cam.x, t.x, k);
    cam.y = lerp(cam.y, t.y, k);
  }

  // ---------------------------------------------------------- player input
  var held = null;
  var repeatT = 0;

  function onKeyDown(e) {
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
    if (e.key === ' ') {
      e.preventDefault();
      if (S.mode === 'menu') startGame();
      else if (S.mode === 'clear') nextLevel();
      else if (S.mode === 'over') startGame();
    }
  }

  function onKeyUp(e) {
    var d = KEYMAP[e.key];
    if (d) {
      keys[d] = false;
      if (held === d) {
        held = null;
        var rest = ['up', 'down', 'left', 'right'].filter(function (k) { return keys[k]; });
        if (rest.length) held = rest[0];
      }
    }
  }

  var KEYMAP = {
    w: 'up', W: 'up', ArrowUp: 'up', 'ц': 'up', 'Ц': 'up',
    s: 'down', S: 'down', ArrowDown: 'down', 'ы': 'down', 'Ы': 'down',
    a: 'left', A: 'left', ArrowLeft: 'left', 'ф': 'left', 'Ф': 'left',
    d: 'right', D: 'right', ArrowRight: 'right', 'в': 'right', 'В': 'right'
  };

  function tryStep(dir) {
    if (!player || S.mode !== 'playing' || player.moving) return;
    if (!keys[dir] && dir !== held) { /* allow buffered taps anyway */ }
    var v = DIRV[dir];
    var nx = player.cx + v.x, ny = player.cy + v.y;
    player.dir = dir;
    if (!walkable(maze, nx, ny)) {
      player.bump = 6;
      sfx('bump');
      return;
    }
    player.moving = true;
    player.t = 0;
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
      player.fx = lerp(player.ax, player.cx, ease(p));
      player.fy = lerp(player.ay, player.cy, ease(p));
      player.anim += dt;
      player.frame = 1 + (Math.floor(player.anim / 105) % 3);
      if (p >= 1) {
        player.moving = false;
        player.fx = player.cx; player.fy = player.cy;
        player.frame = 0;
        onArrive();
      }
    } else {
      player.anim = 0;
      player.frame = 0;
      // gentle auto-repeat while a direction is held
      if (held && keys[held] && S.mode === 'playing') {
        repeatT += dt;
        if (repeatT > 24) { repeatT = 0; tryStep(held); }
      }
    }

    if (!player.moving) {
      var order = ['up', 'down', 'left', 'right'];
      for (var i = 0; i < order.length; i++) {
        if (keys[order[i]] && order[i] !== held) { held = order[i]; break; }
      }
    }
  }

  function onArrive() {
    // pickups
    for (var i = pickups.length - 1; i >= 0; i--) {
      var it = pickups[i];
      if (it.cx === player.cx && it.cy === player.cy) {
        it.pop = 1;
        collect(it);
        pickups.splice(i, 1);
      }
    }
    // traps
    for (var t = 0; t < traps.length; t++) {
      var tr = traps[t];
      if (tr.cx === player.cx && tr.cy === player.cy) {
        if (tr.cool <= 0) {
          tr.cool = 2.6;
          tr.warn = 0.75;
          damage('Tikan tələsi!');
          sfx('spike');
        } else {
          flashPrompt('Tələ yenicə işə düşdü', 900);
        }
      }
    }
    // exit gate
    if (maze.exit.x === player.cx && maze.exit.y === player.cy) {
      if (S.hasKey) levelClear();
      else { flashPrompt('Qapı bağlıdır — açarı tap', 1700); sfx('locked'); }
    }
    updatePrompt();
  }

  function collect(it) {
    if (it.type === 'battery') {
      S.battery = Math.min(100, S.battery + 42);
      flashPrompt('Batareya +42%', 1200);
      sfx('pickup');
    } else if (it.type === 'coin') {
      S.coins += 5;
      sfx('coin');
    } else if (it.type === 'potion') {
      if (S.hp < S.maxHp) { S.hp++; flashPrompt('Can bərpa olundu', 1200); }
      else { S.coins += 10; flashPrompt('Can doludur — qızıl +10', 1200); }
      sfx('heal');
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
    var c = chestAt(player.cx, player.cy);
    if (!c) {
      var v = DIRV[player.dir];
      c = chestAt(player.cx + v.x, player.cy + v.y);
    }
    if (!c) return;
    c.open = true;
    c.openT = 0;
    sfx('open');
    if (c.kind === 'key') {
      S.hasKey = true;
      flashPrompt('AÇAR TAPILDI — çıxış qapısı açıldı!', 2600);
      sfx('key');
      cameraShake(5);
      for (var i = 0; i < 26; i++) spawnSpark(c.cx, c.cy, 'gold');
    } else {
      var roll = Math.random();
      if (roll < 0.42) { S.battery = Math.min(100, S.battery + 34); flashPrompt('Sandıq: batareya +34%', 1500); sfx('pickup'); }
      else if (roll < 0.76) { S.coins += 15; flashPrompt('Sandıq: qızıl +15', 1500); sfx('coin'); }
      else if (S.hp < S.maxHp) { S.hp++; flashPrompt('Sandıq: can +1', 1500); sfx('heal'); }
      else { S.coins += 25; flashPrompt('Sandıq: qızıl +25', 1500); sfx('coin'); }
      for (var j = 0; j < 14; j++) spawnSpark(c.cx, c.cy, 'gold');
    }
    updateHud();
    updatePrompt();
  }

  function updatePrompt() {
    if (!player) return;
    var near = chestAt(player.cx, player.cy);
    if (!near) {
      var v = DIRV[player.dir];
      near = chestAt(player.cx + v.x, player.cy + v.y);
    }
    if (near) {
      elPrompt.textContent = near.kind === 'key' ? 'E — açar sandığını aç' : 'E — sandığı aç';
      elPrompt.classList.add('show');
    } else if (!elPrompt.dataset.temp) {
      elPrompt.classList.remove('show');
    }
  }

  // ---------------------------------------------------------- monsters AI
  function seedPatrol(m) {
    var cells = maze.cells;
    var out = [];
    for (var i = 0; i < 7; i++) {
      for (var t = 0; t < 60; t++) {
        var c = cells[rnd(cells.length)];
        if (!c) continue;
        if (gridDist(c.x, c.y, m.anchor.x, m.anchor.y) > 8) continue;
        if (gridDist(c.x, c.y, m.anchor.x, m.anchor.y) < 2) continue;
        out.push({ x: c.x, y: c.y });
        break;
      }
    }
    m.patrol = out;
    m.pIdx = 0;
  }

  function monsterCanSee(m) {
    if (S.mode !== 'playing') return false;
    var d = gridDist(m.cx, m.cy, player.cx, player.cy);
    if (d > m.site) return false;
    if (m.type === 'stalker') {
      // sees what its flashlight-broken vision reaches: needs a clear line
      return hasLine({ x: m.cx, y: m.cy }, { x: player.cx, y: player.cy }, maze);
    }
    if (m.type === 'prowler') {
      // hears footsteps: no line of sight needed but shorter range at distance
      return d <= m.site;
    }
    return hasLine({ x: m.cx, y: m.cy }, { x: player.cx, y: player.cy }, maze);
  }

  function cellOccupiedByPlayer(nx, ny) {
    return player && player.cx === nx && player.cy === ny;
  }

  function monsterStep(m, nx, ny, speedMs) {
    if (cellOccupiedByPlayer(nx, ny)) {
      // never stand on the player — lunge and retreat instead
      m.dir = dirBetween(m.cx, m.cy, nx, ny);
      m.state = 'strike';
      m.strikeT = 260;
      m.moving = false;
      m.path = null;
      return;
    }
    m.dir = dirBetween(m.cx, m.cy, nx, ny);
    m.ax = m.cx; m.ay = m.cy;
    m.cx = nx; m.cy = ny;
    m.moving = true;
    m.t = 0;
    m.speedMs = speedMs;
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
      var d = ['up', 'down', 'left', 'right'][i];
      var v = DIRV[d];
      if (walkable(maze, m.cx + v.x, m.cy + v.y)) opts.push({ d: d, x: m.cx + v.x, y: m.cy + v.y });
    }
    if (!opts.length) return false;
    var back = OPP[m.dir];
    var fwd = opts.filter(function (o) { return o.d === m.dir; });
    var noBack = opts.filter(function (o) { return o.d !== back; });
    var pool = fwd.length && Math.random() < 0.55 ? fwd : (noBack.length ? noBack : opts);
    var o2 = pool[rnd(pool.length)];
    monsterStep(m, o2.x, o2.y, m.idleStep);
    return true;
  }

  function updateMonsters(dt) {
    if (!player) return;
    for (var i = 0; i < monsters.length; i++) {
      var m = monsters[i];

      // animation / motion integration
      m.anim += dt * 0.005;
      if (m.hitBob > 0) m.hitBob = Math.max(0, m.hitBob - dt * 0.004);
      if (m.moving) {
        m.t += dt;
        var p = clamp(m.t / m.speedMs, 0, 1);
        m.fx = lerp(m.ax, m.cx, ease(p));
        m.fy = lerp(m.ay, m.cy, ease(p));
        if (p >= 1) {
          m.moving = false;
          m.fx = m.cx; m.fy = m.cy;
          if (m.state === 'dash') { dashStep(m); continue; }
        }
        continue;
      }

      if (m.state === 'dead') { m.deadT += dt; continue; }
      if (m.state === 'rest') {
        m.restT -= dt;
        if (!m.faceSet) { m.faceSet = true; m.dir = OPP[m.dir] || m.dir; }
        if (m.restT <= 0) { m.state = 'idle'; m.wait = 220; m.faceSet = false; }
        continue;
      }
      if (m.state === 'strike') {
        m.strikeT -= dt;
        if (m.strikeT <= 0) {
          m.state = 'rest';
          m.restT = 620;
          m.faceSet = false;
        }
        continue;
      }
      if (m.attackCd > 0) m.attackCd -= dt;
      if (m.state === 'windup') {
        m.windT -= dt;
        if (m.windT <= 0) startCharge(m);
        continue;
      }
      if (m.state === 'dash') { continue; }

      // dazzled by the flashlight beam?
      var dPlayer = gridDist(m.cx, m.cy, player.cx, player.cy);
      var lit = inBeam(m.cx, m.cy, dPlayer) && hasLine({ x: player.cx, y: player.cy }, { x: m.cx, y: m.cy }, maze);
      if (lit && m.type !== 'charger' && dPlayer <= 4.0) {
        m.dazzle = 900;
        m.memory = 0;
        if (m.state === 'hunt' || m.state === 'search') {
          m.state = 'retreat';
          m.retreatT = 700;
          m.path = pathTo(m.cx, m.cy, m.anchor.x, m.anchor.y);
        }
      }
      if (m.dazzle > 0) {
        m.dazzle -= dt;
        m.wait = Math.max(m.wait, 60);
        if (m.dazzle > 0) continue;
      }
      if (m.state === 'retreat') {
        m.retreatT -= dt;
        if (!m.path || m.retreatT <= 0) { m.state = 'search'; m.searchT = 1600; m.path = null; }
        else followPath(m, m.idleStep);
        continue;
      }

      // perception
      var sees = monsterCanSee(m);
      if (sees) {
        m.lastSeen = { x: player.cx, y: player.cy };
        m.alert = 1;
        m.memory = 2100;
        if (m.type === 'charger') {
          var aligned = (m.cx === player.cx || m.cy === player.cy);
          if (aligned && m.state !== 'windup' && m.state !== 'dash' && dPlayer <= 8 && dPlayer > 1) {
            m.state = 'windup';
            m.windT = 720;
            m.chargeAxis = m.cx === player.cx ? 'y' : 'x';
            m.chargeDir = dirBetween(m.cx, m.cy, player.cx, player.cy);
            m.dodgeTarget = null;
            sfx('growl');
            continue;
          }
        }
        if (m.state !== 'hunt' && dPlayer > 1) {
          m.state = 'hunt';
          m.repathT = 0;
          m.path = pathTo(m.cx, m.cy, player.cx, player.cy);
        }
      } else if (m.memory > 0) {
        m.memory -= dt;
      }

      // state machine
      if (m.state === 'hunt') {
        if (sees) {
          // keep a menacing one-cell distance instead of hugging the player
          if (dPlayer <= 1) {
            m.wait = 140;
            m.dir = dirBetween(m.cx, m.cy, player.cx, player.cy);
            continue;
          }
          m.repathT -= dt;
          if (m.repathT <= 0 || !m.path || !m.path.length) {
            m.path = pathTo(m.cx, m.cy, player.cx, player.cy);
            m.repathT = m.type === 'charger' ? 260 : 520;
          }
          followPath(m, m.huntStep);
        } else {
          if (m.memory <= 0) {
            m.state = 'search';
            m.searchT = 1500;
            m.path = m.lastSeen ? pathTo(m.cx, m.cy, m.lastSeen.x, m.lastSeen.y) : null;
            m.lookT = 0;
          } else if (m.lastSeen) {
            if (!m.path || !m.path.length) m.path = pathTo(m.cx, m.cy, m.lastSeen.x, m.lastSeen.y);
            followPath(m, m.huntStep);
          }
        }
        continue;
      }

      if (m.state === 'search') {
        m.searchT -= dt;
        m.lookT -= dt;
        if (m.lookT <= 0) {
          m.dir = pick(['up', 'down', 'left', 'right']);
          m.lookT = 420 + Math.random() * 340;
        }
        if (m.searchT <= 0) {
          m.state = 'idle';
          m.anchor = { x: m.cx, y: m.cy };
          seedPatrol(m);
          m.path = null;
          m.wait = 300;
        }
        continue;
      }

      // idle / patrol
      m.wait -= dt;
      if (m.wait > 0) continue;
      m.wait = m.type === 'prowler' ? 260 + Math.random() * 520 : 420 + Math.random() * 900;

      if (m.type === 'prowler' || Math.random() < 0.42) {
        if (m.patrol.length) {
          if (!m.path || !m.path.length) {
            m.pIdx = (m.pIdx + 1) % m.patrol.length;
            var wp = m.patrol[m.pIdx];
            m.path = pathTo(m.cx, m.cy, wp.x, wp.y);
          }
          if (!followPath(m, m.idleStep)) chooseWander(m);
        } else {
          chooseWander(m);
        }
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
    dashStep(m);
  }

  function dashStep(m) {
    var v = DIRV[m.dashDir];
    var nx = m.cx + v.x, ny = m.cy + v.y;
    if (!walkable(maze, nx, ny) || m.dashLeft <= 0) {
      m.state = 'rest';
      m.restT = 820;
      cameraShake(3);
      return;
    }
    m.path = null;
    m.moving = true;
    m.t = 0;
    m.speedMs = 92;
    m.dir = m.dashDir;
    m.ax = m.cx; m.ay = m.cy;
    m.cx = nx; m.cy = ny;
    m.dashLeft--;
    m.afterDash = true;
  }

  function checkMonsters() {
    if (invuln > 0) return;
    for (var i = 0; i < monsters.length; i++) {
      var m = monsters[i];
      if (m.state === 'dead') continue;
      var d = gridDist(m.cx, m.cy, player.cx, player.cy);
      var lunging = (m.state === 'dash' || m.state === 'strike' || m.state === 'windup');
      var touching = d === 0 || (d === 1 && (lunging || m.attackCd <= 0));
      if (!touching) continue;
      // only hit from the front-ish, so sneaking past behind them works
      var facing = true;
      if (d === 1) {
        var v = DIRV[m.dir];
        facing = (m.cx + v.x === player.cx && m.cy + v.y === player.cy);
      }
      if (!facing && !lunging) continue;
      damage(m.type === 'charger' ? 'Zərbə endirdi!' : 'Qaranlıq canlısı!');
      sfx('hurt');
      m.attackCd = 3000;
      m.moving = false;
      if (m.ax !== undefined) { m.cx = m.ax; m.cy = m.ay; m.fx = m.ax; m.fy = m.ay; }
      m.state = 'rest';
      m.restT = 1500 + Math.random() * 500;
      m.faceSet = false;
      m.hitBob = 1;
      m.path = null;
      cameraShake(9);
      return;
    }
  }

  function inBeam(cx, cy, dist) {
    if (!player || S.battery <= 1) return false;
    if (dist > 5.2) return false;
    var ang = Math.atan2(isoY(cx, cy) - isoY(player.fx, player.fy), isoX(cx, cy) - isoX(player.fx, player.fy));
    var base = DIR_ANG[player.dir];
    var diff = Math.atan2(Math.sin(ang - base), Math.cos(ang - base));
    return Math.abs(diff) < 0.62;
  }

  function damage(msg) {
    invuln = 2.1;
    S.hp--;
    cameraShake(11);
    flash = 0.6;
    updateHud();
    if (S.hp <= 0) gameOver();
    else flashPrompt(msg || 'Diqqətli ol!', 1100);
  }

  function cameraShake(v) { shake = Math.max(shake, v); }

  // ---------------------------------------------------------- sprite helpers
  function blit(img, col, row, dx, dy, w, h, alpha) {
    if (!img) return;
    if (alpha !== undefined) { ctx.globalAlpha = alpha; }
    ctx.drawImage(img, col * SRC, row * SRC, SRC, SRC, dx, dy, w, h);
    if (alpha !== undefined) { ctx.globalAlpha = 1; }
  }

  function uiBlit(c, img, pos, dx, dy, w, h) {
    if (!img) return;
    c.drawImage(img, pos[0] * UI_SRC, pos[1] * UI_SRC, UI_SRC, UI_SRC, dx, dy, w, h);
  }

  // ---------------------------------------------------------- textures
  function buildTextures() {
    // ---- floor slabs: warm flagstones laid in an iso diamond
    TEX.floor = [];
    for (var i = 0; i < 6; i++) {
      var cv = document.createElement('canvas');
      cv.width = HW * 2; cv.height = HH * 2;
      var g = cv.getContext('2d');
      g.beginPath();
      g.moveTo(HW, 0); g.lineTo(HW * 2, HH); g.lineTo(HW, HH * 2); g.lineTo(0, HH);
      g.closePath();
      var base = 66 + (i % 3) * 5 + Math.floor(Math.random() * 9);
      var lg = g.createLinearGradient(HW * 0.2, 0, HW * 1.8, HH * 2);
      lg.addColorStop(0, 'rgb(' + (base + 10) + ',' + (base + 9) + ',' + (base + 4) + ')');
      lg.addColorStop(0.5, 'rgb(' + base + ',' + (base - 2) + ',' + (base - 8) + ')');
      lg.addColorStop(1, 'rgb(' + (base - 20) + ',' + (base - 22) + ',' + (base - 24) + ')');
      g.fillStyle = lg;
      g.fill();
      g.save();
      g.clip();
      // stone grain + pits
      for (var s2 = 0; s2 < 60; s2++) {
        var sx = Math.random() * HW * 2, sy = Math.random() * HH * 2;
        var dark = Math.random() < 0.62;
        g.fillStyle = 'rgba(' + (dark ? '26,22,16,' : '190,176,146,') + (0.03 + Math.random() * 0.14) + ')';
        g.fillRect(sx, sy, 1 + rnd(4), 1 + rnd(2));
      }
      // hairline cracks
      if (Math.random() < 0.6) {
        g.strokeStyle = 'rgba(24,20,14,0.4)';
        g.lineWidth = 1;
        g.beginPath();
        var cxp = HW * 0.5 + Math.random() * HW, cyp = HH * 0.4 + Math.random() * HH;
        g.moveTo(cxp, cyp);
        for (var t2 = 0; t2 < 3; t2++) {
          cxp += (Math.random() - 0.5) * 26; cyp += (Math.random() - 0.5) * 14;
          g.lineTo(cxp, cyp);
        }
        g.stroke();
      }
      // top-left highlight sheen
      var sheen = g.createLinearGradient(0, 0, HW * 1.2, HH * 1.4);
      sheen.addColorStop(0, 'rgba(255,236,196,0.10)');
      sheen.addColorStop(1, 'rgba(255,236,196,0)');
      g.fillStyle = sheen;
      g.fillRect(0, 0, HW * 2, HH * 2);
      g.restore();
      // grout line
      g.strokeStyle = 'rgba(16,12,9,0.85)';
      g.lineWidth = 1.6;
      g.stroke();
      TEX.floor.push(cv);
    }

    var tileSrc = IMG.tiles;

    // ---- wall faces: take a stone-block patch from the atlas, tint and shade it.
    function stoneFace(w, h, dark) {
      var cv = document.createElement('canvas');
      cv.width = w; cv.height = h;
      var g = cv.getContext('2d');
      g.drawImage(tileSrc, SRC * 0 + 6, SRC * 1 + 30, SRC - 12, SRC - 40, 0, 0, w, h);
      // vertical brick courses repeat nicely at this scale
      g.globalCompositeOperation = 'source-atop';
      var vg = g.createLinearGradient(0, 0, 0, h);
      vg.addColorStop(0, 'rgba(196,206,220,0.12)');
      vg.addColorStop(0.14, 'rgba(0,0,0,0.05)');
      vg.addColorStop(0.7, 'rgba(0,0,0,0.22)');
      vg.addColorStop(1, 'rgba(0,0,0,0.62)');
      g.fillStyle = vg;
      g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(10,16,26,' + dark + ')';
      g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = 'source-over';
      return cv;
    }
    TEX.faceA = stoneFace(HW + 2, WALL_H, 0.16);  // left face (towards +y)
    TEX.faceB = stoneFace(HW + 2, WALL_H, 0.0);   // right face (towards +x)
    // bright lip along the top of each face, so blocks read as solid stone
    [TEX.faceA, TEX.faceB].forEach(function (cv2) {
      var g2 = cv2.getContext('2d');
      var lip = g2.createLinearGradient(0, 0, 0, 10);
      lip.addColorStop(0, 'rgba(214,224,236,0.5)');
      lip.addColorStop(1, 'rgba(214,224,236,0)');
      g2.fillStyle = lip;
      g2.fillRect(0, 0, cv2.width, 10);
    });

    // ---- cap: top of a wall block, stone slab diamond
    var capCv = document.createElement('canvas');
    capCv.width = HW * 2; capCv.height = HH * 2;
    var cg = capCv.getContext('2d');
    cg.beginPath();
    cg.moveTo(HW, 0); cg.lineTo(HW * 2, HH); cg.lineTo(HW, HH * 2); cg.lineTo(0, HH);
    cg.closePath();
    cg.save();
    cg.clip();
    cg.fillStyle = '#5d6470';
    cg.fillRect(0, 0, HW * 2, HH * 2);
    cg.globalAlpha = 0.30;
    cg.drawImage(tileSrc, 8, 8, SRC - 16, SRC - 16, 0, 0, HW * 2, HH * 2);
    cg.globalAlpha = 1;
    var tg = cg.createLinearGradient(HW * 0.4, 0, HW * 1.6, HH * 2);
    tg.addColorStop(0, 'rgba(232,238,246,0.34)');
    tg.addColorStop(0.5, 'rgba(96,104,116,0.18)');
    tg.addColorStop(1, 'rgba(14,18,24,0.55)');
    cg.fillStyle = tg;
    cg.fillRect(0, 0, HW * 2, HH * 2);
    // pebble grain
    for (var q = 0; q < 40; q++) {
      cg.fillStyle = 'rgba(' + (rnd(2) ? '30,34,40,' : '190,198,210,') + (0.04 + Math.random() * 0.09) + ')';
      cg.fillRect(Math.random() * HW * 2, Math.random() * HH * 2, 1 + rnd(3), 1 + rnd(2));
    }
    cg.restore();
    cg.strokeStyle = 'rgba(6,8,12,0.85)';
    cg.lineWidth = 1.4;
    cg.stroke();
    // top rim light
    cg.beginPath();
    cg.moveTo(HW, 0); cg.lineTo(0, HH); cg.lineTo(HW, HH * 2);
    cg.strokeStyle = 'rgba(226,234,244,0.30)';
    cg.lineWidth = 1.6;
    cg.stroke();
    TEX.cap = capCv;

    // soft radial blob for glows
    var dot = document.createElement('canvas');
    dot.width = dot.height = 32;
    var dg = dot.getContext('2d');
    var rg = dg.createRadialGradient(16, 16, 0, 16, 16, 16);
    rg.addColorStop(0, 'rgba(255,255,255,1)');
    rg.addColorStop(0.4, 'rgba(255,255,255,0.65)');
    rg.addColorStop(1, 'rgba(255,255,255,0)');
    dg.fillStyle = rg;
    dg.fillRect(0, 0, 32, 32);
    TEX.dot = dot;
  }

  function makeDust() {
    dust = [];
    var n = 46;
    var cols = maze ? maze.cols : 12, rows = maze ? maze.rows : 12;
    for (var i = 0; i < n; i++) {
      dust.push({
        gx: Math.random() * cols, gy: Math.random() * rows,
        z: Math.random() * 60, sp: 4 + Math.random() * 10,
        ph: Math.random() * 6.28, a: 0.12 + Math.random() * 0.3
      });
    }
  }

  // ---------------------------------------------------------- world render
  function resize() {
    view.dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(window.innerWidth * view.dpr);
    canvas.height = Math.floor(window.innerHeight * view.dpr);
    canvas.style.width = window.innerWidth + 'px';
    canvas.style.height = window.innerHeight + 'px';
    lightCanvas.width = Math.max(2, Math.ceil(canvas.width / 2));
    lightCanvas.height = Math.max(2, Math.ceil(canvas.height / 2));
    recomputeZoom();
  }

  function visibleRange() {
    // convert the four screen corners back into grid space (generous margin)
    var vs = viewSize(), z = view.zoom;
    var minGX = 1e9, maxGX = -1e9, minGY = 1e9, maxGY = -1e9;
    var corners = [[0, 0], [vs.w, 0], [0, vs.h], [vs.w, vs.h]];
    for (var i = 0; i < corners.length; i++) {
      var wx = (corners[i][0] - vs.w / 2) / z + cam.x;
      var wy = (corners[i][1] - vs.h / 2) / z + cam.y;
      var gx = (wx / HW + wy / HH) / 2;
      var gy = (wy / HH - wx / HW) / 2;
      minGX = Math.min(minGX, gx); maxGX = Math.max(maxGX, gx);
      minGY = Math.min(minGY, gy); maxGY = Math.max(maxGY, gy);
    }
    return {
      x0: clamp(Math.floor(minGX) - 3, -2, maze.cols + 1),
      x1: clamp(Math.ceil(maxGX) + 3, -2, maze.cols + 1),
      y0: clamp(Math.floor(minGY) - 3, -2, maze.rows + 1),
      y1: clamp(Math.ceil(maxGY) + 3, -2, maze.rows + 1)
    };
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

  function drawFloorTile(gx, gy) {
    var x = isoX(gx, gy), y = isoY(gx, gy);
    var h = hash2(Math.round(gx * 13 + 7), Math.round(gy * 19 + 3));
    var t = TEX.floor[Math.floor(h * TEX.floor.length) % TEX.floor.length];
    ctx.drawImage(t, x - HW - 0.5, y - HH - 0.5, HW * 2 + 1, HH * 2 + 1);
  }

  // A wall block: two visible faces (+x and +y) drawn as sheared parallelograms,
  // plus a stone cap. Faces are only drawn when exposed to open space.
  function drawWallBlock(gx, gy) {
    var x = isoX(gx, gy), y = isoY(gx, gy);
    var topY = y - WALL_H;

    // fade walls that stand between the camera and the player
    var occl = (gx === player.cx + 1 && gy === player.cy) ||
               (gx === player.cx && gy === player.cy + 1) ||
               (gx === player.cx + 1 && gy === player.cy + 1);
    if (occl) {
      ctx.save();
      ctx.globalAlpha = 0.42;
    }

    // --- left-front face (towards +y)
    if (!isWall(gx, gy + 1)) {
      ctx.save();
      ctx.translate(x + HW, topY);
      ctx.transform(-1, HH / HW, 0, 1, 0, 0);
      ctx.drawImage(TEX.faceA, 0, 0, HW + 1, WALL_H);
      ctx.restore();
    }
    // --- right-front face (towards -x on screen = +y in grid terms is handled above)
    if (!isWall(gx - 1, gy)) {
      ctx.save();
      ctx.translate(x - HW, topY);
      ctx.transform(1, HH / HW, 0, 1, 0, 0);
      ctx.drawImage(TEX.faceB, 0, 0, HW + 1, WALL_H);
      ctx.restore();
    }

    // --- cap
    ctx.drawImage(TEX.cap, x - HW, topY - HH, HW * 2, HH * 2);

    // --- silhouette outlines on exposed vertical edges
    ctx.strokeStyle = 'rgba(4,5,8,0.85)';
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

    if (occl) ctx.restore();
  }

  function isWall(gx, gy) {
    if (gx < 0 || gy < 0 || gx >= maze.cols || gy >= maze.rows) return true;
    return maze.grid[maze.idx(gx, gy)] === 1;
  }

  function drawExitGate(gx, gy) {
    var x = isoX(gx, gy), y = isoY(gx, gy);
    var open = S.hasKey;
    var col = open ? 2 : 3, row = 2;
    var w = HW * 2 * 0.92, hgt = w;
    ctx.save();
    ctx.globalAlpha = open ? 0.98 : 0.92;
    ctx.drawImage(IMG.tiles, col * SRC, row * SRC, SRC, SRC, x - w / 2, y - hgt * 0.82, w, hgt);
    ctx.restore();
    // glow on the floor under the gate
    var t = performance.now() * 0.001;
    var pulse = open ? 0.42 + Math.sin(t * 2.4) * 0.12 : 0.2;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var g = ctx.createRadialGradient(x, y + HH * 0.2, 0, x, y + HH * 0.2, HW * 1.3);
    g.addColorStop(0, 'rgba(255,190,90,' + pulse + ')');
    g.addColorStop(1, 'rgba(255,150,50,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x, y + HH * 0.2, HW * 1.3, HH * 0.85, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawTrap(tr) {
    var x = isoX(tr.cx, tr.cy), y = isoY(tr.cx, tr.cy);
    // the trap plate sits flush with the floor diamond; spikes pop up when armed
    var armed = tr.cool <= 0;
    var tv = armed ? T.spikes : T.spikesMid;
    ctx.save();
    ctx.globalAlpha = 0.92;
    ctx.drawImage(IMG.traps, (T.plate % 8) * SRC, 0, SRC, SRC,
      x - HW * 0.86, y - HH * 0.86, HW * 1.72, HH * 1.72);
    if (tr.warn > 0) {
      ctx.globalAlpha = clamp(tr.warn, 0, 1);
      ctx.drawImage(IMG.traps, (tv % 8) * SRC, 0, SRC, SRC,
        x - HW * 0.9, y - HH * 1.5, HW * 1.8, HH * 1.9);
    }
    ctx.restore();
  }

  function drawProp(pr) {
    var x = isoX(pr.cx, pr.cy), y = isoY(pr.cx, pr.cy);
    var s = CELL_PROPS;
    if (pr.flat) {
      ctx.save();
      ctx.globalAlpha = 0.8;
      ctx.drawImage(IMG.props, pr.spr[0] * SRC, pr.spr[1] * SRC, SRC, SRC,
        x - s * 0.5, y - s * 0.28, s, s * 0.62);
      ctx.restore();
    } else {
      // shadow
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath();
      ctx.ellipse(x, y + HH * 0.12, s * 0.26, HH * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.drawImage(IMG.props, pr.spr[0] * SRC, pr.spr[1] * SRC, SRC, SRC,
        x - s * 0.42, y - s * 0.72, s * 0.84, s * 0.84);
    }
  }
  var CELL_PROPS = 92;

  function drawChest(ch) {
    var x = isoX(ch.cx, ch.cy), y = isoY(ch.cx, ch.cy);
    var s = 78;
    var cell = ch.open ? I.chestOpen : (ch.kind === 'key' ? I.chestLocked : I.chest);
    var bob = ch.kind === 'key' && !ch.open ? Math.sin(performance.now() * 0.0026) * 2.2 : 0;
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.ellipse(x, y + HH * 0.1, s * 0.28, HH * 0.32, 0, 0, Math.PI * 2);
    ctx.fill();
    if (ch.kind === 'key' && !ch.open) {
      var pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.003);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var g = ctx.createRadialGradient(x, y - s * 0.25, 0, x, y - s * 0.25, s * 0.85);
      g.addColorStop(0, 'rgba(255,196,96,' + (0.18 + pulse * 0.2) + ')');
      g.addColorStop(1, 'rgba(255,150,40,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y - s * 0.2, s * 0.85, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.drawImage(IMG.items, cell[0] * SRC, cell[1] * SRC, SRC, SRC,
      x - s * 0.42, y - s * 0.66 + bob, s * 0.84, s * 0.84);
    if (ch.open && ch.openT < 900) {
      var a = 1 - ch.openT / 900;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var g2 = ctx.createRadialGradient(x, y - s * 0.3, 0, x, y - s * 0.3, s * 0.9);
      g2.addColorStop(0, 'rgba(255,220,140,' + (a * 0.55) + ')');
      g2.addColorStop(1, 'rgba(255,170,60,0)');
      ctx.fillStyle = g2;
      ctx.beginPath();
      ctx.arc(x, y - s * 0.3, s * 0.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawPickup(it) {
    var x = isoX(it.cx, it.cy), y = isoY(it.cx, it.cy);
    var now = performance.now() * 0.001;
    var bob = Math.sin(now * 2.3 + it.t) * 3.2;
    var s = it.type === 'coin' ? 40 : 56;
    var spr = it.type === 'battery' ? I.battery : (it.type === 'potion' ? I.potionRed : I.coinBag);
    var col = it.type === 'battery' ? '255,214,110' : (it.type === 'potion' ? '255,120,120' : '255,200,90');
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var g = ctx.createRadialGradient(x, y, 0, x, y, s * 1.1);
    g.addColorStop(0, 'rgba(' + col + ',0.30)');
    g.addColorStop(1, 'rgba(' + col + ',0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x, y, s * 1.1, s * 0.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.drawImage(IMG.items, spr[0] * SRC, spr[1] * SRC, SRC, SRC,
      x - s * 0.35, y - s * 0.68 + bob, s * 0.7, s * 0.7);
  }

  function drawPlayerSprite() {
    var x = isoX(player.fx, player.fy), y = isoY(player.fx, player.fy);
    var sz = SRC * EQUIP;
    var px = x - sz / 2, py = y - sz * 0.72;
    if (player.bump > 0) {
      var bv = DIRV[player.dir];
      px -= bv.x * player.bump * 0.7;
      py -= bv.y * player.bump * 0.7;
    }
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.ellipse(x, y + HH * 0.06, SRC * 0.15, HH * 0.30, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    if (invuln > 0 && Math.floor(invuln * 12) % 2 === 0) ctx.globalAlpha = 0.42;
    var col = clamp(player.frame, 0, 5);
    var row = DIR_IDX[player.dir];
    ctx.drawImage(IMG.player, col * SRC, row * SRC, SRC, SRC, px, py, sz, sz);
    ctx.restore();
    // warm rim light from the head lamp
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var rim = ctx.createRadialGradient(x, y - sz * 0.52, sz * 0.02, x, y - sz * 0.52, sz * 0.52);
    rim.addColorStop(0, 'rgba(255,206,140,0.22)');
    rim.addColorStop(1, 'rgba(255,170,80,0)');
    ctx.fillStyle = rim;
    ctx.beginPath();
    ctx.arc(x, y - sz * 0.52, sz * 0.52, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function monsterRow(m) {
    if (m.state === 'dead') return 3;
    if (m.state === 'windup' || m.state === 'dash' || m.state === 'strike') return 2;
    if (m.state === 'hunt' || m.state === 'retreat' || m.state === 'search') return 1;
    return 0;
  }

  function drawMonsterSprite(m) {
    var x = isoX(m.fx, m.fy), y = isoY(m.fx, m.fy);
    var base = SRC * (m.type === 'charger' ? 0.84 : 0.92);
    var row = monsterRow(m);
    var col = Math.floor(m.anim) % 4;
    var scl = base * (m.state === 'windup' ? 1 + Math.sin(performance.now() * 0.02) * 0.07 : 1);
    var px = x - scl / 2;
    var py = y - scl * 0.70;
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.beginPath();
    ctx.ellipse(x, y + HH * 0.05, scl * 0.19, HH * 0.30, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    if (m.state === 'dead') ctx.globalAlpha = clamp(1 - m.deadT / 700, 0, 1);
    if (m.dir === 'left') {
      ctx.translate(x + scl / 2, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(IMG.monsters, col * SRC, row * SRC, SRC, SRC, -scl / 2, py, scl, scl);
    } else {
      ctx.drawImage(IMG.monsters, col * SRC, row * SRC, SRC, SRC, px, py, scl, scl);
    }
    ctx.restore();
  }

  function drawWatchers() {
    // ravens lurking in the void, eyes glowing, wings stirring
    var t = performance.now() * 0.001;
    for (var i = 0; i < lurkers.length; i++) {
      var w = lurkers[i];
      var x = isoX(w.gx, w.gy), y = isoY(w.gx, w.gy);
      var sway = Math.sin(t * 0.9 + w.seed) * 8;
      var sz = 128 * w.scale;
      ctx.save();
      ctx.globalAlpha = 0.42;
      ctx.drawImage(IMG.monsters, (Math.floor(t * 0.55 + w.seed) % 2) * SRC, 0, SRC, SRC,
        x - sz / 2 + sway, y - sz * 0.72 + Math.sin(t * 1.3 + w.seed) * 5, sz, sz);
      ctx.restore();
      // burning eyes
      var ex = x + sway + sz * 0.06, ey = y - sz * 0.42;
      var blink = (Math.sin(t * 1.7 + w.seed * 5) > -0.93) ? 1 : 0.12;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var r = 13 * w.scale;
      var g = ctx.createRadialGradient(ex, ey, 0, ex, ey, r);
      g.addColorStop(0, 'rgba(255,120,50,' + (0.55 * blink) + ')');
      g.addColorStop(0.35, 'rgba(255,60,20,' + (0.3 * blink) + ')');
      g.addColorStop(1, 'rgba(255,40,10,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(ex, ey, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawSparks() {
    for (var i = sparks.length - 1; i >= 0; i--) {
      var s = sparks[i];
      s.life -= 1 / 60;
      if (s.life <= 0) { sparks.splice(i, 1); continue; }
      s.x += s.vx; s.y += s.vy; s.vy += 0.14;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = clamp(s.life, 0, 1);
      ctx.fillStyle = s.color;
      ctx.fillRect(s.x - 1.5, s.y - 1.5, 3, 3);
      ctx.restore();
    }
  }

  var sparks = [];
  function spawnSpark(cx, cy, kind) {
    var x = isoX(cx, cy), y = isoY(cx, cy) - 24;
    for (var i = 0; i < 14; i++) {
      sparks.push({
        x: x, y: y - 10,
        vx: (Math.random() - 0.5) * 3.2,
        vy: -Math.random() * 3.2 - 0.6,
        life: 0.6 + Math.random() * 0.5,
        color: kind === 'gold' ? '#ffd06a' : '#9fd7ff'
      });
    }
  }

  function render() {
    if (!maze || !player) return;
    var vs = viewSize();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    var bg = ctx.createLinearGradient(0, 0, 0, canvas.height);
    bg.addColorStop(0, '#04050a');
    bg.addColorStop(1, '#020206');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    setWorldTransform();
    var R = visibleRange();

    // ---- floors
    for (var gy = R.y0; gy <= R.y1; gy++) {
      for (var gx = R.x0; gx <= R.x1; gx++) {
        if (gx < 0 || gy < 0 || gx >= maze.cols || gy >= maze.rows) continue;
        if (maze.grid[maze.idx(gx, gy)] === 0) drawFloorTile(gx, gy);
      }
    }

    // ---- traps & ground decals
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

    // ---- exit gate
    drawExitGate(maze.exit.x, maze.exit.y);

    // ---- depth sorted world objects (walls + entities), iso painter order
    var drawables = [];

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
      drawables.push({ d: prop.cx + prop.cy + 0.001, k: 1, o: prop });
    }
    for (var cc = 0; cc < chests.length; cc++) {
      var ch = chests[cc];
      if (ch.cx < R.x0 - 1 || ch.cx > R.x1 + 1 || ch.cy < R.y0 - 1 || ch.cy > R.y1 + 1) continue;
      drawables.push({ d: ch.cx + ch.cy + 0.002, k: 2, o: ch });
    }
    for (var pk = 0; pk < pickups.length; pk++) {
      var pu = pickups[pk];
      if (pu.cx < R.x0 - 1 || pu.cx > R.x1 + 1 || pu.cy < R.y0 - 1 || pu.cy > R.y1 + 1) continue;
      drawables.push({ d: pu.cx + pu.cy + 0.003, k: 3, o: pu });
    }
    for (var mo = 0; mo < monsters.length; mo++) {
      var mn = monsters[mo];
      drawables.push({ d: mn.fx + mn.fy + 0.004, k: 4, o: mn });
    }
    drawables.push({ d: player.fx + player.fy + 0.005, k: 5 });

    drawables.sort(function (a, b) { return a.d - b.d || a.k - b.k; });

    for (var di = 0; di < drawables.length; di++) {
      var it = drawables[di];
      if (it.k === 0) drawWallBlock(it.wx, it.wy);
      else if (it.k === 1) drawProp(it.o);
      else if (it.k === 2) drawChest(it.o);
      else if (it.k === 3) drawPickup(it.o);
      else if (it.k === 4) drawMonsterSprite(it.o);
      else drawPlayerSprite();
    }

    // the player must never vanish behind a wall block
    var hiddenBy = isWall(player.cx + 1, player.cy) || isWall(player.cx, player.cy + 1);
    if (hiddenBy) {
      ctx.save();
      ctx.globalAlpha = 0.85;
      drawPlayerSprite();
      ctx.restore();
    }

    drawSparks();
    drawWatchers();

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (!DEBUG_LIGHT) {
      drawLighting();
      drawGlows();
      drawVignette();
    }
  }

  // ---------------------------------------------------------- lighting
  function drawLighting() {
    var vs = viewSize();
    var z = view.zoom;
    var t = performance.now() * 0.001;
    flicker = 1 + Math.sin(t * 8.7) * 0.028 + Math.sin(t * 15.3) * 0.018 + Math.sin(t * 2.9) * 0.022;

    var lw = lightCanvas.width, lh = lightCanvas.height;
    var sc = lw / vs.w;
    lctx.setTransform(1, 0, 0, 1, 0, 0);
    lctx.globalCompositeOperation = 'source-over';
    lctx.fillStyle = '#232833';
    lctx.fillRect(0, 0, lw, lh);

    var pw = clamp(S.battery / 100, 0, 1);
    var px = (vs.w / 2 + 0) * sc;
    var py = (vs.h / 2 - 6 * z) * sc;
    var R = (3.9 + pw * 2.9) * HW * z * flicker * sc;
    var base = DIR_ANG[player.dir];
    var cone = 0.46 + (1 - pw) * 0.1;

    lctx.globalCompositeOperation = 'lighter';

    // main flashlight cone with soft edges (two passes)
    function conePass(spread, radius, alpha, c0, c1, c2) {
      var g = lctx.createRadialGradient(px, py, radius * 0.03, px, py, radius);
      g.addColorStop(0, c0);
      g.addColorStop(0.45, c1);
      g.addColorStop(1, c2);
      lctx.beginPath();
      lctx.moveTo(px, py);
      lctx.arc(px, py, radius, base - spread, base + spread);
      lctx.closePath();
      lctx.fillStyle = g;
      lctx.fill();
    }
    var a = 0.72 + pw * 0.30;
    // wide soft halo around the beam
    conePass(cone * 2.15, R * 1.30, a, 'rgba(255,206,138,' + (0.20 * a) + ')', 'rgba(214,138,64,0.09)', 'rgba(90,44,14,0)');
    // main beam
    conePass(cone * 1.25, R * 1.02, a, 'rgba(255,232,186,' + (0.62 * a) + ')', 'rgba(248,176,94,' + (0.34 * a) + ')', 'rgba(120,56,16,0)');
    // hot core
    conePass(cone * 0.62, R * 0.70, a, 'rgba(255,252,238,' + (1.0 * a) + ')', 'rgba(255,220,152,' + (0.62 * a) + ')', 'rgba(160,78,22,0)');

    // headlamp bubble
    var ambR = HW * (1.7 + pw * 1.15) * z * flicker * sc;
    var amb = lctx.createRadialGradient(px, py, 0, px, py, ambR);
    amb.addColorStop(0, 'rgba(255,216,164,' + (0.60 + pw * 0.28) + ')');
    amb.addColorStop(0.55, 'rgba(212,144,82,0.18)');
    amb.addColorStop(1, 'rgba(90,50,20,0)');
    lctx.fillStyle = amb;
    lctx.beginPath();
    lctx.arc(px, py, ambR, 0, Math.PI * 2);
    lctx.fill();

    // light on the exit gate
    var gx = (isoX(maze.exit.x, maze.exit.y) - cam.x) * z + vs.w / 2;
    var gy = (isoY(maze.exit.x, maze.exit.y) - cam.y) * z + vs.h / 2;
    var gr = HW * (S.hasKey ? 2.5 : 1.35) * z * sc;
    var gg = lctx.createRadialGradient(gx * sc, gy * sc, 0, gx * sc, gy * sc, gr);
    gg.addColorStop(0, 'rgba(255,198,110,' + (S.hasKey ? 0.62 : 0.26) + ')');
    gg.addColorStop(1, 'rgba(255,150,60,0)');
    lctx.fillStyle = gg;
    lctx.beginPath();
    lctx.arc(gx * sc, gy * sc, gr, 0, Math.PI * 2);
    lctx.fill();

    // braziers
    for (var i = 0; i < props.length; i++) {
      var pr = props[i];
      if (!pr.burn) continue;
      var bx = (isoX(pr.cx, pr.cy) - cam.x) * z + vs.w / 2;
      var by = (isoY(pr.cx, pr.cy) - cam.y) * z + vs.h / 2 - 22 * z;
      var br = HW * 1.85 * z * sc * (0.94 + Math.sin(t * 5.4 + pr.cx * 2.1) * 0.07);
      var bg = lctx.createRadialGradient(bx * sc, by * sc, 0, bx * sc, by * sc, br);
      bg.addColorStop(0, 'rgba(255,178,86,0.44)');
      bg.addColorStop(0.5, 'rgba(255,132,40,0.16)');
      bg.addColorStop(1, 'rgba(255,110,20,0)');
      lctx.fillStyle = bg;
      lctx.beginPath();
      lctx.arc(bx * sc, by * sc, br, 0, Math.PI * 2);
      lctx.fill();
    }

    // gentle edge falloff so the far dungeon sinks into the dark
    var fall = lctx.createRadialGradient(px, py, R * 0.75, px, py, R * 1.85);
    fall.addColorStop(0, 'rgba(0,0,0,0)');
    fall.addColorStop(1, 'rgba(0,0,0,0.55)');
    lctx.globalCompositeOperation = 'multiply';
    lctx.fillStyle = fall;
    lctx.fillRect(0, 0, lw, lh);

    // apply as multiply mask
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

    // monster eyes burn through the dark
    for (var i = 0; i < monsters.length; i++) {
      var m = monsters[i];
      if (m.state === 'dead') continue;
      var mx = (isoX(m.fx, m.fy) - cam.x) * z + vs.w / 2;
      var my = (isoY(m.fx, m.fy) - cam.y) * z + vs.h / 2 - 34 * z;
      var pul = 0.6 + 0.4 * Math.sin(t * (m.state === 'hunt' ? 8 : 4.2) + i * 1.7);
      var r = 26 * z * (m.state === 'hunt' ? 1.35 : 1);
      var g = ctx.createRadialGradient(mx, my, 0, mx, my, r);
      var inten = m.state === 'hunt' ? 0.55 : 0.34;
      g.addColorStop(0, 'rgba(255,' + (m.state === 'dash' || m.state === 'windup' ? '210,120' : '92,40') + ',' + (inten * pul) + ')');
      g.addColorStop(0.4, 'rgba(255,44,16,' + (inten * pul * 0.5) + ')');
      g.addColorStop(1, 'rgba(255,30,10,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(mx, my, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // flashlight lens flare at the player
    if (S.battery > 0.6) {
      var fv = DIRV[player.dir];
      var lx = (isoX(player.fx, player.fy) + fv.x * 30 - cam.x) * z + vs.w / 2;
      var ly = (isoY(player.fx, player.fy) + fv.y * 15 - 30 - cam.y) * z + vs.h / 2;
      var fr = 22 * z * flicker;
      var pg = ctx.createRadialGradient(lx, ly, 0, lx, ly, fr);
      pg.addColorStop(0, 'rgba(255,248,220,0.8)');
      pg.addColorStop(0.35, 'rgba(255,206,124,0.28)');
      pg.addColorStop(1, 'rgba(255,160,60,0)');
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.arc(lx, ly, fr, 0, Math.PI * 2);
      ctx.fill();
    }

    // dust motes in the beam
    for (var d = 0; d < dust.length; d++) {
      var p = dust[d];
      var dx = (isoX(p.gx, p.gy) - cam.x) * z + vs.w / 2;
      var dy = (isoY(p.gx, p.gy) - cam.y) * z + vs.h / 2 - p.z * z - Math.sin(t * 0.7 + p.ph) * 14 * z;
      var dd = Math.hypot(dx - vs.w / 2, dy - vs.h / 2);
      if (dd > HW * 4.4 * z) continue;
      var dg = ctx.createRadialGradient(dx, dy, 0, dx, dy, 5 * z);
      dg.addColorStop(0, 'rgba(255,226,178,' + (p.a * 0.55) + ')');
      dg.addColorStop(1, 'rgba(255,200,140,0)');
      ctx.fillStyle = dg;
      ctx.fillRect(dx - 6 * z, dy - 6 * z, 12 * z, 12 * z);
    }

    if (flash > 0) {
      ctx.fillStyle = 'rgba(190,30,20,' + (flash * 0.4) + ')';
      ctx.fillRect(0, 0, vs.w, vs.h);
    }
    ctx.restore();
  }

  function drawVignette() {
    var vs = viewSize();
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    var g = ctx.createRadialGradient(vs.w / 2, vs.h / 2, Math.min(vs.w, vs.h) * 0.26,
      vs.w / 2, vs.h / 2, Math.max(vs.w, vs.h) * 0.78);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.55, 'rgba(0,0,0,0.26)');
    g.addColorStop(1, 'rgba(0,0,0,0.88)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, vs.w, vs.h);
    ctx.restore();
  }

  // ---------------------------------------------------------- loop
  function frame(ts) {
    var dt = lastTs ? Math.min(ts - lastTs, 60) : 16;
    lastTs = ts;

    if (S.mode === 'playing') {
      S.time += dt;
      S.totalTime += dt;
      if (invuln > 0) invuln -= dt / 1000;
      if (shake > 0) shake = Math.max(0, shake - dt * 0.06);
      if (flash > 0) flash = Math.max(0, flash - dt * 0.0024);

      var drain = player.moving ? 0.055 : 0.028;
      S.battery = Math.max(0, S.battery - dt * drain * 0.05);
      if (S.battery <= 0.05 && !noise.dead) { noise.dead = true; flashPrompt('Batareya bitdi — qaranlıq!', 1800); }
      if (S.battery > 1) noise.dead = false;

      for (var t = 0; t < traps.length; t++) {
        var tr = traps[t];
        if (tr.cool > 0) tr.cool -= dt / 1000;
        // spikes stay up while armed and for a moment before retracting
        if (tr.cool > 0.55) tr.warn = clamp((tr.cool - 0.55) / 0.9, 0, 1);
        else tr.warn = Math.max(0, tr.warn - dt / 600);
      }
      for (var c = 0; c < chests.length; c++) {
        if (chests[c].open) chests[c].openT += dt;
      }

      updatePlayer(dt);
      updateMonsters(dt);
      checkMonsters();
      updateCamera(dt);
      updateCompass();
      updateBatt();
      elTime.textContent = fmtTime(S.time);
    }

    if (S.mode !== "menu" && S.mode !== "loading") render();
    requestAnimationFrame(frame);
  }

  // ---------------------------------------------------------- hud
  function updateHud() {
    if (!IMG.ui) return;
    updateHearts();
    updateBatt();
    updateKeySlot();
    updateCoins();
  }

  function updateHearts() {
    var w = elHearts.width, h = elHearts.height;
    heartsCtx.clearRect(0, 0, w, h);
    var n = S.maxHp, gap = 4;
    var size = Math.min(h, (w - gap * (n - 1)) / n);
    for (var i = 0; i < n; i++) {
      uiBlit(heartsCtx, IMG.ui, i < S.hp ? U.heartFull : U.heartEmpty,
        i * (size + gap), (h - size) / 2, size, size);
    }
  }

  function updateBatt() {
    var w = elBatt.width, h = elBatt.height;
    battCtx.clearRect(0, 0, w, h);
    var b = S.battery;
    var pos = b > 60 ? U.battFull : (b > 28 ? U.battMid : (b > 0.5 ? U.battLow : U.battDead));
    uiBlit(battCtx, IMG.ui, pos, 0, 0, w, h);
    elBatt.parentNode.setAttribute('aria-label', 'Batareya ' + Math.round(b) + '%');
  }

  function updateKeySlot() {
    var w = elKeySlot.width, h = elKeySlot.height;
    keyCtx.clearRect(0, 0, w, h);
    uiBlit(keyCtx, IMG.ui, U.slot, 0, 0, w, h);
    keyCtx.globalAlpha = S.hasKey ? 1 : 0.26;
    uiBlit(keyCtx, IMG.ui, U.keyIcon, w * 0.12, h * 0.12, w * 0.76, h * 0.76);
    keyCtx.globalAlpha = 1;
    elKeySlot.parentNode.classList.toggle('has', S.hasKey);
  }

  function updateCoins() {
    var w = elCoins.width, h = elCoins.height;
    coinsCtx.clearRect(0, 0, w, h);
    uiBlit(coinsCtx, IMG.ui, U.coin, 0, 0, h, h);
    coinsCtx.fillStyle = '#ffd98a';
    coinsCtx.font = 'bold 15px system-ui, sans-serif';
    coinsCtx.textBaseline = 'middle';
    coinsCtx.fillText(String(S.coins), h + 6, h / 2 + 1);
  }

  function flashPrompt(text, ms) {
    elPrompt.textContent = text;
    elPrompt.classList.add('show');
    elPrompt.dataset.temp = '1';
    clearTimeout(flashPrompt._t);
    flashPrompt._t = setTimeout(function () {
      delete elPrompt.dataset.temp;
      updatePrompt();
    }, ms);
  }

  function updateCompass() {
    if (!S.hasKey || !maze) { elCompass.classList.add('hidden'); return; }
    elCompass.classList.remove('hidden');
    var dx = isoX(maze.exit.x, maze.exit.y) - isoX(player.fx, player.fy);
    var dy = isoY(maze.exit.x, maze.exit.y) - isoY(player.fx, player.fy);
    var ang = Math.atan2(dy, dx) * 180 / Math.PI + 90;
    elCompassArrow.style.transform = 'rotate(' + ang + 'deg)';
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
    if (ac.state === 'suspended') { ac.resume(); }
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
  function sfx(kind) {
    if (!S.soundOn) return;
    if (kind === 'key') { tone(660, 990, 0.16, 'triangle', 0.15); tone(990, 1320, 0.26, 'triangle', 0.11, 0.11); }
    else if (kind === 'pickup') { tone(720, 1180, 0.16, 'sine', 0.12); }
    else if (kind === 'coin') { tone(1180, 1560, 0.09, 'square', 0.055); tone(1560, 1980, 0.1, 'square', 0.045, 0.06); }
    else if (kind === 'heal') { tone(520, 880, 0.28, 'sine', 0.11); }
    else if (kind === 'hurt') { tone(240, 70, 0.32, 'sawtooth', 0.12); }
    else if (kind === 'spike') { tone(320, 90, 0.18, 'square', 0.085); }
    else if (kind === 'clear') { tone(420, 660, 0.2, 'triangle', 0.12); tone(660, 990, 0.3, 'triangle', 0.1, 0.14); tone(880, 1320, 0.36, 'triangle', 0.085, 0.28); }
    else if (kind === 'locked') { tone(150, 110, 0.18, 'square', 0.085); }
    else if (kind === 'bump') { tone(88, 58, 0.07, 'sine', 0.045); }
    else if (kind === 'open') { tone(180, 300, 0.22, 'sawtooth', 0.065); }
    else if (kind === 'growl') { tone(120, 62, 0.42, 'sawtooth', 0.075); }
    else if (kind === 'dash') { tone(420, 120, 0.22, 'sawtooth', 0.07); }
  }
  function toggleSound() {
    S.soundOn = !S.soundOn;
    document.getElementById('btn-sound').classList.toggle('off', !S.soundOn);
    if (S.soundOn) sfx('pickup');
  }

  // ---------------------------------------------------------- flow
  function showScreen(name) {
    Object.keys(screens).forEach(function (k) {
      screens[k].classList.toggle('hidden', k !== name);
    });
  }

  function startGame() {
    audioCtx();
    S.hp = S.maxHp;
    S.battery = 100;
    S.coins = 0;
    S.totalTime = 0;
    S.run++;
    nextMaze = buildLevel(2);
    startLevel(1, false);
    S.mode = 'playing';
    held = null; keys = {};
    elHud.classList.add('visible');
    elTouch.classList.remove('hidden');
    showScreen(null);
    snapCamera();
    updatePrompt();
    sfx('clear');
  }

  function pauseGame() {
    if (S.mode !== 'playing') return;
    S.mode = 'paused';
    document.getElementById('pause-level').textContent = String(S.level);
    document.getElementById('pause-time').textContent = fmtTime(S.time);
    document.getElementById('pause-hp').textContent = String(S.hp);
    document.getElementById('pause-batt').textContent = Math.round(S.battery) + '%';
    showScreen('pause');
    elHud.classList.remove('visible');
    elPrompt.classList.remove('show');
  }

  function resumeGame() {
    if (S.mode !== 'paused') return;
    S.mode = 'playing';
    showScreen(null);
    elHud.classList.add('visible');
  }

  function restartLevel() {
    S.hp = S.maxHp;
    S.battery = Math.max(S.battery, 60);
    startLevel(S.level, true);
    S.mode = 'playing';
    held = null; keys = {};
    showScreen(null);
    elHud.classList.add('visible');
    updatePrompt();
  }

  function levelClear() {
    S.mode = 'clear';
    sfx('clear');
    document.getElementById('clear-level').textContent = String(S.level);
    document.getElementById('clear-time').textContent = fmtTime(S.time);
    document.getElementById('clear-hp').textContent = String(S.hp);
    document.getElementById('clear-coins').textContent = String(S.coins);
    showScreen('clear');
    elHud.classList.remove('visible');
    elPrompt.classList.remove('show');
  }

  function nextLevel() {
    startLevel(S.level + 1, true);
    S.mode = 'playing';
    held = null; keys = {};
    showScreen(null);
    elHud.classList.add('visible');
    updatePrompt();
  }

  function gameOver() {
    S.mode = 'over';
    document.getElementById('over-level').textContent = String(S.level);
    document.getElementById('over-time').textContent = fmtTime(S.totalTime);
    document.getElementById('over-coins').textContent = String(S.coins);
    showScreen('over');
    elHud.classList.remove('visible');
    elPrompt.classList.remove('show');
    sfx('hurt');
  }

  function toMenu() {
    S.mode = 'menu';
    showScreen('start');
    elHud.classList.remove('visible');
    elTouch.classList.add('hidden');
    elPrompt.classList.remove('show');
  }

  // ---------------------------------------------------------- touch
  function touchStart(e) {
    var b = e.target.closest('[data-dir]');
    if (!b) return;
    e.preventDefault();
    var dir = b.getAttribute('data-dir');
    if (S.mode !== 'playing') return;
    if (dir === 'act') { interact(); return; }
    keys[dir] = true;
    held = dir;
    repeatT = 0;
    if (player && !player.moving) tryStep(dir);
  }
  function touchEnd(e) {
    var b = e.target.closest('[data-dir]');
    if (!b) return;
    var dir = b.getAttribute('data-dir');
    if (dir && dir !== 'act') {
      keys[dir] = false;
      if (held === dir) held = null;
    }
  }

  // ---------------------------------------------------------- wiring
  document.getElementById('btn-start').addEventListener('click', startGame);
  document.getElementById('btn-pause').addEventListener('click', function () {
    if (S.mode === 'playing') pauseGame();
    else if (S.mode === 'paused') resumeGame();
  });
  document.getElementById('btn-sound').addEventListener('click', toggleSound);
  document.getElementById('btn-resume').addEventListener('click', resumeGame);
  document.getElementById('btn-restart').addEventListener('click', restartLevel);
  document.getElementById('btn-quit').addEventListener('click', toMenu);
  document.getElementById('btn-next').addEventListener('click', nextLevel);
  document.getElementById('btn-retry').addEventListener('click', startGame);
  document.getElementById('btn-menu').addEventListener('click', toMenu);

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('resize', function () { resize(); });
  window.addEventListener('blur', function () {
    keys = {}; held = null;
    if (S.mode === 'playing') pauseGame();
  });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden && S.mode === 'playing') pauseGame();
  });
  window.addEventListener('wheel', function (e) {
    if (S.mode === 'playing') e.preventDefault();
  }, { passive: false });

  elTouch.addEventListener('pointerdown', touchStart);
  elTouch.addEventListener('pointerup', touchEnd);
  elTouch.addEventListener('pointercancel', touchEnd);
  elTouch.addEventListener('pointerleave', touchEnd);
  elTouch.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  // ---------------------------------------------------------- boot
  function loadImage(src) {
    return new Promise(function (resolve) {
      var im = new Image();
      im.onload = function () { resolve(im); };
      im.onerror = function () { resolve(null); };
      im.src = src;
    });
  }

  function boot() {
    resize();
    Promise.all([
      loadImage('assets/tiles.png'),
      loadImage('assets/traps.png'),
      loadImage('assets/props.png'),
      loadImage('assets/items.png'),
      loadImage('assets/player.png'),
      loadImage('assets/monsters.png'),
      loadImage('assets/ui.png')
    ]).then(function (r) {
      IMG.tiles = r[0]; IMG.traps = r[1]; IMG.props = r[2]; IMG.items = r[3];
      IMG.player = r[4]; IMG.monsters = r[5]; IMG.ui = r[6];
      var missing = [];
      Object.keys(IMG).forEach(function (k) { if (!IMG[k]) missing.push(k); });
      if (missing.length) {
        elLoading.innerHTML = '<span style="color:#ff8a6a">Şəkil yüklənmədi: ' + missing.join(', ') + '</span>';
        return;
      }
      buildTextures();
      updateHud();
      S.mode = 'menu';
      elLoading.classList.add('done');
      showScreen('start');
      lastTs = 0;
      requestAnimationFrame(frame);
    }).catch(function (err) {
      elLoading.innerHTML = '<span style="color:#ff8a6a">Yükləmə xətası: ' + (err && err.message ? err.message : err) + '</span>';
    });
  }

  if (/[?&]debug=1/.test(location.search)) {
    window.__ember = {
      state: S,
      maze: function () { return maze; },
      player: function () { return player; },
      monsters: function () { return monsters; },
      chests: function () { return chests; },
      traps: function () { return traps; },
      start: startGame,
      gotoKey: function () {
        if (!player) return;
        player.cx = maze.keyChest.x; player.cy = maze.keyChest.y;
        player.fx = player.cx; player.fy = player.cy;
        snapCamera(); updatePrompt();
      },
      openNear: function () { interact(); },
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
