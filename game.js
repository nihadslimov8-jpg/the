/* ============================================================
   EMBER LABYRINTH — pixel dungeon crawler (pure static canvas)
   Art atlases are 128px cells; everything scales from CELL.
   ============================================================ */
(function () {
  'use strict';

  // ---------------------------------------------------------- constants
  var SRC = 128;            // atlas cell size
  var CELL = 96;            // world px per maze cell
  var MOVE_MS = 130;        // ms per player step
  var MON_MS = 300;         // ms per monster step
  var LIGHT_R = 3.6;        // flashlight reach in cells
  var CONE = 0.42;          // cone half-angle (radians)

  var DIRV = {
    up: { x: 0, y: -1 }, down: { x: 0, y: 1 },
    left: { x: -1, y: 0 }, right: { x: 1, y: 0 }
  };
  var DIR_IDX = { down: 0, up: 1, right: 2, left: 3 };

  // tile atlas rows
  var FLOORS = [0, 1, 2, 3, 4, 5];
  var WALLS = [0, 2, 1, 3, 4, 5];

  // prop cell indices (col, row) in props.png
  var P = {
    barrel: [0, 0], crate: [1, 0], barrelBroken: [2, 0], crateBroken: [3, 0],
    statue: [4, 0], gargoyle: [5, 0], pillar: [6, 0], rubble: [7, 0],
    bones: [0, 1], moss: [1, 1], puddle: [2, 1], cobweb: [3, 1],
    grate: [4, 1], spikeFloor: [5, 1], brazier: [6, 1], brazierOff: [7, 1],
    skulls: [0, 2], skullsBig: [1, 2], torch: [2, 2], torchOut: [3, 2],
    chainWall: [4, 2], chainH: [5, 2], barricade: [6, 2], gateBars: [7, 2],
    skullPile: [0, 3]
  };
  // item cell indices in items.png
  var I = {
    key: [0, 0], keyGlow: [1, 0], keySilver: [2, 0], chest: [3, 0],
    chestLocked: [4, 0], chestOpen: [5, 0], battery: [6, 0], batteryPack: [7, 0],
    potionRed: [0, 1], potionGold: [1, 1], compass: [2, 1], coin: [3, 1],
    gem: [4, 1], skull: [5, 1], lantern: [6, 1], torch: [7, 1],
    amulet: [0, 2], scroll: [1, 2]
  };
  // trap cells in traps.png (8x1)
  var T = { plate: 0, plateDown: 1, spikes: 2, spikesMid: 3, pit: 4, pitDark: 5, gas: 6, gasVent: 7 };
  // ui cells in ui.png (64px cells)
  var U = {
    heartFull: [0, 0], heartHalf: [1, 0], heartEmpty: [2, 0], heartDead: [3, 0],
    battFull: [4, 0], battMid: [5, 0], battLow: [6, 0], battDead: [7, 0],
    keyIcon: [0, 1], slot: [1, 1], torch: [2, 1], compass: [3, 1],
    lock: [4, 1], warn: [5, 1], play: [6, 1], pause: [7, 1],
    coin: [0, 2], skull: [1, 2], door: [2, 2], gear: [3, 2]
  };

  // ---------------------------------------------------------- dom
  var canvas = document.getElementById('game-canvas');
  var ctx = canvas.getContext('2d');
  var lightCanvas = document.createElement('canvas');
  var lctx = lightCanvas.getContext('2d', { willReadFrequently: false });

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

  // ---------------------------------------------------------- images
  var IMG = { tiles: null, traps: null, props: null, items: null, player: null, monsters: null, ui: null };

  // ---------------------------------------------------------- state
  var S = {
    mode: 'loading',
    level: 1,
    hp: 3,
    maxHp: 3,
    battery: 100,
    hasKey: false,
    coins: 0,
    time: 0,
    totalTime: 0,
    soundOn: true,
    run: 0
  };

  var maze = null, nextMaze = null, player = null;
  var monsters = [], pickups = [], chests = [], traps = [], props = [];
  var camera = { x: 0, y: 0 };
  var view = { w: 0, h: 0, dpr: 1 };
  var lastTs = 0, flicker = 1, invuln = 0, shake = 0, flash = 0;
  var keys = {};

  // ---------------------------------------------------------- utils
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function ease(t) { return t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t; }
  function rnd(n) { return Math.floor(Math.random() * n); }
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

  // ---------------------------------------------------------- maze
  function genMaze(cols, rows) {
    if (cols % 2 === 0) cols++;
    if (rows % 2 === 0) rows++;
    var g = new Uint8Array(cols * rows).fill(1);
    var idx = function (x, y) { return y * cols + x; };
    var stack = [[1, 1]];
    g[idx(1, 1)] = 0;
    var guard = 0;
    while (stack.length && guard++ < 200000) {
      var cur = stack[stack.length - 1];
      var cx = cur[0], cy = cur[1];
      var dirs = [[0, -2], [2, 0], [0, 2], [-2, 0]];
      for (var i = dirs.length - 1; i > 0; i--) {
        var j = rnd(i + 1), t = dirs[i]; dirs[i] = dirs[j]; dirs[j] = t;
      }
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
    var loops = Math.floor((cols * rows) / 170) + 2;
    for (var k = 0; k < loops; k++) {
      var lx = 2 + rnd(Math.max(1, cols - 4)), ly = 2 + rnd(Math.max(1, rows - 4));
      if ((lx % 2 === 0 && ly % 2 === 1) || (lx % 2 === 1 && ly % 2 === 0)) {
        if (g[idx(lx, ly)] === 1) g[idx(lx, ly)] = 0;
      }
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
      var nb = [[cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]];
      for (var i = 0; i < 4; i++) {
        var nx = nb[i][0], ny = nb[i][1];
        if (!walkable(m, nx, ny)) continue;
        var ni = m.idx(nx, ny);
        if (dist[ni] !== -1) continue;
        dist[ni] = dist[cur] + 1;
        q.push(ni);
      }
    }
    return dist;
  }

  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = rnd(i + 1), t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  // ---------------------------------------------------------- level
  function buildLevel(level) {
    var cols = Math.min(19 + (level - 1) * 4, 43);
    var rows = Math.min(13 + (level - 1) * 3, 31);
    var m = genMaze(cols, rows);
    var start = { x: 1, y: 1 };
    m.grid[m.idx(start.x, start.y)] = 0;
    var dist = bfs(m, start.x, start.y);

    // candidate open cells sorted by distance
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

    // exit = farthest dead end
    var dead = cells.filter(function (c) { return c.open === 1 && c.d > 8; });
    var exitCell = (dead[0] || cells[0] || { x: cols - 2, y: rows - 2 });

    // key chest placed far from exit and start
    var far = cells.filter(function (c) {
      if (c.x === exitCell.x && c.y === exitCell.y) return false;
      return c.d > 6;
    });
    var keyChestCell = far[Math.floor(far.length * 0.42)] || far[0] || cells[0];

    return { cols: m.cols, rows: m.rows, grid: m.grid, idx: m.idx, dist: dist,
      start: start, exit: exitCell, keyChest: keyChestCell, level: level, cells: cells };
  }

  function populate(lv) {
    var m = maze;
    var used = {};
    function take() {
      for (var t = 0; t < 300; t++) {
        var c = m.cells[1 + rnd(m.cells.length - 1)];
        if (!c) continue;
        var k = c.x + ',' + c.y;
        if (used[k]) continue;
        if (c.x === m.start.x && c.y === m.start.y) continue;
        if (c.x === m.exit.x && c.y === m.exit.y) continue;
        used[k] = 1;
        return c;
      }
      return null;
    }

    monsters = []; pickups = []; chests = []; traps = []; props = [];

    // key chest
    used[m.keyChest.x + ',' + m.keyChest.y] = 1;
    chests.push({ cx: m.keyChest.x, cy: m.keyChest.y, open: false, kind: 'key' });

    // loot chests
    var lootN = Math.min(2 + Math.floor(lv / 2), 5);
    for (var i = 0; i < lootN; i++) {
      var c = take(); if (!c) break;
      chests.push({ cx: c.x, cy: c.y, open: false, kind: 'loot' });
    }

    // loose pickups: batteries and coins
    var batN = Math.min(2 + Math.floor(lv / 2), 5);
    for (var b = 0; b < batN; b++) {
      var cb = take(); if (!cb) break;
      pickups.push({ cx: cb.x, cy: cb.y, type: 'battery', t: Math.random() * 6 });
    }
    var coinN = Math.min(3 + lv, 8);
    for (var ci = 0; ci < coinN; ci++) {
      var cc = take(); if (!cc) break;
      pickups.push({ cx: cc.x, cy: cc.y, type: 'coin', t: Math.random() * 6 });
    }
    // one potion per level
    var cp = take();
    if (cp) pickups.push({ cx: cp.x, cy: cp.y, type: 'potion', t: 0 });

    // spike traps
    var trapN = Math.min(2 + Math.floor(lv / 2), 10);
    for (var t2 = 0; t2 < trapN; t2++) {
      var ct = take(); if (!ct) break;
      traps.push({ cx: ct.x, cy: ct.y, cool: 0 });
    }

    // monsters
    var monN = Math.min(2 + Math.floor(lv / 2), 8);
    for (var mi = 0; mi < monN; mi++) {
      var cm = take(); if (!cm) break;
      if (cm.d < 7) continue;
      monsters.push({
        cx: cm.x, cy: cm.y,
        x: cm.x * CELL + CELL / 2, y: cm.y * CELL + CELL / 2,
        dir: 'down', moving: false, t: 0, from: null, to: null,
        wait: Math.random() * 500, anim: Math.random() * 4, state: 'idle'
      });
    }

    // decoration props on wall-adjacent floor cells
    var decorPool = [P.pillar, P.brazier, P.statue, P.barrel, P.crate, P.cobweb,
      P.skulls, P.bones, P.rubble, P.moss, P.puddle, P.gargoyle, P.barrelBroken, P.crateBroken];
    for (var di = 0; di < 26; di++) {
      var cd = take(); if (!cd) break;
      var spr = decorPool[rnd(decorPool.length)];
      props.push({ cx: cd.x, cy: cd.y, spr: spr, flat: (spr === P.cobweb || spr === P.moss || spr === P.puddle || spr === P.bones) });
    }
  }

  function startLevel(lv, keepStats) {
    maze = nextMaze && nextMaze.level === lv ? nextMaze : buildLevel(lv);
    nextMaze = buildLevel(lv + 1);
    rebuildEntities(lv);
    S.level = lv;
    S.hasKey = false;
    S.time = 0;
    invuln = 1.0;
    if (!keepStats) { S.battery = 100; S.coins = 0; S.hp = S.maxHp; }
    S.battery = Math.max(S.battery, 55);   // ensure a fair start each level
    player = {
      cx: maze.start.x, cy: maze.start.y,
      x: maze.start.x * CELL + CELL / 2, y: maze.start.y * CELL + CELL / 2,
      dir: 'down', moving: false, t: 0, from: null, to: null, frame: 0, anim: 0, bump: 0
    };
    updateHud();
    elLevel.textContent = String(S.level);
    elTime.textContent = '0:00';
    snapCamera();
  }

  function rebuildEntities(lv) {
    var save = monsters;
    populate(lv);
    monsters.forEach(function (mo) {
      mo.state = 'idle';
    });
    return save;
  }

  // ---------------------------------------------------------- camera
  function viewSize() { return { w: view.w / view.dpr, h: view.h / view.dpr }; }

  function targetCam() {
    var vs = viewSize();
    var worldW = maze.cols * CELL, worldH = maze.rows * CELL;
    var tx = player.x - vs.w / 2, ty = player.y - vs.h / 2;
    tx = worldW <= vs.w ? (worldW - vs.w) / 2 : clamp(tx, 0, worldW - vs.w);
    ty = worldH <= vs.h ? (worldH - vs.h) / 2 : clamp(ty, 0, worldH - vs.h);
    return { x: tx, y: ty };
  }
  function snapCamera() {
    if (!player || !maze) return;
    var t = targetCam();
    camera.x = t.x; camera.y = t.y;
  }
  function updateCamera(dt) {
    var t = targetCam();
    var k = 1 - Math.pow(0.0016, dt / 1000);
    camera.x = lerp(camera.x, t.x, k);
    camera.y = lerp(camera.y, t.y, k);
  }

  // ---------------------------------------------------------- input
  function queueMove(dir) {
    if (!player || S.mode !== 'playing') return;
    if (player.moving) { player.queued = dir; return; }
    attemptStep(dir);
  }

  function attemptStep(dir) {
    var v = DIRV[dir];
    player.dir = dir;
    var nx = player.cx + v.x, ny = player.cy + v.y;
    if (!walkable(maze, nx, ny)) {
      player.bump = 5;
      sfx('bump');
      return;
    }
    player.moving = true;
    player.t = 0;
    player.from = { x: player.x, y: player.y };
    player.to = { x: nx * CELL + CELL / 2, y: ny * CELL + CELL / 2 };
    player.cx = nx;
    player.cy = ny;
  }

  var KEYMAP = {
    w: 'up', W: 'up', ArrowUp: 'up', ц: 'up',
    s: 'down', S: 'down', ArrowDown: 'down',
    a: 'left', A: 'left', ArrowLeft: 'left',
    d: 'right', D: 'right', ArrowRight: 'right'
  };

  function onKeyDown(e) {
    var d = KEYMAP[e.key];
    if (d) {
      e.preventDefault();
      keys[d] = true;
      if (S.mode === 'playing') queueMove(d);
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
    if (d) keys[d] = false;
  }

  function pollHeld() {
    if (!player || S.mode !== 'playing' || player.moving) return;
    var order = ['up', 'down', 'left', 'right'];
    for (var i = 0; i < order.length; i++) {
      if (keys[order[i]]) { queueMove(order[i]); return; }
    }
  }

  // touch dpad
  elTouch.addEventListener('pointerdown', function (e) {
    var b = e.target.closest('[data-dir]');
    if (!b) return;
    e.preventDefault();
    var dir = b.getAttribute('data-dir');
    if (dir === 'act') { interact(); return; }
    queueMove(dir);
  });
  elTouch.addEventListener('pointerup', function () {});

  // ---------------------------------------------------------- movement
  function updatePlayer(dt) {
    if (player.bump > 0) player.bump = Math.max(0, player.bump - dt * 0.04);
    if (player.moving) {
      player.t += dt;
      var p = clamp(player.t / MOVE_MS, 0, 1);
      player.x = lerp(player.from.x, player.to.x, ease(p));
      player.y = lerp(player.from.y, player.to.y, ease(p));
      player.anim += dt;
      player.frame = Math.floor(player.anim / 110) % 4;
      if (p >= 1) {
        player.moving = false;
        player.x = player.to.x;
        player.y = player.to.y;
        player.frame = 0;
        onArrive();
        if (player.queued) {
          var q = player.queued;
          player.queued = null;
          if (S.mode === 'playing') attemptStep(q);
        }
      }
    } else {
      player.anim = 0;
      player.frame = 0;
    }
    if (!player.moving) pollHeld();
  }

  function onArrive() {
    // pickups
    for (var i = pickups.length - 1; i >= 0; i--) {
      var it = pickups[i];
      if (it.cx === player.cx && it.cy === player.cy) {
        collect(it);
        pickups.splice(i, 1);
      }
    }
    // traps
    for (var t = 0; t < traps.length; t++) {
      var tr = traps[t];
      if (tr.cx === player.cx && tr.cy === player.cy && tr.cool <= 0) {
        tr.cool = 2.2;
        damage('Tikanlar!');
        sfx('spike');
      }
    }
    // exit
    if (maze.exit.x === player.cx && maze.exit.y === player.cy) {
      if (S.hasKey) levelClear();
      else { flashPrompt('Qapı bağlıdır — açarla açılır', 1700); sfx('locked'); }
    }
    // chest hint
    updatePrompt();
  }

  function collect(it) {
    if (it.type === 'battery') {
      S.battery = Math.min(100, S.battery + 45);
      flashPrompt('Batareya +45%', 1300);
      sfx('pickup');
    } else if (it.type === 'coin') {
      S.coins += 5;
      sfx('coin');
    } else if (it.type === 'potion') {
      if (S.hp < S.maxHp) { S.hp++; flashPrompt('Can bərpa olundu', 1300); }
      else { S.coins += 10; flashPrompt('Tam can — qızıl +10', 1300); }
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
    // chest under feet, else adjacent in facing direction
    var c = chestAt(player.cx, player.cy);
    if (!c) {
      var v = DIRV[player.dir];
      c = chestAt(player.cx + v.x, player.cy + v.y);
    }
    if (!c) { updatePrompt(); return; }
    c.open = true;
    if (c.kind === 'key') {
      S.hasKey = true;
      flashPrompt('AÇAR TAPILDI — çıxışa qayıt!', 2400);
      sfx('key');
      cameraShake(4);
    } else {
      var roll = Math.random();
      if (roll < 0.45) { S.battery = Math.min(100, S.battery + 35); flashPrompt('Sandıq: batareya +35%', 1600); sfx('pickup'); }
      else if (roll < 0.8) { S.coins += 15; flashPrompt('Sandıq: qızıl +15', 1600); sfx('coin'); }
      else if (S.hp < S.maxHp) { S.hp++; flashPrompt('Sandıq: can +1', 1600); sfx('heal'); }
      else { S.coins += 25; flashPrompt('Sandıq: qızıl +25', 1600); sfx('coin'); }
    }
    updateHud();
    updatePrompt();
  }

  function updatePrompt() {
    var near = chestAt(player.cx, player.cy);
    if (!near) {
      var v = DIRV[player.dir];
      near = chestAt(player.cx + v.x, player.cy + v.y);
    }
    if (near) {
      elPrompt.textContent = near.kind === 'key' ? 'E — açar sandığını aç' : 'E — sandığı aç';
      elPrompt.classList.add('show');
      elPrompt.classList.remove('fade');
    } else {
      elPrompt.classList.add('fade');
      elPrompt.classList.remove('show');
    }
  }

  // ---------------------------------------------------------- monsters
  function updateMonsters(dt) {
    var batteryLow = S.battery <= 0.5;
    for (var i = 0; i < monsters.length; i++) {
      var m = monsters[i];
      m.anim += dt * 0.006;
      if (m.moving) {
        m.t += dt;
        var p = clamp(m.t / MON_MS, 0, 1);
        m.x = lerp(m.from.x, m.to.x, ease(p));
        m.y = lerp(m.from.y, m.to.y, ease(p));
        if (p >= 1) { m.moving = false; m.x = m.to.x; m.y = m.to.y; m.state = 'idle'; }
      } else {
        m.wait -= dt;
        if (m.wait <= 0) {
          var pd = Math.abs(m.cx - player.cx) + Math.abs(m.cy - player.cy);
          m.state = pd < 8 ? 'chase' : 'idle';
          chooseMonsterStep(m, pd < 8, batteryLow);
          m.wait = (pd < 8 ? 140 : 300) + Math.random() * 320;
        }
      }
    }
  }

  function chooseMonsterStep(m, chasing, batteryLow) {
    var dirs = ['up', 'down', 'left', 'right'];
    var opts = [];
    for (var i = 0; i < 4; i++) {
      var v = DIRV[dirs[i]];
      if (walkable(maze, m.cx + v.x, m.cy + v.y)) opts.push(dirs[i]);
    }
    if (!opts.length) return;
    var back = { up: 'down', down: 'up', left: 'right', right: 'left' }[m.dir];
    var pick;
    var smart = chasing || batteryLow;
    if (smart && Math.random() < (batteryLow ? 0.85 : 0.62)) {
      var bestD = 1e9;
      pick = opts[0];
      for (var s = 0; s < opts.length; s++) {
        var vv = DIRV[opts[s]];
        var d = Math.abs(m.cx + vv.x - player.cx) + Math.abs(m.cy + vv.y - player.cy);
        if (d < bestD) { bestD = d; pick = opts[s]; }
      }
    } else if (opts.indexOf(m.dir) !== -1 && Math.random() < 0.7) {
      pick = m.dir;
    } else {
      var filt = opts.filter(function (d) { return d !== back; });
      pick = (filt.length ? filt : opts)[rnd((filt.length ? filt : opts).length)];
    }
    var v2 = DIRV[pick];
    m.dir = pick;
    m.moving = true;
    m.t = 0;
    m.state = 'walk';
    m.from = { x: m.x, y: m.y };
    m.to = { x: (m.cx + v2.x) * CELL + CELL / 2, y: (m.cy + v2.y) * CELL + CELL / 2 };
    m.cx += v2.x;
    m.cy += v2.y;
  }

  function checkMonsters() {
    if (invuln > 0) return;
    for (var i = 0; i < monsters.length; i++) {
      var m = monsters[i];
      var dx = m.x - player.x, dy = m.y - player.y;
      if (dx * dx + dy * dy < (CELL * 0.58) * (CELL * 0.58)) {
        damage('Qaranlıq canlısı!');
        sfx('hurt');
        return;
      }
    }
  }

  function damage(msg) {
    invuln = 1.5;
    S.hp--;
    cameraShake(10);
    flash = 0.55;
    updateHud();
    if (S.hp <= 0) gameOver();
    else flashPrompt(msg || 'Diqqətli ol!', 1100);
  }

  function cameraShake(v) { shake = Math.max(shake, v); }

  // ---------------------------------------------------------- render
  function resize() {
    view.dpr = Math.min(window.devicePixelRatio || 1, 2);
    view.w = Math.max(320, Math.floor(window.innerWidth * view.dpr));
    view.h = Math.max(240, Math.floor(window.innerHeight * view.dpr));
    canvas.width = view.w;
    canvas.height = view.h;
    canvas.style.width = window.innerWidth + 'px';
    canvas.style.height = window.innerHeight + 'px';
    lightCanvas.width = Math.ceil(view.w / 2);
    lightCanvas.height = Math.ceil(view.h / 2);
  }

  function drawCell(img, col, row, dx, dy, size) {
    ctx.drawImage(img, col * SRC, row * SRC, SRC, SRC, dx, dy, size, size);
  }

  function drawWorld() {
    var vs = viewSize();
    var sx = -camera.x, sy = -camera.y;
    if (shake > 0) {
      sx += (Math.random() - 0.5) * shake;
      sy += (Math.random() - 0.5) * shake;
    }
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.fillStyle = '#05060a';
    ctx.fillRect(0, 0, vs.w, vs.h);

    var i0 = Math.max(0, Math.floor(camera.x / CELL) - 1);
    var j0 = Math.max(0, Math.floor(camera.y / CELL) - 1);
    var i1 = Math.min(maze.cols - 1, Math.ceil((camera.x + vs.w) / CELL) + 1);
    var j1 = Math.min(maze.rows - 1, Math.ceil((camera.y + vs.h) / CELL) + 1);

    // floors first (also under walls, so wall sprites sit on stone)
    for (var j = j0; j <= j1; j++) {
      for (var i = i0; i <= i1; i++) {
        var dx = i * CELL + sx, dy = j * CELL + sy;
        var h = hash2(i * 7 + 3, j * 13 + 5);
        var fv = FLOORS[Math.floor(h * FLOORS.length) % FLOORS.length];
        drawCell(IMG.tiles, fv, 0, dx - 0.5, dy - 0.5, CELL + 1);
      }
    }

    // wall blocks
    for (var j2 = j0; j2 <= j1; j2++) {
      for (var i2 = i0; i2 <= i1; i2++) {
        if (maze.grid[maze.idx(i2, j2)] !== 1) continue;
        var hw = hash2(i2 * 31 + 7, j2 * 17 + 11);
        var wv = WALLS[Math.floor(hw * WALLS.length) % WALLS.length];
        drawCell(IMG.tiles, wv, 1, i2 * CELL + sx - 0.5, j2 * CELL + sy - 0.5, CELL + 1);
      }
    }

    // exit gate: iron portcullis until the key is found, then the open arch
    var ex = maze.exit.x * CELL + sx, ey = maze.exit.y * CELL + sy;
    var gateCol = S.hasKey ? 2 : 3;
    drawCell(IMG.tiles, gateCol, 2, ex - 0.5, ey - 0.5, CELL + 1);

    // traps
    for (var t = 0; t < traps.length; t++) {
      var tr = traps[t];
      var tv = tr.cool > 0 ? T.spikesMid : T.spikes;
      drawCell(IMG.traps, tv % 8, Math.floor(tv / 8), tr.cx * CELL + sx, tr.cy * CELL + sy, CELL);
    }

    // props (flat decals first, then standing props)
    props.sort(function (a, b) { return (a.flat ? 0 : 1) - (b.flat ? 0 : 1) || (a.cy - b.cy); });
    for (var pi = 0; pi < props.length; pi++) {
      var pr = props[pi];
      if (pr.cx < i0 - 1 || pr.cx > i1 + 1 || pr.cy < j0 - 1 || pr.cy > j1 + 1) continue;
      ctx.globalAlpha = pr.flat ? 0.85 : 1;
      drawCell(IMG.props, pr.spr[0], pr.spr[1], pr.cx * CELL + sx - CELL * 0.05, pr.cy * CELL + sy - CELL * 0.08, CELL * 1.1);
      ctx.globalAlpha = 1;
    }

    // chests
    for (var c = 0; c < chests.length; c++) {
      var ch = chests[c];
      var cell = ch.open ? I.chestOpen : (ch.kind === 'key' ? I.chestLocked : I.chest);
      var pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.003);
      if (ch.kind === 'key' && !ch.open) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        var cg = ctx.createRadialGradient(
          ch.cx * CELL + sx + CELL / 2, ch.cy * CELL + sy + CELL / 2, 0,
          ch.cx * CELL + sx + CELL / 2, ch.cy * CELL + sy + CELL / 2, CELL * 1.15);
        cg.addColorStop(0, 'rgba(255,190,90,' + (0.16 + pulse * 0.16) + ')');
        cg.addColorStop(1, 'rgba(255,150,40,0)');
        ctx.fillStyle = cg;
        ctx.fillRect(ch.cx * CELL + sx - CELL, ch.cy * CELL + sy - CELL, CELL * 3, CELL * 3);
        ctx.restore();
      }
      drawCell(IMG.items, cell[0], cell[1], ch.cx * CELL + sx + CELL * 0.02, ch.cy * CELL + sy + CELL * 0.02, CELL * 0.96);
    }

    // pickups
    var now = performance.now() * 0.001;
    for (var k = 0; k < pickups.length; k++) {
      var it = pickups[k];
      if (it.cx < i0 - 1 || it.cx > i1 + 1 || it.cy < j0 - 1 || it.cy > j1 + 1) continue;
      var bob = Math.sin(now * 2.4 + it.t) * CELL * 0.055;
      var spr = it.type === 'battery' ? I.battery : (it.type === 'potion' ? I.potionRed : I.coin);
      var sz = it.type === 'coin' ? CELL * 0.44 : CELL * 0.6;
      var ox = it.cx * CELL + sx + (CELL - sz) / 2;
      var oy = it.cy * CELL + sy + (CELL - sz) / 2 + bob;
      // glow
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var g = ctx.createRadialGradient(ox + sz / 2, oy + sz / 2, 0, ox + sz / 2, oy + sz / 2, CELL * 0.7);
      var col = it.type === 'battery' ? '255,215,110' : (it.type === 'potion' ? '255,110,110' : '255,200,80');
      g.addColorStop(0, 'rgba(' + col + ',0.30)');
      g.addColorStop(1, 'rgba(' + col + ',0)');
      ctx.fillStyle = g;
      ctx.fillRect(ox - CELL * 0.5, oy - CELL * 0.5, sz + CELL, sz + CELL);
      ctx.restore();
      ctx.drawImage(IMG.items, spr[0] * SRC, spr[1] * SRC, SRC, SRC, ox, oy, sz, sz);
    }

    // monsters + player, depth sorted
    var actors = [];
    for (var mi = 0; mi < monsters.length; mi++) actors.push({ y: monsters[mi].y, m: monsters[mi] });
    actors.push({ y: player.y, p: true });
    actors.sort(function (a, b) { return a.y - b.y; });

    for (var ai = 0; ai < actors.length; ai++) {
      var a = actors[ai];
      if (a.p) {
        drawPlayer(sx, sy);
      } else {
        drawMonster(a.m, sx, sy);
      }
    }
    return { sx: sx, sy: sy };
  }

  function drawPlayer(sx, sy) {
    var sz = CELL * 1.0;
    var px = player.x - sz / 2 + sx;
    var py = player.y - sz * 0.78 + sy;
    if (player.bump > 0) {
      var bv = DIRV[player.dir];
      px -= bv.x * player.bump;
      py -= bv.y * player.bump;
    }
    var col = player.moving ? player.frame : 0;
    col = clamp(col, 0, 5);
    var row = DIR_IDX[player.dir];
    ctx.save();
    if (invuln > 0 && Math.floor(invuln * 12) % 2 === 0) ctx.globalAlpha = 0.45;
    // contact shadow
    ctx.globalAlpha *= 1;
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(player.x + sx, player.y + sy + CELL * 0.28, CELL * 0.26, CELL * 0.11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.drawImage(IMG.player, col * SRC, row * SRC, SRC, SRC, px, py, sz, sz);
    ctx.restore();
  }

  function drawMonster(m, sx, sy) {
    var sz = CELL * 1.0;
    var mx = m.x - sz / 2 + sx;
    var my = m.y - sz * 0.76 + sy;
    var row = 0;
    if (m.state === 'chase') row = 1;
    else if (m.state === 'attack') row = 2;
    else if (m.state === 'walk') row = 1;
    var col = Math.floor(m.anim) % 4;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    ctx.beginPath();
    ctx.ellipse(m.x + sx, m.y + sy + CELL * 0.26, CELL * 0.24, CELL * 0.1, 0, 0, Math.PI * 2);
    ctx.fill();
    if (m.dir === 'left') {
      ctx.translate(mx + sz, my);
      ctx.scale(-1, 1);
      ctx.drawImage(IMG.monsters, col * SRC, row * SRC, SRC, SRC, 0, 0, sz, sz);
    } else {
      ctx.drawImage(IMG.monsters, col * SRC, row * SRC, SRC, SRC, mx, my, sz, sz);
    }
    ctx.restore();
  }

  function drawLighting(off) {
    var vs = viewSize();
    var t = performance.now() * 0.001;
    flicker = 1 + Math.sin(t * 9.3) * 0.03 + Math.sin(t * 17.7) * 0.02 + Math.sin(t * 3.1) * 0.026;

    var lw = lightCanvas.width, lh = lightCanvas.height;
    var sc = view.dpr * 0.5;
    lctx.setTransform(1, 0, 0, 1, 0, 0);
    lctx.globalCompositeOperation = 'source-over';
    lctx.fillStyle = '#02030a';
    lctx.fillRect(0, 0, lw, lh);

    var px = (player.x + off.sx) * sc;
    var py = (player.y - CELL * 0.30 + off.sy) * sc;

    // light energy 0..1 driven by battery
    var power = clamp(S.battery / 100, 0, 1);
    var reach = (0.55 + power * 0.45);
    var R = LIGHT_R * CELL * reach * flicker * sc;
    var baseAng = { up: -Math.PI / 2, down: Math.PI / 2, left: Math.PI, right: 0 }[player.dir];

    lctx.globalCompositeOperation = 'lighter';
    var coneGrad = lctx.createRadialGradient(px, py, CELL * 0.15 * sc, px, py, R);
    coneGrad.addColorStop(0, 'rgba(255,224,166,' + (0.98 * (0.5 + power * 0.5)) + ')');
    coneGrad.addColorStop(0.35, 'rgba(255,178,96,' + (0.62 * (0.45 + power * 0.55)) + ')');
    coneGrad.addColorStop(0.7, 'rgba(226,124,52,0.24)');
    coneGrad.addColorStop(1, 'rgba(120,60,20,0)');
    lctx.beginPath();
    lctx.moveTo(px, py);
    lctx.arc(px, py, R, baseAng - CONE, baseAng + CONE);
    lctx.closePath();
    lctx.fillStyle = coneGrad;
    lctx.fill();

    // headlamp ambient bubble
    var ambR = CELL * (1.6 + power * 1.1) * sc * flicker;
    var amb = lctx.createRadialGradient(px, py, 0, px, py, ambR);
    amb.addColorStop(0, 'rgba(255,204,140,' + (0.55 + power * 0.25) + ')');
    amb.addColorStop(0.5, 'rgba(220,150,84,0.22)');
    amb.addColorStop(1, 'rgba(90,50,20,0)');
    lctx.fillStyle = amb;
    lctx.beginPath();
    lctx.arc(px, py, ambR, 0, Math.PI * 2);
    lctx.fill();

    // exit beacon
    var bx = (maze.exit.x * CELL + CELL / 2 + off.sx) * sc;
    var by = (maze.exit.y * CELL + CELL / 2 + off.sy) * sc;
    var br = CELL * (S.hasKey ? 2.1 : 1.15) * sc;
    var bg = lctx.createRadialGradient(bx, by, 0, bx, by, br);
    bg.addColorStop(0, 'rgba(255,196,110,' + (S.hasKey ? 0.72 : 0.34) + ')');
    bg.addColorStop(1, 'rgba(255,150,60,0)');
    lctx.fillStyle = bg;
    lctx.beginPath();
    lctx.arc(bx, by, br, 0, Math.PI * 2);
    lctx.fill();

    // braziers glow
    for (var i = 0; i < props.length; i++) {
      var p = props[i];
      if (p.spr !== P.brazier) continue;
      var bxp = (p.cx * CELL + CELL / 2 + off.sx) * sc;
      var byp = (p.cy * CELL + CELL / 2 + off.sy) * sc;
      var bR = CELL * 1.5 * sc * (0.95 + Math.sin(t * 6 + p.cx) * 0.05);
      var gg = lctx.createRadialGradient(bxp, byp, 0, bxp, byp, bR);
      gg.addColorStop(0, 'rgba(255,170,70,0.42)');
      gg.addColorStop(1, 'rgba(255,120,30,0)');
      lctx.fillStyle = gg;
      lctx.beginPath();
      lctx.arc(bxp, byp, bR, 0, Math.PI * 2);
      lctx.fill();
    }

    // darkness overlay as multiply mask
    ctx.save();
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    ctx.globalCompositeOperation = 'multiply';
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(lightCanvas, 0, 0, vs.w, vs.h);
    ctx.restore();
  }

  function drawGlows(off) {
    var vs = viewSize();
    var t = performance.now() * 0.001;
    ctx.save();
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    ctx.globalCompositeOperation = 'lighter';

    // raven eyes burn through the dark
    for (var i = 0; i < monsters.length; i++) {
      var m = monsters[i];
      var mx = m.x + off.sx;
      var my = m.y - CELL * 0.22 + off.sy;
      var a = 0.55 + 0.45 * Math.sin(t * 5.2 + i * 1.7);
      var r = CELL * 0.40;
      var g = ctx.createRadialGradient(mx, my, 0, mx, my, r);
      g.addColorStop(0, 'rgba(255,86,38,' + (0.40 * a) + ')');
      g.addColorStop(0.45, 'rgba(255,40,16,' + (0.18 * a) + ')');
      g.addColorStop(1, 'rgba(255,30,10,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(mx, my, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // flashlight lens flare
    if (S.battery > 0.5) {
      var fv = DIRV[player.dir];
      var lx = player.x + fv.x * CELL * 0.34 + off.sx;
      var ly = player.y - CELL * 0.1 + fv.y * CELL * 0.2 + off.sy;
      var fr = CELL * 0.30 * flicker;
      var pg = ctx.createRadialGradient(lx, ly, 0, lx, ly, fr);
      pg.addColorStop(0, 'rgba(255,248,214,0.85)');
      pg.addColorStop(0.4, 'rgba(255,206,120,0.35)');
      pg.addColorStop(1, 'rgba(255,160,60,0)');
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.arc(lx, ly, fr, 0, Math.PI * 2);
      ctx.fill();
    }

    // hurt flash
    if (flash > 0) {
      ctx.fillStyle = 'rgba(190,30,20,' + (flash * 0.42) + ')';
      ctx.fillRect(0, 0, vs.w, vs.h);
    }
    ctx.restore();
  }

  function drawVignette() {
    var vs = viewSize();
    ctx.save();
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    var g = ctx.createRadialGradient(vs.w / 2, vs.h / 2, Math.min(vs.w, vs.h) * 0.30,
      vs.w / 2, vs.h / 2, Math.max(vs.w, vs.h) * 0.80);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.7, 'rgba(0,0,0,0.40)');
    g.addColorStop(1, 'rgba(0,0,0,0.90)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, vs.w, vs.h);
    ctx.restore();
  }

  function render() {
    if (!maze || !player) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    var off = drawWorld();
    drawLighting(off);
    drawGlows(off);
    drawVignette();
  }

  // ---------------------------------------------------------- loop
  function frame(ts) {
    var dt = lastTs ? Math.min(ts - lastTs, 60) : 16;
    lastTs = ts;

    if (S.mode === 'playing') {
      S.time += dt;
      S.totalTime += dt;
      if (invuln > 0) invuln -= dt / 1000;
      if (shake > 0) shake = Math.max(0, shake - dt * 0.05);
      if (flash > 0) flash = Math.max(0, flash - dt * 0.0022);

      // battery drain (walking costs more than standing)
      var drain = player.moving ? 0.019 : 0.009;
      S.battery = Math.max(0, S.battery - dt * drain * 0.03);

      for (var t = 0; t < traps.length; t++) {
        if (traps[t].cool > 0) traps[t].cool -= dt / 1000;
      }

      updatePlayer(dt);
      updateMonsters(dt);
      checkMonsters();
      updateCamera(dt);
      updateCompass();
      updateBatt();
      elTime.textContent = fmtTime(S.time);
    }

    if (S.mode !== 'menu' && S.mode !== 'loading') render();
    requestAnimationFrame(frame);
  }

  // ---------------------------------------------------------- hud
  var UI_SRC = 64;
  function uiIcon(c, pos, w, h) {
    if (!IMG.ui) return;
    c.drawImage(IMG.ui, pos[0] * UI_SRC, pos[1] * UI_SRC, UI_SRC, UI_SRC, 0, 0, w, h);
  }

  function updateHud() {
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
      var pos = i < S.hp ? U.heartFull : U.heartEmpty;
      heartsCtx.drawImage(IMG.ui, pos[0] * UI_SRC, pos[1] * UI_SRC, UI_SRC, UI_SRC,
        i * (size + gap), (h - size) / 2, size, size);
    }
  }

  function updateBatt() {
    var w = elBatt.width, h = elBatt.height;
    battCtx.clearRect(0, 0, w, h);
    var b = S.battery;
    var pos = b > 60 ? U.battFull : (b > 28 ? U.battMid : (b > 0.5 ? U.battLow : U.battDead));
    var size = Math.min(w, h);
    battCtx.drawImage(IMG.ui, pos[0] * UI_SRC, pos[1] * UI_SRC, UI_SRC, UI_SRC, 0, 0, w, h);
    // numeric readout bar
    var pct = Math.round(b);
    elBatt.setAttribute('data-level', pct);
    elBatt.parentNode.setAttribute('aria-label', 'Batareya ' + pct + '%');
  }

  function updateKeySlot() {
    var w = elKeySlot.width, h = elKeySlot.height;
    keyCtx.clearRect(0, 0, w, h);
    var slot = U.slot;
    keyCtx.globalAlpha = 0.9;
    keyCtx.drawImage(IMG.ui, slot[0] * UI_SRC, slot[1] * UI_SRC, UI_SRC, UI_SRC, 0, 0, w, h);
    keyCtx.globalAlpha = S.hasKey ? 1 : 0.28;
    var k = U.keyIcon;
    keyCtx.drawImage(IMG.ui, k[0] * UI_SRC, k[1] * UI_SRC, UI_SRC, UI_SRC, w * 0.12, h * 0.12, w * 0.76, h * 0.76);
    keyCtx.globalAlpha = 1;
    elKeySlot.parentNode.classList.toggle('has', S.hasKey);
  }

  function updateCoins() {
    var w = elCoins.width, h = elCoins.height;
    coinsCtx.clearRect(0, 0, w, h);
    var c = U.coin;
    coinsCtx.drawImage(IMG.ui, c[0] * UI_SRC, c[1] * UI_SRC, UI_SRC, UI_SRC, 0, 0, h, h);
    coinsCtx.fillStyle = '#ffd98a';
    coinsCtx.font = 'bold 15px system-ui, sans-serif';
    coinsCtx.textBaseline = 'middle';
    coinsCtx.fillText(String(S.coins), h + 6, h / 2 + 1);
  }

  function flashPrompt(text, ms) {
    elPrompt.textContent = text;
    elPrompt.classList.remove('fade');
    elPrompt.classList.add('show');
    clearTimeout(flashPrompt._t);
    flashPrompt._t = setTimeout(function () { updatePrompt(); }, ms);
  }

  function updateCompass() {
    if (!S.hasKey) { elCompass.classList.add('hidden'); return; }
    elCompass.classList.remove('hidden');
    var dx = (maze.exit.x + 0.5) * CELL - player.x;
    var dy = (maze.exit.y + 0.5) * CELL - player.y;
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

  function sfx(kind) {
    if (!S.soundOn) return;
    if (kind === 'key') { tone(660, 990, 0.16, 'triangle', 0.16); tone(990, 1320, 0.26, 'triangle', 0.12, 0.11); }
    else if (kind === 'pickup') { tone(720, 1180, 0.16, 'sine', 0.13); }
    else if (kind === 'coin') { tone(1180, 1560, 0.09, 'square', 0.06); tone(1560, 1980, 0.1, 'square', 0.05, 0.06); }
    else if (kind === 'heal') { tone(520, 880, 0.28, 'sine', 0.12); }
    else if (kind === 'hurt') { tone(240, 70, 0.32, 'sawtooth', 0.13); }
    else if (kind === 'spike') { tone(320, 90, 0.18, 'square', 0.09); }
    else if (kind === 'clear') { tone(420, 660, 0.2, 'triangle', 0.13); tone(660, 990, 0.3, 'triangle', 0.11, 0.14); tone(880, 1320, 0.36, 'triangle', 0.09, 0.28); }
    else if (kind === 'locked') { tone(150, 110, 0.18, 'square', 0.09); }
    else if (kind === 'bump') { tone(90, 60, 0.08, 'sine', 0.05); }
    else if (kind === 'open') { tone(180, 300, 0.22, 'sawtooth', 0.07); }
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
  window.addEventListener('resize', function () { resize(); snapCamera(); });
  window.addEventListener('blur', function () {
    keys = {};
    if (S.mode === 'playing') pauseGame();
  });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden && S.mode === 'playing') pauseGame();
  });
  window.addEventListener('wheel', function (e) {
    if (S.mode === 'playing') e.preventDefault();
  }, { passive: false });
  // prevent context menu long-press on touch controls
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

  boot();
})();
