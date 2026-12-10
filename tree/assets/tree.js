/* ============================================================
   圣诞树 — 独立页面逻辑
   挂饰点击点亮 → 集齐后树顶点亮 + 下雪加速 + 祝福出现
   无外部依赖，可单独双击打开，也可被生日页用 window.open 打开
   支持 URL 参数：?name=曹总&from=yc
   ============================================================ */

(function () {
  "use strict";

  /* ---------------- 可改配置区 ---------------- */

  var CFG = {
    // 挂饰：位置是相对树容器的百分比
    ornaments: [
      { x: 50, y: 16, c1: "#ff8a9b", c2: "#c81f3c" },
      { x: 39, y: 27, c1: "#8ad8ff", c2: "#1f74c8" },
      { x: 61, y: 29, c1: "#ffd98a", c2: "#d4881f" },
      { x: 30, y: 41, c1: "#b79bff", c2: "#5b2fc8" },
      { x: 50, y: 39, c1: "#9bffd0", c2: "#1fa87a" },
      { x: 70, y: 42, c1: "#ff9bd0", c2: "#c81f8c" },
      { x: 22, y: 60, c1: "#ffe28a", c2: "#c8961f" },
      { x: 44, y: 63, c1: "#8ad8ff", c2: "#2072c0" },
      { x: 66, y: 66, c1: "#ff8a8a", c2: "#c0283c" }
    ],
    name: "曹总",
    from: "yc",
    wishBig: "圣诞快乐，{name}",
    wishSmall: "—— {from} 敬上",
    // 粒子圣诞树：独立页面，点亮后从这里进去
    particleTree: {
      enabled: true,
      url: "../index.html",
      width: 1200,
      height: 860
    }
  };

  /* ---------------- 读取 URL 参数 ---------------- */

  var params = new URLSearchParams(location.search);
  if (params.get("name")) CFG.name = params.get("name");
  if (params.get("from")) CFG.from = params.get("from");

  CFG.wishBig = CFG.wishBig.replace("{name}", CFG.name);
  CFG.wishSmall = CFG.wishSmall.replace("{from}", CFG.from);

  /* ---------------- 元素 ---------------- */

  var $ = function (id) { return document.getElementById(id); };

  var canvas = $("fx");
  var ctx = canvas.getContext("2d");
  var treeEl = $("tree");
  var ornBox = $("ornaments");
  var barFill = $("barFill");
  var barText = $("barText");
  var hint = $("hint");
  var wish = $("wish");
  var ptreeBtn = $("ptreeBtn");

  $("headTitle").textContent = "给" + CFG.name + "的圣诞树";
  $("wishBig").textContent = CFG.wishBig;
  $("wishSmall").textContent = CFG.wishSmall;

  var items = [];
  var litCount = 0;
  var done = false;

  /* ---------------- 音效（Web Audio 现场合成） ---------------- */

  var audioOn = true;
  var actx = null;

  function unlock() {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!actx) actx = new AC();
    if (actx.state === "suspended") actx.resume();
    return actx.state === "running" ? actx : null;
  }

  function tone(freq, dur, gain, type, delay) {
    var ac = unlock();
    if (!ac || !audioOn) return;
    var t = ac.currentTime + (delay || 0);
    var osc = ac.createOscillator();
    var g = ac.createGain();
    osc.type = type || "triangle";
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain || 0.1, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(ac.destination);
    osc.start(t);
    osc.stop(t + dur + 0.03);
  }

  function chime(step) {
    // 五声音阶上行，点得越多越高
    var scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51, 1567.98];
    var f = scale[Math.min(step, scale.length - 1)];
    tone(f, 0.7, 0.1, "triangle");
    tone(f * 2, 0.4, 0.035, "sine", 0.01);
  }

  function fanfare() {
    [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach(function (f, i) {
      tone(f, 0.95, 0.085, "triangle", i * 0.11);
    });
  }

  /* ---------------- 画布：雪 + 火花 ---------------- */

  var flakes = [];
  var sparks = [];
  var rafId = null;
  var lastTs = 0;
  var windX = 0;

  function sizeCanvas() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(window.innerWidth * dpr));
    canvas.height = Math.max(1, Math.round(window.innerHeight * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    seedSnow();
  }

  function seedSnow() {
    var w = window.innerWidth, h = window.innerHeight;
    var want = Math.round((w * h) / 24000);
    want = Math.max(40, Math.min(140, want));
    flakes = [];
    for (var i = 0; i < want; i++) {
      flakes.push({
        x: Math.random() * w,
        y: Math.random() * h,
        r: 0.8 + Math.random() * 2.4,
        vy: 14 + Math.random() * 42,
        vx: (Math.random() - 0.5) * 12,
        a: 0.25 + Math.random() * 0.6,
        sw: Math.random() * Math.PI * 2
      });
    }
  }

  function burst(x, y, color) {
    for (var i = 0; i < 22; i++) {
      var ang = Math.random() * Math.PI * 2;
      var spd = 70 + Math.random() * 220;
      sparks.push({
        x: x, y: y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 40,
        life: 0,
        max: 0.6 + Math.random() * 0.6,
        size: 1.6 + Math.random() * 2.6,
        color: Math.random() < 0.35 ? "#ffffff" : color
      });
    }
  }

  function loop(ts) {
    var dt = lastTs ? Math.min((ts - lastTs) / 1000, 0.05) : 0.016;
    lastTs = ts;

    var w = window.innerWidth, h = window.innerHeight;
    ctx.clearRect(0, 0, w, h);

    // 雪
    var speedMul = done ? 2.1 : 1;
    windX = Math.sin(ts / 2600) * 16;

    for (var i = 0; i < flakes.length; i++) {
      var f = flakes[i];
      f.sw += dt * 1.6;
      f.x += (f.vx + windX + Math.sin(f.sw) * 10) * dt;
      f.y += f.vy * speedMul * dt;

      if (f.y > h + 6) { f.y = -8; f.x = Math.random() * w; }
      if (f.x > w + 6) f.x = -6;
      if (f.x < -6) f.x = w + 6;

      ctx.beginPath();
      ctx.globalAlpha = f.a;
      ctx.fillStyle = "#eaf6ff";
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 火花
    for (var j = sparks.length - 1; j >= 0; j--) {
      var s = sparks[j];
      s.life += dt;
      if (s.life >= s.max) { sparks.splice(j, 1); continue; }
      s.vy += 260 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      ctx.beginPath();
      ctx.globalAlpha = 1 - s.life / s.max;
      ctx.fillStyle = s.color;
      ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    rafId = requestAnimationFrame(loop);
  }

  /* ---------------- 挂饰 ---------------- */

  function buildOrnaments() {
    ornBox.innerHTML = "";
    items = [];

    CFG.ornaments.forEach(function (data, i) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "ornament";
      btn.style.left = data.x + "%";
      btn.style.top = data.y + "%";
      btn.style.setProperty("--c1", data.c1);
      btn.style.setProperty("--c2", data.c2);
      btn.style.setProperty("--glow", hexToRgba(data.c1, 0.8));
      btn.style.setProperty("--glow-soft", hexToRgba(data.c1, 0.34));
      btn.setAttribute("aria-label", "点亮第 " + (i + 1) + " 颗挂饰");

      var cap = document.createElement("span");
      cap.className = "ornament__cap";
      var ball = document.createElement("span");
      ball.className = "ornament__ball";
      btn.appendChild(cap);
      btn.appendChild(ball);

      btn.addEventListener("click", function () { light(btn, i); });

      ornBox.appendChild(btn);
      items.push({ el: btn, data: data, lit: false });
    });
  }

  function hexToRgba(hex, a) {
    var h = hex.replace("#", "");
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    return "rgba(" + ((n >> 16) & 255) + "," + ((n >> 8) & 255) + "," + (n & 255) + "," + a + ")";
  }

  function light(el, index) {
    var item = items[index];
    if (!item || item.lit) return;

    item.lit = true;
    litCount++;
    el.classList.add("is-lit", "is-pop");
    setTimeout(function () { el.classList.remove("is-pop"); }, 460);

    var r = el.getBoundingClientRect();
    burst(r.left + r.width / 2, r.top + r.height / 2, item.data.c1);
    chime(litCount - 1);

    updateBar();

    if (litCount === items.length) finish();
  }

  function updateBar() {
    var total = items.length;
    barFill.style.width = Math.round((litCount / total) * 100) + "%";
    barText.textContent = litCount + " / " + total;

    if (litCount > 0 && litCount < total) {
      hint.textContent = "还差 " + (total - litCount) + " 颗";
    }
  }

  function finish() {
    if (done) return;
    done = true;

    treeEl.classList.add("is-done");
    hint.style.opacity = "0";
    setTimeout(function () { hint.hidden = true; }, 400);
    wish.hidden = false;

    // 粒子树入口，等收尾动画走完再露出来
    if (ptreeBtn && CFG.particleTree.enabled) {
      setTimeout(function () { ptreeBtn.hidden = false; }, 1200);
    }

    fanfare();

    // 树顶一大把光
    var star = $("star").getBoundingClientRect();
    burst(star.left + star.width / 2, star.top + star.height / 2, "#ffd76a");

    // 连着几波，营造下雪变大的感觉
    var w = window.innerWidth;
    for (var k = 0; k < 4; k++) {
      setTimeout(function () {
        for (var m = 0; m < 3; m++) {
          burst(w * (0.2 + Math.random() * 0.6), window.innerHeight * 0.4, "#ffe9a8");
        }
      }, 260 * (k + 1));
    }
  }

  /* ---------------- 尺寸变化 ---------------- */

  window.addEventListener("resize", sizeCanvas);

  document.addEventListener("visibilitychange", function () {
    if (document.hidden) {
      if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
    } else if (!rafId) {
      lastTs = 0;
      rafId = requestAnimationFrame(loop);
    }
  });

  // 第一次交互再解锁音频，浏览器才认
  document.addEventListener("pointerdown", function once() {
    unlock();
    document.removeEventListener("pointerdown", once);
  }, { once: true });

  /* ---------------- 粒子树入口 ---------------- */

  if (ptreeBtn) {
    ptreeBtn.addEventListener("click", function () {
      var cfg = CFG.particleTree;
      if (!cfg.enabled) return;
      var q = "?name=" + encodeURIComponent(CFG.name) + "&from=" + encodeURIComponent(CFG.from);
      var win = null;
      try {
        win = window.open(
          cfg.url + q,
          "ptree",
          "width=" + cfg.width + ",height=" + cfg.height + ",scrollbars=yes,resizable=yes"
        );
      } catch (e) { win = null; }

      if (!win || win.closed) {
        // 弹窗被拦：退而求其次，直接在当前标签打开
        location.href = cfg.url + q;
        return;
      }
      try { win.opener = null; } catch (e) {}
    });
  }

  /* ---------------- 启动 ---------------- */

  sizeCanvas();
  buildOrnaments();
  updateBar();

  if (items.length === 0) {
    hint.textContent = "没有配置挂饰";
  }

  rafId = requestAnimationFrame(loop);
})();