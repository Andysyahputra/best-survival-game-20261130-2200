'use strict';
/* BRINEWICK main: boot, input, fixed-step simulation, render layers. */
(function () {
  var B = window.Brinewick = window.Brinewick || {};
  var STEP = 1 / 60;

  function newState() {
    return {
      world: B.generateWorld(41927),
      rng: B.makeRng(41927 ^ 0x9e3779b9),
      player: B.createPlayer(),
      coalhouse: null,
      placement: null,
      enemies: [],
      particles: [],
      floats: [],
      elapsed: 0, cycle: 0, day: 1, phase: 'day',
      camera: { x: 1200 - 640, y: 800 - 400 },
      frame: 0,
      score: 0, nights: 0, kills: 0, gathered: 0,
      objectives: { reed: false, shale: false, berry: false, pike: false, coalhouse: false, lantern: false, fuel: false, dressing: false },
      shotObjective: null,
      craftOpen: false,
      paused: false,
      over: false, won: false,
      hitStop: 0,
      duskSpawned: false,
      nightSpawnTimer: 0, mothSpawnTimer: 0,
      shot: null, shotSim: 0, shotHeld: false,
      input: { keys: {}, mouseX: 640, mouseY: 400, worldX: 1200, worldY: 800 }
    };
  }
  B.newState = newState;

  function endGame(state, won) {
    if (state.over) return;
    state.over = true;
    state.won = won;
    state.craftOpen = false;
    state.placement = null;
    B.playSound(won ? 'dawn' : 'nightfall');
  }
  B.endGame = endGame;

  function restart(state) {
    var fresh = newState();
    var keys = Object.keys(fresh);
    for (var i = 0; i < keys.length; i++) state[keys[i]] = fresh[keys[i]];
    state.input = { keys: {}, mouseX: 640, mouseY: 400, worldX: 1200, worldY: 800 };
  }
  B.restart = restart;

  /* Hold E: repair a damaged coalhouse first, else gather the nearest node. */
  function updateGather(state, dt) {
    var p = state.player;
    var ch = state.coalhouse;
    var input = state.input;
    if (!input.keys['KeyE'] || state.over) {
      p.gatherTarget = null; p.gatherProgress = 0; p.repairProgress = 0;
      return;
    }
    /* Repair takes priority over gathering. */
    if (ch && ch.hp < 120 && Math.hypot(p.x - ch.x, p.y - ch.y) < 60 && p.inv.reed >= 2) {
      p.repairProgress += dt;
      if (p.repairProgress >= 1) {
        p.repairProgress = 0;
        p.inv.reed -= 2;
        ch.hp = Math.min(120, ch.hp + 30);
        B.playSound('craft');
        state.floats.push({ x: ch.x, y: ch.y - 44, text: '+30 HP', life: 0.8, color: '#7fe0a0' });
      }
      return;
    }
    var node = B.nearestNode(state.world, p.x, p.y, 48);
    if (!node) { p.gatherTarget = null; p.gatherProgress = 0; return; }
    if (p.gatherTarget !== node) { p.gatherTarget = node; p.gatherProgress = 0; }
    var spec = B.nodeYield(node.kind);
    /* Gathering stops if the yield would exceed the 99 cap. */
    if ((p.inv[spec.res] || 0) + spec.amount > 99) return;
    /* A screenshot preset holds its progress ring until the capture holds. */
    if (state.shot && state.shotSim < 0.25) return;
    p.gatherProgress += dt / spec.time;
    if (p.gatherProgress >= 1) {
      p.gatherProgress = 0;
      p.gatherTarget = null;
      node.alive = false;
      node.respawnAt = spec.respawn > 0 ? state.elapsed + spec.respawn : 0;
      p.inv[spec.res] += spec.amount;
      state.score += 5;
      state.gathered++;
      state.objectives[spec.res] = true;
      B.playSound('gather');
      state.floats.push({ x: node.x, y: node.y - 20, text: '+' + spec.amount + ' ' + spec.res, life: 0.8, color: '#ffd76a' });
      spawnPickupChips(state, node, spec.res);
    }
  }

  /* Colored chips fly from the node toward its inventory slot. */
  function spawnPickupChips(state, node, res) {
    var slotIndex = { reed: 0, shale: 1, berry: 2 }[res];
    var tx = 364 + slotIndex * 64 + 31;
    var ty = 708 + 31;
    for (var i = 0; i < 5; i++) {
      state.particles.push({
        x: node.x, y: node.y, vx: 0, vy: 0, life: 0.7, max: 0.7,
        color: res === 'reed' ? '#7fae4e' : res === 'shale' ? '#d8cdb2' : '#c25a7a',
        size: 4, chip: true, chipTX: tx, chipTY: ty, chipT: 0
      });
    }
  }

  function updateParticles(state, dt) {
    for (var i = state.particles.length - 1; i >= 0; i--) {
      var pt = state.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) { state.particles.splice(i, 1); continue; }
      if (pt.chip) {
        /* Ease toward the inventory slot in screen space. */
        pt.chipT += dt / 0.7;
        var sx = pt.x - state.camera.x, sy = pt.y - state.camera.y;
        var nx = sx + (pt.chipTX - sx) * pt.chipT, ny = sy + (pt.chipTY - sy) * pt.chipT;
        pt.x = nx + state.camera.x; pt.y = ny + state.camera.y;
      } else {
        pt.x += pt.vx * dt; pt.y += pt.vy * dt;
        pt.vy += 30 * dt;
      }
    }
    for (var j = state.floats.length - 1; j >= 0; j--) {
      var f = state.floats[j];
      f.life -= dt;
      f.y -= 24 * dt;
      if (f.life <= 0) state.floats.splice(j, 1);
    }
  }

  function updateCamera(state, dt) {
    var p = state.player;
    var tx = p.x - 640, ty = p.y - 400;
    tx = Math.max(0, Math.min(B.WORLD_W - 1280, tx));
    ty = Math.max(0, Math.min(B.WORLD_H - 800, ty));
    var k = 1 - Math.exp(-6 * dt);
    state.camera.x += (tx - state.camera.x) * k;
    state.camera.y += (ty - state.camera.y) * k;
  }

  function update(state, dt) {
    if (state.over || state.paused) return;
    if (state.hitStop > 0) { state.hitStop -= dt; return; }
    /* Screenshot presets hold the simulation after 0.25 s until first input. */
    if (state.shot && !state.shotHeld) {
      state.shotSim += dt;
      if (state.shotSim >= 0.25) state.shotHeld = true;
    }
    if (state.shotHeld) return;
    var prevCycle = state.cycle;
    state.elapsed += dt;
    B.updateCycle(state, prevCycle);
    B.updatePlayer(state, dt, state.input);
    updateGather(state, dt);
    B.updateNodes(state.world, state.elapsed);
    B.updateCoalhouse(state, dt);
    B.updateSpawns(state, dt);
    B.updateEnemies(state, dt);
    updateParticles(state, dt);
    updateCamera(state, dt);
    /* Victory at the end of day 3 with a living Neri and a lit coalhouse. */
    if (state.elapsed >= 540 && !state.over && state.coalhouse && state.coalhouse.fuel > 0) {
      B.endGame(state, true);
    }
    state.frame++;
  }
  B.update = update;

  function render(ctx, state) {
    ctx.clearRect(0, 0, 1280, 800);
    B.drawWorld(ctx, state);
    B.drawCoalhouse(ctx, state);
    B.drawPlacement(ctx, state);
    B.drawEnemies(ctx, state);
    B.drawPlayer(ctx, state);
    drawParticles(ctx, state);
    drawGatherRing(ctx, state);
    B.drawLighting(ctx, state);
    B.drawWeather(ctx, state);
    drawFloats(ctx, state);
    B.drawHUD(ctx, state);
    if (state.over) B.drawEndScreen(ctx, state);
  }
  B.render = render;

  function drawParticles(ctx, state) {
    var cam = state.camera;
    for (var i = 0; i < state.particles.length; i++) {
      var pt = state.particles[i];
      var a = Math.max(0, pt.life / pt.max);
      ctx.globalAlpha = a;
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x - cam.x - pt.size / 2, pt.y - cam.y - pt.size / 2, pt.size, pt.size);
    }
    ctx.globalAlpha = 1;
  }

  function drawGatherRing(ctx, state) {
    var p = state.player;
    var target = p.gatherTarget;
    var ch = state.coalhouse;
    var x, y, frac;
    if (ch && ch.hp < 120 && Math.hypot(p.x - ch.x, p.y - ch.y) < 60 && p.inv.reed >= 2 && state.input.keys['KeyE']) {
      x = ch.x - state.camera.x; y = ch.y - state.camera.y - 40; frac = p.repairProgress;
    } else if (target && p.gatherProgress > 0) {
      x = target.x - state.camera.x; y = target.y - state.camera.y - 22; frac = p.gatherProgress;
    } else return;
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(x, y, 13, 0, 6.29); ctx.stroke();
    ctx.strokeStyle = '#ffd76a';
    ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.arc(x, y, 13, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2); ctx.stroke();
  }

  function drawFloats(ctx, state) {
    var cam = state.camera;
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center';
    for (var i = 0; i < state.floats.length; i++) {
      var f = state.floats[i];
      ctx.globalAlpha = Math.max(0, Math.min(1, f.life * 2));
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x - cam.x, f.y - cam.y);
    }
    ctx.globalAlpha = 1;
  }

  /* ---- input ---- */
  function bindInput(canvas, state) {
    var input = state.input;
    window.addEventListener('keydown', function (ev) {
      B.unlockAudio();
      releaseShotHold(state);
      if (ev.code === 'Space' || ev.code.startsWith('Arrow')) ev.preventDefault();
      input.keys[ev.code] = true;
      if (ev.repeat) return;
      if (ev.code === 'KeyC') state.craftOpen = !state.craftOpen;
      if (ev.code === 'KeyF' && state.player.lantern) {
        state.player.lanternOn = !state.player.lanternOn;
        B.playSound('fuel');
      }
      if (ev.code === 'KeyR') B.refuel(state);
      if (ev.code === 'KeyQ') B.toggleShutters(state);
      if (ev.code === 'Digit1') B.consume(state, 'berry');
      if (ev.code === 'Digit2') B.consume(state, 'dressing');
      if (ev.code === 'KeyP') state.paused = !state.paused;
      if (ev.code === 'KeyM') B.setMuted(!B.isMuted());
      if (ev.code === 'Escape') { state.craftOpen = false; state.placement = null; }
      if (ev.code === 'KeyR' && state.over) restart(state);
      if (ev.code === 'Enter' && state.over && state.won) { state.over = false; state.won = false; }
    });
    window.addEventListener('keyup', function (ev) { input.keys[ev.code] = false; });
    canvas.addEventListener('mousemove', function (ev) {
      var r = canvas.getBoundingClientRect();
      input.mouseX = (ev.clientX - r.left) * (1280 / r.width);
      input.mouseY = (ev.clientY - r.top) * (800 / r.height);
      input.worldX = input.mouseX + state.camera.x;
      input.worldY = input.mouseY + state.camera.y;
      if (state.placement) B.updatePlacement(state, input.worldX, input.worldY);
    });
    canvas.addEventListener('mousedown', function (ev) {
      B.unlockAudio();
      releaseShotHold(state);
      var r = canvas.getBoundingClientRect();
      var mx = (ev.clientX - r.left) * (1280 / r.width);
      var my = (ev.clientY - r.top) * (800 / r.height);
      if (ev.button === 2) { state.placement = null; state.craftOpen = false; return; }
      if (ev.button !== 0) return;
      if (state.over) return;
      /* Craft panel clicks. */
      if (state.craftOpen) {
        for (var i = 0; i < B.RECIPES.length; i++) {
          var rc = B.RECIPES[i]._rect;
          if (rc && mx >= rc.x && mx <= rc.x + rc.w && my >= rc.y && my <= rc.y + rc.h) {
            B.craft(state, B.RECIPES[i].id);
            return;
          }
        }
      }
      if (state.placement) { B.placeCoalhouse(state); return; }
      var wx = mx + state.camera.x, wy = my + state.camera.y;
      B.attack(state, wx, wy);
    });
    canvas.addEventListener('contextmenu', function (ev) { ev.preventDefault(); });
    canvas.addEventListener('touchstart', function () { B.unlockAudio(); releaseShotHold(state); }, { passive: true });
  }

  function releaseShotHold(state) {
    if (state.shotHeld) { state.shotHeld = false; state.shotSim = 0; }
  }

  /* ---- boot ---- */
  function boot() {
    var canvas = document.getElementById('game');
    var ctx = canvas.getContext('2d');
    var state = newState();
    B.state = state;
    bindInput(canvas, state);
    /* Screenshot preset from the URL, applied once before the first frame. */
    var params = new URLSearchParams(window.location.search);
    var shot = params.get('shot');
    if (shot) document.body.classList.add('shot-mode');
    if (shot && B.applyShot) B.applyShot(state, shot);
    /* Center the camera on the starting clearing immediately. */
    state.camera.x = Math.max(0, Math.min(B.WORLD_W - 1280, state.player.x - 640));
    state.camera.y = Math.max(0, Math.min(B.WORLD_H - 800, state.player.y - 400));
    var last = performance.now(), acc = 0;
    function frame(now) {
      var dt = Math.min(0.25, (now - last) / 1000);
      last = now;
      acc += dt;
      var steps = 0;
      while (acc >= STEP && steps < 5) { update(state, STEP); acc -= STEP; steps++; }
      if (steps === 5) acc = 0;
      render(ctx, state);
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }
  B.boot = boot;

  /* All deferred scripts must have run before boot, so the screenshot
     preset (defined in screenshot-states.js, loaded after this file) exists.
     Deferred scripts run before DOMContentLoaded, so waiting for it is safe. */
  if (document.readyState === 'complete') boot();
  else document.addEventListener('DOMContentLoaded', boot);
})();
