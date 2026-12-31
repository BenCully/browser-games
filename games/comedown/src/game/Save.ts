import { DEFAULT_SAVE, type SaveData } from './types';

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
      npcTruth: data.npcTruth && typeof data.npcTruth === 'object' ? { ...data.npcTruth } : {},
      npcRevealed: Array.isArray(data.npcRevealed) ? data.npcRevealed.filter((name) => typeof name === 'string') : [],
      npcDown: Array.isArray(data.npcDown) ? data.npcDown.filter((name) => typeof name === 'string') : [],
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
