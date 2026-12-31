import { getAudioContext, resumeAudioContext } from './context';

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
  gun_clerk: { pitch: 0.78, rate: 1.04 },
  bodega: { pitch: 1.05, rate: 1.08 },
  trap: { pitch: 0.72, rate: 0.98 },
  barber: { pitch: 1.12, rate: 1.06 },
};

let unlocked = false;
let ctx: AudioContext | null = null;
let manifest: Record<string, ClipInfo> | null = null;
let manifestLoad: Promise<void> | null = null;
let current: AudioBufferSourceNode | null = null;
let crackle: AudioBufferSourceNode | null = null;
let speakSeq = 0;
const MAX_VOICE_BUFFERS = 64;
const buffers = new Map<string, AudioBuffer>();
const bufferLoads = new Map<string, Promise<AudioBuffer | null>>();
const liveNodes: AudioNode[] = [];

function rememberBuffer(file: string, buf: AudioBuffer): void {
  if (buffers.has(file)) buffers.delete(file);
  buffers.set(file, buf);
  while (buffers.size > MAX_VOICE_BUFFERS) {
    const oldest = buffers.keys().next().value;
    if (oldest == null) break;
    buffers.delete(oldest);
  }
}

export function unlockSpeech(): void {
  unlocked = true;
  if (!ctx) ctx = getAudioContext();
  void resumeAudioContext(ctx);
  if ('speechSynthesis' in window) window.speechSynthesis.getVoices();
  void loadManifest();
}

async function loadManifest(): Promise<void> {
  if (manifest) return;
  if (manifestLoad) return manifestLoad;
  manifestLoad = (async () => {
    try {
      const res = await fetch('./voices/manifest.json');
      if (!res.ok) return;
      manifest = (await res.json()) as Record<string, ClipInfo>;
    } catch {
      // Leave manifest unset so a later line can retry.
    } finally {
      manifestLoad = null;
    }
  })();
  return manifestLoad;
}

async function loadBuffer(file: string): Promise<AudioBuffer | null> {
  if (!ctx) return null;
  const hit = buffers.get(file);
  if (hit) {
    rememberBuffer(file, hit);
    return hit;
  }
  const pending = bufferLoads.get(file);
  if (pending) return pending;
  const load = (async () => {
    try {
      const res = await fetch(`./${file}`);
      if (!res.ok) return null;
      const raw = await res.arrayBuffer();
      const buf = await ctx!.decodeAudioData(raw.slice(0));
      rememberBuffer(file, buf);
      return buf;
    } catch {
      return null;
    } finally {
      bufferLoads.delete(file);
    }
  })();
  bufferLoads.set(file, load);
  return load;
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
  crackle = src;
  liveNodes.push(src, bp, g);
}

function disconnectLive(): void {
  for (const node of liveNodes) {
    try {
      node.disconnect();
    } catch {
      // already disconnected
    }
  }
  liveNodes.length = 0;
}

function playClip(buffer: AudioBuffer, fx: string): void {
  if (!ctx) return;
  stopSpeaking();
  if (ctx.state === 'suspended') void resumeAudioContext(ctx);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const gain = ctx.createGain();
  gain.gain.value = 0.95;
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -2;
  limiter.knee.value = 0;
  limiter.ratio.value = 12;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.12;
  let node: AudioNode = src;
  liveNodes.push(src, gain, limiter);

  if (fx === 'cop' || fx === 'undercover') {
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = fx === 'cop' ? 1400 : 1700;
    bp.Q.value = 0.8;
    node.connect(bp);
    node = bp;
    liveNodes.push(bp);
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
    liveNodes.push(wobble, depth);
    src.onended = () => {
      try {
        wobble.stop();
      } catch {
        // ignore
      }
    };
  }

  const delay = ctx.createDelay();
  delay.delayTime.value = 0.085;
  const fb = ctx.createGain();
  fb.gain.value = 0.18;
  const wet = ctx.createGain();
  wet.gain.value = 0.18;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 2400;
  liveNodes.push(delay, fb, wet, lp);

  node.connect(gain);
  node.connect(delay);
  delay.connect(lp);
  lp.connect(fb);
  fb.connect(delay);
  lp.connect(wet);
  gain.connect(limiter);
  wet.connect(limiter);
  limiter.connect(ctx.destination);
  src.start();
  current = src;
  src.addEventListener('ended', () => {
    if (current !== src) return;
    current = null;
    if (crackle) {
      try {
        crackle.stop();
      } catch {
        // ignore
      }
      crackle = null;
    }
    disconnectLive();
  });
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
  const seq = ++speakSeq;
  void (async () => {
    await loadManifest();
    if (seq !== speakSeq) return;
    const clip = manifest?.[text];
    if (clip && ctx) {
      const buf = await loadBuffer(clip.file);
      if (seq !== speakSeq) return;
      if (buf) {
        if (ctx.state === 'suspended') await resumeAudioContext(ctx);
        if (seq !== speakSeq) return;
        playClip(buf, clip.fx);
        return;
      }
    }
    if (seq === speakSeq) speakFallback(text, profileKey);
  })();
}

export function stopSpeaking(): void {
  speakSeq += 1;
  if (current) {
    try {
      current.stop();
    } catch {
      // ignore
    }
    current = null;
  }
  if (crackle) {
    try {
      crackle.stop();
    } catch {
      // ignore
    }
    crackle = null;
  }
  disconnectLive();
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
}
