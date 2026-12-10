/* ============================================================
   音效（Web Audio 现场合成，无音频文件）
   ============================================================ */

(function () {
  "use strict";

  var PX = window.PX;

  var ctx = null, master = null, enabled = true;
  var supported = !!(window.AudioContext || window.webkitAudioContext);

  function unlock() {
    if (!supported) return null;
    if (!ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.85;
      master.connect(ctx.destination);
    }
    if (ctx.state === "suspended") ctx.resume();
    return ctx.state === "running" ? ctx : null;
  }

  function tone(freq, dur, gain, type, delay) {
    var ac = unlock();
    if (!ac || !enabled) return;
    var t = ac.currentTime + (delay || 0);
    var osc = ac.createOscillator();
    var g = ac.createGain();
    osc.type = type || "sine";
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain || 0.08, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.03);
  }

  function noise(dur, gain, type, freq) {
    var ac = unlock();
    if (!ac || !enabled) return;
    var len = Math.ceil(ac.sampleRate * dur);
    var buf = ac.createBuffer(1, len, ac.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.2);
    }
    var src = ac.createBufferSource();
    src.buffer = buf;
    var f = ac.createBiquadFilter();
    f.type = type || "bandpass";
    f.frequency.value = freq || 1200;
    var g = ac.createGain();
    g.gain.value = gain || 0.2;
    src.connect(f).connect(g).connect(master);
    src.start();
  }

  PX.audio = {
    supported: supported,
    unlock: unlock,
    setEnabled: function (on) {
      enabled = !!on;
      if (master && ctx) master.gain.setTargetAtTime(on ? 0.85 : 0, ctx.currentTime, 0.05);
    },
    enabled: function () { return enabled; },

    pop: function (pitch) {
      noise(0.08, 0.25, "highpass", 800);
      var base = 520 + (pitch || 0) * 40;
      tone(base, 0.14, 0.12, "sine");
      tone(base * 0.5, 0.16, 0.08, "sine", 0.02);
    },
    puff: function () {
      noise(0.5, 0.18, "lowpass", 900);
      tone(220, 0.4, 0.05, "sine");
    },
    ding: function (step) {
      var f = 880 * Math.pow(2, (step || 0) / 12);
      tone(f, 0.5, 0.09, "triangle");
      tone(f * 2, 0.3, 0.04, "sine", 0.02);
    },
    whoosh: function () {
      noise(0.55, 0.12, "bandpass", 700);
    },
    fanfare: function () {
      [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach(function (f, i) {
        tone(f, 0.9, 0.08, "triangle", i * 0.1);
      });
    }
  };
})();