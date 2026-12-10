/* ============================================================
   3D 礼盒（替换掉原来那个平面矩形）
   简易轴测投影：x 向右，y 向上，z 朝观察者
   ============================================================ */

(function () {
  "use strict";

  var PX = window.PX;

  function Bag() { this.pts = []; this.cols = []; }
  Bag.prototype.add = function (x, y, c) { this.pts.push(x, y); this.cols.push(c); };
  Bag.prototype.count = function () { return this.cols.length; };

  // 轴测投影
  var CA = Math.cos(Math.PI / 6), SA = Math.sin(Math.PI / 6);

  function proj(x, y, z) {
    return {
      x: (x - z) * CA,
      y: (x + z) * SA - y
    };
  }

  /** 四个三维点组成的四边形，均匀撒点 */
  function quad(bag, p0, p1, p2, p3, n, c) {
    var a = proj(p0[0], p0[1], p0[2]);
    var b = proj(p1[0], p1[1], p1[2]);
    var d = proj(p2[0], p2[1], p2[2]);
    var e = proj(p3[0], p3[1], p3[2]);

    for (var i = 0; i < n; i++) {
      var u = Math.random(), v = Math.random();
      var x = a.x * (1 - u) * (1 - v) + b.x * u * (1 - v) + d.x * u * v + e.x * (1 - u) * v;
      var y = a.y * (1 - u) * (1 - v) + b.y * u * (1 - v) + d.y * u * v + e.y * (1 - u) * v;
      bag.add(x + (Math.random() - 0.5) * 0.002, y + (Math.random() - 0.5) * 0.002, c);
    }
  }

  /** 三点之间的棱 */
  function edge(bag, p0, p1, n, c) {
    var a = proj(p0[0], p0[1], p0[2]);
    var b = proj(p1[0], p1[1], p1[2]);
    for (var i = 0; i < n; i++) {
      var t = Math.random();
      bag.add(a.x + (b.x - a.x) * t + (Math.random() - 0.5) * 0.002,
              a.y + (b.y - a.y) * t + (Math.random() - 0.5) * 0.002, c);
    }
  }

  /** 椭圆环（放在某个平面上，用三维中心 + 半径） */
  function ringOn(bag, cx, cy, cz, rx, ry, n, c) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2;
      var p = proj(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, cz);
      bag.add(p.x, p.y, c);
    }
  }

  PX.gift3d = function (n) {
    var bag = new Bag();

    // 配色：正面亮、顶面最亮、侧面暗
    var front = PX.rgb(210, 45, 105);
    var frontHi = PX.rgb(255, 110, 160);
    var top = PX.rgb(255, 150, 190);
    var side = PX.rgb(140, 25, 70);

    var gold = PX.rgb(255, 215, 106);
    var goldHi = PX.rgb(255, 240, 170);
    var goldDim = PX.rgb(200, 160, 60);

    // 盒子尺寸
    var w = 0.40, d = 0.40, h = 0.34;
    var hw = w / 2, hd = d / 2;

    var share = {
      front: Math.round(n * 0.16),
      top: Math.round(n * 0.14),
      side: Math.round(n * 0.12),
      edge: Math.round(n * 0.08),
      ribbon: Math.round(n * 0.22),
      bow: Math.round(n * 0.12)
    };

    // 三个可见面
    quad(bag, [-hw, h, hd], [hw, h, hd], [hw, 0, hd], [-hw, 0, hd], share.front, front);
    quad(bag, [-hw, h, hd], [hw, h, hd], [hw, h, -hd], [-hw, h, -hd], share.top, top);
    quad(bag, [hw, h, hd], [hw, h, -hd], [hw, 0, -hd], [hw, 0, hd], share.side, side);

    // 正面高光
    for (var i = 0; i < Math.round(n * 0.03); i++) {
      var p = proj(-hw + Math.random() * hw * 0.7, Math.random() * h, hd);
      bag.add(p.x, p.y, frontHi);
    }

    // 棱
    var e = [-hw, h, hd], f = [hw, h, hd], g = [hw, 0, hd], k = [-hw, 0, hd];
    var t1 = [hw, h, -hd], t2 = [-hw, h, -hd], s1 = [hw, 0, -hd];
    edge(bag, e, f, share.edge / 4, goldDim);
    edge(bag, f, g, share.edge / 4, goldDim);
    edge(bag, g, k, share.edge / 4, goldDim);
    edge(bag, k, e, share.edge / 4, goldDim);
    edge(bag, f, t1, share.edge / 4, goldDim);
    edge(bag, t1, s1, share.edge / 4, goldDim);
    edge(bag, t1, t2, share.edge / 4, goldDim);
    edge(bag, t2, e, share.edge / 4, goldDim);

    // 缎带：正面竖带
    var rw = 0.05;
    for (var j = 0; j < share.ribbon * 0.4; j++) {
      var rp = proj(-rw / 2 + Math.random() * rw, Math.random() * h, hd);
      bag.add(rp.x, rp.y, gold);
    }
    // 缎带：正面横带
    for (var j2 = 0; j2 < share.ribbon * 0.25; j2++) {
      var rp2 = proj(-hw + Math.random() * w, h * 0.55 + (Math.random() - 0.5) * 0.035, hd);
      bag.add(rp2.x, rp2.y, goldDim);
    }
    // 缎带：顶面顺着深度走
    for (var j3 = 0; j3 < share.ribbon * 0.35; j3++) {
      var rp3 = proj((Math.random() - 0.5) * rw, h, -hd + Math.random() * d);
      bag.add(rp3.x, rp3.y, goldHi);
    }

    // 蝴蝶结：两个环 + 中心结
    ringOn(bag, -0.075, h + 0.055, 0, 0.055, 0.042, Math.round(share.bow * 0.45), gold);
    ringOn(bag, 0.075, h + 0.055, 0, 0.055, 0.042, Math.round(share.bow * 0.45), gold);
    // 中心结
    for (var b = 0; b < Math.round(share.bow * 0.1); b++) {
      var bp = proj((Math.random() - 0.5) * 0.03, h + 0.05 + (Math.random() - 0.5) * 0.03, 0);
      bag.add(bp.x, bp.y, goldHi);
    }

    // 整体下移一点，视觉上居中（盒身 + 蝴蝶结的重心偏上）
    for (var off = 0; off < bag.pts.length; off += 2) {
      bag.pts[off + 1] += 0.17;
    }

    // 补足到 n
    var have = bag.count();
    var pts = new Float32Array(n * 2);
    var colors = new Uint32Array(n);
    for (var q = 0; q < n; q++) {
      var src = q < have ? q : Math.floor(Math.random() * have);
      pts[q * 2] = bag.pts[src * 2];
      pts[q * 2 + 1] = bag.pts[src * 2 + 1];
      colors[q] = bag.cols[src];
    }

    return {
      pts: pts,
      colors: colors,
      groups: [{ id: "gift", cx: 0, cy: 0.1, r: 0.42, start: 0, end: n }]
    };
  };
})();