let shared: AudioContext | null = null;

export function getAudioContext(): AudioContext {
  if (!shared) shared = new AudioContext();
  return shared;
}

export function resumeAudioContext(ctx: AudioContext = getAudioContext()): Promise<void> {
  if (ctx.state !== 'suspended') return Promise.resolve();
  return ctx.resume().catch(() => {
    // WebKit rejects resume() when the device or autoplay policy blocks audio.
  });
}
