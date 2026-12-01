'use strict';
/* BRINEWICK enemies: Dredgers that fear light, Wickmoths that eat it. */
(function () {
  var B = window.Brinewick = window.Brinewick || {};

  function spawnEnemy(state, kind, x, y) {
    var e;
    if (kind === 'dredger') {
      e = { kind: 'dredger', x: x, y: y, r: 14, hp: 48, speed: 72, atkCd: 0, wander: Math.random() * 6.28, retreat: false, legPhase: 0 };
    } else {
      e = { kind: 'wickmoth', x: x, y: y, r: 11, hp: 24, speed: 105, atkCd: 0, biteCd: 0, retreat: false, wingPhase: 0, ember: 0 };
    }
    state.enemies.push(e);
    return e;
  }
  B.spawnEnemy = spawnEnemy;

  /* Pick a spawn tile: walkable, outside the viewport, at least 480 px from Neri. */
  function findSpawnSpot(state, rng) {
    var p = state.player, cam = state.camera;
    for (var tries = 0; tries < 24; tries++) {
      var ang = rng() * Math.PI * 2;
      var dist = 480 + rng() * 120;
      var x = p.x + Math.cos(ang) * dist, y = p.y + Math.sin(ang) * dist;
      if (x < 40 || y < 40 || x > B.WORLD_W - 40 || y > B.WORLD_H - 40) continue;
      if (!B.isWalkable(state.world, x, y)) continue;
      var sx = x - cam.x, sy = y - cam.y;
      if (sx > -60 && sx < 1340 && sy > -60 && sy < 860) continue; /* inside the viewport */
      return { x: x, y: y };
    }
    return null;
  }

  /* Spawn schedules: two Dredgers each dusk, night spawns every 12 s (max 6),
     Wickmoths every 20 s at night (max 3). No daytime spawning. */
  function updateSpawns(state, dt) {
    var rng = state.rng;
    if (state.phase === 'dusk' && !state.duskSpawned) {
      state.duskSpawned = true;
      for (var i = 0; i < 2; i++) {
        var spot = findSpawnSpot(state, rng);
        if (spot) spawnEnemy(state, 'dredger', spot.x, spot.y);
      }
    }
    if (state.phase === 'day') state.duskSpawned = false;
    if (state.phase === 'night') {
      state.nightSpawnTimer += dt;
      if (state.nightSpawnTimer >= 12) {
        state.nightSpawnTimer = 0;
        var dredgers = state.enemies.filter(function (e) { return e.kind === 'dredger'; }).length;
        if (dredgers < 6) {
          var s2 = findSpawnSpot(state, rng);
          if (s2) spawnEnemy(state, 'dredger', s2.x, s2.y);
        }
      }
      state.mothSpawnTimer += dt;
      if (state.mothSpawnTimer >= 20) {
        state.mothSpawnTimer = 0;
        var moths = state.enemies.filter(function (e) { return e.kind === 'wickmoth'; }).length;
        if (moths < 3) {
          var s3 = findSpawnSpot(state, rng);
          if (s3) spawnEnemy(state, 'wickmoth', s3.x, s3.y);
        }
      }
    }
  }
  B.updateSpawns = updateSpawns;

  function lightAt(state, x, y) {
    var lights = B.getLightSources(state);
    for (var i = 0; i < lights.length; i++) {
      var L = lights[i];
      if (Math.hypot(x - L.x, y - L.y) < L.r) return L;
    }
    return null;
  }

  function slideMove(state, e, dx, dy, dt) {
    var nx = e.x + dx * dt, ny = e.y + dy * dt;
    if (B.isWalkable(state.world, nx, e.y)) e.x = nx;
    if (B.isWalkable(state.world, e.x, ny)) e.y = ny;
  }

  function updateEnemies(state, dt) {
    var p = state.player;
    for (var i = state.enemies.length - 1; i >= 0; i--) {
      var e = state.enemies[i];
      if (e.hp <= 0) continue;
      e.legPhase += dt * 8; e.wingPhase += dt * 10;
      if (e.atkCd > 0) e.atkCd -= dt;
      if (e.biteCd > 0) e.biteCd -= dt;
      var dP = Math.hypot(p.x - e.x, p.y - e.y);
      if (e.retreat) {
        /* Dawn: walk away from Neri and despawn at range. */
        var ra = Math.atan2(e.y - p.y, e.x - p.x);
        slideMove(state, e, Math.cos(ra) * e.speed, Math.sin(ra) * e.speed, dt);
        e.retreatT = (e.retreatT || 0) + dt;
        if (dP > 700 || e.retreatT > 5) { state.enemies.splice(i, 1); continue; }
        continue;
      }
      if (e.kind === 'dredger') {
        var L = lightAt(state, e.x, e.y);
        if (L) {
          /* Retreat toward the closest point outside that light. */
          var la = Math.atan2(e.y - L.y, e.x - L.x);
          slideMove(state, e, Math.cos(la) * e.speed, Math.sin(la) * e.speed, dt);
        } else if (dP < 420) {
          var a = Math.atan2(p.y - e.y, p.x - e.x);
          slideMove(state, e, Math.cos(a) * e.speed, Math.sin(a) * e.speed, dt);
        } else {
          e.wander += (state.rng() - 0.5) * dt * 2;
          slideMove(state, e, Math.cos(e.wander) * e.speed * 0.4, Math.sin(e.wander) * e.speed * 0.4, dt);
        }
        /* Contact damage: 10, at most once per second per enemy. */
        if (dP < e.r + p.r + 2 && e.atkCd <= 0) {
          e.atkCd = 1;
          B.hurtPlayer(state, 10, (p.x - e.x) / (dP || 1), (p.y - e.y) / (dP || 1));
        }
      } else {
        /* Wickmoth: seek the largest active light within 600 px; ties favor the coalhouse. */
        var target = null, targetR = 0;
        var lights = B.getLightSources(state);
        for (var j = 0; j < lights.length; j++) {
          var Lj = lights[j];
          var dL = Math.hypot(Lj.x - e.x, Lj.y - e.y);
          var attract = Lj.kind === 'coalhouse' && state.coalhouse && !state.coalhouse.open ? 220 : 600;
          if (dL < attract && (Lj.r > targetR || (Lj.r === targetR && Lj.kind === 'coalhouse'))) {
            target = Lj; targetR = Lj.r;
          }
        }
        var tx, ty;
        if (target) { tx = target.x; ty = target.y; }
        else {
          /* Circle Neri at 180 px. */
          var ca = Math.atan2(e.y - p.y, e.x - p.x) + dt * 0.6;
          tx = p.x + Math.cos(ca) * 180; ty = p.y + Math.sin(ca) * 180;
        }
        var ma = Math.atan2(ty - e.y, tx - e.x);
        slideMove(state, e, Math.cos(ma) * e.speed, Math.sin(ma) * e.speed, dt);
        e.ember += dt;
        if (e.ember > 0.4) {
          e.ember = 0;
          state.particles.push({ x: e.x, y: e.y + 6, vx: (state.rng() - 0.5) * 12, vy: 14, life: 0.6, max: 0.6, color: '#ff9a4d', size: 2 });
        }
        /* Bite the coalhouse: 8 structure damage and 8 fuel-seconds lost, every 2 s. */
        var ch = state.coalhouse;
        if (ch && Math.hypot(ch.x - e.x, ch.y - e.y) < 52 && e.biteCd <= 0) {
          e.biteCd = 2;
          ch.hp = Math.max(0, ch.hp - 8);
          ch.fuel = Math.max(0, ch.fuel - 8);
          state.floats.push({ x: ch.x, y: ch.y - 40, text: '-8', life: 0.8, color: '#ff8a6a' });
          B.playSound('hit');
          if (ch.hp <= 0) B.destroyCoalhouse(state);
        }
        /* Bite Neri's lit lantern: 6 health every 1.5 s. */
        if (p.lantern && p.lanternOn && dP < e.r + p.r + 6 && e.atkCd <= 0) {
          e.atkCd = 1.5;
          B.hurtPlayer(state, 6, (p.x - e.x) / (dP || 1), (p.y - e.y) / (dP || 1));
        }
      }
    }
    /* Remove the dead. */
    for (var k = state.enemies.length - 1; k >= 0; k--) {
      if (state.enemies[k].hp <= 0) state.enemies.splice(k, 1);
    }
  }
  B.updateEnemies = updateEnemies;

  function damageEnemy(state, e, dmg, kx, ky) {
    e.hp -= dmg;
    e.x += kx * 6; e.y += ky * 6;
    /* Shell fragments. */
    for (var i = 0; i < 6; i++) {
      state.particles.push({
        x: e.x, y: e.y, vx: (state.rng() - 0.5) * 140, vy: (state.rng() - 0.5) * 140,
        life: 0.45, max: 0.45, color: e.kind === 'dredger' ? '#c8d4d8' : '#f2e8c9', size: 2.5
      });
    }
    if (e.hp <= 0) {
      state.score += 20;
      state.kills++;
      state.floats.push({ x: e.x, y: e.y - 24, text: '+20', life: 0.9, color: '#ffd76a' });
    }
  }
  B.damageEnemy = damageEnemy;

  function drawEnemies(ctx, state) {
    var cam = state.camera;
    for (var i = 0; i < state.enemies.length; i++) {
      var e = state.enemies[i];
      var x = e.x - cam.x, y = e.y - cam.y;
      if (x < -60 || y < -60 || x > 1340 || y > 860) continue;
      /* Ground shadow. */
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath(); ctx.ellipse(x, y + 10, e.r, 4, 0, 0, 6.29); ctx.fill();
      if (e.kind === 'dredger') drawDredger(ctx, e, x, y);
      else drawWickmoth(ctx, e, x, y, state);
      /* Health ticks for wounded enemies. */
      var maxHp = e.kind === 'dredger' ? 48 : 24;
      if (e.hp < maxHp) {
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.fillRect(x - 12, y - 26, 24, 4);
        ctx.fillStyle = '#e05252';
        ctx.fillRect(x - 12, y - 26, 24 * (e.hp / maxHp), 4);
      }
    }
  }
  B.drawEnemies = drawEnemies;

  function drawDredger(ctx, e, x, y) {
    /* Squat slate body, four scraping legs, pale shell plates, one turquoise eye. */
    ctx.strokeStyle = '#3d4a4e'; ctx.lineWidth = 2.5;
    for (var l = 0; l < 4; l++) {
      var la = Math.PI * (0.15 + l * 0.22) + Math.sin(e.legPhase + l) * 0.25;
      ctx.beginPath(); ctx.moveTo(x, y + 4);
      ctx.lineTo(x + Math.cos(la) * 16 * (l % 2 ? 1 : -1), y + 10 + Math.sin(la) * 4);
      ctx.stroke();
    }
    ctx.fillStyle = '#4a565c';
    ctx.beginPath(); ctx.ellipse(x, y, 14, 9, 0, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#c8d4d8';
    ctx.beginPath(); ctx.ellipse(x - 4, y - 4, 6, 4, -0.3, 0, 6.29); ctx.fill();
    ctx.beginPath(); ctx.ellipse(x + 5, y - 3, 5, 3.5, 0.3, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#4de3d0';
    ctx.beginPath(); ctx.arc(x + 6, y - 1, 3, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#0a2e3d';
    ctx.beginPath(); ctx.arc(x + 6, y - 1, 1.4, 0, 6.29); ctx.fill();
  }

  function drawWickmoth(ctx, e, x, y, state) {
    /* Angular ivory wings, red abdomen, drifting ember dust. */
    var flap = Math.sin(e.wingPhase) * 0.5;
    ctx.fillStyle = '#efe6cc';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - 16, y - 10 - flap * 6);
    ctx.lineTo(x - 6, y + 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 16, y - 10 - flap * 6);
    ctx.lineTo(x + 6, y + 2);
    ctx.fill();
    ctx.fillStyle = '#a52a2a';
    ctx.beginPath(); ctx.ellipse(x, y + 2, 4, 8, 0, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#ffd76a';
    ctx.beginPath(); ctx.arc(x, y - 4, 2.5, 0, 6.29); ctx.fill();
    ctx.fillStyle = 'rgba(255,154,77,0.7)';
    ctx.beginPath(); ctx.arc(x - 4, y + 8, 1.5, 0, 6.29); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 5, y + 10, 1.2, 0, 6.29); ctx.fill();
  }
})();
