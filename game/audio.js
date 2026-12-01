'use strict';
/* BRINEWICK audio: six synthesized WebAudio sounds, no audio files. */
(function () {
  var B = window.Brinewick = window.Brinewick || {};
  var ctx = null, muted = false, unlocked = false;

  function unlockAudio() {
    if (unlocked) return;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      unlocked = true;
    } catch (e) { /* audio stays off */ }
  }
  B.unlockAudio = unlockAudio;

  function setMuted(m) { muted = m; }
  B.setMuted = setMuted;
  function isMuted() { return muted; }
  B.isMuted = isMuted;

  function tone(freq, dur, type, gain, when, slideTo) {
    if (!ctx || muted) return;
    var t0 = ctx.currentTime + (when || 0);
    var o = ctx.createOscillator();
    var g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(g); g.connect(ctx.destination);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }

  function noise(dur, gain, when, filterFreq) {
    if (!ctx || muted) return;
    var t0 = ctx.currentTime + (when || 0);
    var len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    var src = ctx.createBufferSource();
    src.buffer = buf;
    var f = ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = filterFreq || 1200;
    var g = ctx.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(ctx.destination);
    src.start(t0); src.stop(t0 + dur);
  }

  function playSound(name) {
    if (!ctx || muted) return;
    if (ctx.state === 'suspended') ctx.resume();
    switch (name) {
      case 'gather': /* three rising triangle notes, 440/550/660 Hz, 90 ms total */
        tone(440, 0.03, 'triangle', 0.18, 0);
        tone(550, 0.03, 'triangle', 0.18, 0.03);
        tone(660, 0.03, 'triangle', 0.18, 0.06);
        break;
      case 'craft': /* descending wooden taps, then a 220 Hz sine chime */
        noise(0.06, 0.22, 0, 900);
        noise(0.06, 0.18, 0.09, 700);
        tone(220, 0.35, 'sine', 0.2, 0.18);
        break;
      case 'hit': /* 60 ms filtered noise crack */
        noise(0.06, 0.3, 0, 2400);
        break;
      case 'hurt': /* sawtooth sweep 180 to 70 Hz over 180 ms */
        tone(180, 0.18, 'sawtooth', 0.22, 0, 70);
        break;
      case 'fuel': /* soft noise puff plus a metallic 900 Hz click */
        noise(0.12, 0.12, 0, 600);
        tone(900, 0.05, 'square', 0.08, 0.02);
        break;
      case 'nightfall': /* three-note sine motif, descending */
        tone(392, 0.28, 'sine', 0.16, 0);
        tone(330, 0.28, 'sine', 0.16, 0.26);
        tone(262, 0.4, 'sine', 0.16, 0.52);
        break;
      case 'dawn': /* three-note sine motif, ascending */
        tone(262, 0.28, 'sine', 0.16, 0);
        tone(330, 0.28, 'sine', 0.16, 0.26);
        tone(392, 0.4, 'sine', 0.16, 0.52);
        break;
    }
  }
  B.playSound = playSound;
})();
