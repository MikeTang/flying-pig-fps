/**
 * bulletSystem.ts — pure Three.js bullet state management.
 *
 * Bullets are tracked as plain objects; the ForestScene render loop
 * calls `tickBullets` every frame to advance positions and cull spent ones.
 * No React state is involved — everything stays inside the Three.js world.
 */

import * as THREE from "three";

// ── constants ────────────────────────────────────────────────────────────────
export const BULLET_SPEED = 120;        // units / second
export const BULLET_MAX_RANGE = 200;    // units before despawn
export const BULLET_RADIUS = 0.08;      // sphere collider radius

// ── types ────────────────────────────────────────────────────────────────────
export interface Bullet {
  /** Three.js mesh rendered in the scene */
  mesh: THREE.Mesh;
  /** Normalised direction vector */
  direction: THREE.Vector3;
  /** How far this bullet has already travelled */
  travelled: number;
}

// ── material (shared across all bullets) ────────────────────────────────────
const bulletMat = new THREE.MeshBasicMaterial({ color: 0xfff5a0 });
const bulletGeo = new THREE.SphereGeometry(BULLET_RADIUS, 6, 4);

// ── factory ─────────────────────────────────────────────────────────────────
/**
 * Create a bullet at `origin` travelling in `direction`.
 * Caller is responsible for adding `bullet.mesh` to the scene.
 */
export function createBullet(
  origin: THREE.Vector3,
  direction: THREE.Vector3
): Bullet {
  const mesh = new THREE.Mesh(bulletGeo, bulletMat);
  mesh.position.copy(origin);
  return {
    mesh,
    direction: direction.clone().normalize(),
    travelled: 0,
  };
}

// ── per-frame tick ───────────────────────────────────────────────────────────
/**
 * Advance bullets by `dt` seconds.  Returns the list of bullets that were
 * removed (caller should remove their meshes from the scene).
 *
 * @param bullets  Mutable array — spent bullets are spliced out in-place.
 * @param dt       Delta time in seconds.
 */
export function tickBullets(bullets: Bullet[], dt: number): Bullet[] {
  const removed: Bullet[] = [];
  const step = BULLET_SPEED * dt;

  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i];
    b.mesh.position.addScaledVector(b.direction, step);
    b.travelled += step;

    if (b.travelled >= BULLET_MAX_RANGE) {
      removed.push(b);
      bullets.splice(i, 1);
    }
  }

  return removed;
}
