'use strict';
/* BRINEWICK coalhouse: fuel, shutters, refuelling, repair, drawing. */
(function () {
  var B = window.Brinewick = window.Brinewick || {};

  /* Fuel burn: open 1 fuel-second per second, shuttered 0.5. */
  function updateCoalhouse(state, dt) {
    var ch = state.coalhouse;
    if (!ch) return;
    if (ch.fuel > 0) {
      ch.fuel = Math.max(0, ch.fuel - (ch.open ? 1 : 0.5) * dt);
      if (ch.fuel <= 0) state.floats.push({ x: ch.x, y: ch.y - 44, text: 'Coalhouse dark', life: 1.2, color: '#9fb4bd' });
    }
  }
  B.updateCoalhouse = updateCoalhouse;

  /* R: within 72 px, one reed buys 25 fuel-seconds, capped at 150. */
  function refuel(state) {
    var ch = state.coalhouse, p = state.player;
    if (!ch) return false;
    if (Math.hypot(p.x - ch.x, p.y - ch.y) > 72) return false;
    if (p.inv.reed <= 0) return false;
    if (ch.fuel >= 150) return false;
    p.inv.reed--;
    ch.fuel = Math.min(150, ch.fuel + 25);
    state.objectives.fuel = true;
    B.playSound('fuel');
    state.floats.push({ x: ch.x, y: ch.y - 44, text: '+25 fuel', life: 0.8, color: '#ffd76a' });
    return true;
  }
  B.refuel = refuel;

  /* Q: toggle shutters between open (190 px) and shuttered (100 px). */
  function toggleShutters(state) {
    var ch = state.coalhouse;
    if (!ch) return false;
    ch.open = !ch.open;
    B.playSound('fuel');
    return true;
  }
  B.toggleShutters = toggleShutters;

  /* Enemies can destroy it; debris refunds nothing, rebuilding becomes available. */
  function destroyCoalhouse(state) {
    var ch = state.coalhouse;
    if (!ch) return;
    for (var i = 0; i < 18; i++) {
      state.particles.push({
        x: ch.x + (state.rng() - 0.5) * 50, y: ch.y + (state.rng() - 0.5) * 50,
        vx: (state.rng() - 0.5) * 120, vy: (state.rng() - 0.5) * 120,
        life: 0.8, max: 0.8, color: i % 2 ? '#8a6d2f' : '#5d4a26', size: 3
      });
    }
    state.coalhouse = null;
    state.objectives.coalhouse = false;
    state.floats.push({ x: ch.x, y: ch.y - 44, text: 'Coalhouse destroyed', life: 1.4, color: '#ff8a6a' });
  }
  B.destroyCoalhouse = destroyCoalhouse;

  function drawCoalhouse(ctx, state) {
    var ch = state.coalhouse;
    if (!ch) return;
    var cam = state.camera;
    var x = ch.x - cam.x, y = ch.y - cam.y;
    if (x < -80 || y < -80 || x > 1360 || y > 880) return;
    var lit = ch.fuel > 0;
    /* Ground shadow and stone base. */
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath(); ctx.ellipse(x, y + 30, 36, 10, 0, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#6b6250';
    ctx.fillRect(x - 32, y - 6, 64, 36);
    ctx.fillStyle = '#7d7462';
    ctx.fillRect(x - 32, y - 6, 64, 6);
    /* Timber walls with copper fasteners. */
    ctx.fillStyle = lit ? '#8a6d3f' : '#5d5238';
    ctx.fillRect(x - 28, y - 26, 56, 22);
    ctx.fillStyle = '#b87333';
    ctx.fillRect(x - 24, y - 22, 3, 3); ctx.fillRect(x + 21, y - 22, 3, 3);
    ctx.fillRect(x - 24, y - 10, 3, 3); ctx.fillRect(x + 21, y - 10, 3, 3);
    /* Shuttered doorway or open amber doorway. */
    if (ch.open) {
      ctx.fillStyle = lit ? '#ffb45a' : '#241a12';
      ctx.fillRect(x - 8, y - 20, 16, 20);
      ctx.fillStyle = 'rgba(255,180,90,0.5)';
      ctx.beginPath(); ctx.ellipse(x, y + 4, 14, 4, 0, 0, 6.29); ctx.fill();
    } else {
      ctx.fillStyle = '#4a3d24';
      ctx.fillRect(x - 8, y - 20, 16, 20);
      ctx.strokeStyle = '#2e2616'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x - 8, y - 14); ctx.lineTo(x + 8, y - 14); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x - 8, y - 8); ctx.lineTo(x + 8, y - 8); ctx.stroke();
    }
    /* Sloped roof with a coal chimney. */
    ctx.fillStyle = '#3d2f1e';
    ctx.beginPath();
    ctx.moveTo(x - 36, y - 24); ctx.lineTo(x, y - 44); ctx.lineTo(x + 36, y - 24);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#2a2115';
    ctx.fillRect(x + 14, y - 52, 8, 12);
    if (lit) {
      /* Ember glow in the chimney and a coal glow through the roof vent. */
      ctx.fillStyle = '#ff7a2a';
      ctx.beginPath(); ctx.arc(x + 18, y - 52, 3 + Math.sin(state.elapsed * 5) * 0.8, 0, 6.29); ctx.fill();
      ctx.fillStyle = 'rgba(255,150,60,0.85)';
      ctx.beginPath(); ctx.arc(x, y - 34, 3, 0, 6.29); ctx.fill();
    }
    /* Health bar above the structure. */
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(x - 24, y - 62, 48, 5);
    ctx.fillStyle = ch.hp > 60 ? '#7fe0a0' : ch.hp > 30 ? '#ffd76a' : '#e05252';
    ctx.fillRect(x - 24, y - 62, 48 * (ch.hp / 120), 5);
  }
  B.drawCoalhouse = drawCoalhouse;

  /* Placement preview: 64 x 64 footprint following the cursor. */
  function drawPlacement(ctx, state) {
    var pl = state.placement;
    if (!pl) return;
    var cam = state.camera;
    var x = pl.x - cam.x, y = pl.y - cam.y;
    ctx.fillStyle = pl.valid ? 'rgba(127,224,160,0.25)' : 'rgba(224,82,82,0.25)';
    ctx.fillRect(x - 32, y - 32, 64, 64);
    ctx.strokeStyle = pl.valid ? '#7fe0a0' : '#e05252';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.strokeRect(x - 32, y - 32, 64, 64);
    ctx.setLineDash([]);
    ctx.fillStyle = '#f2e8c9';
    ctx.font = '13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(pl.valid ? 'Click to raise the coalhouse' : 'Needs dry ground near Neri', x, y - 40);
  }
  B.drawPlacement = drawPlacement;
})();
