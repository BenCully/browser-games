import { PERKS, type PerkId } from '../data/perks';
import { DEFAULT_SAVE, type DealerTruth, type SaveData, type WeaponId } from './types';
import { DEFAULT_ONBOARDING, readOnboarding } from './wayfind';
import { readNightFields } from './night';

const PERK_IDS = new Set(PERKS.map((p) => p.id));

function readNumberMap(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, number> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value === 'number' && Number.isFinite(value) && value > 0) out[key] = value;
  }
  return out;
}

const DEALER_TRUTHS: DealerTruth[] = ['dealer', 'cop', 'rival', 'worker'];

function readNpcTruth(raw: unknown): Record<string, DealerTruth> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const truths: Record<string, DealerTruth> = {};
  for (const [name, value] of Object.entries(raw)) {
    if (DEALER_TRUTHS.includes(value as DealerTruth)) truths[name] = value as DealerTruth;
  }
  return truths;
}

function readOwnedWeapons(raw: unknown, stashWeapon: WeaponId | null): WeaponId[] {
  const owned = Array.isArray(raw)
    ? raw.filter((id): id is WeaponId => typeof id === 'string')
    : [...DEFAULT_SAVE.ownedWeapons];
  if (stashWeapon && stashWeapon !== 'fists' && !owned.includes(stashWeapon)) owned.push(stashWeapon);
  return owned;
}

const KEY = 'comedown_save_v1';

export function loadSave(): SaveData | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as SaveData;
    if (data.version !== 1) return null;
    return {
      ...DEFAULT_SAVE,
      ...data,
      perks: { ...DEFAULT_SAVE.perks, ...data.perks },
      takenIds: Array.isArray(data.takenIds) ? data.takenIds : [],
      ammo: { ...DEFAULT_SAVE.ammo, ...(data.ammo ?? {}) },
      stashAmmo: { ...DEFAULT_SAVE.stashAmmo, ...(data.stashAmmo ?? {}) },
      stashWeapon: data.stashWeapon ?? null,
      ownedWeapons: readOwnedWeapons(data.ownedWeapons, data.stashWeapon ?? null),
      hasBoard: !!data.hasBoard,
      items: { ...DEFAULT_SAVE.items, ...(data.items ?? {}) },
      quest: data.quest === 'carry' || data.quest === 'done' ? data.quest : 'none',
      fadeNight: !!data.fadeNight,
      scratchUsed: Number.isFinite(data.scratchUsed) ? data.scratchUsed : 0,
      crew: Array.isArray(data.crew)
        ? data.crew.filter(
            (entry): entry is { name: string; job: 'follow' | 'sell' | 'scrap' } =>
              !!entry &&
              typeof entry.name === 'string' &&
              (entry.job === 'follow' || entry.job === 'sell' || entry.job === 'scrap'),
          )
        : [],
      npcTruth: readNpcTruth(data.npcTruth),
      npcRevealed: Array.isArray(data.npcRevealed) ? data.npcRevealed.filter((name) => typeof name === 'string') : [],
      npcDown: Array.isArray(data.npcDown) ? data.npcDown.filter((name) => typeof name === 'string') : [],
      highLeft: Number.isFinite(data.highLeft) ? Math.max(0, data.highLeft) : 0,
      npcRobbed: Array.isArray(data.npcRobbed) ? data.npcRobbed.filter((name) => typeof name === 'string') : [],
      npcPickCd: readNumberMap(data.npcPickCd),
      scratchCd: Number.isFinite(data.scratchCd) ? Math.max(0, data.scratchCd) : 0,
      pendingDraft: Array.isArray(data.pendingDraft)
        ? data.pendingDraft.filter((id): id is PerkId => typeof id === 'string' && PERK_IDS.has(id as PerkId))
        : [],
      scrapGone: readNumberMap(data.scrapGone),
      buyerCd: readNumberMap(data.buyerCd),
      onboarding: data.onboarding ? readOnboarding(data.onboarding) : { ...DEFAULT_ONBOARDING },
      // Saves from before the first-night checklist must not nag returning players.
      onboardingDismissed:
        typeof data.onboardingDismissed === 'boolean' ? data.onboardingDismissed : data.onboarding ? false : true,
      ...readNightFields(data as unknown as Record<string, unknown>, Number.isFinite(data.playTime) ? data.playTime : 0),
    };
  } catch {
    return null;
  }
}

export function writeSave(data: SaveData): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export function clearSave(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Blocked storage should not crash a new night.
  }
}

export function freshSave(): SaveData {
  return structuredClone(DEFAULT_SAVE);
}
