// Injected before any page script (Page.addScriptToEvaluateOnNewDocument). Freezes the page's
// sense of time so a film frame is a pure function of the frame index:
// - performance.now / Date.now return virtual time
// - requestAnimationFrame, setTimeout and setInterval run only when the driver advances time
// - CSS animations and transitions are paused and seeked to virtual time every frame
// - playing <video> elements are seeked to virtual time every frame
// Real time still passes for network and image decoding, which the driver waits out separately.
(() => {
  const realSetTimeout = window.setTimeout.bind(window);
  const realPerfNow = performance.now.bind(performance);
  const realDateNow = Date.now;
  const epoch = realDateNow();
  let now = 0;
  let running = false;
  let rafSeq = 0;
  let rafQueue = new Map();
  let timerSeq = 0;
  const timers = new Map();
  const animationStarts = new WeakMap();

  const virtualNow = () => (running ? now : realPerfNow());
  performance.now = virtualNow;
  Date.now = () => (running ? epoch + now : realDateNow());

  const realRaf = window.requestAnimationFrame.bind(window);
  const realCaf = window.cancelAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => {
    if (!running) return realRaf(cb);
    rafSeq += 1;
    rafQueue.set(rafSeq, cb);
    return -rafSeq;
  };
  window.cancelAnimationFrame = (id) => {
    if (id < 0) rafQueue.delete(-id);
    else realCaf(id);
  };

  const realClearTimeout = window.clearTimeout.bind(window);
  window.setTimeout = (cb, ms = 0, ...args) => {
    if (!running || typeof cb !== "function") return realSetTimeout(cb, ms, ...args);
    timerSeq += 1;
    timers.set(timerSeq, { at: now + Math.max(0, ms), cb, args, every: 0 });
    return -timerSeq;
  };
  window.setInterval = (
    (realSetInterval) =>
    (cb, ms = 0, ...args) => {
      if (!running || typeof cb !== "function") return realSetInterval(cb, ms, ...args);
      timerSeq += 1;
      const every = Math.max(1, ms);
      timers.set(timerSeq, { at: now + every, cb, args, every });
      return -timerSeq;
    }
  )(window.setInterval.bind(window));
  window.clearTimeout = (id) => (id < 0 ? timers.delete(-id) : realClearTimeout(id));
  window.clearInterval = window.clearTimeout;

  function runTimers() {
    for (let guard = 0; guard < 1000; guard++) {
      let next = null;
      for (const [id, timer] of timers) {
        if (timer.at <= now && (!next || timer.at < next[1].at)) next = [id, timer];
      }
      if (!next) return;
      const [id, timer] = next;
      if (timer.every) timer.at += timer.every;
      else timers.delete(id);
      try {
        timer.cb(...timer.args);
      } catch (error) {
        console.error(error);
      }
    }
  }

  function seekAnimations() {
    for (const animation of document.getAnimations()) {
      if (!animationStarts.has(animation)) animationStarts.set(animation, now);
      animation.pause();
      animation.currentTime = now - animationStarts.get(animation);
    }
  }

  // Playing videos run on real time. Keep them playing (so players show their playing state)
  // but seek each one to where virtual time says it should be before every frame.
  const videoStarts = new WeakMap();
  async function seekVideos() {
    const seeks = [];
    for (const video of document.querySelectorAll("video")) {
      if (video.paused || video.ended) {
        videoStarts.delete(video);
        continue;
      }
      if (!videoStarts.has(video)) videoStarts.set(video, { at: now, from: video.currentTime });
      const start = videoStarts.get(video);
      const target = start.from + (now - start.at) / 1000;
      if (Number.isFinite(video.duration) && target >= video.duration) continue;
      seeks.push(
        new Promise((resolve) => {
          video.addEventListener("seeked", resolve, { once: true });
          realSetTimeout(resolve, 1000);
          video.currentTime = target;
        }),
      );
    }
    await Promise.all(seeks);
  }

  const macrotask = () => new Promise((resolve) => realSetTimeout(resolve, 0));

  window.__virtualTime = {
    isRunning: () => running,
    start() {
      running = true;
      now = 0;
    },
    /** Advance by `ms`, firing due timers and one rAF batch, then let React commit. */
    async advance(ms) {
      now += ms;
      runTimers();
      const batch = rafQueue;
      rafQueue = new Map();
      for (const cb of batch.values()) {
        try {
          cb(now);
        } catch (error) {
          console.error(error);
        }
      }
      // React schedules commits on a real MessageChannel; give it a few real turns.
      for (let i = 0; i < 3; i++) await macrotask();
      seekAnimations();
      await seekVideos();
      await new Promise((resolve) => realRaf(() => resolve()));
      return now;
    },
  };
})();
