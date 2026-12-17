function createTowerAudio(button, t, musicButton) {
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
  const musicKey = "tower-defense-music";
  let musicEnabled = true;
  try {
    musicEnabled = localStorage.getItem(musicKey) !== "off";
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
    if ((!enabled && !musicEnabled) || !AudioContext) return;
    try {
      if (!context) {
        context = new AudioContext();
        output = context.createGain();
        output.gain.value = enabled ? 1 : 0;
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
    musicButton.textContent = t(musicEnabled ? "BGMオン" : "BGMオフ");
    musicButton.setAttribute("aria-pressed", String(musicEnabled));
    button.textContent = t(enabled ? "効果音オン" : "効果音オフ");
    button.setAttribute("aria-pressed", String(enabled));
  }

  button.hidden = !AudioContext;
  musicButton.hidden = !AudioContext;
  musicButton.onclick = () => {
    musicEnabled = !musicEnabled;
    if (musicEnabled) unlock();
    else stopMusic();
    try {
      localStorage.setItem(musicKey, musicEnabled ? "on" : "off");
    } catch {
      // Keep the preference in memory.
    }
    render();
  };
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

  // G major, 132 BPM. Bass root, offbeat dyad, then eight melody slots.
  // Zero leaves space and -1 extends the preceding note.
  const eighth = 30 / 132;
  const hook = [74,74,0,71, 79,-1,76,74];
  const bass = [0,null,7,12, null,7,0,null];
  const bars = [
    [43,59,62, ...hook],
    [48,60,64, 76,76,0,72, 79,-1,0,0],
    [40,59,64, ...hook],
    [38,57,66, 69,72,0,74, -1,0,69,71],
    [43,59,62, ...hook],
    [48,60,64, 76,76,0,79, 81,-1,79,76],
    [45,60,64, 72,72,0,69, 76,-1,74,72],
    [38,57,66, 74,-1,78,81, -1,0,0,78],
    [40,59,64, 79,-1,-1,78, 76,71,74,76],
    [47,59,62, 78,-1,74,-1, 71,-1,0,71],
    [48,60,64, 72,74,76,79, 81,-1,79,76],
    [43,59,62, 74,-1,-1,0, 71,74,79,0],
    [43,59,62, ...hook],
    [48,60,64, 76,76,0,79, 83,-1,81,79],
    [45,60,64, 81,81,0,76, 79,-1,76,72],
    [38,60,66, 74,-1,0,0, 0,69,71,72]
  ];
  let musicBus;
  let nextBeat = 0;
  let step = 0;

  function note(pitch, volume, length, type = "sine") {
    const voice = context.createOscillator();
    const gain = context.createGain();
    voice.type = type;
    voice.frequency.value = 440 * 2 ** ((pitch - 69) / 12);
    gain.gain.setValueAtTime(0, nextBeat);
    gain.gain.linearRampToValueAtTime(volume, nextBeat + .018);
    gain.gain.exponentialRampToValueAtTime(.0001, nextBeat + length);
    voice.connect(gain);
    gain.connect(musicBus);
    voice.start(nextBeat);
    voice.stop(nextBeat + length);
  }

  function stopMusic() {
    if (!musicBus) return;
    musicBus.gain.setTargetAtTime(0, context.currentTime, .015);
    musicBus = undefined;
  }

  function updateMusic(active) {
    if (!active) step = 0;
    if (!active || !musicEnabled || document.hidden || context?.state !== "running") {
      return stopMusic();
    }
    const now = context.currentTime;
    if (!musicBus) {
      musicBus = context.createGain();
      musicBus.connect(context.destination);
      nextBeat = now;
    }
    nextBeat = Math.max(now, nextBeat);
    while (nextBeat < now + .15) {
      const bar = bars[Math.floor(step / 8)];
      const slot = step % 8;
      if (bass[slot] !== null) {
        note(bar[0] + bass[slot], slot === 0 ? .09 : .064, .36, "triangle");
      }
      if (slot % 2) {
        note(bar[1], .028, .23);
        note(bar[2], .024, .23);
      }
      const pitch = bar[3 + slot];
      if (pitch > 0) {
        let duration = 1;
        while (bar[3 + slot + duration] === -1) duration++;
        note(pitch, slot === 1 ? .049 : .065, duration * eighth * 1.65, "triangle");
        note(pitch + 12, .012, .16);
      }
      step = (step + 1) % (bars.length * 8);
      // Light swing keeps each pair exactly one quarter note long.
      nextBeat += eighth * (slot % 2 ? .9 : 1.1);
    }
  }
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stopMusic();
  });

  return {
    updateMusic,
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
