'use strict';
/* BRINEWICK day/night: 180-second cycle, light sources, darkness, rain and gusts. */
(function () {
  var B = window.Brinewick = window.Brinewick || {};
  var CYCLE = 180;
  B.CYCLE = CYCLE;

  /* Phase of a cycle second: day 0-90, dusk 90-120, night 120-165, dawn 165-180. */
  function getPhase(cycle) {
    if (cycle < 90) return 'day';
    if (cycle < 120) return 'dusk';
    if (cycle < 165) return 'night';
    return 'dawn';
  }
  B.getPhase = getPhase;

  function isRaining(cycle) { return cycle >= 105 && cycle < 150; }
  B.isRaining = isRaining;

  /* Two-second gust every ten seconds during rain: lantern radius 110 -> 70. */
  function isGusting(cycle) {
    if (!isRaining(cycle)) return false;
    return (cycle - 105) % 10 < 2;
  }
  B.isGusting = isGusting;

  /* Handle phase transitions: dusk warning, nightfall and dawn motifs, dawn count. */
  function updateCycle(state, prevCycle) {
    var cycle = state.elapsed % CYCLE;
    var phase = getPhase(cycle), prevPhase = getPhase(prevCycle);
    if (phase !== prevPhase) {
      if (phase === 'dusk') B.playSound('nightfall');
      if (phase === 'night') B.playSound('nightfall');
      if (phase === 'dawn') {
        B.playSound('dawn');
        state.nights++;
        state.score += 100;
        /* Enemies retreat at dawn. */
        for (var i = 0; i < state.enemies.length; i++) state.enemies[i].retreat = true;
        /* Victory check at a later dawn: day 3 survived with a lit coalhouse. */
        if (state.elapsed >= 540 && state.coalhouse && state.coalhouse.fuel > 0) B.endGame(state, true);
      }
    }
    state.phase = phase;
    state.cycle = cycle;
    state.day = Math.floor(state.elapsed / CYCLE) + 1;
  }
  B.updateCycle = updateCycle;

  /* Active light sources: coal tin 48, lantern 110 (70 in a gust), coalhouse 190/100. */
  function getLightSources(state) {
    var p = state.player, out = [];
    out.push({ x: p.x, y: p.y, r: 48, kind: 'tin' });
    if (p.lantern && p.lanternOn) {
      out.push({ x: p.x, y: p.y, r: isGusting(state.cycle) ? 70 : 110, kind: 'lantern' });
    }
    var ch = state.coalhouse;
    if (ch && ch.fuel > 0) {
      out.push({ x: ch.x, y: ch.y, r: ch.open ? 190 : 100, kind: 'coalhouse' });
    }
    return out;
  }
  B.getLightSources = getLightSources;

  /* Darkness mask: ambient tint by phase, holes cut at each light source. */
  var lightCanvas = null;
  function drawLighting(ctx, state) {
    if (!lightCanvas) {
      lightCanvas = document.createElement('canvas');
      lightCanvas.width = 1280; lightCanvas.height = 800;
    }
    var lc = lightCanvas.getContext('2d');
    var phase = state.phase;
    var alpha = phase === 'day' ? 0.10 : phase === 'dusk' ? 0.38 : phase === 'night' ? 0.74 : 0.26;
    var tint = phase === 'night' ? '10,42,52' : phase === 'dusk' ? '38,22,58' : phase === 'dawn' ? '64,38,44' : '30,52,48';
    lc.globalCompositeOperation = 'source-over';
    lc.clearRect(0, 0, 1280, 800);
    lc.fillStyle = 'rgba(' + tint + ',' + alpha + ')';
    lc.fillRect(0, 0, 1280, 800);
    lc.globalCompositeOperation = 'destination-out';
    var lights = getLightSources(state);
    var cam = state.camera;
    for (var i = 0; i < lights.length; i++) {
      var L = lights[i];
      var sx = L.x - cam.x, sy = L.y - cam.y;
      var flick = L.kind === 'coalhouse' ? 1 + Math.sin(state.elapsed * 3.1) * 0.03 : 1;
      var r = L.r * flick;
      var g = lc.createRadialGradient(sx, sy, r * 0.15, sx, sy, r);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(0.75, 'rgba(0,0,0,0.85)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lc.fillStyle = g;
      lc.beginPath(); lc.arc(sx, sy, r, 0, 6.29); lc.fill();
    }
    ctx.drawImage(lightCanvas, 0, 0);
    /* Warm amber wash inside the coalhouse clearing at night. */
    if (state.coalhouse && state.coalhouse.fuel > 0 && (phase === 'night' || phase === 'dusk')) {
      var ch = state.coalhouse;
      var cx = ch.x - cam.x, cy = ch.y - cam.y;
      var wg = ctx.createRadialGradient(cx, cy, 10, cx, cy, ch.open ? 190 : 100);
      wg.addColorStop(0, 'rgba(255,190,90,0.14)');
      wg.addColorStop(1, 'rgba(255,190,90,0)');
      ctx.fillStyle = wg;
      ctx.beginPath(); ctx.arc(cx, cy, ch.open ? 190 : 100, 0, 6.29); ctx.fill();
    }
  }
  B.drawLighting = drawLighting;

  /* Slanting rain during cycle seconds 105-150, with gust streaks. */
  function drawWeather(ctx, state) {
    if (!isRaining(state.cycle)) return;
    var gust = isGusting(state.cycle);
    var n = gust ? 130 : 80;
    var rng = B.makeRng(7 + Math.floor(state.elapsed * 30));
    ctx.strokeStyle = gust ? 'rgba(180,210,230,0.55)' : 'rgba(170,200,220,0.35)';
    ctx.lineWidth = 1;
    var slant = gust ? 14 : 8;
    for (var i = 0; i < n; i++) {
      var rx = rng() * 1280, ry = (rng() * 800 + state.elapsed * 420) % 800;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - slant, ry + 16);
      ctx.stroke();
    }
    if (gust) {
      ctx.fillStyle = 'rgba(220,235,245,0.10)';
      ctx.fillRect(0, 0, 1280, 800);
    }
  }
  B.drawWeather = drawWeather;
})();
