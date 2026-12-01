'use strict';
/* BRINEWICK player: Neri, movement, vitals, combat, eating, sprite. */
(function () {
  var B = window.Brinewick = window.Brinewick || {};

  function createPlayer() {
    return {
      x: 1200, y: 800, r: 12,
      hp: 100, hunger: 85,
      inv: { reed: 2, shale: 0, berry: 0, dressing: 0 },
      pike: false, lantern: false, lanternOn: false, coalhouseKit: 0,
      face: 1, moving: false, stepPhase: 0,
      lastDamageAt: -99, invulnUntil: 0,
      lanternFuelTimer: 0, attackCd: 0, swing: 0, swingAngle: 0,
      gatherTarget: null, gatherProgress: 0, repairProgress: 0
    };
  }
  B.createPlayer = createPlayer;

  /* Circle-vs-grid collision: try x then y, sampling the body's rim. */
  function tryMove(state, p, dx, dy) {
    var world = state.world, r = p.r;
    var nx = p.x + dx, ny = p.y + dy;
    function fits(x, y) {
      return B.isWalkable(world, x - r * 0.7, y - r * 0.7) && B.isWalkable(world, x + r * 0.7, y - r * 0.7) &&
        B.isWalkable(world, x - r * 0.7, y + r * 0.7) && B.isWalkable(world, x + r * 0.7, y + r * 0.7) &&
        B.isWalkable(world, x, y - r) && B.isWalkable(world, x, y + r);
    }
    if (fits(nx, p.y)) p.x = nx;
    if (fits(p.x, ny)) p.y = ny;
    p.x = Math.max(24, Math.min(B.WORLD_W - 24, p.x));
    p.y = Math.max(24, Math.min(B.WORLD_H - 24, p.y));
  }

  function updatePlayer(state, dt, input) {
    var p = state.player;
    var mx = (input.keys['KeyD'] || input.keys['ArrowRight'] ? 1 : 0) - (input.keys['KeyA'] || input.keys['ArrowLeft'] ? 1 : 0);
    var my = (input.keys['KeyS'] || input.keys['ArrowDown'] ? 1 : 0) - (input.keys['KeyW'] || input.keys['ArrowUp'] ? 1 : 0);
    var sprint = !!(input.keys['ShiftLeft'] || input.keys['ShiftRight']);
    p.moving = mx !== 0 || my !== 0;
    if (p.moving) {
      var len = Math.hypot(mx, my);
      var speed = sprint ? 220 : 155;
      tryMove(state, p, mx / len * speed * dt, my / len * speed * dt);
      p.face = mx !== 0 ? (mx > 0 ? 1 : -1) : p.face;
      p.stepPhase += dt * (sprint ? 11 : 8);
      if (sprint) p.hunger = Math.max(0, p.hunger - 2 * dt);
    }
    /* Hunger drain and starvation. */
    p.hunger = Math.max(0, p.hunger - 0.35 * dt);
    if (p.hunger <= 0) p.hp = Math.max(0, p.hp - 3 * dt);
    /* Regeneration: hunger at least 60, six seconds after the last damage. */
    if (p.hunger >= 60 && state.elapsed - p.lastDamageAt >= 6 && p.hp > 0) {
      p.hp = Math.min(100, p.hp + 1 * dt);
    }
    /* Lantern fuel: one reed every 18 seconds while lit. */
    if (p.lantern && p.lanternOn) {
      p.lanternFuelTimer += dt;
      if (p.lanternFuelTimer >= 18) {
        p.lanternFuelTimer = 0;
        if (p.inv.reed > 0) { p.inv.reed--; B.playSound('fuel'); }
        else { p.lanternOn = false; }
      }
    }
    if (p.attackCd > 0) p.attackCd -= dt;
    if (p.swing > 0) p.swing -= dt;
  }
  B.updatePlayer = updatePlayer;

  /* Left-click attack toward (wx, wy): 70-degree arc, 0.45 s cooldown. */
  function attack(state, wx, wy) {
    var p = state.player;
    if (p.attackCd > 0 || state.over) return;
    p.attackCd = 0.45;
    p.swing = 0.18;
    p.swingAngle = Math.atan2(wy - p.y, wx - p.x);
    var reach = p.pike ? 72 : 38;
    var dmg = p.pike ? 24 : 6;
    var hitAny = false;
    for (var i = 0; i < state.enemies.length; i++) {
      var e = state.enemies[i];
      if (e.hp <= 0) continue;
      var d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d > reach + e.r) continue;
      var ang = Math.atan2(e.y - p.y, e.x - p.x);
      var diff = Math.abs(((ang - p.swingAngle + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
      if (diff > 0.61) continue; /* 70-degree arc, half-angle ~35 deg */
      hitAny = true;
      B.damageEnemy(state, e, dmg, Math.cos(ang), Math.sin(ang));
      state.floats.push({ x: e.x, y: e.y - 20, text: String(dmg), life: 0.7, color: '#ffd76a' });
    }
    if (hitAny) { B.playSound('hit'); state.hitStop = 0.045; }
  }
  B.attack = attack;

  function hurtPlayer(state, dmg, kx, ky) {
    var p = state.player;
    if (state.elapsed < p.invulnUntil || state.over || p.hp <= 0) return;
    p.hp = Math.max(0, p.hp - dmg);
    p.lastDamageAt = state.elapsed;
    p.invulnUntil = state.elapsed + 0.7;
    p.x += kx * 14; p.y += ky * 14;
    p.x = Math.max(24, Math.min(B.WORLD_W - 24, p.x));
    p.y = Math.max(24, Math.min(B.WORLD_H - 24, p.y));
    B.playSound('hurt');
    if (p.hp <= 0) B.endGame(state, false);
  }
  B.hurtPlayer = hurtPlayer;

  function consume(state, kind) {
    var p = state.player;
    if (state.over) return;
    if (kind === 'berry') {
      if (p.inv.berry <= 0) return;
      p.inv.berry--;
      p.hunger = Math.min(100, p.hunger + 22);
      state.floats.push({ x: p.x, y: p.y - 26, text: '+22', life: 0.8, color: '#c25a7a' });
      B.playSound('gather');
    } else if (kind === 'dressing') {
      if (p.inv.dressing <= 0) return;
      p.inv.dressing--;
      p.hp = Math.min(100, p.hp + 30);
      state.floats.push({ x: p.x, y: p.y - 26, text: '+30', life: 0.8, color: '#7fe0a0' });
      B.playSound('gather');
    }
  }
  B.consume = consume;

  function drawPlayer(ctx, state) {
    var p = state.player, cam = state.camera;
    var x = p.x - cam.x, y = p.y - cam.y;
    var flash = state.elapsed < p.invulnUntil && Math.floor(state.elapsed * 20) % 2 === 0;
    /* Ground shadow. */
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath(); ctx.ellipse(x, y + 14, 12, 5, 0, 0, 6.29); ctx.fill();
    /* Teal boots, alternating while moving. */
    var step = p.moving ? Math.sin(p.stepPhase) * 3 : 0;
    ctx.fillStyle = '#1f6f6a';
    ctx.fillRect(x - 8, y + 8 + step, 6, 6);
    ctx.fillRect(x + 2, y + 8 - step, 6, 6);
    /* Body: mustard oilskin coat. */
    ctx.fillStyle = flash ? '#ffffff' : '#c9a227';
    ctx.beginPath(); ctx.ellipse(x, y + 2, 10, 12, 0, 0, 6.29); ctx.fill();
    /* Copper coal tin on the belt. */
    ctx.fillStyle = '#b87333';
    ctx.fillRect(x + 6, y + 4, 6, 5);
    ctx.fillStyle = '#ffd76a';
    ctx.fillRect(x + 7, y + 5, 4, 1);
    /* Oversized hood. */
    ctx.fillStyle = flash ? '#ffffff' : '#d9b23a';
    ctx.beginPath(); ctx.arc(x, y - 10, 11, 0, 6.29); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x - 11, y - 10); ctx.lineTo(x - 14, y + 2); ctx.lineTo(x - 6, y - 4); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x + 11, y - 10); ctx.lineTo(x + 14, y + 2); ctx.lineTo(x + 6, y - 4); ctx.fill();
    /* Dark oval face, two cream eyes. */
    ctx.fillStyle = '#241a12';
    ctx.beginPath(); ctx.ellipse(x + p.face * 2, y - 10, 6.5, 7.5, 0, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#f2e8c9';
    ctx.beginPath(); ctx.arc(x + p.face * 2 - 2.5, y - 11, 1.4, 0, 6.29); ctx.fill();
    ctx.beginPath(); ctx.arc(x + p.face * 2 + 2.5, y - 11, 1.4, 0, 6.29); ctx.fill();
    /* Carried lantern, swinging. */
    if (p.lantern) {
      var swing = Math.sin(state.elapsed * 2.2) * 4 + (p.moving ? Math.sin(p.stepPhase) * 3 : 0);
      var lx = x - p.face * 12, ly = y + 2 + swing * 0.3;
      ctx.strokeStyle = '#8a6d2f'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x - p.face * 8, y + 2); ctx.lineTo(lx, ly); ctx.stroke();
      ctx.fillStyle = '#3a2c12';
      ctx.fillRect(lx - 4, ly - 5, 8, 10);
      ctx.fillStyle = p.lanternOn ? '#ffd76a' : '#6b5a33';
      ctx.fillRect(lx - 2, ly - 3, 4, 6);
    }
    /* Pike swing arc. */
    if (p.swing > 0) {
      ctx.strokeStyle = 'rgba(230,220,190,0.9)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, y, p.pike ? 60 : 32, p.swingAngle - 0.61, p.swingAngle + 0.61);
      ctx.stroke();
      if (p.pike) {
        ctx.strokeStyle = '#c8b98a';
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(p.swingAngle) * 66, y + Math.sin(p.swingAngle) * 66);
        ctx.stroke();
      }
    }
  }
  B.drawPlayer = drawPlayer;
})();
