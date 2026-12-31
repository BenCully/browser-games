export interface VoiceProfile {
  pitch: number;
  rate: number;
  volume?: number;
}

const PROFILES: Record<string, VoiceProfile> = {
  dealer: { pitch: 0.85, rate: 1.05 },
  cop: { pitch: 0.7, rate: 0.95 },
  rival: { pitch: 0.55, rate: 1.1 },
  worker: { pitch: 1.25, rate: 1.0 },
  buyer: { pitch: 1.05, rate: 1.15 },
  civilian: { pitch: 1.0, rate: 1.0 },
  gang: { pitch: 0.9, rate: 1.08 },
  player: { pitch: 0.8, rate: 1.0 },
  clerk: { pitch: 1.15, rate: 1.2 },
};

let unlocked = false;

export function unlockSpeech(): void {
  unlocked = true;
  if (!('speechSynthesis' in window)) return;
  // Warm voices list on some browsers
  window.speechSynthesis.getVoices();
}

export function speak(text: string, profileKey = 'civilian'): void {
  if (!unlocked || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const p = PROFILES[profileKey] ?? PROFILES.civilian!;
    u.pitch = p.pitch;
    u.rate = p.rate;
    u.volume = p.volume ?? 0.9;
    const voices = window.speechSynthesis.getVoices();
    const english = voices.filter((v) => /en(-|_)?/i.test(v.lang));
    if (english.length) {
      u.voice = english[Math.floor(Math.random() * Math.min(3, english.length))]!;
    }
    window.speechSynthesis.speak(u);
  } catch {
    // ignore
  }
}

export function stopSpeaking(): void {
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
}
