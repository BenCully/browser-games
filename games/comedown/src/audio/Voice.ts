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
let voiceGain: GainNode | null = null;
let manifest: Record<string, ClipInfo> | null = null;
let manifestLoad: Promise<void> | null = null;
let current: AudioBufferSourceNode | null = null;
let crackle: AudioBufferSourceNode | null = null;
let speakSeq = 0;
let finishSpeak: (() => void) | null = null;
let speakTimer: number | null = null;
let activeUtterance: SpeechSynthesisUtterance | null = null;
let voiceMix = 1;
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

function ensureVoiceGain(audio: AudioContext): GainNode {
  if (!voiceGain || voiceGain.context !== audio) {
    voiceGain = audio.createGain();
    voiceGain.gain.value = voiceMix;
    voiceGain.connect(audio.destination);
  }
  return voiceGain;
}

export function setVoiceMix(value: number): void {
  voiceMix = Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 1;
  if (voiceGain) {
    const now = voiceGain.context.currentTime;
    voiceGain.gain.cancelScheduledValues(now);
    if (voiceMix <= 0) voiceGain.gain.setValueAtTime(0, now);
    else voiceGain.gain.setTargetAtTime(voiceMix, now, 0.02);
  }
  if (voiceMix <= 0) silenceFallback();
  else if (activeUtterance) activeUtterance.volume = voiceMix * 0.9;
}

function silenceFallback(): void {
  if (!activeUtterance || !('speechSynthesis' in window)) {
    activeUtterance = null;
    return;
  }
  const utterance = activeUtterance;
  activeUtterance = null;
  utterance.onend = null;
  utterance.onerror = null;
  window.speechSynthesis.cancel();
}

export function voiceMixValue(): number {
  return voiceMix;
}

export function unlockSpeech(): void {
  unlocked = true;
  if (!ctx) ctx = getAudioContext();
  ensureVoiceGain(ctx);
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

function estimateSpeechMs(text: string): number {
  return Math.max(900, Math.min(14000, text.length * 65));
}

function clearSpeakTimer(): void {
  if (speakTimer == null) return;
  window.clearTimeout(speakTimer);
  speakTimer = null;
}

function armSpeakTimeout(done: () => void, ms: number): void {
  clearSpeakTimer();
  speakTimer = window.setTimeout(() => {
    speakTimer = null;
    haltPlayback();
    done();
  }, ms);
}

function playClip(buffer: AudioBuffer, fx: string, onEnded: () => void): number {
  if (!ctx) {
    onEnded();
    return 0;
  }
  haltPlayback();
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
  limiter.connect(ensureVoiceGain(ctx));
  src.start();
  current = src;
  const durationMs = Math.max(400, (buffer.duration / src.playbackRate.value) * 1000);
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
    onEnded();
  });
  return durationMs;
}

function speakFallback(text: string, profileKey: string, onEnded: () => void): number {
  const durationMs = estimateSpeechMs(text);
  if (!('speechSynthesis' in window)) {
    armSpeakTimeout(onEnded, durationMs);
    return durationMs;
  }
  try {
    if (voiceMix <= 0) {
      armSpeakTimeout(onEnded, durationMs);
      return durationMs;
    }
    const cancelled = window.speechSynthesis.speaking || window.speechSynthesis.pending;
    if (cancelled) window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    activeUtterance = u;
    const p = PROFILES[profileKey] ?? PROFILES.civilian!;
    u.pitch = p.pitch;
    u.rate = p.rate;
    u.volume = (p.volume ?? 0.9) * voiceMix;
    u.onend = () => {
      if (activeUtterance === u) activeUtterance = null;
      onEnded();
    };
    u.onerror = () => {
      if (activeUtterance === u) activeUtterance = null;
      onEnded();
    };
    const start = () => {
      if (activeUtterance !== u) return;
      window.speechSynthesis.speak(u);
    };
    if (cancelled) window.setTimeout(start, 0);
    else start();
  } catch {
    armSpeakTimeout(onEnded, durationMs);
  }
  return durationMs;
}

export function speak(
  text: string,
  profileKey = 'civilian',
  onStart?: (durationMs: number) => void,
  clipId?: string,
): Promise<void> {
  stopSpeaking();
  const seq = ++speakSeq;
  return new Promise((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      clearSpeakTimer();
      if (finishSpeak === done) finishSpeak = null;
      if (activeUtterance) activeUtterance = null;
      resolve();
    };
    finishSpeak = done;
    void (async () => {
      if (!unlocked) {
        const durationMs = estimateSpeechMs(text);
        onStart?.(durationMs);
        armSpeakTimeout(done, durationMs);
        return;
      }
      await loadManifest();
      if (seq !== speakSeq) {
        done();
        return;
      }
      const clip = (clipId && manifest?.[clipId]) || manifest?.[text];
      if (clip && ctx) {
        const buf = await loadBuffer(clip.file);
        if (seq !== speakSeq) {
          done();
          return;
        }
        if (buf) {
          if (ctx.state !== 'running') await resumeAudioContext(ctx);
          if (seq !== speakSeq) {
            done();
            return;
          }
          if (ctx.state !== 'running') {
            const durationMs = Math.max(400, buf.duration * 1000);
            onStart?.(durationMs);
            armSpeakTimeout(done, durationMs + 900);
            return;
          }
          const durationMs = playClip(buf, clip.fx, done);
          onStart?.(durationMs);
          armSpeakTimeout(done, durationMs + 900);
          return;
        }
      }
      if (seq !== speakSeq) {
        done();
        return;
      }
      const durationMs = speakFallback(text, profileKey, done);
      onStart?.(durationMs);
      armSpeakTimeout(done, durationMs + 900);
    })();
  });
}

function haltPlayback(): void {
  clearSpeakTimer();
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
  activeUtterance = null;
  if ('speechSynthesis' in window && (window.speechSynthesis.speaking || window.speechSynthesis.pending)) {
    window.speechSynthesis.cancel();
  }
}

export function stopSpeaking(): void {
  speakSeq += 1;
  haltPlayback();
  const done = finishSpeak;
  finishSpeak = null;
  done?.();
}
