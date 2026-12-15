function createTowerAudio(button, t) {
  const AudioContext = window.AudioContext ?? window.webkitAudioContext;
  const preferenceKey = "tower-defense-sound";
  const tones = {
    impact: {wave:"triangle", start:225, end:63, duration:.24, volume:.29},
    bossImpact: {wave:"triangle", start:155, end:35, duration:.55, volume:.38},
    crack: {wave:"sawtooth", start:485, end:92, duration:.055, volume:.085},
    warning: {wave:"sine", start:760, end:620, duration:.17, volume:.17},
    build: {wave:"sine", start:320, end:620, duration:.13, volume:.15},
    merge: {wave:"triangle", start:420, end:880, duration:.18, volume:.12},
    shot: {wave:"triangle", start:350, end:140, duration:.065, volume:.085},
    cannon: {wave:"triangle", start:155, end:42, duration:.18, volume:.18},
    lightning: {wave:"sawtooth", start:790, end:280, duration:.09, volume:.055}
  };
  let enabled = true;
  try {
    enabled = localStorage.getItem(preferenceKey) !== "off";
  } catch {
    // The setting still works for the current page.
  }

  let context;
  let output;
  let resuming;
  let nextShot = 0;
  let nextImpact = 0;

  function unlock() {
    if (!enabled || !AudioContext) return;
    try {
      if (!context) {
        context = new AudioContext();
        output = context.createGain();
        output.connect(context.destination);
      }
      if (context.state !== "running" && !resuming) {
        resuming = context.resume().catch(() => {}).finally(() => { resuming = undefined; });
      }
    } catch {
      // Audio may be unavailable even when the browser exposes the API.
    }
  }

  function render() {
    button.textContent = t(enabled ? "効果音オン" : "効果音オフ");
    button.setAttribute("aria-pressed", String(enabled));
  }

  button.hidden = !AudioContext;
  button.onclick = () => {
    enabled = !enabled;
    if (output) output.gain.value = enabled ? 1 : 0;
    if (enabled) unlock();
    try {
      localStorage.setItem(preferenceKey, enabled ? "on" : "off");
    } catch {
      // The setting still works for the current page.
    }
    render();
  };
  render();
  document.addEventListener("click", unlock, true);

  function play(name, isShot = false, delay = 0) {
    if (!enabled) return;
    if (context?.state !== "running") {
      if (!isShot && resuming) void resuming.then(() => {
        if (context.state === "running") play(name, false, delay);
      });
      return;
    }
    const now = context.currentTime + delay;
    if (isShot && now < nextShot) return;
    if (isShot) nextShot = now + .085;

    const tone = tones[name];
    const end = now + tone.duration;
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    oscillator.type = tone.wave;
    oscillator.frequency.setValueAtTime(tone.start, now);
    oscillator.frequency.exponentialRampToValueAtTime(tone.end, end);
    envelope.gain.setValueAtTime(.001, now);
    envelope.gain.linearRampToValueAtTime(tone.volume, now + .006);
    envelope.gain.exponentialRampToValueAtTime(.001, end);
    oscillator.connect(envelope);
    envelope.connect(output);
    oscillator.onended = () => {
      oscillator.disconnect();
      envelope.disconnect();
    };
    oscillator.start(now);
    oscillator.stop(end);
  }

  return {
    render,
    build: () => play("build"),
    merge: () => play("merge"),
    baseHit(boss, warn) {
      const now = context?.currentTime ?? 0;
      if (boss || now >= nextImpact) {
        nextImpact = now + .12;
        play("crack");
        play(boss ? "bossImpact" : "impact");
      }
      if (warn) {
        play("warning", false, .15);
        play("warning", false, .36);
      }
    },
    fire(type) {
      play(type.projectileSpeed ? "cannon" : type.chainRange ? "lightning" : "shot", true);
    }
  };
}
