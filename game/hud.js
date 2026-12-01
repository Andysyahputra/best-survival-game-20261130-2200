'use strict';
/* BRINEWICK HUD: bars, day dial, compass minimap, inventory, craft panel, end screens. */
(function () {
  var B = window.Brinewick = window.Brinewick || {};

  function panel(ctx, x, y, w, h) {
    /* Dark teal panel with an uneven cream outline and copper fasteners. */
    ctx.fillStyle = 'rgba(10,38,40,0.88)';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#e8dcc0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + 3, y);
    ctx.lineTo(x + w - 5, y + 2);
    ctx.lineTo(x + w, y + h - 4);
    ctx.lineTo(x + w - 3, y + h);
    ctx.lineTo(x + 2, y + h - 2);
    ctx.lineTo(x, y + 4);
    ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = '#b87333';
    ctx.beginPath(); ctx.arc(x + 6, y + 6, 2.5, 0, 6.29); ctx.fill();
    ctx.beginPath(); ctx.arc(x + w - 6, y + 6, 2.5, 0, 6.29); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 6, y + h - 6, 2.5, 0, 6.29); ctx.fill();
    ctx.beginPath(); ctx.arc(x + w - 6, y + h - 6, 2.5, 0, 6.29); ctx.fill();
  }

  function bar(ctx, x, y, w, h, frac, color, label) {
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = color;
    ctx.fillRect(x + 1, y + 1, (w - 2) * Math.max(0, Math.min(1, frac)), h - 2);
    ctx.fillStyle = '#f2e8c9';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(label, x + 4, y + h - 4);
  }

  function drawHUD(ctx, state) {
    var p = state.player;
    /* Top-left: health and hunger. */
    panel(ctx, 24, 24, 260, 82);
    bar(ctx, 36, 36, 236, 18, p.hp / 100, '#c0392b', 'HEALTH ' + Math.ceil(p.hp) + '/100');
    bar(ctx, 36, 62, 236, 18, p.hunger / 100, '#d9a521', 'HUNGER ' + Math.ceil(p.hunger) + '/100');
    /* Top-center: day, phase, sun/moon dial. */
    panel(ctx, 500, 20, 280, 66);
    ctx.fillStyle = '#f2e8c9';
    ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('DAY ' + state.day + '  ·  ' + state.phase.toUpperCase(), 516, 44);
    ctx.font = '12px sans-serif';
    ctx.fillStyle = '#b8c9c2';
    ctx.fillText('Score ' + state.score + '   Nights ' + state.nights, 516, 64);
    /* Circular dial marking progress through the 180-second cycle. */
    var dx = 748, dy = 48, dr = 22;
    ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(dx, dy, dr, 0, 6.29); ctx.stroke();
    var frac = state.cycle / B.CYCLE;
    var ang = -Math.PI / 2 + frac * Math.PI * 2;
    var isNight = state.phase === 'night' || state.phase === 'dusk';
    ctx.fillStyle = isNight ? '#dfe8f2' : '#ffd76a';
    ctx.beginPath();
    ctx.arc(dx + Math.cos(ang) * 14, dy + Math.sin(ang) * 14, 6, 0, 6.29);
    ctx.fill();
    ctx.fillStyle = '#b8c9c2';
    ctx.font = '11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(state.phase, dx, dy + dr + 12);
    /* Top-right: compass minimap. */
    drawMinimap(ctx, state);
    /* Bottom-center: eight inventory slots. */
    drawInventory(ctx, state);
    /* Bottom-left: objective and craft hint. */
    ctx.fillStyle = 'rgba(10,38,40,0.88)';
    ctx.fillRect(24, 700, 320, 56);
    ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 1.5;
    ctx.strokeRect(24, 700, 320, 56);
    ctx.fillStyle = '#ffd76a';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('◆ ' + currentObjective(state), 34, 722);
    ctx.fillStyle = '#b8c9c2';
    ctx.font = '12px sans-serif';
    ctx.fillText('C  Craft    ·    E  Gather / Repair    ·    F  Lantern', 34, 742);
    /* Coalhouse status and prompts above it. */
    if (state.coalhouse) drawCoalhouseStatus(ctx, state);
    /* Craft panel. */
    if (state.craftOpen) drawCraftPanel(ctx, state);
    /* Placement hint. */
    if (state.placement) {
      ctx.fillStyle = '#f2e8c9';
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Placing coalhouse — left-click to raise, right-click to cancel', 640, 690);
    }
    /* Gathering progress ring is drawn in the world layer by main.js. */
    if (state.paused) {
      ctx.fillStyle = 'rgba(6,20,22,0.6)';
      ctx.fillRect(0, 0, 1280, 800);
      ctx.fillStyle = '#f2e8c9';
      ctx.font = 'bold 34px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('PAUSED — press P to resume', 640, 400);
    }
  }
  B.drawHUD = drawHUD;

  function currentObjective(state) {
    if (state.shotObjective) return state.shotObjective;
    var o = state.objectives;
    if (!o.reed) return 'Gather reeds from the rush beds (E).';
    if (!o.shale) return 'Gather shale from the shell ridges (E).';
    if (!o.berry) return 'Gather berries — eat with 1 when hungry.';
    if (!o.pike) return 'Craft a shale pike (C) to fight back.';
    if (!o.coalhouse) return 'Craft a coalhouse (C) and raise it near camp.';
    if (!o.lantern) return 'Craft a hooded lantern (C) for the night.';
    if (!o.fuel) return 'Stock fuel: press R beside the coalhouse.';
    if (state.elapsed < 540) return 'Endure one more night. Keep the coalhouse burning.';
    return 'Survive until dawn with the coalhouse lit.';
  }

  function drawMinimap(ctx, state) {
    panel(ctx, 1088, 24, 168, 112);
    var sx = 1096, sy = 32, w = 152, h = 96;
    var kx = w / B.WORLD_W, ky = h / B.WORLD_H;
    var world = state.world;
    /* Coast shapes: land pale, water dark. */
    for (var y = 0; y < 40; y += 2) for (var x = 0; x < 60; x += 2) {
      var c = world.cells[y * 60 + x];
      ctx.fillStyle = c === 0 ? '#0a2e3d' : c === 2 ? '#1d3a24' : c === 3 ? '#8a7f66' : c === 4 ? '#5d1f2e' : '#2b4a3a';
      ctx.fillRect(sx + x * 40 * kx, sy + y * 40 * ky, 2.6, 2.6);
    }
    /* Coalhouse marker. */
    if (state.coalhouse) {
      ctx.fillStyle = '#ffb45a';
      ctx.fillRect(sx + state.coalhouse.x * kx - 3, sy + state.coalhouse.y * ky - 3, 6, 6);
    }
    /* Enemies only within 260 px of Neri. */
    for (var i = 0; i < state.enemies.length; i++) {
      var e = state.enemies[i];
      if (Math.hypot(e.x - state.player.x, e.y - state.player.y) > 260) continue;
      ctx.fillStyle = e.kind === 'dredger' ? '#e05252' : '#ff9a4d';
      ctx.beginPath(); ctx.arc(sx + e.x * kx, sy + e.y * ky, 2.5, 0, 6.29); ctx.fill();
    }
    /* Neri. */
    ctx.fillStyle = '#ffd76a';
    ctx.beginPath(); ctx.arc(sx + state.player.x * kx, sy + state.player.y * ky, 3.5, 0, 6.29); ctx.fill();
    ctx.strokeStyle = '#241a12'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(sx + state.player.x * kx, sy + state.player.y * ky, 3.5, 0, 6.29); ctx.stroke();
  }
  B.drawMinimap = drawMinimap;

  var SLOTS = [
    { key: 'reed', label: 'Reed', color: '#7fae4e' },
    { key: 'shale', label: 'Shale', color: '#d8cdb2' },
    { key: 'berry', label: 'Berry', color: '#8e2440' },
    { key: 'dressing', label: 'Dress', color: '#7fe0a0' },
    { key: 'pike', label: 'Pike', color: '#c8b98a' },
    { key: 'lantern', label: 'Lantern', color: '#ffd76a' },
    { key: 'coalhouseKit', label: 'Kit', color: '#b87333' },
    { key: 'coalTin', label: 'Tin', color: '#b87333' }
  ];
  B.INVENTORY_SLOTS = SLOTS;

  function drawInventory(ctx, state) {
    var p = state.player;
    var x0 = 364, y0 = 708, size = 62, gap = 2;
    for (var i = 0; i < SLOTS.length; i++) {
      var s = SLOTS[i];
      var x = x0 + i * (size + gap);
      var owned = s.key === 'pike' ? p.pike : s.key === 'lantern' ? p.lantern :
        s.key === 'coalhouseKit' ? p.coalhouseKit > 0 : s.key === 'coalTin' ? true :
        (p.inv[s.key] || 0) > 0;
      var qty = s.key === 'pike' ? (p.pike ? 1 : 0) : s.key === 'lantern' ? (p.lantern ? 1 : 0) :
        s.key === 'coalhouseKit' ? p.coalhouseKit : s.key === 'coalTin' ? 1 : (p.inv[s.key] || 0);
      ctx.fillStyle = owned ? 'rgba(16,52,50,0.92)' : 'rgba(10,38,40,0.6)';
      ctx.fillRect(x, y0, size, size);
      ctx.strokeStyle = owned ? '#e8dcc0' : 'rgba(232,220,192,0.4)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x, y0, size, size);
      if (owned) {
        /* Pictogram. */
        ctx.fillStyle = s.color;
        if (s.key === 'reed') {
          for (var r = 0; r < 3; r++) ctx.fillRect(x + 24 + r * 7, y0 + 18, 3, 22);
        } else if (s.key === 'shale') {
          ctx.beginPath(); ctx.ellipse(x + 31, y0 + 32, 12, 8, 0, 0, 6.29); ctx.fill();
        } else if (s.key === 'berry') {
          ctx.beginPath(); ctx.arc(x + 26, y0 + 30, 6, 0, 6.29); ctx.fill();
          ctx.beginPath(); ctx.arc(x + 38, y0 + 34, 5, 0, 6.29); ctx.fill();
        } else if (s.key === 'dressing') {
          ctx.fillRect(x + 20, y0 + 26, 22, 12);
        } else if (s.key === 'pike') {
          ctx.save(); ctx.translate(x + 31, y0 + 31); ctx.rotate(-0.6);
          ctx.fillRect(-2, -18, 4, 30); ctx.fillRect(-4, -24, 8, 8); ctx.restore();
        } else if (s.key === 'lantern') {
          ctx.fillRect(x + 25, y0 + 20, 12, 18);
          ctx.fillStyle = p.lanternOn ? '#ffd76a' : '#6b5a33';
          ctx.fillRect(x + 28, y0 + 24, 6, 10);
        } else if (s.key === 'coalhouseKit') {
          ctx.fillRect(x + 20, y0 + 30, 22, 10);
          ctx.beginPath(); ctx.moveTo(x + 18, y0 + 30); ctx.lineTo(x + 31, y0 + 20); ctx.lineTo(x + 44, y0 + 30); ctx.fill();
        } else {
          ctx.fillRect(x + 24, y0 + 24, 14, 12);
        }
        ctx.fillStyle = '#f2e8c9';
        ctx.font = 'bold 13px sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText(String(qty), x + size - 5, y0 + size - 6);
        if (s.key === 'lantern' && p.lantern) {
          ctx.fillStyle = p.lanternOn ? '#ffd76a' : '#9fb4bd';
          ctx.font = '10px sans-serif';
          ctx.textAlign = 'left';
          ctx.fillText(p.lanternOn ? 'LIT' : 'OFF', x + 4, y0 + 12);
        }
      }
      ctx.fillStyle = '#b8c9c2';
      ctx.font = '10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(s.label, x + size / 2, y0 + size + 12);
    }
  }
  B.drawInventory = drawInventory;

  function drawCoalhouseStatus(ctx, state) {
    var ch = state.coalhouse, p = state.player;
    var near = Math.hypot(p.x - ch.x, p.y - ch.y) < 120;
    if (!near) return;
    var sx = ch.x - state.camera.x, sy = ch.y - state.camera.y - 78;
    var px = sx - 110;
    /* Shift the panel left when an enemy would hide behind it. */
    for (var i = 0; i < state.enemies.length; i++) {
      var e = state.enemies[i];
      var ex = e.x - state.camera.x, ey = e.y - state.camera.y;
      if (ex > px - 16 && ex < px + 220 + 16 && ey > sy - 16 && ey < sy + 62 + 16) { px = sx - 280; break; }
    }
    panel(ctx, px, sy, 220, 62);
    ctx.fillStyle = '#f2e8c9';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('COALHOUSE  ' + Math.ceil(ch.hp) + ' HP', px + 10, sy + 18);
    ctx.fillText('Fuel ' + Math.ceil(ch.fuel) + 's  ·  ' + (ch.fuel > 0 ? (ch.open ? 'OPEN' : 'SHUTTERED') : 'DARK'), px + 10, sy + 36);
    ctx.fillStyle = '#b8c9c2';
    ctx.font = '12px sans-serif';
    var prompts = [];
    if (p.inv.reed > 0 && ch.fuel < 150) prompts.push('R Fuel');
    prompts.push('Q Shutters');
    if (ch.hp < 120 && p.inv.reed >= 2) prompts.push('E Repair');
    ctx.fillText(prompts.join('   '), px + 10, sy + 52);
  }

  function drawCraftPanel(ctx, state) {
    var x = 960, y = 150, w = 320, h = 60 + B.RECIPES.length * 92;
    panel(ctx, x, y, w, h);
    ctx.fillStyle = '#ffd76a';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('CRAFT', x + 16, y + 28);
    ctx.fillStyle = '#b8c9c2';
    ctx.font = '12px sans-serif';
    ctx.fillText('The world keeps running. Click a recipe to craft.', x + 16, y + 48);
    var p = state.player;
    for (var i = 0; i < B.RECIPES.length; i++) {
      var r = B.RECIPES[i];
      var ry = y + 60 + i * 92;
      var ok = B.canCraft(state, r.id);
      ctx.fillStyle = ok ? 'rgba(127,224,160,0.10)' : 'rgba(0,0,0,0.25)';
      ctx.fillRect(x + 10, ry, w - 20, 82);
      ctx.strokeStyle = ok ? '#7fe0a0' : 'rgba(232,220,192,0.35)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x + 10, ry, w - 20, 82);
      ctx.fillStyle = '#f2e8c9';
      ctx.font = 'bold 14px sans-serif';
      ctx.fillText(r.name, x + 20, ry + 22);
      ctx.fillStyle = '#b8c9c2';
      ctx.font = '12px sans-serif';
      ctx.fillText(r.desc, x + 20, ry + 40);
      var cost = r.cost.map(function (c) { return c[1] + ' ' + c[0]; }).join(' + ');
      var have = r.cost.every(function (c) { return (p.inv[c[0]] || 0) >= c[1]; });
      ctx.fillStyle = have ? '#7fe0a0' : '#e05252';
      ctx.fillText('Cost: ' + cost, x + 20, ry + 60);
      if ((r.id === 'pike' && p.pike) || (r.id === 'lantern' && p.lantern)) {
        ctx.fillStyle = '#ffd76a';
        ctx.fillText('OWNED', x + w - 70, ry + 22);
      }
      /* Store the clickable rect for input handling. */
      r._rect = { x: x + 10, y: ry, w: w - 20, h: 82 };
    }
  }
  B.drawCraftPanel = drawCraftPanel;

  function drawEndScreen(ctx, state) {
    ctx.fillStyle = 'rgba(6,20,22,0.78)';
    ctx.fillRect(0, 0, 1280, 800);
    panel(ctx, 390, 240, 500, 300);
    ctx.textAlign = 'center';
    if (state.won) {
      ctx.fillStyle = '#ffd76a';
      ctx.font = 'bold 30px sans-serif';
      ctx.fillText('THE COAST HAS A MORNING.', 640, 300);
      ctx.fillStyle = '#f2e8c9';
      ctx.font = '16px sans-serif';
      ctx.fillText('Neri kept the last coal burning through three nights.', 640, 336);
    } else {
      ctx.fillStyle = '#e05252';
      ctx.font = 'bold 30px sans-serif';
      ctx.fillText('THE COAL WENT OUT.', 640, 300);
      ctx.fillStyle = '#f2e8c9';
      ctx.font = '16px sans-serif';
      ctx.fillText('Neri lasted ' + state.day + (state.day === 1 ? ' day' : ' days') + ' on the salt flat.', 640, 336);
    }
    ctx.fillStyle = '#b8c9c2';
    ctx.font = '15px sans-serif';
    ctx.fillText('Score ' + state.score + '   ·   Nights endured ' + state.nights + '   ·   Foes driven off ' + state.kills, 640, 372);
    ctx.fillStyle = '#ffd76a';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText(state.won ? 'Press Enter to keep surviving, or R to restart' : 'Press R to restart', 640, 420);
    ctx.fillStyle = '#b8c9c2';
    ctx.font = '13px sans-serif';
    ctx.fillText('BRINEWICK — Keep the Last Coal', 640, 500);
  }
  B.drawEndScreen = drawEndScreen;
})();
