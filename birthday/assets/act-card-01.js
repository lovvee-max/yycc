/* ============================================================
   第四幕：祝福卡
   三张卡，点开翻面，翻完出现收尾
   ============================================================ */

(function () {
  "use strict";

  var B = window.BDAY;
  var $ = B.$;

  var refs = {};
  var cards = [];
  var flippedCount = 0;
  var done = false;

  /* ---------------- 可改配置区 ---------------- */

  var CFG = {
    cards: [
      { label: "One",  text: "新的一岁，忙里也有闲，累时有人递水。" },
      { label: "Two",  text: "想做的事都顺，想见的人都见到。" },
      { label: "Three", text: "还有——年年有今日，岁岁都这么好看。" }
    ],
    finaleBig: "生日快乐，曹总",
    finaleSmall: "—— yc 敬上"
  };

  function buildCards() {
    refs.cards.innerHTML = "";
    cards = [];
    flippedCount = 0;
    done = false;
    refs.finale.hidden = true;

    CFG.cards.forEach(function (data, i) {
      var card = B.el("div", "card" + (i > 0 ? " is-waiting" : ""));
      card.setAttribute("role", "button");
      card.setAttribute("tabindex", "0");
      card.setAttribute("aria-label", "第 " + (i + 1) + " 张祝福卡，点开看看");

      var inner = B.el("div", "card__inner");

      var back = B.el("div", "card__face card__back");
      var front = B.el("div", "card__face card__front");
      front.appendChild(B.el("p", "card__label", data.label));
      front.appendChild(B.el("p", "card__text", data.text));
      front.appendChild(B.el("span", "card__num", "0" + (i + 1)));

      inner.appendChild(front);
      inner.appendChild(back);
      card.appendChild(inner);

      (function (node, index) {
        var open = function () { flip(index); };
        node.addEventListener("click", open);
        node.addEventListener("keydown", function (e) {
          if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); }
        });
      })(card, i);

      refs.cards.appendChild(card);
      cards.push({ el: card, flipped: false, index: i });
    });
  }

  function flip(index) {
    if (done) return;
    var c = cards[index];
    if (!c || c.flipped) return;

    c.flipped = true;
    c.el.classList.add("is-flipped");
    c.el.classList.remove("is-waiting");

    var r = c.el.getBoundingClientRect();
    B.fx.sparks(r.left + r.width / 2, r.top + r.height / 2, 18);
    B.sfx.ding(index * 3);
    B.setProgress("卡片 " + (flippedCount + 1) + "/" + cards.length);

    flippedCount++;

    // 下一张解锁
    if (cards[flippedCount]) {
      cards[flippedCount].el.classList.remove("is-waiting");
    }

    if (flippedCount === cards.length) {
      setTimeout(finish, 700);
    }
  }

  function finish() {
    if (done) return;
    done = true;

    refs.finale.hidden = false;
    refs.finaleSmall.textContent = CFG.finaleSmall;
    B.setProgress("全部完成");
    B.sfx.fanfare();
    B.fx.rain(120);

    B.emit("card:done");

    // 自己也把出口备好，不依赖外部监听
    var nextUrl = (B.tree && B.tree.enabled && B.tree.buildUrl) ? B.tree.buildUrl() : null;
    var treeBtn = document.getElementById("treeBtn");
    if (nextUrl) {
      if (treeBtn) {
        treeBtn.hidden = false;
        treeBtn.textContent = "马上去点亮圣诞树 →";
        treeBtn.addEventListener("click", function () { location.href = nextUrl; });
      }
      refs.hint.textContent = "全部翻开了";
      var autoMs = (B.tree && B.tree.autoNextMs) || 0;
      if (autoMs > 0) setTimeout(function () { location.href = nextUrl; }, autoMs);
    } else {
      refs.hint.textContent = "全部翻开了";
    }
  }

  B.actCard = {
    init: function () {
      refs.cards = $("cards");
      refs.finale = $("finale");
      refs.finale.querySelector(".finale__big").textContent = CFG.finaleBig;
      refs.hint = $("hint");

      $("replayBtn").addEventListener("click", function () {
        B.emit("replay");
      });

      buildCards();
      return this;
    },

    enter: function () {
      buildCards();
      refs.hint.textContent = "三张卡，一张一张点开";
    },

    exit: function () {},

    reset: function () {
      buildCards();
    },

    forceAll: function () {
      for (var i = 0; i < cards.length; i++) flip(i);
    }
  };
})();