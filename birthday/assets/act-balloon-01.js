/* ============================================================
   第二幕：气球
   气球从下方以恒定速度飘上来，每个一个字，戳破掉彩纸
   集齐后自动进入下一幕
   ============================================================ */

(function () {
  "use strict";

  var B = window.BDAY;
  var $ = B.$;

  var refs = {};
  var balloons = [];
  var queue = [];
  var popped = [];
  var poppedNum = 0;
  var spawnTimer = null;
  var finished = false;
  var running = false;
  var balloonW = 96;
  var balloonH = 131;

  var cfg = {
    blessing: "曹总生日快乐",
    balloonWDesktop: 96,
    balloonWMobile: 70,
    // 生成节流：飘出屏幕的气球会补回来，但最多补这么多，别卡住
    maxSpawn: 18
  };

  var spawnCount = 0;

  function size() {
    var r = refs.layer.getBoundingClientRect();
    return { w: r.width, h: r.height };
  }

  function shuffled(n) {
    var arr = [];
    for (var i = 0; i < n; i++) arr.push(i);
    for (var j = arr.length - 1; j > 0; j--) {
      var k = Math.floor(Math.random() * (j + 1));
      var t = arr[j]; arr[j] = arr[k]; arr[k] = t;
    }
    return arr;
  }

  function makeBalloon(charIndex) {
    var box = size();
    if (box.w < balloonW + 10 || box.h < 80) return;

    var btn = B.el("button", "balloon");
    btn.type = "button";
    btn.setAttribute("aria-label", "戳破气球，得到一个字");
    btn.style.width = balloonW + "px";
    btn.style.height = balloonH + "px";

    var art = B.el("span", "balloon__art");
    var img = document.createElement("img");
    img.src = "assets/balloon.svg";
    img.alt = "";
    img.setAttribute("aria-hidden", "true");
    img.width = 220;
    img.height = 300;
    art.appendChild(img);

    if (B.stickers && B.stickers.wishCount) {
      // 礼物图放好之后，按索引分给第 2、第 4 个气球
      var slot = B.stickers.findSlot(charIndex);
      if (slot) {
        var sticker = document.createElement("img");
        sticker.className = "balloon__sticker";
        sticker.src = B.stickers.path(slot);
        sticker.alt = "";
        sticker.setAttribute("aria-hidden", "true");
        sticker.onerror = function () { sticker.remove(); };
        art.appendChild(sticker);
      }
    }

    if (cfg.charMode === "text" || !cfg.charMode) {
      art.appendChild(B.el("span", "balloon__glyph", cfg.blessingChars[charIndex]));
    }

    btn.appendChild(art);

    var maxX = Math.max(0, box.w - balloonW);
    var x = Math.random() * maxX;
    for (var guard = 0; guard < 8; guard++) {
      var clash = balloons.some(function (b) {
        return !b.dead && Math.abs(b.x - x) < balloonW * 0.7 && b.y > box.h * 0.42;
      });
      if (!clash) break;
      x = Math.random() * maxX;
    }

    var b = {
      el: btn,
      index: charIndex,
      x: x,
      y: box.h + 10,
      w: balloonW,
      h: balloonH,
      speed: B.css.risePx * (0.86 + Math.random() * 0.34),
      swayAmp: B.css.swayPx,
      swayFreq: 0.32 + Math.random() * 0.26,
      phase: Math.random() * Math.PI * 2,
      born: performance.now(),
      dead: false
    };

    btn.addEventListener("click", function (e) {
      e.stopPropagation();
      pop(b);
    });

    refs.layer.appendChild(btn);
    balloons.push(b);
    paint(b);
  }

  function paint(b) {
    var t = (performance.now() - b.born) / 1000;
    var sway = Math.sin(t * b.swayFreq * Math.PI * 2 + b.phase) * b.swayAmp;
    b.el.style.transform =
      "translate3d(" + (b.x + sway).toFixed(2) + "px," + b.y.toFixed(2) + "px,0)";
  }

  function pop(b) {
    if (b.dead) return;
    b.dead = true;

    b.el.classList.add("is-popping");
    setTimeout(function () { if (b.el.parentNode) b.el.remove(); }, 280);

    B.fx.confetti(b.x + b.w / 2, b.y + b.h * 0.36, 32);
    B.sfx.pop(b.index);

    if (!popped[b.index]) {
      popped[b.index] = true;
      poppedNum++;
      B.setProgress("气球 " + poppedNum + "/" + cfg.blessingChars.length);
      if (poppedNum < cfg.blessingChars.length) {
        refs.hint.textContent = "还差 " + (cfg.blessingChars.length - poppedNum) + " 个";
      }
    }

    if (poppedNum === cfg.blessingChars.length) finish();
  }

  function tick() {
    if (!running) return;
    var box = size();

    for (var i = balloons.length - 1; i >= 0; i--) {
      var b = balloons[i];
      if (b.dead) { balloons.splice(i, 1); continue; }
      b.y -= b.speed * (1 / 60);
      if (b.y + b.h < -30) {
        // 漏出去了：回收重来
        if (b.el.parentNode) b.el.remove();
        balloons.splice(i, 1);
        if (!finished && spawnCount < cfg.maxSpawn * 2) {
          queue.push(b.index);
          spawnCount++;
        }
        continue;
      }
      paint(b);
    }

    requestAnimationFrame(tick);
  }

  function spawnLoop() {
    if (!running) return;
    if (spawnCount < cfg.maxSpawn && queue.length && balloons.length < 7) {
      makeBalloon(queue.shift());
      spawnCount++;
    }
    spawnTimer = setTimeout(spawnLoop, B.css.spawnMs);
  }

  function finish() {
    if (finished) return;
    finished = true;

    balloons.forEach(function (b) {
      b.el.style.transition = "opacity 0.7s ease";
      b.el.style.opacity = "0.18";
      b.el.style.pointerEvents = "none";
    });

    refs.hint.textContent = "「曹总生日快乐」—— 还差最后一步";
    B.setProgress("气球 完成");
    B.sfx.ding(7);

    setTimeout(function () {
      B.go("cake");
    }, 1900);
  }

  function cleanup() {
    running = false;
    if (spawnTimer) { clearTimeout(spawnTimer); spawnTimer = null; }
    balloons.forEach(function (b) { if (b.el.parentNode) b.el.remove(); });
    balloons = [];
  }

  B.actBalloon = {
    init: function () {
      refs.layer = $("balloonLayer");
      refs.hint = $("hint");
      cfg.blessingChars = Array.from(cfg.blessing);
      cfg.charMode = "text";
      return this;
    },

    enter: function () {
      balloonW = B.isMobile ? cfg.balloonWMobile : cfg.balloonWDesktop;
      balloonH = Math.round(balloonW * (300 / 220));

      balloons = [];
      queue = shuffled(cfg.blessingChars.length);
      popped = new Array(cfg.blessingChars.length).fill(false);
      poppedNum = 0;
      spawnCount = 0;
      finished = false;
      running = true;

      refs.hint.textContent = "气球飘上来了，一个个戳破，把字凑齐";

      // 先补三个，别让开场太空
      for (var i = 0; i < 2; i++) setTimeout(function () { if (running) {
        makeBalloon(queue.shift()); spawnCount++;
      } }, i * 300);

      requestAnimationFrame(tick);
      spawnTimer = setTimeout(spawnLoop, B.css.spawnMs);
    },

    exit: cleanup,

    reset: cleanup,

    /** 供跨模块复用：按索引戳破（调试/演示用） */
    popIndex: function (i) {
      var b = balloons.filter(function (x) { return !x.dead && x.index === i; })[0];
      if (b) pop(b);
    }
  };
})();