'use strict';
/* BRINEWICK crafting: recipes, the craft panel, coalhouse placement. */
(function () {
  var B = window.Brinewick = window.Brinewick || {};

  /* cost: [resource, amount] pairs. Effects are applied by craft(). */
  var RECIPES = [
    { id: 'pike', name: 'Shale pike', cost: [['reed', 3], ['shale', 4]], desc: 'Permanent weapon. 24 damage, 72 px reach.' },
    { id: 'lantern', name: 'Hooded lantern', cost: [['reed', 4], ['shale', 2]], desc: 'Permanent equipment. Toggle light with F.' },
    { id: 'dressing', name: 'Rush dressing', cost: [['reed', 3], ['berry', 1]], desc: 'Consumable. Restores 30 health at once.' },
    { id: 'coalhouse', name: 'Coalhouse', cost: [['reed', 8], ['shale', 6]], desc: 'One sheltered coalhouse. Light and refuge.' }
  ];
  B.RECIPES = RECIPES;

  function canCraft(state, id) {
    var p = state.player;
    var r = null;
    for (var i = 0; i < RECIPES.length; i++) if (RECIPES[i].id === id) r = RECIPES[i];
    if (!r) return false;
    if (id === 'pike' && p.pike) return false;
    if (id === 'lantern' && p.lantern) return false;
    if (id === 'coalhouse' && (state.coalhouse || p.coalhouseKit > 0)) return false;
    for (var j = 0; j < r.cost.length; j++) {
      if ((p.inv[r.cost[j][0]] || 0) < r.cost[j][1]) return false;
    }
    return true;
  }
  B.canCraft = canCraft;

  function craft(state, id) {
    if (!canCraft(state, id)) return false;
    var p = state.player;
    var r = null;
    for (var i = 0; i < RECIPES.length; i++) if (RECIPES[i].id === id) r = RECIPES[i];
    for (var j = 0; j < r.cost.length; j++) p.inv[r.cost[j][0]] -= r.cost[j][1];
    if (id === 'pike') { p.pike = true; state.objectives.pike = true; }
    if (id === 'lantern') { p.lantern = true; p.lanternOn = true; state.objectives.lantern = true; }
    if (id === 'dressing') { p.inv.dressing++; state.objectives.dressing = true; }
    if (id === 'coalhouse') {
      p.coalhouseKit++;
      state.placement = { x: p.x, y: p.y, valid: false };
    }
    B.playSound('craft');
    return true;
  }
  B.craft = craft;

  /* Placement footprint follows the cursor, snapped to the 40 px grid. */
  function updatePlacement(state, wx, wy) {
    if (!state.placement) return;
    var gx = Math.floor(wx / 40) * 40 + 20, gy = Math.floor(wy / 40) * 40 + 20;
    state.placement.x = gx; state.placement.y = gy;
    state.placement.valid = isPlacementValid(state, gx, gy);
  }
  B.updatePlacement = updatePlacement;

  function isPlacementValid(state, x, y) {
    var p = state.player;
    if (Math.hypot(p.x - x, p.y - y) > 120) return false;
    if (!B.isWalkable(state.world, x, y)) return false;
    /* Footprint must be dry ground and clear of nodes and structures. */
    for (var ox = -28; ox <= 28; ox += 28) for (var oy = -28; oy <= 28; oy += 28) {
      if (!B.isWalkable(state.world, x + ox, y + oy)) return false;
    }
    for (var i = 0; i < state.world.nodes.length; i++) {
      var n = state.world.nodes[i];
      if (Math.hypot(n.x - x, n.y - y) < 44) return false;
    }
    if (state.coalhouse && Math.hypot(state.coalhouse.x - x, state.coalhouse.y - y) < 80) return false;
    return true;
  }
  B.isPlacementValid = isPlacementValid;

  function placeCoalhouse(state) {
    var pl = state.placement;
    if (!pl || !pl.valid) return false;
    state.player.coalhouseKit--;
    state.coalhouse = { x: pl.x, y: pl.y, hp: 120, fuel: 30, open: true, builtAt: state.elapsed };
    state.placement = null;
    state.score += 100;
    state.objectives.coalhouse = true;
    B.playSound('craft');
    state.floats.push({ x: pl.x, y: pl.y - 44, text: 'Coalhouse raised', life: 1.2, color: '#ffd76a' });
    return true;
  }
  B.placeCoalhouse = placeCoalhouse;
})();
