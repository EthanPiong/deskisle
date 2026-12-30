// Loaded before the island in the demo. Time only moves when window.step() is called, so every
// frame of a recording is exactly as far from the last one, however long the picture took.
(() => {
  const RealDate = Date;
  const start = new RealDate(2026, 11, 30, 10, 0, 0).getTime();
  let now = 0;
  let next = 0;
  const timers = new Map();
  let frames = [];
  const began = new WeakMap();

  window.Date = class extends RealDate {
    constructor(...parts) {
      if (parts.length === 0) super(start + now);
      else super(...parts);
    }
    static now() {
      return start + now;
    }
  };
  performance.now = () => now;
  window.setTimeout = (run, pause = 0, ...parts) => (timers.set(++next, { at: now + pause, run: () => run(...parts) }), next);
  window.setInterval = (run, pause) => (timers.set(++next, { at: now + pause, every: Math.max(pause, 1), run }), next);
  window.clearTimeout = window.clearInterval = id => timers.delete(id);
  window.requestAnimationFrame = run => (frames.push(run), frames.length);

  const settle = async () => {
    for (let turn = 0; turn < 50; turn++) await null;
  };

  function seek() {
    for (const animation of document.getAnimations()) {
      if (!began.has(animation)) {
        began.set(animation, now);
        animation.pause();
      }
      const time = now - began.get(animation);
      if (time >= animation.effect.getComputedTiming().endTime) animation.finish();
      else animation.currentTime = time;
    }
  }

  window.step = async length => {
    const end = now + length;
    await settle();
    for (;;) {
      const due = [...timers].filter(([, timer]) => timer.at <= end).sort((first, second) => first[1].at - second[1].at)[0];
      if (!due) break;
      const [id, timer] = due;
      now = Math.max(now, timer.at);
      if (timer.every) timer.at += timer.every;
      else timers.delete(id);
      timer.run();
      await settle();
    }
    now = end;
    const waiting = frames;
    frames = [];
    for (const run of waiting) run(now);
    await settle();
    seek();
    await settle();
    seek();
  };
})();
