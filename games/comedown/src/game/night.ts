/** Real seconds for one 11:00 PM → 6:00 AM night. Tune this one constant. */
export const NIGHT_REAL_SEC = 13 * 60;

export const NIGHT_START_MINUTES = 23 * 60;
export const NIGHT_SPAN_MINUTES = 7 * 60;

export interface NightSaveFields {
  nightClock: number;
  nightIndex: number;
  atDawn: boolean;
  nightCash0: number;
  nightXp0: number;
  nightCashEarned: number;
  nightBags: number;
  nightFights: number;
  nightFightIds: string[];
}

export const DEFAULT_NIGHT: NightSaveFields = {
  nightClock: 0,
  nightIndex: 1,
  atDawn: false,
  nightCash0: 0,
  nightXp0: 0,
  nightCashEarned: 0,
  nightBags: 0,
  nightFights: 0,
  nightFightIds: [],
};

export function clampNightClock(value: unknown, fallback = 0): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(NIGHT_REAL_SEC, n));
}

export function nightProgress(clock: number): number {
  return Math.max(0, Math.min(1, clock / NIGHT_REAL_SEC));
}

export function reachedDawn(clock: number): boolean {
  return clock >= NIGHT_REAL_SEC - 1e-6;
}

export function formatNightClock(clock: number): string {
  const t = nightProgress(clock);
  const mins = Math.min(NIGHT_SPAN_MINUTES, Math.floor(t * NIGHT_SPAN_MINUTES));
  const abs = (NIGHT_START_MINUTES + mins) % (24 * 60);
  const hour24 = Math.floor(abs / 60);
  const minute = abs % 60;
  const suffix = hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${hour12}:${String(minute).padStart(2, '0')} ${suffix}`;
}

export function formatNightTape(clock: number, nightIndex: number): string {
  const night = Math.max(1, Math.floor(nightIndex) || 1);
  return `N${night}  ${formatNightClock(clock)}`;
}

function nightRank(nightIndex: number): number {
  return Math.min(4, Math.max(0, Math.floor(nightIndex) - 1));
}

/** Heat decay per second. Late night and later nights hold heat longer. */
export function heatDecayPerSec(progress: number, nightIndex = 1): number {
  const t = Math.max(0, Math.min(1, progress));
  return Math.max(0.7, 2.4 - t * 1.25 - nightRank(nightIndex) * 0.12);
}

/**
 * Passive street heat floor. Escalation raises the floor a little, but it stays
 * well below the cop chase threshold so a 0-crime player is never wanted.
 */
export function nightHeatFloor(progress: number, nightIndex = 1): number {
  const t = Math.max(0, Math.min(1, progress));
  if (t < 0.22) return 0;
  const cap = Math.min(12, 10 + nightRank(nightIndex));
  return Math.min(cap, 4 + (t - 0.22) * 7 + nightRank(nightIndex));
}

export function copHeatThreshold(progress: number, nightIndex = 1): number {
  const t = Math.max(0, Math.min(1, progress));
  return Math.max(20, 35 - t * 14 - nightRank(nightIndex) * 2);
}

export function copNoticeRange(progress: number, nightIndex = 1): number {
  const t = Math.max(0, Math.min(1, progress));
  return 28 + t * 12 + nightRank(nightIndex) * 2;
}

export function nightEventEvery(progress: number, nightIndex = 1): number {
  const t = Math.max(0, Math.min(1, progress));
  return Math.max(28, 88 - t * 50 - nightRank(nightIndex) * 6);
}

/** Crimes heat the block faster later in the night and on later nights. */
export function crimeHeatMul(progress: number, nightIndex = 1): number {
  const t = Math.max(0, Math.min(1, progress));
  return 1 + t * 0.35 + nightRank(nightIndex) * 0.1;
}

export function nightBand(progress: number): 'early' | 'mid' | 'late' {
  if (progress < 0.34) return 'early';
  if (progress < 0.7) return 'mid';
  return 'late';
}

const DAWN_LINES = [
  'You made it to morning. The pigeons filed a noise complaint.',
  'Dawn showed up like a landlord. You still have pockets.',
  'The sun is a snitch, but it clocked in late. You lived.',
  '6 AM. The block looks worse in daylight. So do you. Congrats.',
  'You survived the night. The comedown did not file the paperwork.',
  'Morning. Somewhere a bus is late and a cop is disappointed.',
];

export function dawnOneLiner(nightIndex: number, cashEarned: number, fights: number): string {
  const i = Math.abs(Math.floor(nightIndex * 3 + cashEarned + fights * 7)) % DAWN_LINES.length;
  return DAWN_LINES[i]!;
}

function isLocalHost(hostname: string): boolean {
  const host = hostname.replace(/^\[|\]$/g, '').toLowerCase();
  return host === 'localhost' || host === '127.0.0.1' || host === '::1';
}

/** Localhost-only night clock multiplier for QA. Production builds always run at 1×. */
export function readQaNightScale(hostname: string, search: string, dev = true): number {
  if (!dev) return 1;
  if (!isLocalHost(hostname)) return 1;
  const n = Number(new URLSearchParams(search.startsWith('?') ? search.slice(1) : search).get('qaNight'));
  if (!Number.isFinite(n) || n <= 1) return 1;
  return Math.min(120, n);
}

export function readNightFields(
  raw: Record<string, unknown> | null | undefined,
  playTime: number,
): NightSaveFields {
  const src = raw ?? {};
  const hasClock = typeof src.nightClock === 'number' && Number.isFinite(src.nightClock);
  const derived = Math.max(0, Math.min(NIGHT_REAL_SEC * 0.92, playTime));
  const cash = typeof src.cash === 'number' && Number.isFinite(src.cash) ? src.cash : 0;
  const xp = typeof src.xp === 'number' && Number.isFinite(src.xp) ? src.xp : 0;
  return {
    nightClock: hasClock ? clampNightClock(src.nightClock) : derived,
    nightIndex:
      typeof src.nightIndex === 'number' && Number.isFinite(src.nightIndex) && src.nightIndex >= 1
        ? Math.floor(src.nightIndex)
        : 1,
    atDawn: src.atDawn === true,
    nightCash0: typeof src.nightCash0 === 'number' && Number.isFinite(src.nightCash0) ? src.nightCash0 : cash,
    nightXp0: typeof src.nightXp0 === 'number' && Number.isFinite(src.nightXp0) ? src.nightXp0 : xp,
    nightCashEarned:
      typeof src.nightCashEarned === 'number' && Number.isFinite(src.nightCashEarned)
        ? Math.max(0, src.nightCashEarned)
        : 0,
    nightBags: typeof src.nightBags === 'number' && Number.isFinite(src.nightBags) ? Math.max(0, src.nightBags) : 0,
    nightFights:
      typeof src.nightFights === 'number' && Number.isFinite(src.nightFights) ? Math.max(0, src.nightFights) : 0,
    nightFightIds: Array.isArray(src.nightFightIds)
      ? src.nightFightIds.filter((id): id is string => typeof id === 'string')
      : [],
  };
}
