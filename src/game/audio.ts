// Audio engine: licensed calm instrumental track plus soft local sound effects.
let context: AudioContext | undefined,
  master: GainNode | undefined,
  sfx: GainNode | undefined,
  musicGain: GainNode | undefined,
  waterGain: GainNode | undefined,
  music: HTMLAudioElement | undefined,
  musicFailed = false,
  noiseBuffer: AudioBuffer | undefined;
const MUSIC_URL = "/audio/garden-ambient.mp3";
function makeNoise(ctx: AudioContext) {
  if (noiseBuffer) return noiseBuffer;
  noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < data.length; i++) {
    last = (last + (Math.random() * 2 - 1) * 0.02) / 1.02;
    data[i] = last * 3;
  }
  return noiseBuffer;
}
function ensure() {
  if (typeof window === "undefined") return;
  if (!context) {
    const Ctor = window.AudioContext || (window as any).webkitAudioContext;
    if (!Ctor) return;
    context = new Ctor();
    master = context.createGain();
    master.gain.value = 0;
    master.connect(context.destination);
    sfx = context.createGain();
    sfx.gain.value = 1;
    sfx.connect(master);
    musicGain = context.createGain();
    musicGain.gain.value = 0;
    musicGain.connect(master);
    // Soft water lapping at the pond edge.
    const waterSrc = context.createBufferSource();
    waterSrc.buffer = makeNoise(context);
    waterSrc.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 1400;
    filter.Q.value = 0.7;
    waterGain = context.createGain();
    waterGain.gain.value = 0;
    waterSrc.connect(filter);
    filter.connect(waterGain);
    waterGain.connect(master);
    waterSrc.start();
    if (!musicFailed) {
      music = new Audio(MUSIC_URL);
      music.loop = true;
      music.preload = "auto";
      music.crossOrigin = "anonymous";
      music.addEventListener("error", () => {
        musicFailed = true;
        music = undefined;
      });
      try {
        const source = context.createMediaElementSource(music);
        source.connect(musicGain);
      } catch {
        musicFailed = true;
        music = undefined;
      }
    }
  }
}
function ramp(gain: GainNode | undefined, value: number, seconds = 0.25) {
  if (gain && context) gain.gain.setTargetAtTime(value, context.currentTime, seconds);
}
export function updateAudio(enabled: boolean, volume: number, nearWater: number) {
  if (enabled) ensure();
  if (!context || !master) return;
  if (enabled && context.state === "suspended") void context.resume().catch(() => {});
  ramp(master, enabled ? Math.max(0, Math.min(1, volume)) : 0, 0.25);
  ramp(musicGain, enabled ? 0.55 : 0, 0.4);
  ramp(waterGain, enabled ? Math.min(0.18, Math.max(0, nearWater) * 0.16) : 0, 0.5);
  if (music && enabled && music.paused) {
    void music.play().catch(() => {});
  } else if (music && !enabled && !music.paused) {
    // Keep the track looping in the background at zero gain to avoid restart jumps.
    void music.play().catch(() => {});
  }
}
export function playChime(volume = 0.3) {
  ensure();
  if (!context || context.state !== "running" || !sfx) return;
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((freq, i) => {
    const t = context!.currentTime + i * 0.14;
    const o = context!.createOscillator();
    const g = context!.createGain();
    o.type = "sine";
    o.frequency.value = freq;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(volume * 0.14, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.6);
    o.connect(g);
    g.connect(sfx!);
    o.start(t);
    o.stop(t + 1.7);
  });
}
export function playBloom(volume = 0.3) {
  playChime(volume);
  if (!context || context.state !== "running" || !sfx) return;
  const t = context.currentTime;
  [261.63, 392, 587.33].forEach((freq, i) => {
    const o = context!.createOscillator();
    const g = context!.createGain();
    o.type = "triangle";
    o.frequency.value = freq;
    g.gain.setValueAtTime(0, t + i * 0.05);
    g.gain.linearRampToValueAtTime(volume * 0.045, t + 0.25 + i * 0.05);
    g.gain.exponentialRampToValueAtTime(0.001, t + 2.6);
    o.connect(g);
    g.connect(sfx!);
    o.start(t);
    o.stop(t + 2.7);
  });
}
export function playWater(volume = 0.3) {
  ensure();
  if (!context || context.state !== "running" || !sfx) return;
  const t = context.currentTime;
  const src = context.createBufferSource();
  src.buffer = makeNoise(context);
  const filter = context.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(900, t);
  filter.frequency.exponentialRampToValueAtTime(2400, t + 0.22);
  const g = context.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(volume * 0.35, t + 0.04);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
  src.connect(filter);
  filter.connect(g);
  g.connect(sfx);
  src.start(t);
  src.stop(t + 0.5);
}
let lastStep = 0;
export function footstep(speed: number, volume = 0.3) {
  if (!context || context.state !== "running" || !sfx) return;
  const gap = speed > 4 ? 0.26 : 0.4;
  if (context.currentTime - lastStep < gap) return;
  lastStep = context.currentTime;
  const t = context.currentTime;
  const src = context.createBufferSource();
  src.buffer = makeNoise(context);
  const filter = context.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = speed > 4 ? 700 : 480;
  const g = context.createGain();
  g.gain.setValueAtTime(volume * 0.32, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
  src.connect(filter);
  filter.connect(g);
  g.connect(sfx);
  src.start(t);
  src.stop(t + 0.12);
  const o = context.createOscillator();
  const og = context.createGain();
  o.type = "sine";
  o.frequency.setValueAtTime(95, t);
  o.frequency.exponentialRampToValueAtTime(48, t + 0.08);
  og.gain.setValueAtTime(volume * 0.16, t);
  og.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
  o.connect(og);
  og.connect(sfx);
  o.start(t);
  o.stop(t + 0.1);
}
export function playPetals(volume = 0.3) {
  playChime(volume * 0.7);
  playWater(volume * 0.6);
}
