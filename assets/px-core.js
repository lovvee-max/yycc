/* ============================================================
   粒子引擎
   - 一片粒子，靠"换目标点"变形
   - 直接写 ImageData，比一万次 fillRect 快
   - 形状由 px-shapes.js 采样得到
   ============================================================ */

(function () {
  "use strict";

  var PX = (window.PX = {});

  /* ---------------- 基础 ---------------- */

  var canvas, ctx, img, u32;
  var W = 1, H = 1;

  PX.N = 10000;

  var px, py, vx, vy, tx, ty, col, colDim, btx, bty;
  var spring = 13;
  var damp = 4.2;
  var turbulence = 1;

  var handlers = {};
  PX.on = function (n, fn) { (handlers[n] = handlers[n] || []).push(fn); return fn; };
  PX.emit = function (n, d) {
    (handlers[n] || []).forEach(function (fn) {
      try { fn(d); } catch (e) { console.error("[px] " + n, e); }
    });
  };

  PX.clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };

  /* ---------------- 颜色 ---------------- */

  function rgb(r, g, b) {
    return (255 << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255);
  }
  PX.rgb = rgb;
  PX.dim = dim;

  function dim(c, f) {
    var r = c & 255, g = (c >> 8) & 255, b = (c >> 16) & 255;
    return rgb(Math.round(r * f), Math.round(g * f), Math.round(b * f)) | (255 << 24);
  }

  /* ---------------- 初始化 ---------------- */

  PX.init = function (canvasEl, count) {
    canvas = canvasEl;
    ctx = canvas.getContext("2d", { alpha: false });
    if (count) PX.N = count;

    var n = PX.N;
    px = new Float32Array(n); py = new Float32Array(n);
    vx = new Float32Array(n); vy = new Float32Array(n);
    tx = new Float32Array(n); ty = new Float32Array(n);
    btx = new Float32Array(n); bty = new Float32Array(n);
    col = new Uint32Array(n); colDim = new Uint32Array(n);

    PX.pos = px; PX.vel = vx; PX.velY = vy; PX.target = tx;

    resize();
    window.addEventListener("resize", resize);

    // 初始撒在中心一小片
    for (var i = 0; i < n; i++) {
      px[i] = W / 2 + (Math.random() - 0.5) * 40;
      py[i] = H / 2 + (Math.random() - 0.5) * 40;
      col[i] = rgb(200, 200, 220);
      colDim[i] = dim(col[i], 0.45);
    }

    requestAnimationFrame(tick);
  };

  function resize() {
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = W;
    canvas.height = H;
    img = ctx.createImageData(W, H);
    u32 = new Uint32Array(img.data.buffer);
    PX.W = W; PX.H = H;
    PX.emit("resize", { w: W, h: H });
  }
  PX.resize = resize;

  /* ---------------- 形状 ---------------- */

  var currentShape = null;

  /**
   * 切换形态
   * @param {Object} shape  { pts:Float32Array(N*2), colors:Uint32Array(N), groups:[...] }
   * @param {Object} opt    { scatter:0..1 先炸散再聚, fade:0..1 }
   */
  PX.setShape = function (shape, opt) {
    opt = opt || {};
    currentShape = shape;
    var n = PX.N;
    var base = Math.min(W, H);
    var cx0 = W / 2, cy0 = H / 2;

    for (var i = 0; i < n; i++) {
      // 形状是单位坐标，这里换成屏幕像素
      tx[i] = cx0 + shape.pts[i * 2] * base;
      ty[i] = cy0 + shape.pts[i * 2 + 1] * base;
      btx[i] = tx[i]; bty[i] = ty[i];
      col[i] = shape.colors[i];
      colDim[i] = dim(col[i], 0.42);

      if (opt.scatter) {
        var a = Math.random() * Math.PI * 2;
        var s = (60 + Math.random() * 260) * opt.scatter;
        vx[i] += Math.cos(a) * s;
        vy[i] += Math.sin(a) * s;
      }
    }
    if (opt.teleport) {
      for (var j = 0; j < n; j++) { px[j] = tx[j]; py[j] = ty[j]; vx[j] = 0; vy[j] = 0; }
    }
    PX.groups = shape.groups || [];
  };

  PX.currentShape = function () { return currentShape; };

  /* ---------------- 局部操作 ---------------- */

  /** 让一段粒子炸开（用于戳气球、点火苗） */
  PX.burst = function (start, end, power) {
    power = power || 1;
    for (var i = start; i < end; i++) {
      var a = Math.random() * Math.PI * 2;
      var s = (80 + Math.random() * 260) * power;
      vx[i] += Math.cos(a) * s;
      vy[i] += Math.sin(a) * s - 40 * power;
    }
  };

  /** 把一段粒子"熄灭"：目标点改成散开的位置，颜色压暗 */
  PX.disperse = function (start, end, cx, cy, radius) {
    for (var i = start; i < end; i++) {
      var a = Math.random() * Math.PI * 2;
      var r = radius * (0.5 + Math.random());
      tx[i] = cx + Math.cos(a) * r;
      ty[i] = cy + Math.sin(a) * r;
      col[i] = dim(col[i], 0.35);
      colDim[i] = dim(col[i], 0.2);
    }
  };

  /** 让一段粒子变亮（点亮挂饰） */
  PX.brighten = function (start, end, color) {
    for (var i = start; i < end; i++) {
      col[i] = color;
      colDim[i] = dim(color, 0.6);
    }
  };


  /** 给一段粒子换颜色（dimmer 为 0 时按原色算光晕） */
  PX.tint = function (start, end, color, dimColor) {
    var dc = dimColor || dim(color, 0.5);
    for (var i = start; i < end; i++) {
      col[i] = color;
      colDim[i] = dc;
    }
  };

  PX.setTurbulence = function (v) { turbulence = v; };

  PX.pause = function () { paused = true; };
  PX.resume = function () { paused = false; last = 0; };

  /** 冻结：停止计算与重绘，画布保持当前画面 */
  PX.freeze = function (on) { frozen = !!on; last = 0; };

  /** 落雪模式：粒子从上往下飘，用来在黑场里先出一层细碎的光 */
  PX.snow = function (on) {
    snowing = !!on;
    frozen = false;
    if (on) {
      // 银河树那边的落粒子偏冷、偏细、有远近感，这里往那个方向靠
      var palette = [
        PX.rgb(255, 255, 255), PX.rgb(235, 245, 255),
        PX.rgb(200, 225, 255), PX.rgb(180, 210, 255)
      ];
      if (!snowVel) { snowVel = new Float32Array(PX.N); snowPh = new Float32Array(PX.N); }
      for (var i = 0; i < PX.N; i++) {
        px[i] = Math.random() * W;
        py[i] = Math.random() * H - H;
        tx[i] = px[i]; ty[i] = py[i];
        snowPh[i] = Math.random() * Math.PI * 2;

        // 三层远近：近的快且亮，远的慢且暗
        var layer = Math.random();
        var spd, alpha;
        if (layer < 0.2) { spd = 55 + Math.random() * 55; alpha = 0.75 + Math.random() * 0.25; }
        else if (layer < 0.6) { spd = 26 + Math.random() * 30; alpha = 0.4 + Math.random() * 0.3; }
        else { spd = 10 + Math.random() * 16; alpha = 0.15 + Math.random() * 0.22; }

        snowVel[i] = spd;
        var c = palette[Math.floor(Math.random() * palette.length)];
        col[i] = dim(c, alpha);
        colDim[i] = dim(c, alpha * 0.35);
      }
    }
  };

  PX.isSnowing = function () { return snowing; };

  /** 全部飞出屏幕：目标点设到屏幕外远处，画面最后变成纯黑 */
  PX.blowAway = function () {
    var cx = W / 2, cy = H / 2;
    var far = Math.max(W, H) * 1.6;
    for (var i = 0; i < PX.N; i++) {
      var dx = px[i] - cx, dy = py[i] - cy;
      var len = Math.sqrt(dx * dx + dy * dy);
      if (len < 8) {
        var ang = Math.random() * Math.PI * 2;
        dx = Math.cos(ang); dy = Math.sin(ang); len = 1;
      }
      var ux = dx / len, uy = dy / len;
      var d = far * (0.9 + Math.random() * 0.9);
      tx[i] = cx + ux * d;
      ty[i] = cy + uy * d;
      btx[i] = tx[i]; bty[i] = ty[i];
      // 再给一下初速，飞得干脆
      vx[i] += ux * (260 + Math.random() * 380);
      vy[i] += uy * (260 + Math.random() * 380);
    }
  };

  /** 把粒子散成一片星海（目标点铺满屏幕） */
  PX.toStars = function () {
    var palette = [
      PX.rgb(255, 255, 255), PX.rgb(255, 240, 200), PX.rgb(200, 230, 255),
      PX.rgb(255, 215, 106), PX.rgb(180, 200, 255)
    ];
    for (var i = 0; i < PX.N; i++) {
      tx[i] = Math.random() * W;
      ty[i] = Math.random() * H;
      btx[i] = tx[i]; bty[i] = ty[i];
      var c = palette[Math.floor(Math.random() * palette.length)];
      // 越靠边缘越暗，中间亮
      var d = Math.hypot((tx[i] - W / 2) / W, (ty[i] - H / 2) / H);
      var k = Math.max(0.18, 1 - d * 1.5);
      col[i] = c;
      colDim[i] = dim(c, 0.35 * k);
      col[i] = dim(c, 0.55 + 0.45 * k);
    }
  };

  /** 收缆：k=1 原样，k<1 向中心缩 */
  PX.gather = function (k) {
    var cx = W / 2, cy = H / 2;
    for (var i = 0; i < PX.N; i++) {
      tx[i] = cx + (btx[i] - cx) * k;
      ty[i] = cy + (bty[i] - cy) * k;
    }
  };

  /* ---------------- 主循环 ---------------- */

  var last = 0;
  var paused = false;
  var frozen = false;
  var snowing = false;
  var snowVel = null;
  var snowPh = null;

  function tick(ts) {
    requestAnimationFrame(tick);
    if (paused) { last = ts; return; }
    if (frozen) return;   // 冻结：画布保留最后一帧，不再重绘

    var dt = last ? Math.min((ts - last) / 1000, 0.05) : 0.016;
    last = ts;

    var n = PX.N;
    var t = ts / 1000;

    if (snowing) {
      for (var k = 0; k < n; k++) {
        py[k] += snowVel[k] * dt;
        px[k] += Math.sin(t * 0.8 + snowPh[k]) * 16 * dt;
        if (py[k] > H + 8) {
          py[k] = -8;
          px[k] = Math.random() * W;
        }
        if (px[k] < -8) px[k] = W + 8;
        if (px[k] > W + 8) px[k] = -8;
      }
      draw();
      return;
    }

    for (var i = 0; i < n; i++) {
      var dx = tx[i] - px[i];
      var dy = ty[i] - py[i];

      var ax = dx * spring;
      var ay = dy * spring;

      if (turbulence > 0) {
        var ph = i * 0.37;
        ax += Math.sin(t * 1.1 + ph) * 9 * turbulence;
        ay += Math.cos(t * 0.9 + ph * 1.3) * 9 * turbulence;
      }

      vx[i] += ax * dt;
      vy[i] += ay * dt;

      var d = Math.exp(-damp * dt);
      vx[i] *= d;
      vy[i] *= d;

      px[i] += vx[i] * dt;
      py[i] += vy[i] * dt;
    }

    draw();
  }

  function splat(x, y, c) {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    var idx = (y | 0) * W + (x | 0);
    u32[idx] = c;
  }

  function draw() {
    u32.fill(0xff000000);

    var n = PX.N, i, x, y, yi, xi;

    // 第一遍：只画四周的暗点（光晕）
    for (i = 0; i < n; i++) {
      x = px[i]; y = py[i];
      if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) continue;
      yi = (y | 0) * W;
      xi = x | 0;
      u32[yi + xi - 1] = colDim[i];
      u32[yi + xi + 1] = colDim[i];
      u32[yi + xi - W] = colDim[i];
      u32[yi + xi + W] = colDim[i];
    }

    // 第二遍：画中心亮点，保证不会被邻居的暗点盖掉
    for (i = 0; i < n; i++) {
      x = px[i]; y = py[i];
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      u32[(y | 0) * W + (x | 0)] = col[i];
    }

    ctx.putImageData(img, 0, 0);
  }

  /* ---------------- 工具 ---------------- */

  /** 屏幕坐标 -> 以中心为原点、短边为单位的坐标 */
  PX.toUnit = function (sx, sy) {
    var base = Math.min(W, H);
    return { x: (sx - W / 2) / base, y: (sy - H / 2) / base };
  };

  PX.unitToScreen = function (ux, uy) {
    var base = Math.min(W, H);
    return { x: W / 2 + ux * base, y: H / 2 + uy * base };
  };

  PX.base = function () { return Math.min(W, H); };
})();