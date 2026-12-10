/* ============================================================
   手势输入（MediaPipe HandLandmarker）
   输出：hand 事件（光标位置）、pinch、fist、open
   判定沿用之前验证过的那套：
     - 捏合要求食指中指伸着（不然握拳必误判）
     - One Euro 滤波
   ============================================================ */

(function () {
  "use strict";

  var PX = window.PX;

  var PINCH_ON = 0.42;
  var PINCH_EXT_MIN = 1.15;
  var FIST_SPAN = 1.45;      // 张开度低于这个算握拳
  var OPEN_SPAN = 2.05;

  /* ---------------- One Euro ---------------- */

  function OneEuro(minCutoff, beta, dCutoff) {
    this.minCutoff = minCutoff; this.beta = beta; this.dCutoff = dCutoff;
    this.has = false; this.xPrev = 0; this.dxPrev = 0; this.tPrev = 0;
  }
  OneEuro.prototype._alpha = function (cutoff, dt) {
    var tau = 1 / (2 * Math.PI * cutoff);
    return 1 / (1 + tau / dt);
  };
  OneEuro.prototype.filter = function (x, t) {
    if (!this.has) { this.has = true; this.xPrev = x; this.tPrev = t; return x; }
    var dt = Math.max(1e-3, (t - this.tPrev) / 1000);
    var dx = (x - this.xPrev) / dt;
    var edx = this.dxPrev + this._alpha(this.dCutoff, dt) * (dx - this.dxPrev);
    var cutoff = this.minCutoff + this.beta * Math.abs(edx);
    var a = this._alpha(cutoff, dt);
    var y = this.xPrev + a * (x - this.xPrev);
    this.xPrev = y; this.dxPrev = edx; this.tPrev = t;
    return y;
  };
  OneEuro.prototype.reset = function () { this.has = false; this.dxPrev = 0; };

  var fx = new OneEuro(1.5, 0.8, 1.0);
  var fy = new OneEuro(1.5, 0.8, 1.0);

  /* ---------------- 状态 ---------------- */

  var state = {
    ready: false,
    running: false,
    lastHand: 0,
    hands: 0,
    pinch: false,
    fist: false,
    span: 0
  };

  var video = null, preview = null, previewCtx = null;
  var stream = null, landmarker = null, raf = null;
  var lastDetect = 0;
  var pinchHold = 0, releaseHold = 0;

  PX.gesture = {
    state: state,
    check: check,
    init: init,
    stop: stop
  };

  /* ---------------- 环境检查 ---------------- */

  function check() {
    if (location.protocol === "file:") {
      return { ok: false, code: "file", message: "双击打开用不了摄像头" };
    }
    if (!window.isSecureContext) {
      return { ok: false, code: "insecure", message: "需要 https 或 localhost" };
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      return { ok: false, code: "unsupported", message: "这个浏览器没有摄像头接口" };
    }
    return { ok: true };
  }

  /* ---------------- 摄像头 + 模型 ---------------- */

  function abs(rel) { return new URL(rel, window.location.href).href; }

  function init(videoEl, previewEl) {
    video = videoEl;
    preview = previewEl;
    if (preview) {
      preview.width = 160;
      preview.height = 120;
      previewCtx = preview.getContext("2d");
    }

    var pre = check();
    if (!pre.ok) {
      PX.emit("gesture:fail", pre);
      return Promise.resolve(false);
    }

    return navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: "user" },
      audio: false
    }).then(function (s) {
      stream = s;
      video.srcObject = s;
      PX.emit("gesture:stream");
      return video.play().catch(function () {});
    }).then(function () {
      return import(abs("mediapipe/vision_bundle.mjs"));
    }).then(function (vision) {
      if (!vision || !vision.FilesetResolver) {
        throw new Error("找不到 MediaPipe 模块");
      }
      return vision.FilesetResolver.forVisionTasks(abs("mediapipe/wasm"))
        .then(function (fileset) {
          var opts = {
            baseOptions: {
              modelAssetPath: abs("mediapipe/hand_landmarker.task"),
              delegate: "GPU"
            },
            runningMode: "VIDEO",
            numHands: 1,
            minHandDetectionConfidence: 0.45,
            minHandPresenceConfidence: 0.45,
            minTrackingConfidence: 0.45
          };
          return vision.HandLandmarker.createFromOptions(fileset, opts)
            .catch(function () {
              opts.baseOptions.delegate = "CPU";
              return vision.HandLandmarker.createFromOptions(fileset, opts);
            });
        });
    }).then(function (lm) {
      landmarker = lm;
      state.ready = true;
      state.running = true;
      lastDetect = 0;
      loop();
      PX.emit("gesture:ready");
      return true;
    }).catch(function (err) {
      stop();
      PX.emit("gesture:fail", { code: "error", message: (err && err.message) || String(err) });
      return false;
    });
  }

  /* ---------------- 识别 ---------------- */

  function dist(a, b) {
    var dx = a.x - b.x, dy = a.y - b.y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  function onHand(lm, now) {
    if (!lm || lm.length < 21) {
      state.hands = 0;
      if (state.pinch) { state.pinch = false; PX.emit("pinch:end"); }
      state.fist = false;
      fx.reset(); fy.reset();
      PX.emit("hand", { active: false });
      drawPreview(null);
      return;
    }

    state.hands = 1;
    state.lastHand = now;

    var wrist = lm[0], mcp = lm[9];
    var scale = dist(wrist, mcp) || 0.0001;

    var pinchD = dist(lm[4], lm[8]) / scale;
    var span = dist(lm[4], lm[20]) / scale;
    var extIndex = dist(lm[8], lm[0]) / scale;
    var extMiddle = dist(lm[12], lm[0]) / scale;

    // 掌心（镜像，让"往右"和视觉一致）
    var hx = 1 - (wrist.x + mcp.x) / 2;
    var hy = (wrist.y + mcp.y) / 2;

    var sx = fx.filter(hx, now);
    var sy = fy.filter(hy, now);

    state.span = span;

    // 捏合：距离够近 + 食指中指是伸着的
    var isPinch = pinchD < PINCH_ON && extIndex > PINCH_EXT_MIN && extMiddle > PINCH_EXT_MIN * 0.9;

    if (!state.pinch) {
      if (isPinch) pinchHold++; else pinchHold = 0;
      if (pinchHold >= 2) {
        state.pinch = true;
        releaseHold = 0;
        PX.emit("pinch", { x: sx * window.innerWidth, y: sy * window.innerHeight });
      }
    } else {
      if (!isPinch) releaseHold++; else releaseHold = 0;
      if (releaseHold >= 2) {
        state.pinch = false;
        pinchHold = 0;
        PX.emit("pinch:end");
      }
    }

    // 握拳 / 张开（捏合时不判，免得打架）
    if (!state.pinch) {
      if (!state.fist && span < FIST_SPAN) {
        state.fist = true;
        PX.emit("fist");
      } else if (state.fist && span > FIST_SPAN + 0.35) {
        state.fist = false;
        PX.emit("open");
      }
    }

    PX.emit("hand", { active: true, x: sx * window.innerWidth, y: sy * window.innerHeight });
    drawPreview(lm);
  }

  function drawPreview(lm) {
    if (!previewCtx) return;
    var w = preview.width, h = preview.height;
    previewCtx.clearRect(0, 0, w, h);
    if (!lm) return;

    previewCtx.fillStyle = "rgba(126, 240, 200, 0.9)";
    for (var i = 0; i < lm.length; i++) {
      var x = (1 - lm[i].x) * w;
      var y = lm[i].y * h;
      previewCtx.beginPath();
      previewCtx.arc(x, y, i % 5 === 0 ? 2.6 : 1.6, 0, Math.PI * 2);
      previewCtx.fill();
    }
  }

  function loop() {
    if (!state.running) return;
    raf = requestAnimationFrame(loop);

    var now = performance.now();
    if (now - lastDetect < 33) return;     // 约 30fps
    lastDetect = now;

    if (!video || video.readyState < 2) return;

    var res = null;
    try {
      res = landmarker.detectForVideo(video, now);
    } catch (e) {
      return;
    }
    if (!res) return;

    var lm = (res.landmarks && res.landmarks.length) ? res.landmarks[0] : null;
    onHand(lm, now);
  }

  function stop() {
    state.running = false;
    if (raf) { cancelAnimationFrame(raf); raf = null; }
    if (stream) {
      stream.getTracks().forEach(function (t) { t.stop(); });
      stream = null;
    }
    if (video) {
      video.srcObject = null;
    }
    PX.emit("hand", { active: false });
  }
})();