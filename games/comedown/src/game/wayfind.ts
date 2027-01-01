export const DAWN_PLAY_SEC = 180;

export interface OnboardingTicks {
  dealer: boolean;
  money: boolean;
  owl: boolean;
  dawn: boolean;
}

export interface OnboardingEvents {
  talkedDealer: boolean;
  cashGained: boolean;
  openedOwlMart: boolean;
  playTime: number;
  reachedDawn?: boolean;
}

export const DEFAULT_ONBOARDING: OnboardingTicks = {
  dealer: false,
  money: false,
  owl: false,
  dawn: false,
};

export function wrapAngle(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/** Camera yaw 0 looks +Z (south). Heading 0 is north, clockwise positive. */
export function headingFromYaw(yaw: number): number {
  return wrapAngle(Math.atan2(Math.sin(yaw), -Math.cos(yaw)));
}

export function relativeBearing(heading: number, px: number, pz: number, tx: number, tz: number): number {
  const world = Math.atan2(tx - px, -(tz - pz));
  return wrapAngle(world - heading);
}

export const COMPASS_FOV = 1.75;
export const COMPASS_NEAR = 4.5;
export const COMPASS_SEP = 9;

/** Map a relative bearing onto the compass strip. Off-FOV marks pin to the nearer edge. */
export function compassSlot(rel: number, fov = COMPASS_FOV): { left: number; edge: boolean } {
  const edge = Math.abs(rel) > fov;
  const clamped = Math.max(-fov, Math.min(fov, rel));
  return { left: 50 + (clamped / fov) * 46, edge };
}

export function readOnboarding(raw: unknown): OnboardingTicks {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Partial<OnboardingTicks>) : {};
  return {
    dealer: src.dealer === true,
    money: src.money === true,
    owl: src.owl === true,
    dawn: src.dawn === true,
  };
}

export function tickOnboarding(prev: OnboardingTicks, events: OnboardingEvents): OnboardingTicks {
  return {
    dealer: prev.dealer || events.talkedDealer,
    money: prev.money || events.cashGained,
    owl: prev.owl || events.openedOwlMart,
    dawn: prev.dawn || events.reachedDawn === true,
  };
}

export function onboardingComplete(ticks: OnboardingTicks): boolean {
  return ticks.dealer && ticks.money && ticks.owl && ticks.dawn;
}

export function shouldShowOnboarding(opts: { dismissed: boolean; ticks: OnboardingTicks }): boolean {
  if (opts.dismissed) return false;
  if (onboardingComplete(opts.ticks)) return false;
  return true;
}

export interface CompassMark {
  id: string;
  label: string;
  kind: 'shop' | 'stash' | 'quest';
  x: number;
  z: number;
}

export interface CompassSlot {
  id: string;
  label: string;
  kind: CompassMark['kind'];
  left: number;
  edge: boolean;
}

export function compassMarks(opts: {
  stashOpen: boolean;
  questCarry: boolean;
  stash: { x: number; z: number };
}): CompassMark[] {
  const marks: CompassMark[] = [
    opts.questCarry
      ? { id: 'quest', label: 'DROP', kind: 'quest', x: -42.2, z: 22.4 }
      : { id: 'owl', label: 'OWL', kind: 'shop', x: -42.2, z: 22.4 },
    { id: 'clip', label: 'CLIP', kind: 'shop', x: 16.5, z: 23.5 },
    { id: 'trap', label: 'BACK', kind: 'shop', x: 42.1, z: -28.2 },
    { id: 'fade', label: 'FADE', kind: 'shop', x: 42.1, z: 42.0 },
  ];
  if (opts.stashOpen) marks.push({ id: 'stash', label: 'STASH', kind: 'stash', x: opts.stash.x, z: opts.stash.z });
  return marks;
}

export function visibleCompassMarks(marks: CompassMark[], px: number, pz: number, near = COMPASS_NEAR): CompassMark[] {
  return marks.filter((mark) => Math.hypot(mark.x - px, mark.z - pz) >= near);
}

/** Push overlapping compass labels apart while keeping them on the strip. */
export function spreadCompassSlots(slots: CompassSlot[], sep = COMPASS_SEP): CompassSlot[] {
  const next = slots.map((slot) => ({ ...slot })).sort((a, b) => a.left - b.left || a.id.localeCompare(b.id));
  for (let i = 1; i < next.length; i++) {
    const min = next[i - 1]!.left + sep;
    if (next[i]!.left < min) next[i]!.left = min;
  }
  if (next.length && next[next.length - 1]!.left > 96) {
    next[next.length - 1]!.left = 96;
    for (let i = next.length - 2; i >= 0; i--) {
      const max = next[i + 1]!.left - sep;
      if (next[i]!.left > max) next[i]!.left = max;
    }
  }
  for (const slot of next) slot.left = Math.max(4, Math.min(96, slot.left));
  return next;
}
