/* ============================================================
   EMBER LABYRINTH — pure static canvas game (no backend)
   ============================================================ */
(function () {
  'use strict';

  // ---------- constants ----------
  var TILE_SRC = 96;          // source tile size in atlas
  var TILE_COLS = 9;
  var TILE_ROWS = 5;
  var CELL = 76;              // world pixels per maze cell
  var MOVE_MS = 132;          // ms per step
  var MON_MOVE_MS = 300;
  var LIGHT_R = 3.9;          // light radius (cells)
  var CONE_DEG = 62;          // torch cone half-angle*? see below

  var DIRV = {
    up: { x: 0, y: -1 }, down: { x: 0, y: 1 },
    left: { x: -1, y: 0 }, right: { x: 1, y: 0 }
  };
  var DIR_IDX = { down: 0, up: 1, left: 2, right: 3 };

  // tile variant pools (row, col) from tiles.png
  var FLOORS = [[0, 0], [0, 2], [0, 7], [4, 0], [4, 7], [0, 6]];
  var WALLS = [[1, 0], [1, 2], [1, 3], [1, 4], [1, 6]];
  var WALL_TOP = [1, 1];

  // ---------- dom ----------
  var canvas = document.getElementById('game-canvas');
  var ctx = canvas.getContext('2d');
  var lightCanvas = document.createElement('canvas');
  var lctx = lightCanvas.getContext('2d');

  var elHud = document.getElementById('hud');
  var elLevel = document.getElementById('hud-level');
  var elTime = document.getElementById('hud-time');
  var elHearts = document.getElementById('hud-hearts');
  var elKeySlot = document.getElementById('hud-key');
  var keyCanvas = document.getElementById('key-canvas');
  var kctx = keyCanvas.getContext('2d');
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

  // ---------- images ----------
  var IMG = { tiles: null, player: null, monsters: null, items: null };
  var ITEM_META = {};

  // ---------- state ----------
  var S = {
    mode: 'loading',       // loading | menu | playing | paused | clear | over
    level: 1,
    hp: 3,
    maxHp: 3,
    hasKey: false,
    time: 0,
    totalTime: 0,
    soundOn: true
  };

  var maze = null;         // current level
  var nextMaze = null;     // pre-generated next level
  var player = null;
  var monsters = [];
  var camera = { x: 0, y: 0 };
  var view = { w: 0, h: 0, dpr: 1 };
  var lastTs = 0;
  var flicker = 0;
  var promptText = '';
  var invuln = 0;
  var shake = 0;

  // ---------- utils ----------
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function ease(t) { return t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t; }
  function hash2(i, j) {
    var h = (i * 374761393 + j * 668265263) | 0;
    h = (h ^ (h >> 13)) * 1274126177 | 0;
    return ((h ^ (h >> 16)) >>> 0) / 4294967295;
  }
  function rnd(n) { return Math.floor(Math.random() * n); }
  function fmtTime(ms) {
    var s = Math.floor(ms / 1000);
    var m = Math.floor(s / 60);
    s = s % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  // ---------- maze generation ----------
  function genMaze(cols, rows) {
    if (cols % 2 === 0) cols++;
    if (rows % 2 === 0) rows++;
    var g = new Uint8Array(cols * rows).fill(1);
    var idx = function (x, y) { return y * cols + x; };

    // recursive backtracker (iterative)
    var stack = [[1, 1]];
    g[idx(1, 1)] = 0;
    while (stack.length) {
      var cur = stack[stack.length - 1];
      var cx = cur[0], cy = cur[1];
      var dirs = [[0, -2], [2, 0], [0, 2], [-2, 0]];
      // shuffle
      for (var i = dirs.length - 1; i > 0; i--) {
        var j = rnd(i + 1); var t = dirs[i]; dirs[i] = dirs[j]; dirs[j] = t;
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

    // carve a few extra openings so it feels less "single-file"
    var loops = Math.floor((cols * rows) / 190) + 2;
    for (var k = 0; k < loops; k++) {
      var lx = 2 + rnd(cols - 4), ly = 2 + rnd(rows - 4);
      if (lx % 2 === 0 && ly % 2 === 1 && g[idx(lx, ly)] === 1) g[idx(lx, ly)] = 0;
      else if (lx % 2 === 1 && ly % 2 === 0 && g[idx(lx, ly)] === 1) g[idx(lx, ly)] = 0;
    }

    // decorative wall variation stored separately at render time
    return { cols: cols, rows: rows, grid: g, idx: idx };
  }

  function walkable(m, x, y) {
    if (x < 0 || y < 0 || x >= m.cols || y >= m.rows) return false;
    return m.grid[m.idx(x, y)] === 0;
  }

  function bfs(m, sx, sy) {
    var dist = new Int32Array(m.cols * m.rows).fill(-1);
    var q = [m.idx(sx, sy)];
    dist[q[0]] = 0;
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

  function buildLevel(level) {
    var cols = Math.min(21 + (level - 1) * 4, 47);
    var rows = Math.min(15 + (level - 1) * 3, 33);
    var m = genMaze(cols, rows);

    var startX = 1, startY = 1;
    m.grid[m.idx(startX, startY)] = 0;

    var dist = bfs(m, startX, startY);

    // exit = farthest reachable cell (prefer dead ends)
    var far = [], maxD = 0;
    for (var y = 1; y < m.rows - 1; y++) {
      for (var x = 1; x < m.cols - 1; x++) {
        var dd = dist[m.idx(x, y)];
        if (dd > maxD) maxD = dd;
      }
    }
    for (var y2 = 1; y2 < m.rows - 1; y2++) {
      for (var x2 = 1; x2 < m.cols - 1; x2++) {
        var d2 = dist[m.idx(x2, y2)];
        if (d2 >= maxD * 0.72) {
          var open = 0;
          if (walkable(m, x2 + 1, y2)) open++;
          if (walkable(m, x2 - 1, y2)) open++;
          if (walkable(m, x2, y2 + 1)) open++;
          if (walkable(m, x2, y2 - 1)) open++;
          far.push({ x: x2, y: y2, d: d2, open: open });
        }
      }
    }
    far.sort(function (a, b) { return (a.open - b.open) || (b.d - a.d); });
    var exitCell = far[0] || { x: m.cols - 2, y: m.rows - 2 };

    // key = far from start, and not on the exit
    var kdist = bfs(m, exitCell.x, exitCell.y);
    var best = null, bestScore = -1;
    for (var i = 0; i < far.length; i++) {
      var c = far[i];
      if (c.x === exitCell.x && c.y === exitCell.y) continue;
      var score = c.d + kdist[m.idx(c.x, c.y)] * 0.8;
      if (score > bestScore) { bestScore = score; best = c; }
    }
    var keyCell = best || { x: startX, y: startY };

    // monsters
    var monCount = Math.min(1 + Math.floor(level / 2), 7);
    var spots = [];
    for (var y3 = 1; y3 < m.rows - 1; y3++) {
      for (var x3 = 1; x3 < m.cols - 1; x3++) {
        var d3 = dist[m.idx(x3, y3)];
        if (d3 >= 8) spots.push({ x: x3, y: y3, d: d3 });
      }
    }
    for (var s = spots.length - 1; s > 0; s--) {
      var r2 = rnd(s + 1); var tmp = spots[s]; spots[s] = spots[r2]; spots[r2] = tmp;
    }
    spots.sort(function (a, b) { return b.d - a.d; });
    var mons = [];
    for (var mi = 0; mi < monCount && mi < spots.length; mi++) {
      var type = mi % 3;
      mons.push({
        cx: spots[mi].x, cy: spots[mi].y,
        x: spots[mi].x * CELL + CELL / 2,
        y: spots[mi].y * CELL + CELL / 2,
        dir: ['down', 'up', 'left', 'right'][rnd(4)],
        moving: false, t: 0, from: null, to: null,
        type: type,
        wait: Math.random() * 900,
        frame: rnd(3)
      });
    }

    return {
      cols: m.cols, rows: m.rows, grid: m.grid, idx: m.idx,
      start: { x: startX, y: startY },
      exit: exitCell,
      key: keyCell,
      monsters: mons,
      level: level
    };
  }

  function startLevel(lv, keepHp) {
    maze = nextMaze && nextMaze.level === lv ? nextMaze : buildLevel(lv);
    nextMaze = buildLevel(lv + 1);   // always ready in advance

    if (!keepHp) { S.hp = S.maxHp; }
    S.level = lv;
    S.hasKey = false;
    S.time = 0;
    invuln = 1.0;

    player = {
      cx: maze.start.x, cy: maze.start.y,
      x: maze.start.x * CELL + CELL / 2,
      y: maze.start.y * CELL + CELL / 2,
      dir: 'down', moving: false, t: 0,
      from: null, to: null, frame: 0, animTime: 0
    };
    monsters = maze.monsters.map(function (m) { return Object.assign({}, m); });

    updateHearts();
    updateKeySlot();
    elLevel.textContent = String(S.level);
    elTime.textContent = '0:00';
    snapCamera();
  }

  // ---------- camera ----------
  function viewSize() {
    return { w: view.w / view.dpr, h: view.h / view.dpr };
  }

  function targetCam() {
    var vs = viewSize();
    var tx = player.x - vs.w / 2;
    var ty = player.y - vs.h / 2;
    var worldW = maze.cols * CELL;
    var worldH = maze.rows * CELL;
    if (worldW <= vs.w) tx = (worldW - vs.w) / 2;
    else tx = clamp(tx, 0, worldW - vs.w);
    if (worldH <= vs.h) ty = (worldH - vs.h) / 2;
    else ty = clamp(ty, 0, worldH - vs.h);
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

  // ---------- input ----------
  var keys = {};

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
      // bump: tiny nudge
      player.bump = 6;
      sfx('bump');
      return;
    }
    player.moving = true;
    player.t = 0;
    player.from = { x: player.x, y: player.y };
    player.to = { x: nx * CELL + CELL / 2, y: ny * CELL + CELL / 2 };
    player.cx = nx; player.cy = ny;
  }

  function onKeyDown(e) {
    var k = e.key;
    var map = {
      w: 'up', W: 'up', 'ArrowUp': 'up',
      s: 'down', S: 'down', 'ArrowDown': 'down',
      a: 'left', A: 'left', 'ArrowLeft': 'left',
      d: 'right', D: 'right', 'ArrowRight': 'right'
    };
    if (map[k]) {
      e.preventDefault();
      keys[map[k]] = true;
      if (S.mode === 'playing') queueMove(map[k]);
      return;
    }
    if (k === 'Escape') {
      e.preventDefault();
      if (S.mode === 'playing') pauseGame();
      else if (S.mode === 'paused') resumeGame();
      return;
    }
    if (k === 'm' || k === 'M') { toggleSound(); return; }
    if (k === 'r' || k === 'R') {
      if (S.mode === 'playing' || S.mode === 'paused') { restartLevel(); }
      return;
    }
    if (k === ' ') {
      e.preventDefault();
      if (S.mode === 'menu') startGame();
      else if (S.mode === 'clear') nextLevel();
      else if (S.mode === 'over') startGame();
    }
  }

  function onKeyUp(e) {
    var map = {
      w: 'up', W: 'up', 'ArrowUp': 'up',
      s: 'down', S: 'down', 'ArrowDown': 'down',
      a: 'left', A: 'left', 'ArrowLeft': 'left',
      d: 'right', D: 'right', 'ArrowRight': 'right'
    };
    if (map[e.key]) keys[map[e.key]] = false;
  }

  // touch
  elTouch.addEventListener('pointerdown', function (e) {
    var b = e.target.closest('[data-dir]');
    if (!b) return;
    e.preventDefault();
    queueMove(b.getAttribute('data-dir'));
  });

  var heldDir = null;
  function pollHeld() {
    if (!player || S.mode !== 'playing' || player.moving) return;
    var order = ['up', 'down', 'left', 'right'];
    for (var i = 0; i < order.length; i++) {
      if (keys[order[i]]) { queueMove(order[i]); return; }
    }
  }

  // ---------- movement update ----------
  function updatePlayer(dt) {
    if (player.bump > 0) player.bump = Math.max(0, player.bump - dt * 0.05);

    if (player.moving) {
      player.t += dt;
      var p = clamp(player.t / MOVE_MS, 0, 1);
      var e = ease(p);
      player.x = lerp(player.from.x, player.to.x, e);
      player.y = lerp(player.from.y, player.to.y, e);
      player.animTime += dt;
      if (p >= 1) {
        player.moving = false;
        player.x = player.to.x; player.y = player.to.y;
        onArrive();
        if (player.queued) { var q = player.queued; player.queued = null; attemptStep(q); }
      }
    } else {
      player.animTime = 0;
    }

    // continuous walking while a key is held
    if (!player.moving) pollHeld();
  }

  function onArrive() {
    // key pickup
    if (!S.hasKey && maze.key.x === player.cx && maze.key.y === player.cy) {
      S.hasKey = true;
      updateKeySlot(true);
      sfx('key');
      flashPrompt('Açar tapıldı — çıxışa doğru!', 2200);
    }
    // exit
    if (maze.exit.x === player.cx && maze.exit.y === player.cy) {
      if (S.hasKey) { levelClear(); }
      else { flashPrompt('Qapı bağlıdır — əvvəlcə açarı tap.', 1700); sfx('locked'); }
    }
  }

  function updateMonsters(dt) {
    for (var i = 0; i < monsters.length; i++) {
      var m = monsters[i];
      m.frame += dt * 0.004;
      if (m.moving) {
        m.t += dt;
        var p = clamp(m.t / MON_MOVE_MS, 0, 1);
        var e = ease(p);
        m.x = lerp(m.from.x, m.to.x, e);
        m.y = lerp(m.from.y, m.to.y, e);
        if (p >= 1) { m.moving = false; m.x = m.to.x; m.y = m.to.y; }
      } else {
        m.wait -= dt;
        if (m.wait <= 0) {
          chooseMonsterStep(m);
          m.wait = 260 + Math.random() * 520;
        }
      }
    }
  }

  function chooseMonsterStep(m) {
    var dirs = ['up', 'down', 'left', 'right'];
    var opts = [];
    for (var i = 0; i < 4; i++) {
      var d = dirs[i];
      var v = DIRV[d];
      if (walkable(maze, m.cx + v.x, m.cy + v.y)) opts.push(d);
    }
    if (!opts.length) return;
    var back = { up: 'down', down: 'up', left: 'right', right: 'left' }[m.dir];
    var forward = opts.indexOf(m.dir) !== -1 ? m.dir : null;
    var pick;
    var towardsPlayer = Math.abs(m.cx - player.cx) + Math.abs(m.cy - player.cy) < 6;
    if (towardsPlayer && Math.random() < 0.6) {
      // chase greedily when close
      var bestD = 1e9;
      pick = opts[0];
      for (var s = 0; s < opts.length; s++) {
        var vv = DIRV[opts[s]];
        var dist = Math.abs(m.cx + vv.x - player.cx) + Math.abs(m.cy + vv.y - player.cy);
        if (dist < bestD) { bestD = dist; pick = opts[s]; }
      }
    } else if (forward && Math.random() < 0.72) {
      pick = forward;
    } else {
      var filtered = opts.filter(function (d) { return d !== back; });
      pick = filtered.length ? filtered[rnd(filtered.length)] : opts[rnd(opts.length)];
    }
    var v2 = DIRV[pick];
    m.dir = pick;
    m.moving = true;
    m.t = 0;
    m.from = { x: m.x, y: m.y };
    m.to = { x: (m.cx + v2.x) * CELL + CELL / 2, y: (m.cy + v2.y) * CELL + CELL / 2 };
    m.cx += v2.x; m.cy += v2.y;
  }

  function checkMonsterCollision() {
    if (invuln > 0) return;
    for (var i = 0; i < monsters.length; i++) {
      var m = monsters[i];
      var dx = m.x - player.x, dy = m.y - player.y;
      if (dx * dx + dy * dy < (CELL * 0.62) * (CELL * 0.62)) {
        damage();
        return;
      }
    }
  }

  function damage() {
    invuln = 1.45;
    S.hp--;
    shake = 9;
    sfx('hurt');
    updateHearts();
    if (S.hp <= 0) gameOver();
    else flashPrompt('Diqqətli ol!', 1100);
  }

  // ---------- rendering ----------
  function resize() {
    view.dpr = Math.min(window.devicePixelRatio || 1, 2);
    view.w = Math.floor(window.innerWidth * view.dpr);
    view.h = Math.floor(window.innerHeight * view.dpr);
    canvas.width = view.w;
    canvas.height = view.h;
    canvas.style.width = window.innerWidth + 'px';
    canvas.style.height = window.innerHeight + 'px';
    lightCanvas.width = view.w;
    lightCanvas.height = view.h;
  }

  function drawTileAt(sheetRow, sheetCol, dx, dy, size) {
    ctx.drawImage(
      IMG.tiles,
      sheetCol * TILE_SRC, sheetRow * TILE_SRC, TILE_SRC, TILE_SRC,
      dx, dy, size, size
    );
  }

  function drawWorld() {
    var vs = viewSize();
    var sx = -camera.x, sy = -camera.y;
    if (shake > 0) {
      sx += (Math.random() - 0.5) * shake;
      sy += (Math.random() - 0.5) * shake;
    }

    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    ctx.fillStyle = '#04050a';
    ctx.fillRect(0, 0, vs.w, vs.h);

    var i0 = Math.max(0, Math.floor(camera.x / CELL) - 1);
    var j0 = Math.max(0, Math.floor(camera.y / CELL) - 1);
    var i1 = Math.min(maze.cols - 1, Math.ceil((camera.x + vs.w) / CELL) + 1);
    var j1 = Math.min(maze.rows - 1, Math.ceil((camera.y + vs.h) / CELL) + 1);

    // floors + walls
    for (var j = j0; j <= j1; j++) {
      for (var i = i0; i <= i1; i++) {
        var isWall = maze.grid[maze.idx(i, j)] === 1;
        var dx = i * CELL + sx, dy = j * CELL + sy;
        var h = hash2(i * 7 + 3, j * 13 + 5);
        if (isWall) {
          var wv = WALLS[Math.floor(h * WALLS.length) % WALLS.length];
          drawTileAt(wv[0], wv[1], dx, dy, CELL + 0.6);
        } else {
          var fv = FLOORS[Math.floor(h * FLOORS.length) % FLOORS.length];
          drawTileAt(fv[0], fv[1], dx, dy, CELL + 0.6);
        }
      }
    }

    // exit door
    var ex = maze.exit.x * CELL + sx, ey = maze.exit.y * CELL + sy;
    if (IMG.items && ITEM_META.gate_glow) {
      var gm = ITEM_META.gate_glow;
      var gs = CELL * 1.02;
      ctx.save();
      var pulse = 0.55 + 0.45 * Math.sin(performance.now() * 0.003);
      ctx.globalAlpha = S.hasKey ? 0.55 + 0.45 * pulse : 0.28;
      ctx.drawImage(IMG.items, gm.col * gm.cell, gm.row * gm.cell, gm.cell, gm.cell,
        ex, ey - 4, gs, gs);
      ctx.restore();
    }
    // exit marker glow ring
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var gr = ctx.createRadialGradient(ex + CELL / 2, ey + CELL / 2, 0, ex + CELL / 2, ey + CELL / 2, CELL * 1.15);
    var inten = S.hasKey ? 0.30 : 0.11;
    gr.addColorStop(0, 'rgba(255,196,110,' + inten + ')');
    gr.addColorStop(1, 'rgba(255,150,60,0)');
    ctx.fillStyle = gr;
    ctx.fillRect(ex - CELL, ey - CELL, CELL * 3, CELL * 3);
    ctx.restore();

    // key
    if (!S.hasKey && IMG.items && ITEM_META.key) {
      var km = ITEM_META.key;
      var bob = Math.sin(performance.now() * 0.0035) * 3.5;
      var ksize = CELL * 0.72;
      var kx = maze.key.x * CELL + sx + (CELL - ksize) / 2;
      var ky = maze.key.y * CELL + sy + (CELL - ksize) / 2 + bob;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var kg = ctx.createRadialGradient(kx + ksize / 2, ky + ksize / 2, 0, kx + ksize / 2, ky + ksize / 2, CELL * 0.95);
      kg.addColorStop(0, 'rgba(255,205,120,0.34)');
      kg.addColorStop(1, 'rgba(255,180,80,0)');
      ctx.fillStyle = kg;
      ctx.fillRect(kx - CELL, ky - CELL, ksize + CELL * 2, ksize + CELL * 2);
      ctx.restore();
      ctx.drawImage(IMG.items, km.col * km.cell, km.row * km.cell, km.cell, km.cell,
        kx, ky, ksize, ksize);
    }

    // monsters (sprites; eyes glow added after lighting)
    var order = monsters.slice().sort(function (a, b) { return a.y - b.y; });
    for (var oi = 0; oi < order.length; oi++) {
      var m = order[oi];
      var msc = CELL * 0.98;
      var mx = m.x - msc / 2 + sx, my = m.y - msc * 0.86 + sy;
      var fr = Math.floor(m.frame) % 3;
      ctx.save();
      if (m.dir === 'left') { ctx.translate(mx + msc, my); ctx.scale(-1, 1); mx = 0; my = 0; }
      ctx.drawImage(IMG.monsters, fr * TILE_SRC, m.type * TILE_SRC, TILE_SRC, TILE_SRC,
        mx, my, msc, msc);
      ctx.restore();
    }

    // player
    var psc = CELL * 1.06;
    var px = player.x - psc / 2 + sx;
    var py = player.y - psc * 0.9 + sy;
    if (player.bump > 0) {
      var bv = DIRV[player.dir];
      px -= bv.x * player.bump; py -= bv.y * player.bump;
    }
    var frame;
    if (player.moving) {
      frame = Math.floor(player.animTime / 95) % 6;
    } else {
      frame = 0;
    }
    ctx.save();
    if (invuln > 0 && Math.floor(invuln * 12) % 2 === 0) ctx.globalAlpha = 0.42;
    if (player.dir === 'left') {
      ctx.translate(px + psc, py); ctx.scale(-1, 1);
      ctx.drawImage(IMG.player, frame * TILE_SRC, DIR_IDX[player.dir] * TILE_SRC,
        TILE_SRC, TILE_SRC, 0, 0, psc, psc);
    } else {
      ctx.drawImage(IMG.player, frame * TILE_SRC, DIR_IDX[player.dir] * TILE_SRC,
        TILE_SRC, TILE_SRC, px, py, psc, psc);
    }
    ctx.restore();

    return { sx: sx, sy: sy };
  }

  function drawLighting(off) {
    var vs = viewSize();
    var t = performance.now() * 0.001;
    flicker = 1 + Math.sin(t * 9.3) * 0.035 + Math.sin(t * 17.7) * 0.022 + Math.sin(t * 3.1) * 0.03;

    lctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    lctx.globalCompositeOperation = 'source-over';
    lctx.fillStyle = '#02030a';
    lctx.fillRect(0, 0, vs.w, vs.h);

    var px = player.x + off.sx;
    var py = player.y - CELL * 0.35 + off.sy;

    // torch cone
    var baseAng = { up: -Math.PI / 2, down: Math.PI / 2, left: Math.PI, right: 0 }[player.dir];
    var half = (CONE_DEG * Math.PI) / 180;
    var R = LIGHT_R * CELL * flicker;

    lctx.globalCompositeOperation = 'lighter';
    var coneGrad = lctx.createRadialGradient(px, py, CELL * 0.2, px, py, R * 1.22);
    coneGrad.addColorStop(0, 'rgba(255,206,132,0.95)');
    coneGrad.addColorStop(0.32, 'rgba(255,168,86,0.62)');
    coneGrad.addColorStop(0.68, 'rgba(214,118,48,0.26)');
    coneGrad.addColorStop(1, 'rgba(120,60,20,0)');

    lctx.beginPath();
    lctx.moveTo(px, py);
    lctx.arc(px, py, R * 1.22, baseAng - half, baseAng + half);
    lctx.closePath();
    lctx.fillStyle = coneGrad;
    lctx.fill();

    // ambient bubble around player
    var ambGrad = lctx.createRadialGradient(px, py, 0, px, py, CELL * 2.35 * flicker);
    ambGrad.addColorStop(0, 'rgba(255,196,124,0.62)');
    ambGrad.addColorStop(0.45, 'rgba(214,140,72,0.26)');
    ambGrad.addColorStop(1, 'rgba(90,50,20,0)');
    lctx.fillStyle = ambGrad;
    lctx.beginPath();
    lctx.arc(px, py, CELL * 2.35 * flicker, 0, Math.PI * 2);
    lctx.fill();

    // static decorative lights: exit + key
    var lights = [];
    lights.push({ x: maze.exit.x * CELL + CELL / 2 + off.sx, y: maze.exit.y * CELL + CELL / 2 + off.sy, r: CELL * (S.hasKey ? 2.3 : 1.5), i: S.hasKey ? 0.8 : 0.42 });
    if (!S.hasKey) lights.push({ x: maze.key.x * CELL + CELL / 2 + off.sx, y: maze.key.y * CELL + CELL / 2 + off.sy, r: CELL * 1.7, i: 0.5 });
    for (var k = 0; k < lights.length; k++) {
      var L = lights[k];
      var g = lctx.createRadialGradient(L.x, L.y, 0, L.x, L.y, L.r);
      g.addColorStop(0, 'rgba(255,190,110,' + L.i + ')');
      g.addColorStop(1, 'rgba(255,150,60,0)');
      lctx.fillStyle = g;
      lctx.beginPath();
      lctx.arc(L.x, L.y, L.r, 0, Math.PI * 2);
      lctx.fill();
    }

    // apply as multiply mask
    ctx.save();
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    ctx.globalCompositeOperation = 'multiply';
    ctx.drawImage(lightCanvas, 0, 0, vs.w, vs.h);
    ctx.restore();
  }

  function drawGlows(off) {
    var vs = viewSize();
    ctx.save();
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    ctx.globalCompositeOperation = 'lighter';

    // monster eyes always visible in the dark
    for (var i = 0; i < monsters.length; i++) {
      var m = monsters[i];
      var mx = m.x + off.sx;
      var my = m.y - CELL * 0.30 + off.sy;
      var a = 0.55 + 0.45 * Math.sin(performance.now() * 0.006 + i);
      var rr = CELL * 0.42;
      var g = ctx.createRadialGradient(mx, my, 0, mx, my, rr);
      g.addColorStop(0, 'rgba(255,60,40,' + (0.42 * a) + ')');
      g.addColorStop(1, 'rgba(255,40,20,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(mx, my, rr, 0, Math.PI * 2);
      ctx.fill();
    }

    // player torch flame
    var px = player.x + off.sx;
    var py = player.y - CELL * 0.18 + off.sy;
    var fr = CELL * 0.55 * flicker;
    var pg = ctx.createRadialGradient(px, py, 0, px, py, fr);
    pg.addColorStop(0, 'rgba(255,225,170,0.55)');
    pg.addColorStop(0.45, 'rgba(255,160,70,0.22)');
    pg.addColorStop(1, 'rgba(255,120,40,0)');
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.arc(px, py, fr, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawVignette() {
    var vs = viewSize();
    ctx.save();
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    var g = ctx.createRadialGradient(vs.w / 2, vs.h / 2, Math.min(vs.w, vs.h) * 0.28,
      vs.w / 2, vs.h / 2, Math.max(vs.w, vs.h) * 0.78);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.72, 'rgba(0,0,0,0.42)');
    g.addColorStop(1, 'rgba(0,0,0,0.88)');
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

  // ---------- loop ----------
  function frame(ts) {
    var dt = lastTs ? Math.min(ts - lastTs, 60) : 16;
    lastTs = ts;

    if (S.mode === 'playing') {
      S.time += dt;
      S.totalTime += dt;
      if (invuln > 0) invuln -= dt / 1000;
      if (shake > 0) shake = Math.max(0, shake - dt * 0.06);

      updatePlayer(dt);
      updateMonsters(dt);
      checkMonsterCollision();
      updateCamera(dt);

      elTime.textContent = fmtTime(S.time);
      updateCompass();
    }

    if (S.mode !== 'menu' && S.mode !== 'loading') render();

    requestAnimationFrame(frame);
  }

  // ---------- HUD ----------
  function updateHearts() {
    elHearts.innerHTML = '';
    for (var i = 0; i < S.maxHp; i++) {
      var d = document.createElement('div');
      d.className = 'heart' + (i < S.hp ? '' : ' empty');
      elHearts.appendChild(d);
    }
  }

  function updateKeySlot(animate) {
    elKeySlot.classList.toggle('has', S.hasKey);
    kctx.clearRect(0, 0, 34, 34);
    if (!IMG.items || !ITEM_META.key) return;
    var m = ITEM_META.key;
    kctx.globalAlpha = S.hasKey ? 1 : 0.4;
    kctx.drawImage(IMG.items, m.col * m.cell, m.row * m.cell, m.cell, m.cell, 1, 1, 32, 32);
    kctx.globalAlpha = 1;
  }

  function flashPrompt(text, ms) {
    promptText = text;
    elPrompt.textContent = text;
    elPrompt.classList.add('show');
    clearTimeout(flashPrompt._t);
    flashPrompt._t = setTimeout(function () {
      elPrompt.classList.remove('show');
    }, ms);
  }

  function updateCompass() {
    if (!S.hasKey || !maze) { elCompass.classList.add('hidden'); return; }
    elCompass.classList.remove('hidden');
    var dx = (maze.exit.x + 0.5) * CELL - player.x;
    var dy = (maze.exit.y + 0.5) * CELL - player.y;
    var ang = Math.atan2(dy, dx) * 180 / Math.PI;
    elCompassArrow.style.transform = 'rotate(' + (ang - 90) + 'deg)';
  }

  // ---------- audio (procedural) ----------
  var AC = null;
  function audioCtx() {
    if (!AC) {
      try { AC = new (window.AudioContext || window.webkitAudioContext)(); }
      catch (e) { AC = null; }
    }
    return AC;
  }

  function sfx(kind) {
    if (!S.soundOn) return;
    var ac = audioCtx();
    if (!ac) return;
    if (ac.state === 'suspended') { ac.resume(); }
    var now = ac.currentTime;
    var cfg = {
      key: { f0: 620, f1: 1180, dur: 0.30, type: 'sine', gain: 0.16 },
      hurt: { f0: 220, f1: 70, dur: 0.32, type: 'sawtooth', gain: 0.14 },
      clear: { f0: 420, f1: 900, dur: 0.55, type: 'triangle', gain: 0.15 },
      locked: { f0: 150, f1: 120, dur: 0.18, type: 'square', gain: 0.09 },
      bump: { f0: 90, f1: 60, dur: 0.09, type: 'sine', gain: 0.06 },
      step: { f0: 130, f1: 100, dur: 0.05, type: 'sine', gain: 0.02 }
    }[kind];
    if (!cfg) return;
    var osc = ac.createOscillator();
    var g = ac.createGain();
    osc.type = cfg.type;
    osc.frequency.setValueAtTime(cfg.f0, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, cfg.f1), now + cfg.dur);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(cfg.gain, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + cfg.dur);
    osc.connect(g); g.connect(ac.destination);
    osc.start(now);
    osc.stop(now + cfg.dur + 0.02);
  }

  function toggleSound() {
    S.soundOn = !S.soundOn;
    document.getElementById('btn-sound').classList.toggle('off', !S.soundOn);
    if (S.soundOn) sfx('step');
  }

  // ---------- flow ----------
  function showScreen(name) {
    Object.keys(screens).forEach(function (k) {
      screens[k].classList.toggle('hidden', k !== name);
    });
  }

  function startGame() {
    audioCtx();
    S.hp = S.maxHp;
    S.totalTime = 0;
    nextMaze = buildLevel(2);
    startLevel(1, false);
    S.mode = 'playing';
    elHud.classList.add('visible');
    elTouch.classList.remove('hidden');
    showScreen(null);
    snapCamera();
    sfx('clear');
  }

  function pauseGame() {
    if (S.mode !== 'playing') return;
    S.mode = 'paused';
    document.getElementById('pause-level').textContent = String(S.level);
    document.getElementById('pause-time').textContent = fmtTime(S.time);
    document.getElementById('pause-hp').textContent = String(S.hp);
    showScreen('pause');
    elHud.classList.remove('visible');
  }

  function resumeGame() {
    if (S.mode !== 'paused') return;
    S.mode = 'playing';
    showScreen(null);
    elHud.classList.add('visible');
  }

  function restartLevel() {
    startLevel(S.level, true);
    S.hp = S.maxHp;
    updateHearts();
    S.mode = 'playing';
    showScreen(null);
    elHud.classList.add('visible');
  }

  function levelClear() {
    S.mode = 'clear';
    sfx('clear');
    document.getElementById('clear-level').textContent = String(S.level);
    document.getElementById('clear-time').textContent = fmtTime(S.time);
    document.getElementById('clear-hp').textContent = String(S.hp);
    showScreen('clear');
    elHud.classList.remove('visible');

    // auto-advance shortly so play stays fluid (button also available)
    clearTimeout(levelClear._t);
    levelClear._t = setTimeout(function () {
      if (S.mode === 'clear') nextLevel();
    }, 2400);
  }

  function nextLevel() {
    clearTimeout(levelClear._t);
    startLevel(S.level + 1, true);
    S.mode = 'playing';
    showScreen(null);
    elHud.classList.add('visible');
    sfx('step');
  }

  function gameOver() {
    S.mode = 'over';
    document.getElementById('over-level').textContent = String(S.level);
    document.getElementById('over-time').textContent = fmtTime(S.totalTime);
    showScreen('over');
    elHud.classList.remove('visible');
  }

  function toMenu() {
    S.mode = 'menu';
    showScreen('start');
    elHud.classList.remove('visible');
    elTouch.classList.add('hidden');
  }

  // ---------- wiring ----------
  document.getElementById('btn-start').addEventListener('click', startGame);
  document.getElementById('btn-pause').addEventListener('click', function () {
    if (S.mode === 'playing') pauseGame(); else if (S.mode === 'paused') resumeGame();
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

  // prevent page scroll on arrows/space
  window.addEventListener('wheel', function (e) {
    if (S.mode === 'playing') e.preventDefault();
  }, { passive: false });

  // ---------- boot ----------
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
      loadImage('assets/player.png'),
      loadImage('assets/monsters.png'),
      loadImage('assets/items.png'),
      fetch('assets/items.json').then(function (r) { return r.json(); }).catch(function () { return {}; })
    ]).then(function (res) {
      IMG.tiles = res[0]; IMG.player = res[1]; IMG.monsters = res[2]; IMG.items = res[3];
      ITEM_META = res[4] || {};
      updateHearts();
      updateKeySlot();
      elLoading.classList.add('done');
      S.mode = 'menu';
      showScreen('start');
      requestAnimationFrame(frame);
    });
  }

  boot();
})();
