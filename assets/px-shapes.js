/* ============================================================
   形状采样
   每个形状函数返回 { pts:Float32Array(N*2), colors:Uint32Array(N), groups:[...] }
   坐标是"单位空间"：以屏幕中心为原点，短边为 1
   ============================================================ */

(function () {
  "use strict";

  var PX = window.PX;

  /* ---------------- 采样小工具 ---------------- */

  function Bag() {
    this.pts = [];
    this.cols = [];
  }
  Bag.prototype.add = function (x, y, c) {
    this.pts.push(x, y);
    this.cols.push(c);
  };
  Bag.prototype.count = function () { return this.cols.length; };

  /** 线段 */
  function line(bag, x1, y1, x2, y2, n, c, jitter) {
    jitter = jitter == null ? 0.004 : jitter;
    for (var i = 0; i < n; i++) {
      var t = Math.random();
      bag.add(
        x1 + (x2 - x1) * t + (Math.random() - 0.5) * jitter,
        y1 + (y2 - y1) * t + (Math.random() - 0.5) * jitter,
        c
      );
    }
  }

  /** 矩形边框 */
  function rectEdge(bag, x, y, w, h, n, c) {
    var per = n / 4;
    line(bag, x, y, x + w, y, per, c);
    line(bag, x + w, y, x + w, y + h, per, c);
    line(bag, x + w, y + h, x, y + h, per, c);
    line(bag, x, y + h, x, y, per, c);
  }

  /** 矩形填充 */
  function rectFill(bag, x, y, w, h, n, c) {
    for (var i = 0; i < n; i++) {
      bag.add(x + Math.random() * w, y + Math.random() * h, c);
    }
  }

  /** 椭圆轮廓 */
  function ring(bag, cx, cy, rx, ry, n, c, jitter) {
    jitter = jitter == null ? 0.006 : jitter;
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2;
      var r = 1 + (Math.random() - 0.5) * jitter * 12;
      bag.add(cx + Math.cos(a) * rx * r, cy + Math.sin(a) * ry * r, c);
    }
  }

  /** 椭圆填充 */
  function disc(bag, cx, cy, rx, ry, n, c) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2;
      var r = Math.sqrt(Math.random());
      bag.add(cx + Math.cos(a) * rx * r, cy + Math.sin(a) * ry * r, c);
    }
  }

  /** 三角形填充 */
  function tri(bag, ax, ay, bx, by, cx, cy, n, c) {
    for (var i = 0; i < n; i++) {
      var u = Math.random(), v = Math.random();
      if (u + v > 1) { u = 1 - u; v = 1 - v; }
      var w = 1 - u - v;
      bag.add(ax * w + bx * u + cx * v, ay * w + by * u + cy * v, c);
    }
  }

  /** 把 Bag 整理成固定长度的数组：多了截断，少了重复填充 */
  function finish(bag, n, groups, fallbackColor) {
    var have = bag.count();
    var pts = new Float32Array(n * 2);
    var colors = new Uint32Array(n);

    if (have === 0) {
      for (var k = 0; k < n; k++) {
        pts[k * 2] = (Math.random() - 0.5) * 0.2;
        pts[k * 2 + 1] = (Math.random() - 0.5) * 0.2;
        colors[k] = fallbackColor || PX.rgb(220, 220, 230);
      }
      return { pts: pts, colors: colors, groups: groups || [] };
    }

    for (var i = 0; i < n; i++) {
      var src = i < have ? i : Math.floor(Math.random() * have);
      pts[i * 2] = bag.pts[src * 2];
      pts[i * 2 + 1] = bag.pts[src * 2 + 1];
      colors[i] = bag.cols[src];
    }
    // 分组区间必须落在数组范围内（形状的总点数可能比 N 多或少）
    (groups || []).forEach(function (g) {
      g.start = Math.max(0, Math.min(n, g.start));
      g.end = Math.max(g.start, Math.min(n, g.end));
    });
    return { pts: pts, colors: colors, groups: groups || [] };
  }

  /* ---------------- 礼盒 ---------------- */

  function gift(n) {
    var bag = new Bag();
    var gold = PX.rgb(255, 215, 106);
    var goldDim = PX.rgb(214, 170, 74);
    var pink = PX.rgb(255, 138, 181);
    var pinkDim = PX.rgb(200, 90, 130);

    var share = {
      bodyEdge: Math.round(n * 0.22),
      bodyFill: Math.round(n * 0.18),
      lid: Math.round(n * 0.16),
      ribbon: Math.round(n * 0.2),
      bow: Math.round(n * 0.12),
      face: Math.round(n * 0.12)
    };

    // 盒身
    rectEdge(bag, -0.20, 0.00, 0.40, 0.30, share.bodyEdge, pinkDim);
    rectFill(bag, -0.20, 0.00, 0.40, 0.30, share.bodyFill, PX.rgb(120, 30, 70));

    // 盖子
    rectFill(bag, -0.24, -0.08, 0.48, 0.085, Math.round(share.lid * 0.6), pink);
    rectEdge(bag, -0.24, -0.08, 0.48, 0.085, Math.round(share.lid * 0.4), pinkDim);

    // 缎带：竖的
    rectFill(bag, -0.022, -0.08, 0.044, 0.38, share.ribbon, gold);
    // 缎带：横的
    rectFill(bag, -0.20, 0.10, 0.40, 0.032, Math.round(share.bow * 0.6), goldDim);

    // 蝴蝶结
    ring(bag, -0.075, -0.14, 0.052, 0.040, Math.round(share.bow * 0.7), gold);
    ring(bag, 0.075, -0.14, 0.052, 0.040, Math.round(share.bow * 0.7), gold);
    disc(bag, 0, -0.135, 0.016, 0.016, Math.round(share.face * 0.4), pink);

    // 盒子正面的一点高光
    for (var i = 0; i < share.face; i++) {
      bag.add(-0.18 + Math.random() * 0.16, 0.04 + Math.random() * 0.22, PX.rgb(255, 200, 220));
    }

    return finish(bag, n, [{ id: "gift", cx: 0, cy: 0.1, r: 0.36 }]);
  }

  /* ---------------- 气球 ---------------- */

  var BALLOON_COLORS = [
    [255, 95, 162], [126, 224, 255], [255, 215, 106],
    [180, 139, 255], [255, 154, 95], [126, 240, 200]
  ];

  function balloons(n) {
    var bag = new Bag();
    var slots = [
      { x: -0.22, y: -0.10 }, { x: 0.00, y: -0.16 }, { x: 0.22, y: -0.08 },
      { x: -0.14, y: 0.12 }, { x: 0.08, y: 0.08 }, { x: 0.26, y: 0.16 }
    ];
    var groups = [];
    var per = Math.floor(n / slots.length);

    slots.forEach(function (s, idx) {
      var c = BALLOON_COLORS[idx];
      var base = PX.rgb(c[0], c[1], c[2]);
      var soft = PX.rgb(Math.round(c[0] * 0.6), Math.round(c[1] * 0.6), Math.round(c[2] * 0.6));
      var startCount = bag.count();

      ring(bag, s.x, s.y, 0.072, 0.092, Math.round(per * 0.42), base, 0.5);
      disc(bag, s.x, s.y, 0.066, 0.086, Math.round(per * 0.30), soft);

      // 高光
      for (var i = 0; i < Math.round(per * 0.06); i++) {
        bag.add(s.x - 0.028 + Math.random() * 0.02, s.y - 0.042 + Math.random() * 0.03, PX.rgb(255, 255, 255));
      }

      // 线
      line(bag, s.x, s.y + 0.09, s.x + (Math.random() - 0.5) * 0.02, s.y + 0.22,
           Math.round(per * 0.16), PX.rgb(180, 190, 200), 0.002);

      groups.push({
        id: "b" + idx,
        cx: s.x, cy: s.y, r: 0.10,
        start: startCount,
        end: bag.count()
      });
    });

    return finish(bag, n, groups);
  }

  /* ---------------- 蛋糕 ---------------- */

  function cake(n) {
    var bag = new Bag();
    var cream = PX.rgb(255, 240, 248);
    var pinkCake = PX.rgb(255, 179, 212);
    var deep = PX.rgb(200, 70, 130);
    var candleC = PX.rgb(255, 255, 255);
    var flameC = PX.rgb(255, 215, 106);

    var shares = { tiers: Math.round(n * 0.52), cream: Math.round(n * 0.12),
                   candles: Math.round(n * 0.18), flames: Math.round(n * 0.10) };

    // 三层
    var tiers = [
      { y: 0.14, h: 0.15, w: 0.34 },
      { y: 0.02, h: 0.12, w: 0.26 },
      { y: -0.08, h: 0.10, w: 0.18 }
    ];
    tiers.forEach(function (t, i) {
      var per = Math.round(shares.tiers / 3);
      var col = i % 2 === 0 ? pinkCake : deep;
      rectFill(bag, -t.w / 2, t.y, t.w, t.h, Math.round(per * 0.72), col);
      rectEdge(bag, -t.w / 2, t.y, t.w, t.h, Math.round(per * 0.28), cream);
    });

    // 奶油波浪
    tiers.forEach(function (t) {
      var top = t.y;
      for (var i = 0; i < shares.cream / 3; i++) {
        var u = Math.random();
        var x = -t.w / 2 + u * t.w;
        var wave = Math.sin(u * Math.PI * 6) * 0.008;
        bag.add(x, top + wave + (Math.random() - 0.5) * 0.006, cream);
      }
    });

    // 五根蜡烛
    var groups = [];
    var cx0 = -0.11;
    for (var k = 0; k < 5; k++) {
      var cx = cx0 + k * 0.055;
      var startCount = bag.count();
      var perCandle = Math.round(shares.candles / 5);
      var perFlame = Math.round(shares.flames / 5);

      rectFill(bag, cx - 0.006, -0.19, 0.012, 0.11, perCandle, candleC);
      disc(bag, cx, -0.205, 0.014, 0.020, perFlame, flameC);

      groups.push({
        id: "c" + k,
        cx: cx, cy: -0.16, r: 0.045,
        start: startCount,
        end: bag.count()
      });
    }

    // 盘子
    for (var p = 0; p < Math.round(n * 0.06); p++) {
      var a = Math.random() * Math.PI * 2;
      var r = 0.20 + Math.random() * 0.03;
      bag.add(Math.cos(a) * r, 0.31 + Math.sin(a) * r * 0.22, PX.rgb(180, 190, 210));
    }

    return finish(bag, n, groups);
  }

  /* ---------------- 生日树 ---------------- */

  function tree(n) {
    var bag = new Bag();
    var green1 = PX.rgb(47, 211, 154);
    var green2 = PX.rgb(20, 120, 92);
    var green3 = PX.rgb(10, 70, 54);
    var trunkC = PX.rgb(120, 80, 45);
    var starC = PX.rgb(255, 215, 106);
    var snowC = PX.rgb(220, 245, 255);

    var tiers = [
      { apex: -0.30, base: -0.05, half: 0.10, n: 0.17, c: green1 },
      { apex: -0.16, base: 0.10, half: 0.17, n: 0.20, c: green2 },
      { apex: 0.00, base: 0.26, half: 0.26, n: 0.23, c: green3 }
    ];

    tiers.forEach(function (t) {
      tri(bag, 0, t.apex, -t.half, t.base, t.half, t.base, Math.round(n * t.n), t.c);
      // 边缘亮一点
      line(bag, 0, t.apex, -t.half, t.base, Math.round(n * 0.02), green1, 0.003);
      line(bag, 0, t.apex, t.half, t.base, Math.round(n * 0.02), green1, 0.003);
    });

    // 树干
    rectFill(bag, -0.028, 0.26, 0.056, 0.09, Math.round(n * 0.04), trunkC);

    // 树顶星
    var starN = Math.round(n * 0.05);
    for (var i = 0; i < starN; i++) {
      var a = Math.random() * Math.PI * 2;
      var r = Math.pow(Math.random(), 0.6) * 0.05;
      bag.add(Math.cos(a) * r, -0.35 + Math.sin(a) * r, starC);
    }

    // 雪点
    for (var s = 0; s < Math.round(n * 0.02); s++) {
      var t2 = Math.random();
      var ty2 = -0.05 + t2 * 0.31;
      var half = 0.10 + t2 * 0.16;
      bag.add((Math.random() - 0.5) * half * 2, ty2, snowC);
    }

    // 九颗挂饰（局部粒子段，用来点亮）
    var spots = [
      { x: 0.00, y: -0.22 }, { x: -0.07, y: -0.12 }, { x: 0.08, y: -0.10 },
      { x: -0.13, y: 0.02 }, { x: 0.00, y: 0.00 }, { x: 0.14, y: 0.04 },
      { x: -0.20, y: 0.16 }, { x: -0.02, y: 0.18 }, { x: 0.19, y: 0.20 }
    ];
    var groups = [];
    spots.forEach(function (sp, idx) {
      var startCount = bag.count();
      var c = [255, 138, 155, 138, 216, 255, 255, 215, 106, 183, 155, 255,
               155, 255, 208, 255, 155, 208, 255, 226, 138][0];
      var jewel = [
        PX.rgb(255, 138, 155), PX.rgb(138, 216, 255), PX.rgb(255, 217, 138),
        PX.rgb(183, 155, 255), PX.rgb(155, 255, 208), PX.rgb(255, 155, 208),
        PX.rgb(255, 226, 138), PX.rgb(138, 216, 255), PX.rgb(255, 138, 138)
      ][idx];

      // 挂饰：实心珠 + 外圈光晕，保证看得见、点得到
      disc(bag, sp.x, sp.y, 0.026, 0.026, Math.round(n * 0.009), jewel);
      ring(bag, sp.x, sp.y, 0.036, 0.036, Math.round(n * 0.003), jewel);

      groups.push({
        id: "o" + idx,
        cx: sp.x, cy: sp.y, r: 0.075,
        start: startCount,
        end: bag.count(),
        color: jewel
      });
    });

    return finish(bag, n, groups);
  }

  /* ---------------- 星散 ---------------- */

  function scatter(n) {
    var bag = new Bag();
    var palette = [
      PX.rgb(255, 215, 106), PX.rgb(255, 208, 228), PX.rgb(126, 224, 255),
      PX.rgb(180, 139, 255), PX.rgb(255, 255, 255)
    ];
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2;
      var r = Math.pow(Math.random(), 0.55) * 0.55;
      bag.add(Math.cos(a) * r, Math.sin(a) * r * 0.75,
              palette[Math.floor(Math.random() * palette.length)]);
    }
    return finish(bag, n, []);
  }

  PX.shapes = {
    gift: gift,
    balloons: balloons,
    cake: cake,
    tree: tree,
    scatter: scatter
  };
})();