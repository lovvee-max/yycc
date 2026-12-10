/* ============================================================
   粒子版 · 主控
   五幕：礼盒 → 气球 → 蛋糕 → 祝福卡 → 生日树 → 收尾
   所有形状都是粒子，靠换目标点重组
   ============================================================ */

(function () {
  "use strict";

  var PX = window.PX;
  var A = PX.audio;
  var $ = function (id) { return document.getElementById(id); };

  var isMobile = window.matchMedia("(max-width: 640px)").matches;
  var N = isMobile ? 7000 : 16000;

  var canvas = $("px");
  var barFill = $("barFill");
  var hintEl = $("hint");
  var titleEl = $("title");
  var eyebrowEl = $("eyebrow");
  var charsEl = $("chars");
  var cardsEl = $("cards");

  /* ---------------- 状态 ---------------- */

  var stage = "boot";        // boot | gift | balloon | cake | card | tree | finale
  var stop = false;          // 转场中屏蔽输入

  var blessing = ["曹", "总", "生", "日", "快", "乐"];
  var popped = [];
  var cells = [];

  var CANDLE_TOTAL = 5;
  var candlesOut = 0;

  var ORN_TOTAL = 9;
  var ornLit = 0;

  var mic = { ok: false, stream: null, ctx: null, analyser: null, power: 0 };
  var ornTimer = null;

  /* ---------------- 银河树 ---------------- */

  var BUILD_STAMP = "b20261210p";

  var galaxyWrap = null, galaxyFrame = null, backBtn = null, handHint = null, blessingEl = null;

  /* ---------------- 光标 / 手势 ---------------- */

  var cursorEl = null, camBox = null, camVideo = null, camCanvas = null, modeBtn = null;
  var mode = "gesture";                  // gesture | mouse
  var cur = { x: 0, y: 0, sx: 0, sy: 0, active: false, snap: null };
  var SNAP_DIST = 90;
  var gatherK = 1, gatherTarget = 1;

  /* ---------------- UI ---------------- */

  function setHint(t) { hintEl.textContent = t; }
  function setTitle(t) { titleEl.textContent = t; }
  function setEyebrow(t) { eyebrowEl.textContent = t; }
  function setBar(p) { barFill.style.width = Math.max(0, Math.min(100, p)) + "%"; }
  function fadeHint(on) { hintEl.style.opacity = on ? "1" : "0"; }

  /* ---------------- 形状 ---------------- */

  function shapeOf(name) {
    return PX.shapes[name](N);
  }

  function toScreen(g, u) {
    // 单位坐标里的组中心 -> 屏幕像素
    var base = PX.base();
    return {
      x: g.cx * base + PX.W / 2,
      y: g.cy * base + PX.H / 2,
      r: g.r * base
    };
  }

  /* ---------------- 转场 ---------------- */

  function goShape(name, opts) {
    PX.setShape(shapeOf(name), opts || {});
  }

  /* ---------------- 第一幕：礼盒 ---------------- */

  function enterGift() {
    stage = "gift";
    setEyebrow("Happy Birthday");
    setTitle("给曹总的礼物");
    setBar(0);
    setHint("点一下礼盒");
    PX.setShape(PX.gift3d(N), { teleport: true });
    PX.setTurbulence(0.35);
  }

  function openGift() {
    if (stop) return;
    stop = true;
    A.unlock();
    A.whoosh();
    setHint("拆开了");

    // 礼盒炸开
    for (var i = 0; i < N; i++) {
      var a = Math.random() * Math.PI * 2;
      var sp = 160 + Math.random() * 520;
      PX.vel[i] += Math.cos(a) * sp;
      PX.velY[i] += Math.sin(a) * sp;
    }

    setTimeout(function () {
      enterBalloons();
      stop = false;
    }, 700);
  }

  /* ---------------- 第二幕：气球 ---------------- */

  function enterBalloons() {
    stage = "balloon";
    setEyebrow("戳破气球");
    setTitle("把字凑齐");
    setBar(0);
    setHint("气球飘起来了，一个个戳破");

    popped = blessing.map(function () { return false; });
    buildCharSlots();

    goShape("balloons", { scatter: 0.8 });
    PX.setTurbulence(0.6);
    A.whoosh();
  }

  function buildCharSlots() {
    charsEl.hidden = false;
    charsEl.innerHTML = "";
    cells = blessing.map(function (ch) {
      var span = document.createElement("span");
      span.className = "char";
      span.textContent = ch;
      charsEl.appendChild(span);
      return span;
    });
  }

  function popBalloon(g) {
    if (stop) return;
    var idx = parseInt(g.id.replace("b", ""), 10);
    if (popped[idx]) return;

    popped[idx] = true;
    A.pop(idx);

    PX.burst(g.start, g.end, 1.25);

    var c = toScreen(g, null);
    PX.disperse(g.start, g.end, c.x, c.y, PX.base() * 0.28);

    if (cells[idx]) cells[idx].classList.add("is-on");
    A.ding(idx * 2);

    var done = popped.filter(Boolean).length;
    setBar((done / blessing.length) * 20);
    setHint("还差 " + (blessing.length - done) + " 个");

    if (done === blessing.length) {
      setHint("凑齐了 —— " + blessing.join(""));
      setTimeout(function () {
        charsEl.classList.add("is-done");
        enterCake();
      }, 1100);
    }
  }

  /* ---------------- 第三幕：蛋糕 ---------------- */

  function enterCake() {
    stage = "cake";
    setEyebrow("许个愿");
    setTitle("吹蜡烛");
    setBar(20);
    setHint(mic.ok ? "对着麦克风吹，也可以直接点火苗" : "点一下火苗吹灭");

    candlesOut = 0;
    goShape("cake", { scatter: 0.75 });
    PX.setTurbulence(0.5);
    A.whoosh();
  }

  function blowCandle(g) {
    if (stage !== "cake" || stop) return;
    var idx = parseInt(g.id.replace("c", ""), 10);
    if (g.done) return;
    g.done = true;
    candlesOut++;

    A.puff();
    PX.burst(g.start, g.end, 0.7);
    var c = toScreen(g, null);
    PX.disperse(g.start, g.end, c.x, c.y - PX.base() * 0.12, PX.base() * 0.16);

    setBar(20 + (candlesOut / CANDLE_TOTAL) * 20);
    setHint("还差 " + (CANDLE_TOTAL - candlesOut) + " 根");

    if (candlesOut >= CANDLE_TOTAL) {
      A.fanfare();
      setHint("全部吹灭 —— 许个愿");
      setTimeout(enterCards, 1400);
    }
  }

  /* ---------------- 第四幕：祝福卡 ---------------- */

  var CARD_TEXT = [
    "新的一岁，忙里也有闲，累时有人递水。",
    "想做的事都顺，想见的人都见到。",
    "还有——年年有今日，岁岁都这么好看。"
  ];
  var flipped = 0;

  function enterCards() {
    stage = "card";
    setEyebrow("写给你的");
    setTitle("三张卡");
    setBar(40);
    setHint("一张一张点开");

    flipped = 0;
    cardsEl.hidden = false;
    cardsEl.innerHTML = "";

    CARD_TEXT.forEach(function (text, i) {
      var card = document.createElement("button");
      card.type = "button";
      card.className = "card";
      card.innerHTML = '<span class="card__no">0' + (i + 1) + '</span>' +
                       '<span class="card__text">' + text + '</span>';
      card.addEventListener("click", function () {
        if (card.classList.contains("is-flip")) return;
        card.classList.add("is-flip");
        A.ding(i * 3);
        flipped++;
        setBar(40 + (flipped / 3) * 20);
        if (flipped === 3) {
          setTimeout(function () {
            cardsEl.classList.add("is-out");
            setTimeout(function () {
              cardsEl.hidden = true;
              cardsEl.classList.remove("is-out");
              enterTree();
            }, 700);
          }, 900);
        }
      });
      cardsEl.appendChild(card);
    });
  }

  /* ---------------- 第五幕：生日树 ---------------- */

  function enterTree() {
    stage = "tree";
    setEyebrow("Happy Birthday");
    setTitle("点亮这棵树");
    setBar(60);
    setHint("点一下挂饰");

    ornLit = 0;
    goShape("tree", { scatter: 0.8 });
    PX.setTurbulence(0.4);
    A.whoosh();

    // 银河树在准备阶段已经启动好了

    // 挂饰一直在呼吸，告诉你哪里可以点
    if (ornTimer) clearInterval(ornTimer);
    ornTimer = setInterval(function () {
      if (stage !== "tree") { clearInterval(ornTimer); ornTimer = null; return; }
      var ph = Date.now() / 420;
      for (var i = 0; i < PX.groups.length; i++) {
        var g = PX.groups[i];
        if (g.lit) continue;
        var k = 0.55 + 0.45 * Math.abs(Math.sin(ph + i * 0.9));
        PX.tint(g.start, g.end, g.color, PX.dim(g.color, k));
      }
    }, 110);
  }

  function lightOrnament(g) {
    if (stage !== "tree" || stop) return;
    if (g.lit) return;
    g.lit = true;
    ornLit++;

    A.ding(ornLit * 2);
    PX.brighten(g.start, g.end, g.color || PX.rgb(255, 215, 106));
    PX.burst(g.start, g.end, 0.5);

    setBar(60 + (ornLit / ORN_TOTAL) * 40);
    setHint("还差 " + (ORN_TOTAL - ornLit) + " 颗");

    if (ornLit >= ORN_TOTAL) finishAll();
  }

  function finishAll() {
    stage = "finale";
    setBar(100);
    setHint("");
    fadeHint(false);
    setEyebrow("For 曹总");
    setTitle("生日快乐");

    // 点完灯，顶部那些字立刻淡出
    document.body.classList.add("is-finale");

    A.fanfare();

    // 全部粒子飞出屏幕，画面变黑
    setTimeout(function () {
      PX.blowAway();
      PX.setTurbulence(0);
    }, 120);

    // 飞干净就冻结在黑底上
    setTimeout(function () {
      PX.freeze(true);
    }, 1450);

    // 黑场里告诉她把手抬起来
    setTimeout(function () {
      // 只有真的在用手势时才提示，鼠标模式下提示反而误导
      if (handHint && mode === "gesture") {
        handHint.hidden = false;
        requestAnimationFrame(function () { handHint.classList.add("is-on"); });
      }
    }, 1350);

    // 黑上一拍，银河树从黑里出来
    setTimeout(function () {
      enterGalaxy();
    }, 2000);
  }

  /* ---------------- 点击分发 ---------------- */

  function hitTest(u) {
    var groups = PX.groups || [];
    for (var i = 0; i < groups.length; i++) {
      var g = groups[i];
      var dx = u.x - g.cx, dy = u.y - g.cy;
      if (Math.sqrt(dx * dx + dy * dy) <= g.r) return g;
    }
    return null;
  }

  function onTap(clientX, clientY) {
    A.unlock();
    if (stop) return;
    var u = PX.toUnit(clientX, clientY);

    if (stage === "gift") { openGift(); return; }
    if (stage === "balloon") {
      var g = hitTest(u);
      if (g) popBalloon(g);
      return;
    }
    if (stage === "cake") {
      var gc = hitTest(u);
      if (gc) blowCandle(gc);
      return;
    }
    if (stage === "tree") {
      var gt = hitTest(u);
      if (gt) lightOrnament(gt);
    }
  }

  /* ---------------- 麦克风（吹蜡烛） ---------------- */

  function initMic() {
    if (mic.stream) return Promise.resolve(true);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return Promise.resolve(false);
    if (location.protocol === "file:") return Promise.resolve(false);

    return navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
    }).then(function (stream) {
      mic.stream = stream;
      mic.ok = true;
      var AC = window.AudioContext || window.webkitAudioContext;
      mic.ctx = new AC();
      var src = mic.ctx.createMediaStreamSource(stream);
      mic.analyser = mic.ctx.createAnalyser();
      mic.analyser.fftSize = 1024;
      mic.analyser.smoothingTimeConstant = 0.5;
      src.connect(mic.analyser);
      watchMic();
      return true;
    }).catch(function () {
      mic.ok = false;
      return false;
    });
  }

  var micData = null;
  var micTimer = null;

  function watchMic() {
    if (!mic.analyser || micTimer) return;
    micData = new Uint8Array(mic.analyser.fftSize);

    micTimer = setInterval(function () {
      if (stage !== "cake" || stop) return;
      mic.analyser.getByteTimeDomainData(micData);
      var sum = 0;
      for (var i = 0; i < micData.length; i++) {
        var v = (micData[i] - 128) / 128;
        sum += v * v;
      }
      var rms = Math.sqrt(sum / micData.length);
      mic.power += ((rms > 0.16 ? 1 : 0) - mic.power) * 0.3;

      if (mic.power > 0.8) {
        var groups = PX.groups || [];
        for (var k = 0; k < groups.length; k++) {
          if (!groups[k].done) { blowCandle(groups[k]); break; }
        }
      }
    }, 90);
  }

  /* ---------------- 光标 ---------------- */

  function targetsNow() {
    var out = [];
    var groups = PX.groups || [];
    for (var i = 0; i < groups.length; i++) {
      var g = groups[i];
      out.push({
        x: g.cx * PX.base() + PX.W / 2,
        y: g.cy * PX.base() + PX.H / 2,
        r: g.r * PX.base(),
        done: !!g.done || !!g.lit
      });
    }
    return out;
  }

  function tickCursor() {
    if (!cursorEl) return;
    if (mode !== "gesture") { cursorEl.classList.remove("is-on"); return; }

    if (!cur.active) {
      cursorEl.classList.remove("is-on");
      return;
    }
    cursorEl.classList.add("is-on");

    var tx = cur.sx, ty = cur.sy;

    // 吸附：离目标够近就往那边带一下
    var best = null, bestD = SNAP_DIST;
    var list = targetsNow();
    for (var i = 0; i < list.length; i++) {
      var t = list[i];
      if (t.done) continue;
      var d = Math.hypot(t.x - cur.sx, t.y - cur.sy);
      if (d < bestD) { bestD = d; best = t; }
    }
    cur.snap = best;
    if (best) {
      var pull = 1 - bestD / SNAP_DIST;
      tx = cur.sx + (best.x - cur.sx) * pull * 0.85;
      ty = cur.sy + (best.y - cur.sy) * pull * 0.85;
    }

    cur.x += (tx - cur.x) * 0.35;
    cur.y += (ty - cur.y) * 0.35;

    cursorEl.style.transform = "translate3d(" + cur.x + "px," + cur.y + "px,0)";
    cursorEl.classList.toggle("is-snap", !!best);
  }

  function tapAt(x, y) {
    // 祝福卡是 DOM，直接点它
    if (stage === "card") {
      var el = document.elementFromPoint(x, y);
      while (el && el !== document.body) {
        if (el.classList && el.classList.contains("card")) { el.click(); return; }
        el = el.parentElement;
      }
      return;
    }
    onTap(x, y);
  }

  /* ---------------- 手势接线 ---------------- */

  function wireGesture() {
    PX.on("hand", function (d) {
      cur.active = !!d.active;
      if (d.active) { cur.sx = d.x; cur.sy = d.y; }
    });

    PX.on("pinch", function () {
      if (mode !== "gesture") return;
      A.unlock();
      tapAt(cur.x, cur.y);
    });

    PX.on("fist", function () {
      if (mode !== "gesture" || stage !== "tree") return;
      gatherTarget = 0.72;
    });

    PX.on("open", function () {
      if (mode !== "gesture" || stage !== "tree") return;
      gatherTarget = 1;
      PX.burst(0, N, 0.6);
      A.whoosh();
    });

    PX.on("gesture:ready", function () {
      camBox.hidden = false;
      setMode("gesture");
      setHint("手心移动带光标，捷合一下就是点一下");
    });

    PX.on("gesture:fail", function (d) {
      camBox.hidden = true;
      setMode("mouse");
      setHint("没用上摄像头，改成鼠标了（" + (d.message || "") + "）");
    });
  }

  function setMode(m) {
    mode = m;
    if (modeBtn) modeBtn.textContent = m === "gesture" ? "手势" : "鼠标";
    if (cursorEl) cursorEl.hidden = (m !== "gesture");
  }

  /* ---------------- 收缆动画 ---------------- */

  setInterval(function () {
    if (Math.abs(gatherK - gatherTarget) < 0.004) return;
    gatherK += (gatherTarget - gatherK) * 0.12;
    PX.gather(gatherK);
  }, 33);

  setInterval(tickCursor, 16);

  /* ---------------- 预热银河树 ---------------- */

  var galaxyWarm = false;

  /** 在准备阶段就把银河树整个跑起来，到时候直接亮相 */
  function prewarmGalaxy() {
    if (galaxyWarm || !galaxyFrame || !galaxyWrap) return;
    galaxyWarm = true;
    galaxyWrap.hidden = false;          // 容器在，但仍是透明 + 不接收点击
    galaxyFrame.src = "galaxy/index.html?v=" + BUILD_STAMP + "&prewarm=1";
  }

  /** 等银河树真正就绪：画布出来且照片写完 */
  function waitGalaxyReady(onProgress, timeoutMs) {
    var started = Date.now();
    return new Promise(function (resolve) {
      (function poll() {
        var st = null, painted = false;
        try {
          var w = galaxyFrame.contentWindow;
          var d = galaxyFrame.contentDocument;
          st = w && w.__galaxyStatus;
          var cv = d && d.querySelector("canvas");
          painted = !!(cv && cv.width > 0);
        } catch (e) {}

        if (st && st.ready) { resolve(true); return; }
        if (st && painted) {
          onProgress("\u542f\u52a8\u4e2d \u00b7 \u7167\u7247 " + (st.photos || 0) + "/" + (st.total || 18));
        } else if (painted) {
          onProgress("\u542f\u52a8\u4e2d");
        }

        if (Date.now() - started > (timeoutMs || 90000)) { resolve(false); return; }
        setTimeout(poll, 400);
      })();
    });
  }

  /* ---------------- 预加载银河树 ---------------- */

  function prefetchGalaxy() {
    var pack = [
      "galaxy/index.html",
      "galaxy/assets/index-CHujqEQG.js",
      "galaxy/assets/index-BpWkge-a.css"
    ];
    return pack.reduce(function (chain, url) {
      return chain.then(function () {
        return fetch(url, { cache: "force-cache" })
          .then(function (r) { return r.ok ? r.arrayBuffer() : null; })
          .catch(function () {});
      });
    }, Promise.resolve());
  }

  /* ---------------- 切到银河树 ---------------- */

  function stopMic() {
    if (micTimer) { clearInterval(micTimer); micTimer = null; }
    mic.analyser = null;
    if (mic.stream) {
      mic.stream.getTracks().forEach(function (t) { t.stop(); });
      mic.stream = null;
    }
    if (mic.ctx) { mic.ctx.close().catch(function () {}); mic.ctx = null; }
    mic.ok = false;
  }

  function enterGalaxy() {
    if (!galaxyWrap) return;

    // 先把我们自己的东西全停，不然两套识别会抢
    PX.gesture.stop();
    stopMic();
    // 落雪不停：银河树淡入的过程中会把它逐渐盖住，看着就是“落雪过渡到树”
    if (ornTimer) { clearInterval(ornTimer); ornTimer = null; }

    document.body.classList.add("is-galaxy");
    if (handHint) {
      handHint.classList.remove("is-on");
      setTimeout(function () { handHint.hidden = true; }, 700);
    }
    galaxyWrap.hidden = false;
    if (!galaxyWarm) {
      galaxyFrame.src = "galaxy/index.html?v=" + BUILD_STAMP;
    }
    backBtn.hidden = false;
    setHint("");

    // 等它真正画出东西再淡入，否则会看到一块黑屏盖住星海
    var tries = 0;
    (function waitPaint() {
      tries++;
      var doc = null;
      try { doc = galaxyFrame.contentDocument; } catch (e) { doc = null; }

      var painted = false;
      if (doc && doc.readyState === "complete") {
        var cv = doc.querySelector("canvas");
        if (cv && cv.width > 0) painted = true;
      }

      if (painted || tries > 80) {
        galaxyWrap.classList.add("is-on");
        // 把摄像头交给它：投影加重试，避免我们刚放开它还拿不到
        [1000, 3500, 8000].forEach(function (delay) {
          setTimeout(function () {
            try {
              var w = galaxyFrame.contentWindow;
              if (w && w.__galaxyStartHands) w.__galaxyStartHands();
            } catch (e) {}
          }, delay);
        });
      } else {
        setTimeout(waitPaint, 90);
      }
    })();
  }

  function leaveGalaxy() {
    galaxyWrap.classList.remove("is-on");
    setTimeout(function () {
      galaxyWrap.hidden = true;
      galaxyFrame.src = "about:blank";
    }, 420);
    backBtn.hidden = true;

    // 不回粒子了：留一片黑，把祝福话放上去
    if (blessingEl) {
      blessingEl.hidden = false;
      requestAnimationFrame(function () { blessingEl.classList.add("is-on"); });
    }
  }

  /* ---------------- 启动 ---------------- */

  /** file:// 下摄像头和 ES 模块都不行，直接告诉用户怎么开 */
  function checkProtocol() {
    if (location.protocol !== "file:") return true;
    var box = document.createElement("div");
    box.style.cssText = [
      "position:fixed", "inset:0", "z-index:999", "display:grid", "place-items:center",
      "padding:32px", "background:#07040f", "color:#f6f0ff",
      "font:15px/1.9 system-ui, 'Microsoft YaHei', sans-serif", "text-align:center"
    ].join(";");
    box.innerHTML =
      '<div style="max-width:520px">' +
      '<p style="font-size:19px;font-weight:700;margin:0 0 14px">这个页面不能直接双击打开</p>' +
      '<p style="color:#b6a9c8;margin:0 0 18px">摄像头只在 <b>https</b> 或 <b>localhost</b> 下才给用，' +
      '页面也是用 ES 模块加载的，file:// 下浏览器会拦掉。</p>' +
      '<p style="color:#ffd76a;margin:0 0 8px">请双击本目录下的「启动.bat」</p>' +
      '<p style="color:#8f84a3;font-size:13px;margin:0">或者手动运行：<br>' +
      '<code style="background:#151024;padding:6px 10px;border-radius:6px;display:inline-block;margin-top:8px">' +
      'cd 项目目录; py -3 server.py 8769</code><br>' +
      '然后访问 <b>http://127.0.0.1:8769/index.html</b></p>' +
      '</div>';
    document.body.appendChild(box);
    return false;
  }

  /** 把站点存进本地：模型下一次就不用重新装配了 */
  function registerSW() {
    if (!("serviceWorker" in navigator)) return;
    if (location.protocol === "file:") return;
    navigator.serviceWorker.register("sw.js").catch(function () {});
  }

  /* ---------------- 进场前准备 ---------------- */

  function prepSet(key, state, text) {
    var li = document.querySelector('.prep li[data-k="' + key + '"]');
    if (li) {
      li.classList.remove("is-run", "is-ok", "is-warn", "is-bad");
      if (state) li.classList.add("is-" + state);
    }
    var st = document.querySelector('.prep__st[data-st="' + key + '"]');
    if (st && text) st.textContent = text;
  }

  function withTimeout(p, ms) {
    return Promise.race([p, new Promise(function (res) { setTimeout(res, ms); })]);
  }

  /* ---------------- 手部模型：自己下载，才有真实进度 ---------------- */

  var HAND_FILES = [
    { url: "mediapipe/wasm/vision_wasm_internal.js", bytes: 322044 },
    { url: "mediapipe/wasm/vision_wasm_internal.wasm", bytes: 11153617 },
    { url: "mediapipe/hand_landmarker.task", bytes: 7819105 }
  ];
  var HAND_TOTAL = HAND_FILES.reduce(function (a, f) { return a + f.bytes; }, 0);

  var preloadBucket = null;
  function bucket() {
    if (!preloadBucket) {
      preloadBucket = ("caches" in window)
        ? caches.open("bday-preload").catch(function () { return null; })
        : Promise.resolve(null);
    }
    return preloadBucket;
  }

  function storeInCache(url, buf, type) {
    return bucket().then(function (c) {
      if (!c) return null;
      var headers = type ? { "Content-Type": type } : {};
      return c.put(url, new Response(buf, { headers: headers })).catch(function () {});
    });
  }

  /** 下一个文件，边下边报已下字节 */
  function fetchOne(url, onGot) {
    return fetch(url, { cache: "force-cache" }).then(function (res) {
      if (!res.ok) throw new Error("HTTP " + res.status);

      if (!res.body || typeof res.body.getReader !== "function") {
        return res.blob().then(function (b) { onGot(b.size); return b; });
      }

      var reader = res.body.getReader();
      var chunks = [];
      var got = 0;

      function pump() {
        return reader.read().then(function (r) {
          if (r.done) return new Blob(chunks);
          chunks.push(r.value);
          got += r.value.length;
          onGot(got);
          return pump();
        });
      }
      return pump();
    }).then(function (blob) {
      return blob.arrayBuffer().then(function (ab) {
        return storeInCache(url, ab, "application/octet-stream");
      });
    }).catch(function () { /* 下不下都行，MediaPipe 自己会再试 */ });
  }

  /** 三个文件串行下，allDone 时全部到位 */
  function preloadHandModel(onProgress) {
    var base = 0;
    return HAND_FILES.reduce(function (chain, f) {
      return chain.then(function () {
        return fetchOne(f.url, function (got) {
          onProgress(Math.min(HAND_TOTAL, base + got), HAND_TOTAL);
        }).then(function () {
          base += f.bytes;
          onProgress(Math.min(HAND_TOTAL, base), HAND_TOTAL);
        });
      });
    }, Promise.resolve());
  }

  function prepare() {
    if (!checkProtocol()) return;

    registerSW();

    cursorEl = $("cursor");
    camBox = $("camBox");
    camVideo = $("camVideo");
    camCanvas = $("camCanvas");
    modeBtn = $("modeBtn");
    galaxyWrap = $("galaxyWrap");
    galaxyFrame = $("galaxyFrame");
    backBtn = $("backBtn");
    handHint = $("handHint");
    blessingEl = $("blessing");

    if (backBtn) backBtn.addEventListener("click", leaveGalaxy);

    var again = $("blessingAgain");
    if (again) {
      again.addEventListener("click", function () {
        if (!blessingEl) return;
        blessingEl.classList.remove("is-on");
        setTimeout(function () {
          blessingEl.hidden = true;
          enterGalaxy();
        }, 600);
      });
    }

    if (modeBtn) {
      modeBtn.addEventListener("click", function () {
        if (mode === "gesture") {
          PX.gesture.stop();
          setMode("mouse");
          if (camBox) camBox.hidden = true;
          setHint("\u5df2\u5207\u5230\u9f20\u6807");
        } else {
          setHint("\u6b63\u5728\u6253\u5f00\u6444\u50cf\u5934\u2026");
          PX.gesture.init(camVideo, camCanvas);
        }
      });
    }

    wireGesture();
    setMode("gesture");

    PX.init(canvas, N);

    // 摄像头一开就把那一行打勾
    PX.on("gesture:stream", function () { prepSet("cam", "ok", "已允许"); });

    prepSet("cam", "run", "等待允许");
    prepSet("model", "run", "0%");

    var bar = $("modelBar");
    function showProgress(got, total) {
      var pct = Math.min(100, Math.round((got / total) * 100));
      if (bar) bar.style.width = pct + "%";
      prepSet("model", "run",
        pct + "%   " + (got / 1048576).toFixed(1) + " / " + (total / 1048576).toFixed(1) + " MB");
    }

    // 先把模型拉下来（带进度），再让 MediaPipe 初始化——那时直接读缓存
    var camJob = preloadHandModel(showProgress).then(function () {
      if (bar) bar.style.width = "100%";
      prepSet("model", "run", "初始化中");
      return PX.gesture.init(camVideo, camCanvas);
    }).then(function (ok) {
      if (ok) {
        prepSet("cam", "ok", "已允许");
        prepSet("model", "ok", "已就绪");
      } else {
        prepSet("cam", "bad", "未允许");
        prepSet("model", "bad", "已跳过");
        setMode("mouse");
      }
      return ok;
    }).catch(function () { return false; });

    prepSet("galaxy", "run", "预下载");
    var galJob = prefetchGalaxy().then(function () {
      prepSet("galaxy", "ok", "已就绪");
    }).catch(function () {
      prepSet("galaxy", "warn", "稍后再加载");
    });

    prepSet("mic", "run", "等待允许");
    var micJob = initMic().then(function (ok) {
      mic.ok = ok;
      prepSet("mic", ok ? "ok" : "warn", ok ? "已允许" : "未允许，可点蜡烛");
      return ok;
    }).catch(function () { return false; });

    Promise.all([
      withTimeout(camJob, 90000),
      withTimeout(galJob, 95000),
      withTimeout(micJob, 30000)
    ]).then(function (res) {
      var btn = $("startBtn");
      var note = $("prepNote");
      if (btn) {
        btn.disabled = false;
        btn.textContent = "开始";
      }
      if (note) {
        note.textContent = res[0] ? "都准备好了 —— 可以开始"
                                  : "没拿到摄像头，将用鼠标模式玩";
      }
    });
  }

  function begin() {
    A.unlock();
    var veil = $("veil");
    if (veil) {
      veil.classList.add("is-out");
      setTimeout(function () { veil.hidden = true; }, 620);
    }
    enterGift();
  }

  prepare();
  $("startBtn").addEventListener("click", begin);

  $("soundBtn").addEventListener("click", function () {
    var on = this.getAttribute("aria-pressed") !== "true";
    this.setAttribute("aria-pressed", String(on));
    this.textContent = on ? "♪" : "⨯";
    A.setEnabled(on);
  });

  canvas.addEventListener("pointerdown", function (e) {
    e.preventDefault();
    onTap(e.clientX, e.clientY);
  });

  window.addEventListener("keydown", function (e) {
    if (e.key === "r" || e.key === "R") location.reload();
  });

  // 尺寸变化：重新铺一次当前形状
  PX.on("resize", function () {
    if (stage === "boot") return;
    var map = { gift: "gift", balloon: "balloons", cake: "cake", tree: "tree", finale: "scatter" };
    var name = map[stage];
    if (stage === "gift") PX.setShape(PX.gift3d(N), { teleport: true });
    else if (name) PX.setShape(shapeOf(name), { teleport: true });
  });
})();