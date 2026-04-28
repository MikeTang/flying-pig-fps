/**
 * Shared reactive game state — plain signals via a tiny pub/sub so
 * the Three.js loop and React HUD can talk without prop drilling.
 */

export type GamePhase = "playing" | "dead";

export interface GameState {
  phase: GamePhase;
  kills: number;
  /** elapsed seconds */
  survivalTime: number;
  /** max 5 */
  health: number;
  maxHealth: number;
}

type Listener = (s: GameState) => void;

const listeners = new Set<Listener>();

export const state: GameState = {
  phase: "playing",
  kills: 0,
  survivalTime: 0,
  health: 5,
  maxHealth: 5,
};

export function subscribe(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function dispatch(patch: Partial<GameState>) {
  Object.assign(state, patch);
  listeners.forEach((fn) => fn({ ...state }));
}

export function resetGame() {
  dispatch({
    phase: "playing",
    kills: 0,
    survivalTime: 0,
    health: 5,
  });
}
