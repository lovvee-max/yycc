/* ============================================================
   曹总生日 — 底座
   提供：参数读取、事件总线、DOM 工具、音效合成、彩纸/烟雾/光点画布
   全局：window.BDAY
   ============================================================ */

(function () {
  "use strict";

  var BDAY = (window.BDAY = {});

  /* ---------------- 参数 ---------------- */

  function readCssNumber(name, fallback) {
    try {
      var v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
      var n = parseFloat(v);
      return isNaN(n) ? fallback : n;
    } catch (e) {
      return fallback;
    }
  }

  BDAY.css = {
    spawnMs: readCssNumber("--spawn-ms", 1100),
    risePx: readCssNumber("--rise-px", 62),
    swayPx: readCssNumber("--sway-px", 26),
    judgeMs: readCssNumber("--judge-ms", 80),
    blowThreshold: readCssNumber("--blow-threshold", 0.16)
  };

  BDAY.isMobile = window.matchMedia("(max-width: 640px)").matches;
  BDAY.reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------------- 事件总线 ---------------- */

  var handlers = {};

  BDAY.on = function (name, fn) {
    (handlers[name] = handlers[name] || []).push(fn);
    return fn;
  };

  BDAY.off = function (name, fn) {
    var list = handlers[name];
    if (!list) return;
    var i = list.indexOf(fn);
    if (i > -1) list.splice(i, 1);
  };

  BDAY.emit = function (name, data) {
    var list = handlers[name];
    if (!list) return;
    list.slice().forEach(function (fn) {
      try { fn(data); } catch (e) { console.error("[bday] handler error in " + name, e); }
    });
  };

  /* ---------------- DOM 工具 ---------------- */

  BDAY.$ = function (id) { return document.getElementById(id); };

  BDAY.el = function (tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  };

  BDAY.clamp = function (v, lo, hi) { return Math.max(lo, Math.min(hi, v)); };

  BDAY.wait = function (ms) {
    return new Promise(function (r) { setTimeout(r, ms); });
  };

  /* ---------------- 音效（Web Audio 现场合成，无音频文件） ---------------- */

  var audio = {
    ctx: null,
    master: null,
    enabled: true,
    supported: !!(window.AudioContext || window.webkitAudioContext)
  };

  BDAY.audio = audio;

  audio.unlock = function () {
    if (!audio.supported) return Promise.resolve(false);
    if (!audio.ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      audio.ctx = new AC();
      audio.master = audio.ctx.createGain();
      audio.master.gain.value = 0.9;
      audio.master.connect(audio.ctx.destination);
    }
    var resume = audio.ctx.state === "suspended" ? audio.ctx.resume() : Promise.resolve();
    return resume.then(function () {
      return audio.ctx.state === "running";
    });
  };

  audio.setEnabled = function (on) {
    audio.enabled = !!on;
    if (audio.master) {
      audio.master.gain.setTargetAtTime(on ? 0.9 : 0, audio.ctx.currentTime, 0.05);
    }
  };

  function ctxIfOn() {
    return audio.enabled && audio.ctx && audio.ctx.state === "running" ? audio.ctx : null;
  }

  function noiseBuffer(ac, seconds, curve) {
    var len = Math.ceil(ac.sampleRate * seconds);
    var buf = ac.createBuffer(1, len, ac.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) {
      var k = 1 - i / len;
      d[i] = (Math.random() * 2 - 1) * Math.pow(k, curve || 2);
    }
    return buf;
  }

  function tone(ac, opts) {
    var t0 = ac.currentTime + (opts.delay || 0);
    var osc = ac.createOscillator();
    var g = ac.createGain();
    osc.type = opts.type || "sine";
    osc.frequency.setValueAtTime(opts.freq, t0);
    if (opts.to) osc.frequency.exponentialRampToValueAtTime(opts.to, t0 + (opts.dur || 0.2));
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(opts.gain || 0.12, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + (opts.dur || 0.2));
    osc.connect(g).connect(audio.master);
    osc.start(t0);
    osc.stop(t0 + (opts.dur || 0.2) + 0.02);
  }

  BDAY.sfx = {
    /** 气球爆掉 */
    pop: function (pitch) {
      var ac = ctxIfOn();
      if (!ac) return;
      var t = ac.currentTime;
      var src = ac.createBufferSource();
      src.buffer = noiseBuffer(ac, 0.07, 2.8);
      var g = ac.createGain();
      g.gain.value = 0.3;
      src.connect(g).connect(audio.master);
      src.start(t);

      var base = 520 + (pitch || 0) * 48;
      tone(ac, { freq: base, to: base * 0.4, dur: 0.12, gain: 0.16, type: "sine" });
    },

    /** 吹灭一根蜡烛 */
    puff: function () {
      var ac = ctxIfOn();
      if (!ac) return;
      var src = ac.createBufferSource();
      src.buffer = noiseBuffer(ac, 0.5, 1.4);
      var filter = ac.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(1800, ac.currentTime);
      filter.frequency.exponentialRampToValueAtTime(420, ac.currentTime + 0.4);
      var g = ac.createGain();
      g.gain.setValueAtTime(0.24, ac.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.5);
      src.connect(filter).connect(g).connect(audio.master);
      src.start();
    },

    /** 叮：确认 / 翻牌 */
    ding: function (pitch) {
      var ac = ctxIfOn();
      if (!ac) return;
      var f = 880 * Math.pow(2, (pitch || 0) / 12);
      tone(ac, { freq: f, dur: 0.5, gain: 0.1, type: "triangle" });
      tone(ac, { freq: f * 2, dur: 0.3, gain: 0.045, type: "sine", delay: 0.02 });
    },

    /** 许愿完成的上行琶音 */
    fanfare: function () {
      var ac = ctxIfOn();
      if (!ac) return;
      [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98].forEach(function (f, i) {
        tone(ac, { freq: f, dur: 0.9, gain: 0.085, type: "triangle", delay: i * 0.1 });
      });
      tone(ac, { freq: 130.81, dur: 1.6, gain: 0.06, type: "sine", delay: 0.2 });
    },

    /** 拆礼盒：沙沙 + 一声亮 */
    unbox: function () {
      var ac = ctxIfOn();
      if (!ac) return;
      var src = ac.createBufferSource();
      src.buffer = noiseBuffer(ac, 0.35, 1.2);
      var bp = ac.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = 1400;
      bp.Q.value = 0.9;
      var g = ac.createGain();
      g.gain.value = 0.16;
      src.connect(bp).connect(g).connect(audio.master);
      src.start();
      tone(ac, { freq: 1046.5, dur: 0.7, gain: 0.075, type: "sine", delay: 0.12 });
    },

    /** 进入新一幕的轻提示 */
    whoosh: function () {
      var ac = ctxIfOn();
      if (!ac) return;
      var src = ac.createBufferSource();
      src.buffer = noiseBuffer(ac, 0.6, 1.6);
      var bp = ac.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(320, ac.currentTime);
      bp.frequency.exponentialRampToValueAtTime(2600, ac.currentTime + 0.45);
      bp.Q.value = 1.2;
      var g = ac.createGain();
      g.gain.setValueAtTime(0.0001, ac.currentTime);
      g.gain.exponentialRampToValueAtTime(0.1, ac.currentTime + 0.1);
      g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.6);
      src.connect(bp).connect(g).connect(audio.master);
      src.start();
    }
  };

  /* ---------------- 画布：彩纸 / 烟雾 / 光点 ---------------- */

  var canvas, ctx2d, parts = [], rafId = null, lastTs = 0;
  var PALETTE = ["#ff5fa2", "#ffd76a", "#7ee0ff", "#b48bff", "#ff9a5f", "#ffffff", "#ffd0e4"];

  function sizeCanvas() {
    if (!canvas) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(window.innerWidth * dpr));
    canvas.height = Math.max(1, Math.round(window.innerHeight * dpr));
    ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function loop(ts) {
    var dt = lastTs ? Math.min((ts - lastTs) / 1000, 0.05) : 0.016;
    lastTs = ts;
    var w = window.innerWidth, h = window.innerHeight;

    ctx2d.clearRect(0, 0, w, h);

    for (var i = parts.length - 1; i >= 0; i--) {
      var p = parts[i];
      p.life += dt;
      if (p.life >= p.max) { parts.splice(i, 1); continue; }

      var k = p.life / p.max;

      if (p.kind === "confetti") {
        p.vy += 780 * dt;
        p.vx *= 0.988;
        p.vx += p.drift * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.y > h + 40) { parts.splice(i, 1); continue; }
        p.rot += p.spin * dt;
        ctx2d.save();
        ctx2d.globalAlpha = 1 - Math.pow(k, 3);
        ctx2d.translate(p.x, p.y);
        ctx2d.rotate(p.rot);
        ctx2d.fillStyle = p.color;
        ctx2d.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        ctx2d.restore();
      } else if (p.kind === "smoke") {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy -= 26 * dt;
        p.vx += Math.sin(p.life * 3 + p.seed) * 14 * dt;
        ctx2d.beginPath();
        ctx2d.globalAlpha = (1 - k) * 0.5;
        ctx2d.fillStyle = p.color;
        ctx2d.arc(p.x, p.y, p.size * (1 + k * 2.6), 0, Math.PI * 2);
        ctx2d.fill();
        ctx2d.globalAlpha = 1;
      } else if (p.kind === "spark") {
        p.vy += 220 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        ctx2d.beginPath();
        ctx2d.globalAlpha = 1 - k;
        ctx2d.fillStyle = p.color;
        ctx2d.arc(p.x, p.y, p.size * (1 - k * 0.6), 0, Math.PI * 2);
        ctx2d.fill();
        ctx2d.globalAlpha = 1;
      }
    }

    if (parts.length === 0) {
      rafId = null;
      return;
    }
    rafId = requestAnimationFrame(loop);
  }

  function kick() {
    if (rafId) return;
    lastTs = 0;
    rafId = requestAnimationFrame(loop);
  }

  BDAY.fx = {
    init: function (canvasId) {
      canvas = document.getElementById(canvasId);
      ctx2d = canvas.getContext("2d");
      sizeCanvas();
      window.addEventListener("resize", sizeCanvas);
      document.addEventListener("visibilitychange", function () {
        if (document.hidden) {
          if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
        } else if (parts.length) {
          kick();
        }
      });
    },

    confetti: function (x, y, count, spread) {
      count = count || 34;
      spread = spread || 1;
      for (var i = 0; i < count; i++) {
        var ang = Math.random() * Math.PI * 2;
        var spd = (110 + Math.random() * 330) * spread;
        parts.push({
          kind: "confetti",
          x: x, y: y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 110,
          drift: (Math.random() - 0.5) * 120,
          life: 0, max: 1.5 + Math.random() * 1.3,
          size: 4 + Math.random() * 6,
          spin: (Math.random() - 0.5) * 14,
          rot: Math.random() * Math.PI,
          color: PALETTE[Math.floor(Math.random() * PALETTE.length)]
        });
      }
      kick();
    },

    /** 从屏幕顶部撒一把 */
    rain: function (count) {
      count = count || 90;
      var w = window.innerWidth;
      for (var i = 0; i < count; i++) {
        parts.push({
          kind: "confetti",
          x: Math.random() * w,
          y: -20 - Math.random() * 160,
          vx: (Math.random() - 0.5) * 90,
          vy: 60 + Math.random() * 150,
          drift: (Math.random() - 0.5) * 90,
          life: 0, max: 3.2 + Math.random() * 1.6,
          size: 4 + Math.random() * 6,
          spin: (Math.random() - 0.5) * 12,
          rot: Math.random() * Math.PI,
          color: PALETTE[Math.floor(Math.random() * PALETTE.length)]
        });
      }
      kick();
    },

    smoke: function (x, y, count) {
      count = count || 10;
      for (var i = 0; i < count; i++) {
        parts.push({
          kind: "smoke",
          x: x + (Math.random() - 0.5) * 6,
          y: y,
          vx: (Math.random() - 0.5) * 24,
          vy: -16 - Math.random() * 30,
          seed: Math.random() * 6,
          life: 0, max: 1.1 + Math.random() * 0.9,
          size: 4 + Math.random() * 4,
          color: "rgba(226, 222, 235, 1)"
        });
      }
      kick();
    },

    sparks: function (x, y, count) {
      count = count || 26;
      var colors = ["#ffd76a", "#fff6c9", "#ffb347", "#ffffff"];
      for (var i = 0; i < count; i++) {
        var ang = Math.random() * Math.PI * 2;
        var spd = 60 + Math.random() * 240;
        parts.push({
          kind: "spark",
          x: x, y: y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 60,
          life: 0, max: 0.7 + Math.random() * 0.7,
          size: 1.5 + Math.random() * 2.6,
          color: colors[Math.floor(Math.random() * colors.length)]
        });
      }
      kick();
    },

    clear: function () {
      parts.length = 0;
      if (ctx2d) ctx2d.clearRect(0, 0, canvas.width, canvas.height);
    }
  };

  /* ---------------- 全屏 ---------------- */

  BDAY.fullscreen = {
    supported: !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen),
    isOn: function () {
      return !!(document.fullscreenElement || document.webkitFullscreenElement);
    },
    request: function () {
      var el = document.documentElement;
      var fn = el.requestFullscreen || el.webkitRequestFullscreen;
      if (!fn) return Promise.resolve(false);
      var r = fn.call(el);
      if (r && typeof r.then === "function") {
        return r.then(function () { return true; }).catch(function () { return false; });
      }
      return Promise.resolve(BDAY.fullscreen.isOn());
    }
  };

  /* ---------------- 气球贴纸（礼物照片） ---------------- */

  BDAY.stickers = {
    /** 只放第 2、第 4 个字的气球上，其余气球留空更干净 */
    slots: [1, 3],
    path: function (n) { return "assets/gift-" + n + ".jpg"; },
    findSlot: function (charIndex) {
      var i = BDAY.stickers.slots.indexOf(charIndex);
      return i > -1 ? i + 1 : 0;
    },
    get wishCount() { return BDAY.stickers.slots.length; }
  };

  /* ---------------- 设备判定 ---------------- */

  BDAY.device = {
    micSupported: !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia),
    secureContext: !!(window.isSecureContext || location.protocol === "file:"),
    touch: window.matchMedia("(hover: none) and (pointer: coarse)").matches
  };
})();