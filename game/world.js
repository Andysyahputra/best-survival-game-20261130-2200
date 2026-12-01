'use strict';
/* BRINEWICK world: seeded terrain, gather nodes, collision, terrain rendering. */
(function () {
  var B = window.Brinewick = window.Brinewick || {};
  var CELL = 40, GW = 60, GH = 40, WORLD_W = 2400, WORLD_H = 1600;
  B.CELL = CELL; B.WORLD_W = WORLD_W; B.WORLD_H = WORLD_H;

  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  B.makeRng = mulberry32;

  function cellAt(world, x, y) {
    var cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
    if (cx < 0 || cy < 0 || cx >= GW || cy >= GH) return 0;
    return world.cells[cy * GW + cx];
  }
  B.cellAt = cellAt;
  function isWalkable(world, x, y) { return cellAt(world, x, y) !== 0; }
  B.isWalkable = isWalkable;

  function generateWorld(seed) {
    var rng = mulberry32(seed);
    var cells = new Uint8Array(GW * GH);
    var i, x, y;
    for (i = 0; i < cells.length; i++) cells[i] = 1; /* land */
    for (x = 0; x < GW; x++) { cells[x] = 0; cells[(GH - 1) * GW + x] = 0; }
    for (y = 0; y < GH; y++) { cells[y * GW] = 0; cells[y * GW + GW - 1] = 0; }
    /* Carve deep channels as wandering walks. */
    var w;
    for (w = 0; w < 7; w++) {
      var cx = 2 + Math.floor(rng() * (GW - 4));
      var cy = 2 + Math.floor(rng() * (GH - 4));
      var steps = 40 + Math.floor(rng() * 60);
      var dx = rng() < 0.5 ? 1 : -1, dy = rng() < 0.5 ? 1 : -1;
      for (var s = 0; s < steps; s++) {
        if (cx > 1 && cx < GW - 2 && cy > 1 && cy < GH - 2) {
          cells[cy * GW + cx] = 0;
          if (rng() < 0.5) cells[cy * GW + Math.min(GW - 2, cx + 1)] = 0;
        }
        if (rng() < 0.35) dx = -dx;
        if (rng() < 0.35) dy = -dy;
        cx += dx; cy += dy;
        if (cx < 2) cx = 2; if (cx > GW - 3) cx = GW - 3;
        if (cy < 2) cy = 2; if (cy > GH - 3) cy = GH - 3;
      }
    }
    /* Guarantee a walkable 400-pixel radius around the starting clearing. */
    for (y = 0; y < GH; y++) for (x = 0; x < GW; x++) {
      var px = x * CELL + CELL / 2, py = y * CELL + CELL / 2;
      if (Math.hypot(px - 1200, py - 800) < 400) cells[y * GW + x] = 1;
    }
    /* Terrain decoration: rush beds near water, shell ridges, berry hummocks. */
    var shade = new Float32Array(GW * GH);
    for (i = 0; i < cells.length; i++) shade[i] = rng();
    for (y = 0; y < GH; y++) for (x = 0; x < GW; x++) {
      var idx = y * GW + x;
      if (cells[idx] !== 1) continue;
      var nearWater = false;
      for (var oy = -1; oy <= 1 && !nearWater; oy++) for (var ox = -1; ox <= 1; ox++) {
        var nx = x + ox, ny = y + oy;
        if (nx >= 0 && ny >= 0 && nx < GW && ny < GH && cells[ny * GW + nx] === 0) nearWater = true;
      }
      var r = rng();
      if (nearWater && r < 0.45) cells[idx] = 2; /* rush bed */
      else if (r < 0.12) cells[idx] = 3; /* shell ridge */
      else if (r < 0.22) cells[idx] = 4; /* berry hummock */
    }
    /* Guaranteed node spots stay dry land. */
    var spots = [[1110, 790], [1260, 900], [1300, 730], [1070, 920]];
    for (var s2 = 0; s2 < spots.length; s2++) {
      cells[Math.floor(spots[s2][1] / CELL) * GW + Math.floor(spots[s2][0] / CELL)] = 1;
    }
    var world = { cells: cells, shade: shade, nodes: [], seed: seed };
    function scatter(kind, count, terrainOk) {
      var placed = 0, guard = 0;
      while (placed < count && guard++ < 4000) {
        var nx = 80 + rng() * (WORLD_W - 160), ny = 80 + rng() * (WORLD_H - 160);
        if (!terrainOk(cellAt(world, nx, ny))) continue;
        var ok = true;
        for (var k = 0; k < world.nodes.length; k++) {
          if (Math.hypot(world.nodes[k].x - nx, world.nodes[k].y - ny) < 70) { ok = false; break; }
        }
        if (!ok) continue;
        world.nodes.push({ kind: kind, x: nx, y: ny, alive: true, respawnAt: 0 });
        placed++;
      }
    }
    /* Guaranteed nearest nodes first, then the rest to reach the spec totals. */
    world.nodes.push({ kind: 'reed', x: 1110, y: 790, alive: true, respawnAt: 0 });
    world.nodes.push({ kind: 'reed', x: 1260, y: 900, alive: true, respawnAt: 0 });
    world.nodes.push({ kind: 'shale', x: 1300, y: 730, alive: true, respawnAt: 0 });
    world.nodes.push({ kind: 'berry', x: 1070, y: 920, alive: true, respawnAt: 0 });
    scatter('reed', 34, function (c) { return c === 2 || c === 1; });
    scatter('shale', 19, function (c) { return c === 3 || c === 1; });
    scatter('berry', 17, function (c) { return c === 4 || c === 1; });
    return world;
  }
  B.generateWorld = generateWorld;

  /* Respawn depleted nodes: reeds 90 s, berries 120 s, shale never. */
  function updateNodes(world, elapsed) {
    for (var i = 0; i < world.nodes.length; i++) {
      var n = world.nodes[i];
      if (!n.alive && n.respawnAt > 0 && elapsed >= n.respawnAt) { n.alive = true; n.respawnAt = 0; }
    }
  }
  B.updateNodes = updateNodes;

  function nodeYield(kind) {
    if (kind === 'reed') return { res: 'reed', amount: 3, time: 0.6, respawn: 90 };
    if (kind === 'shale') return { res: 'shale', amount: 2, time: 0.9, respawn: 0 };
    return { res: 'berry', amount: 2, time: 0.5, respawn: 120 };
  }
  B.nodeYield = nodeYield;

  /* Nearest living node of any kind within range of (x, y). */
  function nearestNode(world, x, y, range) {
    var best = null, bestD = range;
    for (var i = 0; i < world.nodes.length; i++) {
      var n = world.nodes[i];
      if (!n.alive) continue;
      var d = Math.hypot(n.x - x, n.y - y);
      if (d < bestD) { bestD = d; best = n; }
    }
    return best;
  }
  B.nearestNode = nearestNode;

  var LAND = ['#0d3b34', '#16352b', '#1d3a24', '#243324', '#2b2f22'];
  var LAND_ALT = ['#123f38', '#1a3a2e', '#213d27', '#283628', '#2f3325'];

  function drawWorld(ctx, state) {
    var world = state.world, cam = state.camera, frame = state.frame;
    var x0 = Math.max(0, Math.floor(cam.x / CELL)), x1 = Math.min(GW - 1, Math.ceil((cam.x + 1280) / CELL));
    var y0 = Math.max(0, Math.floor(cam.y / CELL)), y1 = Math.min(GH - 1, Math.ceil((cam.y + 800) / CELL));
    var x, y;
    for (y = y0; y <= y1; y++) for (x = x0; x <= x1; x++) {
      var idx = y * GW + x, c = world.cells[idx];
      var px = x * CELL - cam.x, py = y * CELL - cam.y;
      var sh = world.shade[idx];
      if (c === 0) {
        /* Deep channel: dark turquoise water with slow wave dashes. */
        ctx.fillStyle = '#0a2e3d';
        ctx.fillRect(px, py, CELL, CELL);
        ctx.fillStyle = 'rgba(64,180,200,0.18)';
        var wob = Math.sin(frame * 0.02 + x * 1.3 + y * 0.7) * 4;
        ctx.fillRect(px + 6 + wob, py + 12 + ((x * 7 + y * 3) % 18), 16, 2);
        ctx.fillRect(px + 18 - wob, py + 26 + ((x * 5 + y * 11) % 12), 12, 2);
      } else {
        ctx.fillStyle = sh > 0.5 ? LAND[c] : LAND_ALT[c];
        ctx.fillRect(px, py, CELL, CELL);
        if (c === 2) {
          /* Rush bed: green-black reed tufts. */
          ctx.strokeStyle = '#2f5d33';
          ctx.lineWidth = 2;
          for (var t = 0; t < 4; t++) {
            var rx = px + 6 + ((idx * 13 + t * 9) % 28), ry = py + 34;
            ctx.beginPath(); ctx.moveTo(rx, ry);
            ctx.lineTo(rx + ((t % 2) ? 3 : -3), ry - 16 - (t % 3) * 3);
            ctx.stroke();
          }
        } else if (c === 3) {
          /* Shell ridge: pale ground with shell flecks. */
          ctx.fillStyle = 'rgba(230,220,190,0.35)';
          ctx.fillRect(px + 8 + (idx % 5) * 4, py + 10 + (idx % 3) * 8, 5, 3);
          ctx.fillRect(px + 20 - (idx % 4) * 3, py + 26, 4, 3);
        } else if (c === 4) {
          /* Berry hummock: burgundy shrub dots. */
          ctx.fillStyle = '#5d1f2e';
          ctx.beginPath(); ctx.arc(px + 12 + (idx % 3) * 8, py + 16, 5, 0, 6.29); ctx.fill();
          ctx.beginPath(); ctx.arc(px + 24 - (idx % 2) * 6, py + 26, 4, 0, 6.29); ctx.fill();
        }
      }
    }
    /* Gather nodes, drawn over terrain. */
    for (var i = 0; i < world.nodes.length; i++) {
      var n = world.nodes[i];
      var sx = n.x - cam.x, sy = n.y - cam.y;
      if (sx < -40 || sy < -40 || sx > 1320 || sy > 840) continue;
      if (n.kind === 'reed') drawReedNode(ctx, sx, sy, n.alive, frame);
      else if (n.kind === 'shale') drawShaleNode(ctx, sx, sy, n.alive);
      else drawBerryNode(ctx, sx, sy, n.alive, frame);
    }
  }
  B.drawWorld = drawWorld;

  function drawReedNode(ctx, x, y, alive, frame) {
    ctx.lineWidth = 2.5;
    if (alive) {
      ctx.strokeStyle = '#7fae4e';
      for (var i = 0; i < 5; i++) {
        var sway = Math.sin(frame * 0.03 + i * 1.7) * 2;
        ctx.beginPath(); ctx.moveTo(x - 10 + i * 5, y + 8);
        ctx.quadraticCurveTo(x - 12 + i * 5 + sway, y - 8, x - 14 + i * 5 + sway * 2, y - 20 - (i % 2) * 4);
        ctx.stroke();
      }
      ctx.fillStyle = '#c9b458';
      ctx.beginPath(); ctx.arc(x + 2, y - 20, 2.5, 0, 6.29); ctx.fill();
    } else {
      /* Cut stumps. */
      ctx.strokeStyle = '#4a6b35';
      for (var j = 0; j < 4; j++) {
        ctx.beginPath(); ctx.moveTo(x - 9 + j * 6, y + 8); ctx.lineTo(x - 9 + j * 6, y + 1); ctx.stroke();
      }
    }
  }
  function drawShaleNode(ctx, x, y, alive) {
    if (alive) {
      ctx.fillStyle = '#d8cdb2';
      ctx.beginPath(); ctx.ellipse(x, y + 4, 13, 8, 0, 0, 6.29); ctx.fill();
      ctx.fillStyle = '#b8a988';
      ctx.beginPath(); ctx.ellipse(x - 4, y - 1, 6, 4, -0.4, 0, 6.29); ctx.fill();
      ctx.beginPath(); ctx.ellipse(x + 5, y - 2, 5, 4, 0.4, 0, 6.29); ctx.fill();
      ctx.fillStyle = '#efe6cc';
      ctx.beginPath(); ctx.arc(x - 1, y - 4, 3, 0, 6.29); ctx.fill();
    } else {
      ctx.fillStyle = '#8a7f66';
      ctx.beginPath(); ctx.ellipse(x, y + 5, 9, 4, 0, 0, 6.29); ctx.fill();
    }
  }
  function drawBerryNode(ctx, x, y, alive, frame) {
    ctx.fillStyle = '#3d4a26';
    ctx.beginPath(); ctx.arc(x, y, 12, 0, 6.29); ctx.fill();
    if (alive) {
      ctx.fillStyle = '#8e2440';
      for (var i = 0; i < 5; i++) {
        var a = frame * 0.01 + i * 1.256;
        ctx.beginPath(); ctx.arc(x + Math.cos(a) * 7, y + Math.sin(a) * 6 - 2, 3, 0, 6.29); ctx.fill();
      }
      ctx.fillStyle = '#c25a7a';
      ctx.beginPath(); ctx.arc(x - 3, y - 5, 1.5, 0, 6.29); ctx.fill();
    }
  }
})();
