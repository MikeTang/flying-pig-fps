/**
 * Personal best persistence for Flying Pig FPS.
 *
 * Stored under the key "fps-personal-best" via the built-in Vercel Blob
 * storage helpers (per-browser, cookie-keyed, survives reloads/deploys).
 */

import { loadData, saveData } from "@/lib/storage";

export interface PersonalBest {
  kills: number;
  /** seconds */
  survivalTime: number;
}

const STORAGE_KEY = "fps-personal-best";

/** Load the stored personal best; returns null on first run. */
export async function loadPersonalBest(): Promise<PersonalBest | null> {
  return loadData<PersonalBest>(STORAGE_KEY);
}

/**
 * Compare current run against stored best and persist if it's better.
 * "Better" = more kills, or equal kills with longer survival time.
 * Returns the new canonical personal best (which may equal the existing one).
 */
export async function updatePersonalBest(
  run: PersonalBest,
  current: PersonalBest | null
): Promise<PersonalBest> {
  const isNewBest =
    current === null ||
    run.kills > current.kills ||
    (run.kills === current.kills && run.survivalTime > current.survivalTime);

  if (isNewBest) {
    await saveData(STORAGE_KEY, run);
    return run;
  }
  return current!;
}
