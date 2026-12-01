'use strict';
/* BRINEWICK screenshot states: presets restore normal playable state once;
   the simulation then runs normally. All presets center the camera on
   (1200, 800) and use the same world seed (41927). */
(function () {
  var B = window.Brinewick = window.Brinewick || {};

  function setShotInventory(state, inv, owned) {
    var p = state.player;
    p.inv.reed = inv[0]; p.inv.shale = inv[1]; p.inv.berry = inv[2]; p.inv.dressing = inv[3];
    p.pike = !!owned.pike; p.lantern = !!owned.lantern;
    p.lanternOn = !!owned.lanternOn;
    p.coalhouseKit = owned.kit || 0;
  }
  B.setShotInventory = setShotInventory;

  /* Real entities placed at legal positions: walkable ground, outside water. */
  function placeShotActors(state, actors) {
    state.enemies = [];
    for (var i = 0; i < actors.length; i++) {
      var a = actors[i];
      if (!B.isWalkable(state.world, a.x, a.y)) continue;
      var e = B.spawnEnemy(state, a.kind, a.x, a.y);
      if (a.retreat) e.retreat = false; /* shot poses hold their ground for the frame */
      if (a.hp) e.hp = a.hp;
    }
  }
  B.placeShotActors = placeShotActors;

  function validateShot(state) {
    var p = state.player;
    if (!B.isWalkable(state.world, p.x, p.y)) { p.x = 1200; p.y = 800; }
    if (state.coalhouse && !B.isWalkable(state.world, state.coalhouse.x, state.coalhouse.y)) {
      state.coalhouse.x = 1160; state.coalhouse.y = 800;
    }
    state.camera.x = Math.max(0, Math.min(B.WORLD_W - 1280, 1200 - 640));
    state.camera.y = Math.max(0, Math.min(B.WORLD_H - 800, 800 - 400));
  }
  B.validateShot = validateShot;

  function applyShot(state, name) {
    state.shot = name;
    state.shotSim = 0;
    var p = state.player;
    if (name === 'night') {
      /* Cover: day 2, cycle second 136, night rain, open coalhouse, threats at the light edge. */
      state.elapsed = 180 + 136;
      state.cycle = 136; state.day = 2; state.phase = 'night';
      p.x = 1230; p.y = 850; p.hp = 76; p.hunger = 58;
      setShotInventory(state, [14, 6, 3, 1], { pike: true, lantern: true, lanternOn: true });
      state.coalhouse = { x: 1160, y: 800, hp: 104, fuel: 92, open: true, builtAt: 60 };
      state.score = 265; state.nights = 1;
      state.objectives = { reed: true, shale: true, berry: true, pike: true, coalhouse: true, lantern: true, fuel: true, dressing: true };
      placeShotActors(state, [
        { kind: 'dredger', x: 1390, y: 850 },
        { kind: 'dredger', x: 1010, y: 920 },
        { kind: 'wickmoth', x: 1180, y: 720 }
      ]);
      /* Reed pickup chips visibly connecting (1260, 900) to the inventory. */
      for (var i = 0; i < 6; i++) {
        state.particles.push({
          x: 1260, y: 900, vx: 0, vy: 0, life: 0.7, max: 0.7,
          color: '#7fae4e', size: 4, chip: true, chipTX: 364 + 31, chipTY: 708 + 31, chipT: i * 0.12
        });
      }
    } else if (name === 'day') {
      /* Day 1, second 42: Neri gathering the reed at (1110, 790), progress 70%. */
      state.elapsed = 42;
      state.cycle = 42; state.day = 1; state.phase = 'day';
      p.x = 1110; p.y = 825; p.hp = 100; p.hunger = 73;
      setShotInventory(state, [7, 4, 2, 0], { pike: true, lantern: false });
      state.coalhouse = null;
      var node = null;
      for (var i = 0; i < state.world.nodes.length; i++) {
        var n = state.world.nodes[i];
        if (n.kind === 'reed' && n.x === 1110 && n.y === 790) node = n;
      }
      if (node) { p.gatherTarget = node; p.gatherProgress = 0.7; }
      state.input.keys['KeyE'] = true;
      state.score = 35;
    } else if (name === 'dusk') {
      /* Day 1, second 112: dusk rain, open coalhouse, craft panel open, dredgers approach. */
      state.elapsed = 112;
      state.cycle = 112; state.day = 1; state.phase = 'dusk';
      p.x = 1240; p.y = 850; p.hp = 93.75; p.hunger = 66;
      setShotInventory(state, [10, 2, 3, 0], { pike: true, lantern: true, lanternOn: false });
      state.coalhouse = { x: 1160, y: 800, hp: 120, fuel: 78, open: true, builtAt: 80 };
      state.craftOpen = true;
      state.score = 160; state.nights = 0;
      state.objectives = { reed: true, shale: true, berry: true, pike: true, coalhouse: true, lantern: true, fuel: false, dressing: false };
      placeShotActors(state, [
        { kind: 'dredger', x: 1490, y: 850 },
        { kind: 'dredger', x: 970, y: 940 }
      ]);
    } else if (name === 'dawn') {
      /* Day 2, second 170: 2 nights endured, score 465, shuttered coalhouse, peach dawn. */
      state.elapsed = 180 + 170;
      state.cycle = 170; state.day = 2; state.phase = 'dawn';
      p.x = 1210; p.y = 850; p.hp = 62; p.hunger = 41;
      setShotInventory(state, [5, 2, 1, 0], { pike: true, lantern: true, lanternOn: false });
      state.coalhouse = { x: 1160, y: 800, hp: 64, fuel: 24, open: false, builtAt: 80 };
      state.score = 465; state.nights = 2;
      state.shotObjective = 'Endure one more night. Keep the coalhouse burning.';
      placeShotActors(state, [
        { kind: 'dredger', x: 1510, y: 920, retreat: true }
      ]);
      /* Moth shell fragments beside the roof. */
      for (var j = 0; j < 8; j++) {
        state.particles.push({
          x: 1160 + (j - 4) * 9, y: 800 - 30 + (j % 2) * 8, vx: 0, vy: 0,
          life: 0.7, max: 0.7, color: '#f2e8c9', size: 3
        });
      }
    } else {
      return;
    }
    validateShot(state);
  }
  B.applyShot = applyShot;
})();
