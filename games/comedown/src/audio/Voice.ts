export interface VoiceProfile {
  pitch: number;
  rate: number;
  volume?: number;
}

interface ClipInfo {
  file: string;
  fx: string;
  pool: string;
}

const PROFILES: Record<string, VoiceProfile> = {
  dealer: { pitch: 0.85, rate: 1.05 },
  cop: { pitch: 0.7, rate: 0.95 },
  undercover: { pitch: 0.9, rate: 1.12 },
  rival: { pitch: 0.55, rate: 1.1 },
  worker: { pitch: 1.25, rate: 1.0 },
  buyer: { pitch: 1.05, rate: 1.15 },
  fiend: { pitch: 1.1, rate: 1.25 },
  civilian: { pitch: 1.0, rate: 1.0 },
  gang: { pitch: 0.9, rate: 1.08 },
  player: { pitch: 0.8, rate: 1.0 },
  clerk: { pitch: 1.15, rate: 1.2 },
};

let unlocked = false;
let ctx: AudioContext | null = null;
let manifest: Record<string, ClipInfo> | null = null;
let current: AudioBufferSourceNode | null = null;
const buffers = new Map<string, AudioBuffer>();

export function unlockSpeech(): void {
  unlocked = true;
  if (!ctx) ctx = new AudioContext();
  if (ctx.state === 'suspended') void ctx.resume();
  if (!('speechSynthesis' in window)) return;
  window.speechSynthesis.getVoices();
  void loadManifest();
}

async function loadManifest(): Promise<void> {
  if (manifest) return;
  try {
    const res = await fetch('./voices/manifest.json');
    if (!res.ok) return;
    manifest = (await res.json()) as Record<string, ClipInfo>;
  } catch {
    manifest = {};
  }
}

async function loadBuffer(file: string): Promise<AudioBuffer | null> {
  if (!ctx) return null;
  const hit = buffers.get(file);
  if (hit) return hit;
  try {
    const res = await fetch(`./${file}`);
    if (!res.ok) return null;
    const raw = await res.arrayBuffer();
    const buf = await ctx.decodeAudioData(raw.slice(0));
    buffers.set(file, buf);
    return buf;
  } catch {
    return null;
  }
}

function makeCrackle(audio: AudioContext, dest: AudioNode): void {
  const len = Math.floor(audio.sampleRate * 0.08);
  const buf = audio.createBuffer(1, len, audio.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (Math.random() > 0.92 ? 1 : 0.15);
  const src = audio.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  const g = audio.createGain();
  g.gain.value = 0.045;
  const bp = audio.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 1800;
  src.connect(bp);
  bp.connect(g);
  g.connect(dest);
  src.start();
  window.setTimeout(() => {
    try {
      src.stop();
    } catch {
      // already stopped
    }
  }, 6000);
}

function playClip(buffer: AudioBuffer, fx: string): void {
  if (!ctx) return;
  stopSpeaking();
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const gain = ctx.createGain();
  gain.gain.value = 0.95;
  let node: AudioNode = src;

  if (fx === 'cop' || fx === 'undercover') {
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = fx === 'cop' ? 1400 : 1700;
    bp.Q.value = 0.8;
    node.connect(bp);
    node = bp;
    makeCrackle(ctx, gain);
  }

  if (fx === 'fiend') {
    src.playbackRate.value = 1.08;
    const wobble = ctx.createOscillator();
    const depth = ctx.createGain();
    wobble.frequency.value = 7.5;
    depth.gain.value = 0.045;
    wobble.connect(depth);
    depth.connect(src.playbackRate);
    wobble.start();
    src.onended = () => {
      try {
        wobble.stop();
      } catch {
        // ignore
      }
    };
  }

  // Cheap street slap: dry plus a short filtered delay.
  const delay = ctx.createDelay();
  delay.delayTime.value = 0.085;
  const fb = ctx.createGain();
  fb.gain.value = 0.18;
  const wet = ctx.createGain();
  wet.gain.value = 0.22;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 2400;

  node.connect(gain);
  node.connect(delay);
  delay.connect(lp);
  lp.connect(fb);
  fb.connect(delay);
  lp.connect(wet);
  gain.connect(ctx.destination);
  wet.connect(ctx.destination);
  src.start();
  current = src;
}

function speakFallback(text: string, profileKey: string): void {
  if (!('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const p = PROFILES[profileKey] ?? PROFILES.civilian!;
    u.pitch = p.pitch;
    u.rate = p.rate;
    u.volume = p.volume ?? 0.9;
    window.speechSynthesis.speak(u);
  } catch {
    // ignore
  }
}

export function speak(text: string, profileKey = 'civilian'): void {
  if (!unlocked) return;
  void (async () => {
    await loadManifest();
    const clip = manifest?.[text];
    if (clip && ctx) {
      const buf = await loadBuffer(clip.file);
      if (buf) {
        playClip(buf, clip.fx);
        return;
      }
    }
    speakFallback(text, profileKey);
  })();
}

export function stopSpeaking(): void {
  if (current) {
    try {
      current.stop();
    } catch {
      // ignore
    }
    current = null;
  }
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
}
