/* ============================================================
   主控：场景切换 + 进度 + 收尾彩蛋
   ============================================================ */

(function () {
  "use strict";

  var B = window.BDAY;
  var $ = B.$;

  var ORDER = ["gift", "balloon", "cake", "card"];
  var LABEL = { gift: "拆礼", balloon: "气球", cake: "蜡烛", card: "祝福" };
  var TITLE = {
    gift: "先拆开看看",
    balloon: "给曹总的生日气球",
    cake: "吹蜡烛许愿",
    card: "给曹总的祝福"
  };

  var current = "gift";
  var switching = false;
  var refs = {};

  B.current = function () { return current; };

  /* ============================================================
     外部页面接口：圣诞树
     ------------------------------------------------------------
     圣诞树是独立的一页（../圣诞树/index.html），不跟这里绑死。
     以后要换成线上地址、或者换成别的页面，只改 url 一处就行。
     用法：B.tree.open()  /  监听 B.on("tree:open" | "tree:blocked")
     ============================================================ */

  B.tree = {
    enabled: true,
    // 相对生日页的路径；部署到线上时改成 https://... 也可以
    url: "../tree/index.html",
    // 传给圣诞树的 URL 参数，树那边用 ?name=&from= 读取
    query: { name: "曹总", from: "yc" },
    // 新窗口尺寸
    width: 780,
    height: 900,
    // 自动跳转延时（毫秒）：0 = 不自动跳，只留按钮
    autoNextMs: 0,

    buildUrl: function () {
      var q = Object.keys(B.tree.query).map(function (k) {
        return encodeURIComponent(k) + "=" + encodeURIComponent(B.tree.query[k]);
      }).join("&");
      return B.tree.url + (q ? "?" + q : "");
    },

    open: function () {
      if (!B.tree.enabled) {
        B.emit("tree:blocked", { reason: "disabled" });
        return false;
      }

      var win = null;
      try {
        win = window.open(
          B.tree.buildUrl(),
          "bday-tree",
          "width=" + B.tree.width + ",height=" + B.tree.height + ",scrollbars=yes,resizable=yes"
        );
      } catch (e) {
        win = null;
      }

      if (!win || win.closed) {
        // 弹窗被拦：不抱怨，直接在当前标签跳过去
        B.emit("tree:blocked", { reason: "popup" });
        location.href = B.tree.buildUrl();
        return false;
      }

      // 不让新窗口摸到这边
      try { win.opener = null; } catch (e) {}
      B.emit("tree:open");
      return true;
    }
  };

  /* ---------------- 进度与步骤 ---------------- */

  B.setProgress = function (text) {
    if (text) refs.progressText.textContent = text;
  };

  function setSteps(index) {
    var nodes = refs.steps.querySelectorAll(".step");
    for (var i = 0; i < nodes.length; i++) {
      nodes[i].classList.toggle("is-active", i === index);
      nodes[i].classList.toggle("is-done", i < index);
    }
  }

  /* ---------------- 切换场景 ---------------- */

  function viewEl(name) {
    return $("view-" + name);
  }

  B.go = function (name) {
    if (switching || !viewEl(name) || name === current) return Promise.resolve();
    switching = true;

    var from = current;
    var fromEl = viewEl(from);
    var toEl = viewEl(name);
    var fromMod = B.actFor(from);
    var toMod = B.actFor(name);

    if (fromMod && fromMod.exit) fromMod.exit();

    fromEl.classList.remove("is-enter");
    toEl.classList.add("is-enter");

    current = name;
    var idx = ORDER.indexOf(name);
    setSteps(idx);
    refs.title.textContent = TITLE[name] || refs.title.textContent;
    refs.eyebrow.textContent = name === "card" ? "For 曹总" : "Happy Birthday";

    B.sfx.whoosh();

    if (toMod && toMod.enter) toMod.enter();

    setTimeout(function () {
      switching = false;
    }, 560);

    return Promise.resolve();
  };

  B.actFor = function (name) {
    return ({
      gift: B.actGift,
      balloon: B.actBalloon,
      cake: B.actCake,
      card: B.actCard
    })[name] || null;
  };

  /* ---------------- 重新开始 ---------------- */

  function replay() {
    B.fx.clear();
    ORDER.forEach(function (n) {
      var m = B.actFor(n);
      if (m && m.reset) m.reset();
    });
    // 回到气球重新玩；礼盒和权限只在第一次走
    B.go("balloon");
  }

  /* ---------------- 彩蛋 ---------------- */

  function buildEasterEgg() {
    var star = B.el("button", "easter", "✦");
    star.type = "button";
    star.title = "点我";
    star.setAttribute("aria-label", "彩蛋");
    var hits = 0;
    star.addEventListener("click", function () {
      hits++;
      B.fx.confetti(window.innerWidth / 2, window.innerHeight * 0.72, 26 + hits * 8, 1.2);
      B.sfx.pop(hits % 7);
      if (hits === 5) {
        B.fx.rain(160);
        B.sfx.fanfare();
      }
      if (hits === 12) {
        B.fx.rain(260);
      }
    });
    document.body.appendChild(star);
  }

  /* ---------------- 启动 ---------------- */

  function boot() {
    refs.progressText = $("progressText");
    refs.progressFill = $("progressFill");
    refs.steps = $("steps");
    refs.title = $("hudTitle");
    refs.eyebrow = $("hudEyebrow");
    refs.soundBtn = $("soundBtn");
    refs.hint = $("hint");

    // 步骤条
    refs.steps.innerHTML = "";
    ORDER.forEach(function (n) {
      refs.steps.appendChild(B.el("span", "step", LABEL[n]));
    });
    setSteps(0);

    // 音效开关
    refs.soundBtn.addEventListener("click", function () {
      var on = refs.soundBtn.getAttribute("aria-pressed") !== "true";
      refs.soundBtn.setAttribute("aria-pressed", String(on));
      refs.soundBtn.textContent = on ? "♪" : "⨯";
      refs.soundBtn.title = on ? "关闭音效" : "开启音效";
      B.audio.setEnabled(on);
    });

    // 进度条随 B.setProgress 里的文字走不方便，留一个显式接口
    var origSet = B.setProgress;
    B.setProgress = function (text) {
      origSet(text);
      var m = /(\d+)\s*\/\s*(\d+)/.exec(text || "");
      var pct = 0;
      if (m) pct = (parseInt(m[1], 10) / parseInt(m[2], 10)) * 100;
      else if (/完成/.test(text)) pct = 100;
      else if (/气球/.test(text) && !m) pct = 25;
      refs.progressFill.style.width = pct + "%";
    };

    B.fx.init("burst");

    // 各幕初始化
    ["actGift", "actBalloon", "actCake", "actCard"].forEach(function (k) {
      if (B[k] && B[k].init) B[k].init();
    });

    viewEl("gift").classList.add("is-enter");
    ORDER.forEach(function (n) {
      if (n !== "gift") viewEl(n).classList.remove("is-enter");
    });

    buildEasterEgg();

    // 权限确认完 → 进入气球
    B.on("gift:go", function () {
      if (current !== "gift") return;
      B.go("balloon");
    });

    B.on("replay", replay);

    /* ---------------- 圣诞树入口 ---------------- */

    var treeBtn = $("treeBtn");
    var cardGoTimer = null;

    function goTreePage() {
      if (cardGoTimer) { clearTimeout(cardGoTimer); cardGoTimer = null; }
      B.tree.open();
    }

    if (treeBtn) {
      treeBtn.hidden = true;   // 等祝福卡全部翻开再露出来
      treeBtn.addEventListener("click", goTreePage);
    }

    // 祝福卡全部翻开：露出入口，并在 4.5 秒后自动过去
    B.on("card:done", function () {
      if (!B.tree.enabled) return;
      if (treeBtn) {
        treeBtn.hidden = false;
        treeBtn.textContent = "去看看圣诞树 →";
      }
      refs.hint.textContent = "全部翻开了";
      // 自动跳是可选的，默认关（autoNextMs 填 0）
      if (B.tree.autoNextMs > 0) {
        if (cardGoTimer) clearTimeout(cardGoTimer);
        cardGoTimer = setTimeout(function () {
          location.href = B.tree.buildUrl();
        }, B.tree.autoNextMs);
      }
    });

    B.on("tree:blocked", function () {
      refs.hint.textContent = "新窗口被浏览器拦了，允许这个页面开弹窗再试一次";
    });

    B.setProgress("0%");
    refs.progressText.textContent = "等着拆礼物";

    // 窗口尺寸变了，气球宽度可能要对
    window.addEventListener("resize", function () {
      B.isMobile = window.matchMedia("(max-width: 640px)").matches;
      B.device.touch = window.matchMedia("(hover: none) and (pointer: coarse)").matches;
    });

    // 兜底：麦克风拿到的流在页面关闭时释放
    window.addEventListener("pagehide", function () {
      if (B.mic && B.mic.stream) {
        B.mic.stream.getTracks().forEach(function (t) { t.stop(); });
      }
    });
  }

  /* ---------------- 启动（带兜底） ---------------- */

  // 把错误直接摊在页面上，不出白屏
  B.fatal = function (where, err) {
    console.error("[bday] " + where, err);
    var box = document.createElement("pre");
    box.style.cssText = [
      "position:fixed", "inset:auto 12px 12px 12px", "z-index:999",
      "max-height:44vh", "overflow:auto", "margin:0", "padding:12px",
      "border-radius:10px", "background:rgba(120,10,40,.92)", "color:#fff",
      "font-size:12px", "line-height:1.6", "white-space:pre-wrap"
    ].join(";");
    box.textContent = "启动失败：" + where + "\n" +
      ((err && (err.stack || err.message)) || String(err)) +
      "\n\n把这段截给我";
    document.body.appendChild(box);
  };

  function start() {
    try {
      boot();
    } catch (e) {
      B.fatal("主控", e);
    }
  }

  // 最多等 1.2 秒 DOMContentLoaded，迟迟不来也强行启动
  var started = false;
  function once() {
    if (started) return;
    started = true;
    start();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", once);
    setTimeout(once, 1200);
  } else {
    once();
  }
})();