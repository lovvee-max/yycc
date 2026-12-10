/* ============================================================
   第一幕：礼盒 + 权限预检
   三项检查都确认后才放行：麦克风 / 声音 / 全屏
   麦克风失败时降级为「点击吹蜡烛」，其余两项不受影响
   ============================================================ */

(function () {
  "use strict";

  var B = window.BDAY;
  var $ = B.$;

  var mic = { state: "idle", ok: false, denied: false, reason: "" };
  var audioState = { state: "idle", ok: false };
  var screenState = { state: "idle", ok: false };

  var refs = {};
  var stream = null;
  var meterCtx = null;
  var meterRAF = null;

  B.mic = mic;

  /* ---------------- 工具 ---------------- */

  function setCheck(id, state, icon, label) {
    var row = $(id);
    if (!row) return;
    row.dataset.state = state;
    row.querySelector(".check__icon").textContent = icon;
    row.querySelector(".check__state").textContent = label;
  }

  function refreshGo() {
    var allPassed = mic.state === "ok" || mic.state === "fail";
    var canGo = allPassed && audioState.ok && screenState.ok;
    refs.goBtn.disabled = !canGo;

    var notes = [];
    if (mic.state !== "ok" && mic.state !== "fail") notes.push("麦克风还没测");
    if (!audioState.ok) notes.push("声音还没确认");
    if (!screenState.ok) notes.push("全屏还差一步");
    refs.goNote.textContent = canGo
      ? "都准备好了，点进去吧"
      : "上面三项都确认过，就能进去了（" + notes.join("、") + "）";
  }

  /* ---------------- 麦克风 ---------------- */

  function stopMicMeter() {
    if (meterRAF) { cancelAnimationFrame(meterRAF); meterRAF = null; }
  }

  function releaseMic() {
    stopMicMeter();
    if (stream) {
      stream.getTracks().forEach(function (t) { t.stop(); });
      stream = null;
    }
    if (meterCtx) {
      meterCtx.close().catch(function () {});
      meterCtx = null;
    }
  }

  function micFail(reason, desc) {
    mic.state = "fail";
    mic.ok = false;
    setCheck("checkMic", "fail", "!", "不可用");
    refs.micDesc.textContent = desc;
    refs.cakeHintFallback = true;
    releaseMic();
    B.emit("mic:result", { ok: false, reason: reason });
    refreshGo();
  }

  function micPass() {
    mic.state = "ok";
    mic.ok = true;
    mic.stream = stream;
    mic.analyser = window.__bdayAnalyser === undefined ? null : window.__bdayAnalyser;
    setCheck("checkMic", "ok", "✓", "已授权");
    refs.micDesc.textContent = "权限拿到了。一会儿对着它吹，火苗会被吹歪";
    stopMicMeter();
    B.emit("mic:result", { ok: true });
    refreshGo();
  }

  function startMicTest() {
    if (mic.state === "testing" || mic.state === "ok") return Promise.resolve(mic.ok);

    if (!B.device.micSupported) {
      micFail("unsupported", "这个浏览器拿不到麦克风，蜡烛改成点一下吹灭");
      return Promise.resolve(false);
    }
    if (!B.device.secureContext) {
      micFail("insecure", "当前不是 https 或本地服务器，浏览器不给麦克风，改成点击吹灭");
      return Promise.resolve(false);
    }

    mic.state = "testing";
    setCheck("checkMic", "testing", "◠", "测试中");
    refs.micDesc.textContent = "正在等麦克风数据，随便说句话或吹口气试试";

    return navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
    }).then(function (s) {
      stream = s;
      var AC = window.AudioContext || window.webkitAudioContext;
      meterCtx = new AC();
      var source = meterCtx.createMediaStreamSource(stream);
      var analyser = meterCtx.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.5;
      source.connect(analyser);
      window.__bdayAnalyser = analyser;

      var data = new Uint8Array(analyser.fftSize);
      var startedAt = performance.now();
      var peak = 0;

      var tick = function () {
        if (mic.state !== "testing") return;
        analyser.getByteTimeDomainData(data);
        var sum = 0;
        for (var i = 0; i < data.length; i++) {
          var v = (data[i] - 128) / 128;
          sum += v * v;
        }
        var rms = Math.sqrt(sum / data.length);
        if (rms > peak) peak = rms;

        // 有声音就给反馈：进度往上走
        var level = B.clamp(rms / 0.2, 0, 1);
        refs.micDesc.textContent = rms > 0.012
          ? "收到声音了（" + Math.round(level * 100) + "%），够了，点下面的按钮"
          : "还在收声音…对着麦克风说句话或者吹口气";

        if (peak > 0.05 || performance.now() - startedAt > 6000) {
          micPass();
          return;
        }
        meterRAF = requestAnimationFrame(tick);
      };
      tick();

      // 兜底：即使一直没声音，几秒后也算通过（说明麦克风能用）
      setTimeout(function () {
        if (mic.state === "testing") micPass();
      }, 6500);
    }).catch(function (err) {
      var name = (err && err.name) || "";
      if (name === "NotAllowedError" || name === "SecurityError") {
        mic.denied = true;
        micFail("denied", "你没给麦克风权限。想用的话点浏览器地址栏的锁重新允许，然后刷新页面");
      } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
        micFail("nodevice", "没找到麦克风设备，蜡烛改成点一下吹灭");
      } else {
        micFail("error", "麦克风没连上（" + (name || "未知原因") + "），蜡烛改成点一下吹灭");
      }
      return false;
    });
  }

  refs.micRetry = null;

  /* ---------------- 声音 ---------------- */

  function testAudio() {
    if (audioState.state === "testing") return;
    audioState.state = "testing";
    setCheck("checkAudio", "testing", "◠", "测试中");
    B.audio.unlock().then(function (running) {
      if (!running) {
        audioState.state = "fail";
        audioState.ok = false;
        setCheck("checkAudio", "warn", "!", "静音");
        refs.audioDesc.textContent = "音频起不来，这个浏览器可能禁了。不影响玩，就是没声音";
        // 没声音也能进，给个「就当静音玩」的通道
        audioState.ok = true;
        refreshGo();
        return;
      }
      B.sfx.ding(0);
      setTimeout(function () { B.sfx.ding(4); }, 160);
      audioState.state = "ok";
      audioState.ok = true;
      setCheck("checkAudio", "ok", "✓", "听到了");
      refs.audioDesc.textContent = "听到了。后面气球爆掉、蜡烛吹灭都会响";
      refreshGo();
    });
  }

  /* ---------------- 全屏 ---------------- */

  function testScreen() {
    if (screenState.state === "testing") return;
    if (B.fullscreen.isOn()) {
      screenState = { state: "ok", ok: true };
      setCheck("checkScreen", "ok", "✓", "已全屏");
      refreshGo();
      return;
    }
    screenState.state = "testing";
    setCheck("checkScreen", "testing", "◠", "请求中");
    B.fullscreen.request().then(function (okNow) {
      if (okNow || B.fullscreen.isOn()) {
        screenState = { state: "ok", ok: true };
        setCheck("checkScreen", "ok", "✓", "已全屏");
        refs.screenDesc.textContent = "全屏了，退出全屏按 Esc";
      } else {
        screenState = { state: "fail", ok: false };
        setCheck("checkScreen", "fail", "!", "未全屏");
        refs.screenDesc.textContent = "这次没成功。手机横过来会更好看，再点一次也行";
      }
      refreshGo();
    }).catch(function () {
      screenState = { state: "fail", ok: false };
      setCheck("checkScreen", "fail", "!", "未全屏");
      refreshGo();
    });
  }

  document.addEventListener("fullscreenchange", function () {
    if (B.fullscreen.isOn() && screenState.state !== "ok") {
      screenState = { state: "ok", ok: true };
      setCheck("checkScreen", "ok", "✓", "已全屏");
      refreshGo();
    }
  });

  /* ---------------- 开场 ---------------- */

  var opened = false;

  function openGift() {
    if (opened) return;
    opened = true;

    refs.gift.classList.add("is-open");
    B.audio.unlock();
    setTimeout(function () { B.sfx.unbox(); }, 30);

    document.addEventListener("pointerdown", unlockAudioOnce, { once: true });
    document.addEventListener("keydown", unlockAudioOnce, { once: true });
    function unlockAudioOnce() { B.audio.unlock(); }

    var rect = refs.gift.getBoundingClientRect();
    B.fx.confetti(rect.left + rect.width / 2, rect.top + rect.height * 0.35, 46, 1.1);

    setTimeout(function () {
      refs.giftWrap.classList.add("is-gone");
      refs.checklist.hidden = false;
      refs.hint.textContent = "先确认一下麦克风和声音";
      refreshGo();
      startMicTest();
    }, 620);
  }

  /* ---------------- 对外 ---------------- */

  B.actGift = {
    init: function () {
      refs = {
        gift: $("giftBox"),
        giftWrap: document.querySelector(".gift-wrap"),
        checklist: $("checklist"),
        micDesc: $("micDesc"),
        audioDesc: $("audioDesc"),
        screenDesc: $("screenDesc"),
        goBtn: $("goBtn"),
        goNote: $("goNote"),
        hint: $("hint"),
        barAct: $("barAct")
      };

      refs.gift.addEventListener("click", openGift);
      refs.gift.addEventListener("keydown", function (e) {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openGift(); }
      });

      $("checkMic").addEventListener("click", startMicTest);
      $("checkAudio").addEventListener("click", testAudio);
      $("checkScreen").addEventListener("click", testScreen);

      refs.goBtn.addEventListener("click", function () {
        // 最后再确认一遍麦克风要是已经通过就保留 stream，交给蜡烛幕用
        B.emit("gift:go");
      });

      refreshGo();
      return this;
    },

    /** 进入这一幕 */
    enter: function () {
      refs.hint.textContent = "点一下礼盒，拆开";
      refs.barAct.hidden = true;
    }
  };
})();