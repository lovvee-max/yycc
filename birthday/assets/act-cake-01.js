/* ============================================================
   第三幕：吹蜡烛
   有麦克风：对着麦克风吹，音量过阈值 → 火苗被吹歪 → 灭
   没麦克风：点一下火苗，同样吹灭
   全部灭 → 星空亮起 → 进入祝福卡
   ============================================================ */

(function () {
  "use strict";

  var B = window.BDAY;
  var $ = B.$;

  var refs = {};
  var candles = [];
  var total = 5;
  var litCount = 0;
  var running = false;
  var micMode = false;
  var rafId = null;
  var lastTs = 0;
  var lastSample = 0;
  var power = 0;        // 0~1，平滑后的风力
  var clock = 0;        // 累计秒数，给抖动用
  var blown = false;    // 已全部吹灭
  var skipTimer = null;

  var RMS_FULL = 0.25;  // 进度条满格对应的 rms

  /* ---------------- 蜡烛 ---------------- */

  function buildCandles() {
    refs.candles.innerHTML = "";
    candles = [];
    total = B.device.touch ? 3 : 5;
    blown = false;

    for (var i = 0; i < total; i++) {
      var c = B.el("div", "candle");
      var glow = B.el("span", "flame__glow");
      var flame = B.el("span", "flame");
      c.appendChild(glow);
      c.appendChild(flame);
      c.setAttribute("role", "button");
      c.setAttribute("tabindex", "0");
      c.setAttribute("aria-label", "吹灭这根蜡烛");

      (function (node, index) {
        node.addEventListener("click", function (e) {
          e.stopPropagation();
          blowOut(index);
        });
        node.addEventListener("keydown", function (e) {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            blowOut(index);
          }
        });
      })(c, i);

      refs.candles.appendChild(c);
      candles.push({ el: c, flame: flame, glow: glow, lit: true });
    }
    litCount = total;
  }

  function blowOut(index) {
    if (!running) return;
    var c = candles[index];
    if (!c || !c.lit) return;

    var r = c.el.getBoundingClientRect();
    var cx = r.left + r.width / 2;
    var cy = r.top;

    c.lit = false;
    c.el.classList.add("is-out");
    c.flame.style.transform = "";
    c.glow.style.opacity = "";
    litCount--;

    B.fx.smoke(cx, cy, 12);
    B.fx.sparks(cx, cy, 16);
    B.sfx.puff();
    B.setProgress("蜡烛 " + (total - litCount) + "/" + total);

    if (litCount <= 0) {
      allOut();
    } else {
      refs.hint.textContent = "还差 " + litCount + " 根，接着吹";
    }
  }

  /** 跳过：把剩下的蜡烛一口气全吹灭 */
  function skipCake() {
    if (!running) return;
    if (refs.barAct) refs.barAct.hidden = true;
    if (skipTimer) { clearTimeout(skipTimer); skipTimer = null; }
    for (var i = 0; i < candles.length; i++) {
      if (candles[i].lit) blowOut(i);
    }
  }

  function allOut() {
    if (blown) return;
    blown = true;
    running = false;

    refs.cake.classList.add("is-dim");
    refs.meter.classList.add("is-gone");
    document.body.classList.add("is-dawn");
    $("sky").classList.add("is-on");

    refs.hint.textContent = "全部吹灭了 —— 星亮起来了";
    B.setProgress("蜡烛 完成");

    var r = refs.cake.getBoundingClientRect();
    B.fx.sparks(r.left + r.width / 2, r.top - 10, 40);
    B.fx.rain(40);
    B.sfx.fanfare();

    setTimeout(function () {
      if (B.current() === "cake") B.go("card");
    }, 2600);
  }

  /* ---------------- 风力采样 ---------------- */

  function sample(ts) {
    var analyser = window.__bdayAnalyser;
    if (!analyser || !refs.meterFill) return 0;

    if (ts - lastSample < B.css.judgeMs) return power;
    lastSample = ts;

    var data = new Uint8Array(analyser.fftSize);
    analyser.getByteTimeDomainData(data);

    var sum = 0;
    for (var i = 0; i < data.length; i++) {
      var v = (data[i] - 128) / 128;
      sum += v * v;
    }
    var rms = Math.sqrt(sum / data.length);

    refs.meterFill.style.width = Math.min(100, (rms / RMS_FULL) * 100) + "%";

    if (rms > B.css.blowThreshold) return 1;
    return rms > B.css.blowThreshold * 0.3 ? 0.45 : 0;
  }

  /* ---------------- 主循环 ---------------- */

  function render() {
    if (power > 0.06) {
      var lean = power * 46;
      for (var i = 0; i < candles.length; i++) {
        var c = candles[i];
        if (!c.lit) continue;
        var wobble = Math.sin(clock * 16 + i) * 4;
        c.flame.style.transform =
          "rotate(" + (lean + wobble).toFixed(1) + "deg) scaleY(" + (1 - power * 0.22).toFixed(2) + ")";
        c.glow.style.opacity = String(Math.max(0.25, 1 - power * 0.55));
      }
      if (micMode) {
        refs.meterText.textContent = power > 0.55 ? "风来了，再加把劲" : "再吹大一点";
      }
    } else {
      for (var j = 0; j < candles.length; j++) {
        var d = candles[j];
        if (!d.lit) continue;
        d.flame.style.transform = "";
        d.glow.style.opacity = "";
      }
      refs.meterText.textContent = micMode ? "还在等一阵风" : "点一下火苗吹灭它";
    }
  }

  function tick(ts) {
    if (!running) return;
    var dt = lastTs ? Math.min((ts - lastTs) / 1000, 0.05) : 0.016;
    lastTs = ts;
    clock += dt;

    var target = micMode ? sample(ts) : 0;
    var ease = target > power ? 0.34 : 0.06;
    power += (target - power) * ease;

    if (micMode && power >= 0.92 && litCount > 0) {
      var next = null;
      for (var i = 0; i < candles.length; i++) {
        if (candles[i].lit) { next = i; break; }
      }
      if (next !== null) blowOut(next);
      power = 0.3;
    }

    render();
    rafId = requestAnimationFrame(tick);
  }

  /* ---------------- 对外 ---------------- */

  B.actCake = {
    init: function () {
      refs.candles = $("candles");
      refs.cake = $("cake");
      refs.hint = $("hint");
      refs.meter = $("meter");
      refs.meterFill = $("meterFill");
      refs.meterLine = $("meterLine");
      refs.meterText = $("meterText");
      refs.barAct = $("barAct");
      if (refs.barAct) refs.barAct.addEventListener("click", skipCake);
      buildCandles();
      return this;
    },

    enter: function () {
      micMode = !!(B.mic && B.mic.ok && window.__bdayAnalyser);

      refs.cake.classList.remove("is-dim");
      refs.meter.classList.remove("is-gone");
      document.body.classList.remove("is-dawn");
      $("sky").classList.remove("is-on");

      power = 0;
      clock = 0;
      lastSample = 0;
      lastTs = 0;
      refs.meterFill.style.width = "0%";

      // 阈值位置随可视宽度变化，进来先算一次
      var line = Math.min(100, (B.css.blowThreshold / RMS_FULL) * 100);
      refs.meterLine.style.left = line + "%";

      buildCandles();

      refs.hint.textContent = micMode
        ? "对着麦克风吹——手机凑近点，正常说话的音量不够"
        : "麦克风没开，点一下火苗也能吹灭";

      running = true;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(tick);

      // 吹不灭也别把人卡死：8 秒后给一个跳过按钮
      if (skipTimer) clearTimeout(skipTimer);
      if (refs.barAct) {
        refs.barAct.hidden = true;
        skipTimer = setTimeout(function () {
          if (!running || litCount <= 0) return;
          refs.barAct.textContent = "吹不灭？跳过这一步";
          refs.barAct.hidden = false;
        }, 8000);
      }
    },

    exit: function () {
      running = false;
      if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
      if (skipTimer) { clearTimeout(skipTimer); skipTimer = null; }
      if (refs.barAct) refs.barAct.hidden = true;
    },

    reset: function () {
      this.exit();
    },

    /** 调试用：直接吹灭一根 */
    forceOne: function () {
      for (var i = 0; i < candles.length; i++) {
        if (candles[i].lit) { blowOut(i); return; }
      }
    }
  };
})();