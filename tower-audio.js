function createTowerAudio(button, t, musicButton) {
  const AudioContext = window.AudioContext ?? window.webkitAudioContext;
  const preferenceKey = "tower-defense-sound";
  const tones = {
    defeatHigh: {wave:"triangle", start:392, end:388, duration:.23, volume:.15},
    defeatMid: {wave:"triangle", start:311, end:308, duration:.26, volume:.16},
    defeatLow: {wave:"triangle", start:196, end:174, duration:.58, volume:.19},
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

  // F major, 120 BPM. Bass root, chord tones, then eight melody slots.
  // Zero leaves space and -1 extends the preceding note.
  const trailTheme = [72,-1,69,70, 72,-1,77,76];
  const replies = new Map([
    [3, [64,67,70]], [7, [69,67,65]],
    [11, [67,69,70]], [15, [65,67,69]]
  ]);
  const bars = [
    [41,57,60, ...trailTheme],
    [46,58,62, 74,-1,-1,72, 70,-1,69,70],
    [43,58,62, 67,-1,70,72, 74,72,70,69],
    [48,58,64, 67,-1,72,-1, -1,0,0,0],
    [41,57,60, ...trailTheme],
    [38,57,65, 74,-1,77,79, 81,-1,79,77],
    [48,58,64, 76,74,72,-1, 70,-1,67,70],
    [41,57,60, 69,-1,65,-1, -1,0,0,0],
    [46,58,62, 70,72,74,-1, -1,77,76,74],
    [45,60,64, 69,70,72,-1, -1,76,74,72],
    [43,58,62, 70,-1,67,70, 74,-1,77,74],
    [48,58,64, 76,-1,79,-1, -1,0,0,0],
    [41,57,60, ...trailTheme],
    [46,58,62, 74,-1,72,70, 74,77,-1,74],
    [48,58,64, 72,-1,70,69, 67,70,72,76],
    [41,57,60, 77,-1,-1,72, 69,0,0,0]
  ];
  // Crystal Ravine: E minor, with a bell answering the lead.
  const crystalHook = [76,83,-1,79, 78,-1,76,0];
  const ravineBars = [
    [40,59,67, ...crystalHook],
    [48,60,67, 72,79,-1,76, 74,-1,72,0],
    [43,59,62, 71,-1,74,79, -1,78,74,0],
    [38,57,66, 76,-1,74,-1, 69,-1,0,0],
    [40,59,67, ...crystalHook],
    [48,60,67, 72,79,0,76, 81,-1,79,0],
    [45,60,64, 76,72,69,-1, 0,72,71,0],
    [47,59,63, 78,-1,75,-1, 71,-1,0,0],
    [48,60,67, 79,-1,83,84, -1,83,79,0],
    [38,57,66, 81,-1,78,74, -1,78,81,0],
    [40,59,67, 83,-1,79,78, 76,-1,-1,0],
    [47,59,66, 78,-1,-1,0, 71,74,78,0],
    [48,60,67, ...crystalHook],
    [45,60,64, 81,76,0,72, 76,-1,79,0],
    [47,59,63, 78,-1,75,71, 0,75,78,0],
    [40,59,67, 76,-1,-1,0, 71,-1,0,0]
  ];
  // Lava corridor: D minor with a 3+3+2 pulse.
  const lavaHook = [62,62,0,69, 70,69,63,62];
  const lavaBass = [0,0,12,0, 7,0,12,7];
  const lavaBars = [
    [38,53,57, ...lavaHook],
    [39,55,58, 75,75,0,79, 82,-1,79,75],
    [43,55,58, 67,74,0,77, 74,0,70,67],
    [45,52,61, 69,-1,0,64, 65,64,61,0],
    [38,53,57, ...lavaHook],
    [46,53,58, 65,70,0,74, 77,-1,76,74],
    [48,55,64, 72,67,0,72, 76,0,79,76],
    [45,52,61, 69,70,73,76, 81,0,0,0],
    [38,53,57, 86,-1,81,77, -1,76,75,74],
    [48,55,64, 76,-1,74,72, -1,67,70,72],
    [46,53,58, 74,-1,72,70, -1,65,69,70],
    [45,52,61, 69,73,76,79, 82,79,76,73],
    [38,53,57, ...lavaHook],
    [43,55,58, 67,70,0,74, 77,0,79,77],
    [46,53,58, 74,77,0,82, 81,77,74,70],
    [45,52,61, 69,-1,0,73, -1,0,64,61]
  ];
  let playingScore;
  let musicBus;
  let nextBeat = 0;
  let step = 0;

  function note(pitch, volume, length, type = "sine", endPitch) {
    const voice = context.createOscillator();
    const gain = context.createGain();
    voice.type = type;
    voice.frequency.value = 440 * 2 ** ((pitch - 69) / 12);
    if (endPitch !== undefined) {
      voice.frequency.setValueAtTime(voice.frequency.value, nextBeat);
      voice.frequency.exponentialRampToValueAtTime(440 * 2 ** ((endPitch - 69) / 12), nextBeat + .09);
    }
    gain.gain.setValueAtTime(0, nextBeat);
    gain.gain.linearRampToValueAtTime(volume, nextBeat + .018);
    gain.gain.exponentialRampToValueAtTime(.0001, nextBeat + length);
    voice.connect(gain);
    gain.connect(musicBus);
    voice.start(nextBeat);
    voice.stop(nextBeat + length);
  }

  // Shape harmonics around vowel resonances, keeping the same vowel across pitches.
  const choirWaves = new Map();
  const choirLine = [65,67,70,69, 65,70,72,73, 74,72,70,69, 69,67,65,64];
  const choirHarmony = [65,64,65,61, 65,62,58,61];
  function sing(pitch, open, length, harmony = false) {
    const hz = 440 * 2 ** ((pitch - 69) / 12);
    const key = pitch + (open ? 128 : 0);
    if (!choirWaves.has(key)) {
      const harmonics = new Float32Array(24);
      const peaks = open ? [850, 1350, 2900] : [480, 900, 2700];
      for (let i = 1; i < harmonics.length; i++) {
        const resonance = (center, width) => Math.exp(-.5 * ((hz * i - center) / width) ** 2);
        harmonics[i] = (.07 + resonance(peaks[0], 145) + .65 * resonance(peaks[1], 170)
          + .22 * resonance(peaks[2], 240)) / Math.sqrt(i);
      }
      choirWaves.set(key, context.createPeriodicWave(new Float32Array(harmonics.length), harmonics));
    }
    const voice = context.createOscillator();
    const envelope = context.createGain();
    const end = nextBeat + length;
    const level = (harmony ? .033 : .053) * .9;
    voice.setPeriodicWave(choirWaves.get(key));
    voice.frequency.value = hz;
    voice.detune.setValueAtTime(-28, nextBeat);
    voice.detune.linearRampToValueAtTime(0, nextBeat + .09);
    // Slightly different vibrato rates keep the two parts independent.
    const halfCycle = harmony ? .106 : .094;
    for (let i = 0; .25 + i * halfCycle < length; i++) {
      voice.detune.linearRampToValueAtTime(i % 2 ? -12 : 12, nextBeat + .25 + i * halfCycle);
    }
    envelope.gain.setValueAtTime(0, nextBeat);
    envelope.gain.linearRampToValueAtTime(level, nextBeat + .18);
    envelope.gain.linearRampToValueAtTime(level * .8, end - .28);
    envelope.gain.linearRampToValueAtTime(0, end);
    voice.connect(envelope);
    envelope.connect(musicBus);
    voice.start(nextBeat);
    voice.stop(end);
  }

  function stopMusic() {
    if (!musicBus) return;
    musicBus.gain.setTargetAtTime(0, context.currentTime, .015);
    musicBus = undefined;
  }

  function updateMusic(active, course) {
    const ravine = course === "ravine";
    const volcano = course === "volcano";
    const score = volcano ? lavaBars : ravine ? ravineBars : bars;
    if (score !== playingScore) {
      stopMusic();
      step = 0;
      playingScore = score;
    }
    if (!active) step = 0;
    if (!active || !musicEnabled || document.hidden || context?.state !== "running") {
      return stopMusic();
    }
    const eighth = 30 / (ravine ? 108 : volcano ? 132 : 120);
    const now = context.currentTime;
    if (!musicBus) {
      musicBus = context.createGain();
      musicBus.connect(context.destination);
      nextBeat = now;
    }
    nextBeat = Math.max(now, nextBeat);
    while (nextBeat < now + .15) {
      const barIndex = Math.floor(step / 8);
      const bar = score[barIndex];
      const slot = step % 8;
      if (volcano && !(bar === lavaBars[7] && slot >= 5)) {
        if (slot === 0) {
          const chorus = barIndex >= 8;
          sing(choirLine[barIndex], chorus || barIndex % 4 === 3, eighth * (barIndex === 7 ? 5 : 8));
          if (chorus) sing(choirHarmony[barIndex - 8], false, eighth * 8, true);
        }
        const accent = slot === 0 || slot === 3 || slot === 6;
        if (accent) note(50, .12, .32, "sine", 30);
        note(bar[0] + lavaBass[slot], accent ? .105 : .045, accent ? .42 : .19, "triangle");
        if (accent) {
          note(bar[1], .038, .32, "triangle");
          note(bar[2], .03, .28);
        }
      } else if (ravine) {
        if (slot === 0 || slot === 4) note(bar[0], .082, .85, "triangle");
        if (slot % 2 === 0) note(slot % 4 ? bar[2] : bar[1], .028, .86);
        if (slot === 3 || slot === 7) {
          const echo = bar[slot + 1];
          if (echo > 0) note(echo + 12, .015, 1.18);
        }
      } else if (score === bars) {
        if (slot === 0 || slot === 4) {
          note(bar[0] + (slot === 4 ? 7 : 0), .08, .62, "triangle");
        }
        const reply = replies.get(barIndex);
        if (reply && slot >= 5) {
          note(reply[slot - 5], .046, .37, "triangle");
        } else if (slot === 2 || slot === 6) {
          note(bar[1], .036, .39);
          note(bar[2], .03, .35);
        }
      }
      const pitch = bar[3 + slot];
      if (pitch > 0) {
        let duration = 1;
        while (bar[3 + slot + duration] === -1) duration++;
        note(pitch, slot === 1 ? .049 : .065, duration * eighth * 1.65, volcano ? "triangle" : "sine");
        if (volcano) note(pitch - 12, .033, duration * eighth * 1.45);
        else note(pitch + 12, .012, ravine ? .42 : .32);
      }
      step = (step + 1) % (score.length * 8);
      // Light swing keeps each pair exactly one quarter note long.
      nextBeat += eighth * (score === bars ? (slot % 2 ? .9 : 1.1) : 1);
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
    defeat() {
      stopMusic();
      play("defeatHigh", false, .12);
      play("defeatMid", false, .27);
      play("defeatLow", false, .44);
    },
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
