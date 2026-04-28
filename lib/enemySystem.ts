/**
 * enemySystem.ts — Enemy pig spawning, AI movement, and hit detection.
 *
 * Two enemy types:
 *   - Standard pig: dies in 1 hit, plain pink/peach body.
 *   - Armored pig: requires 3 hits, gold helmet + teal glowing outline.
 *
 * Difficulty scaling every 30 seconds:
 *   - Spawn interval decreases (faster spawning).
 *   - Enemy speed increases.
 *   - Armored pig spawn ratio increases.
 *
 * Each enemy mesh has userData:
 *   hittable: true          — picked up by the bullet raycaster
 *   onHit: (mesh) => void   — callback when a bullet connects
 *   enemyId: string         — link back to the Enemy record
 */

import * as THREE from "three";

// ── constants ────────────────────────────────────────────────────────────────

/** Minimum spawn distance from the player */
export const SPAWN_DISTANCE_MIN = 28;
/** Maximum spawn distance from the player */
export const SPAWN_DISTANCE_MAX = 55;
/** Altitude band enemies fly in */
export const SPAWN_Y_MIN = 3;
export const SPAWN_Y_MAX = 18;
/** Contact radius — dealing damage to the player */
export const CONTACT_RADIUS = 2.2;
/** How many hits before showing damage response from the player */
export const PLAYER_DAMAGE_PER_CONTACT = 1;

/** Armored pig hit flash duration (seconds) */
const HIT_FLASH_DURATION = 0.18;

// ── difficulty table ─────────────────────────────────────────────────────────
// Index = tier (0-based), increments every 30 s of survival.
// Capped at tier 6 (index 5).

interface DifficultyTier {
  spawnInterval: number; // seconds between spawns
  speed: number;         // units / second enemy moves toward player
  armoredChance: number; // 0-1 probability of spawning an armored pig
  maxEnemies: number;    // soft cap on simultaneous enemies
}

const DIFFICULTY_TIERS: DifficultyTier[] = [
  { spawnInterval: 4.0, speed: 4.0, armoredChance: 0.00, maxEnemies: 8 },  // 0–29 s
  { spawnInterval: 3.2, speed: 5.0, armoredChance: 0.10, maxEnemies: 10 }, // 30–59 s
  { spawnInterval: 2.6, speed: 6.0, armoredChance: 0.18, maxEnemies: 12 }, // 60–89 s
  { spawnInterval: 2.0, speed: 7.5, armoredChance: 0.26, maxEnemies: 15 }, // 90–119 s
  { spawnInterval: 1.5, speed: 9.0, armoredChance: 0.34, maxEnemies: 18 }, // 120–149 s
  { spawnInterval: 1.1, speed: 11.0, armoredChance: 0.42, maxEnemies: 22 }, // 150+ s
];

function getTier(survivalSeconds: number): DifficultyTier {
  const idx = Math.min(
    Math.floor(survivalSeconds / 30),
    DIFFICULTY_TIERS.length - 1
  );
  return DIFFICULTY_TIERS[idx];
}

// ── types ────────────────────────────────────────────────────────────────────

export type EnemyKind = "standard" | "armored";

export interface Enemy {
  id: string;
  kind: EnemyKind;
  /** Root group added to the scene */
  group: THREE.Group;
  /** The main body mesh — has userData.hittable + userData.onHit */
  bodyMesh: THREE.Mesh;
  health: number;
  maxHealth: number;
  /** seconds remaining in hit-flash animation */
  hitFlashTimer: number;
  /** Wing flap phase (radians) */
  flapPhase: number;
  /** Vertical bob phase */
  bobPhase: number;
}

// ── geometry helpers ─────────────────────────────────────────────────────────

let _idCounter = 0;
function nextId(): string {
  return `enemy_${++_idCounter}`;
}

const STANDARD_BODY_COLOR = 0xf9c8b8;  // soft peach
const STANDARD_SNOUT_COLOR = 0xfab5a0;
const STANDARD_EAR_COLOR   = 0xf8b0a8;
const ARMORED_BODY_COLOR   = 0xf9d0a0;  // slightly warmer for armored
const HELMET_COLOR         = 0xffd700;  // gold
const ARMOR_GLOW_COLOR     = 0x40e8d8;  // teal glow

/**
 * Build a flying pig mesh.  Returns { group, bodyMesh }.
 *
 * The pig is a simple procedural model:
 *   - Ellipsoid body
 *   - Round snout
 *   - Ear nubs
 *   - Two wing flaps (thin quads, rotated later in the tick)
 *   - Eyes (tiny dark spheres)
 *   - Armored variant: adds a gold helmet mesh + teal glow ring
 */
function buildPigGroup(kind: EnemyKind): { group: THREE.Group; bodyMesh: THREE.Mesh; wingLeft: THREE.Mesh; wingRight: THREE.Mesh; glowRing?: THREE.Mesh } {
  const group = new THREE.Group();

  // ── body ──────────────────────────────────────────────────────────────
  const bodyColor = kind === "armored" ? ARMORED_BODY_COLOR : STANDARD_BODY_COLOR;
  const bodyGeo = new THREE.SphereGeometry(0.7, 10, 8);
  const bodyMat = new THREE.MeshLambertMaterial({ color: bodyColor });
  const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
  bodyMesh.scale.set(1, 0.85, 1.1);
  group.add(bodyMesh);

  // ── snout ──────────────────────────────────────────────────────────────
  const snoutGeo = new THREE.SphereGeometry(0.28, 8, 6);
  const snoutMat = new THREE.MeshLambertMaterial({ color: STANDARD_SNOUT_COLOR });
  const snout = new THREE.Mesh(snoutGeo, snoutMat);
  snout.scale.set(1, 0.7, 0.9);
  snout.position.set(0, -0.05, 0.68);
  group.add(snout);

  // nostrils
  const nostrilGeo = new THREE.SphereGeometry(0.07, 5, 4);
  const nostrilMat = new THREE.MeshLambertMaterial({ color: 0xd08878 });
  for (const x of [-0.1, 0.1]) {
    const n = new THREE.Mesh(nostrilGeo, nostrilMat);
    n.position.set(x, -0.02, 0.93);
    group.add(n);
  }

  // ── ears ───────────────────────────────────────────────────────────────
  const earGeo = new THREE.SphereGeometry(0.22, 6, 5);
  const earMat = new THREE.MeshLambertMaterial({ color: STANDARD_EAR_COLOR });
  for (const x of [-0.52, 0.52]) {
    const ear = new THREE.Mesh(earGeo, earMat);
    ear.scale.set(0.9, 1.3, 0.7);
    ear.position.set(x, 0.55, 0.1);
    group.add(ear);
  }

  // ── eyes ───────────────────────────────────────────────────────────────
  const eyeGeo = new THREE.SphereGeometry(0.1, 6, 5);
  const eyeMat = new THREE.MeshLambertMaterial({ color: 0x222233 });
  for (const x of [-0.25, 0.25]) {
    const eye = new THREE.Mesh(eyeGeo, eyeMat);
    eye.position.set(x, 0.22, 0.6);
    group.add(eye);
  }

  // ── wings ──────────────────────────────────────────────────────────────
  // Thin flattened ellipsoids, pivot at the side of the body.
  const wingGeo = new THREE.SphereGeometry(0.55, 8, 5);
  const wingMat = new THREE.MeshLambertMaterial({
    color: kind === "armored" ? 0xffe8b0 : 0xfce8e0,
    side: THREE.DoubleSide,
  });

  const wingLeft = new THREE.Mesh(wingGeo, wingMat);
  wingLeft.scale.set(1.6, 0.18, 0.9);
  wingLeft.position.set(-0.9, 0.1, 0);
  group.add(wingLeft);

  const wingRight = new THREE.Mesh(wingGeo, wingMat);
  wingRight.scale.set(1.6, 0.18, 0.9);
  wingRight.position.set(0.9, 0.1, 0);
  group.add(wingRight);

  // ── tail ───────────────────────────────────────────────────────────────
  const tailGeo = new THREE.SphereGeometry(0.2, 6, 5);
  const tailMat = new THREE.MeshLambertMaterial({ color: STANDARD_EAR_COLOR });
  const tail = new THREE.Mesh(tailGeo, tailMat);
  tail.position.set(0, 0, -0.75);
  group.add(tail);

  // ── armored extras ─────────────────────────────────────────────────────
  let glowRing: THREE.Mesh | undefined;

  if (kind === "armored") {
    // Gold helmet dome
    const helmetGeo = new THREE.SphereGeometry(0.78, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.52);
    const helmetMat = new THREE.MeshLambertMaterial({ color: HELMET_COLOR });
    const helmet = new THREE.Mesh(helmetGeo, helmetMat);
    helmet.position.set(0, 0.04, 0);
    helmet.scale.set(1, 0.9, 1.1);
    group.add(helmet);

    // Helmet visor bar
    const visorGeo = new THREE.BoxGeometry(0.9, 0.14, 0.1);
    const visorMat = new THREE.MeshLambertMaterial({ color: 0xb8860b });
    const visor = new THREE.Mesh(visorGeo, visorMat);
    visor.position.set(0, 0.15, 0.72);
    group.add(visor);

    // Teal glow ring (torus around the body, used for pulse animation)
    const ringGeo = new THREE.TorusGeometry(1.1, 0.07, 8, 24);
    const ringMat = new THREE.MeshBasicMaterial({
      color: ARMOR_GLOW_COLOR,
      transparent: true,
      opacity: 0.75,
    });
    glowRing = new THREE.Mesh(ringGeo, ringMat);
    glowRing.rotation.x = Math.PI / 2;
    group.add(glowRing);

    // Second, slightly larger ring for depth
    const ringGeo2 = new THREE.TorusGeometry(1.25, 0.04, 6, 24);
    const ringMat2 = new THREE.MeshBasicMaterial({
      color: ARMOR_GLOW_COLOR,
      transparent: true,
      opacity: 0.45,
    });
    const glowRing2 = new THREE.Mesh(ringGeo2, ringMat2);
    glowRing2.rotation.x = Math.PI / 4;
    group.add(glowRing2);
  }

  // Scale the whole group to feel right in the world
  group.scale.setScalar(kind === "armored" ? 1.25 : 1.0);

  return { group, bodyMesh, wingLeft, wingRight, glowRing };
}

// ── EnemySpawner class ────────────────────────────────────────────────────────

export class EnemySpawner {
  private scene: THREE.Scene;
  private enemies: Map<string, Enemy> = new Map();
  private spawnTimer = 0;

  /** Callbacks set by the scene */
  onEnemyKilled?: (kind: EnemyKind) => void;
  onPlayerHit?: () => void;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  // ── spawn ───────────────────────────────────────────────────────────────

  private spawnEnemy(
    playerPos: THREE.Vector3,
    kind: EnemyKind
  ): void {
    const angle = Math.random() * Math.PI * 2;
    const dist =
      SPAWN_DISTANCE_MIN +
      Math.random() * (SPAWN_DISTANCE_MAX - SPAWN_DISTANCE_MIN);
    const x = playerPos.x + Math.cos(angle) * dist;
    const z = playerPos.z + Math.sin(angle) * dist;
    const y = SPAWN_Y_MIN + Math.random() * (SPAWN_Y_MAX - SPAWN_Y_MIN);

    const { group, bodyMesh, wingLeft, wingRight, glowRing } = buildPigGroup(kind);
    group.position.set(x, y, z);

    const id = nextId();
    const health = kind === "armored" ? 3 : 1;

    const enemy: Enemy = {
      id,
      kind,
      group,
      bodyMesh,
      health,
      maxHealth: health,
      hitFlashTimer: 0,
      flapPhase: Math.random() * Math.PI * 2,
      bobPhase: Math.random() * Math.PI * 2,
    };

    // Attach wing references for animation
    group.userData.wingLeft = wingLeft;
    group.userData.wingRight = wingRight;
    group.userData.glowRing = glowRing;

    // Tag body mesh for bullet raycaster
    bodyMesh.userData.hittable = true;
    bodyMesh.userData.enemyId = id;
    bodyMesh.userData.onHit = (_mesh: THREE.Mesh) => {
      this.handleHit(id);
    };

    this.enemies.set(id, enemy);
    this.scene.add(group);
  }

  // ── hit handling ────────────────────────────────────────────────────────

  private handleHit(id: string): void {
    const enemy = this.enemies.get(id);
    if (!enemy) return;

    enemy.health -= 1;
    enemy.hitFlashTimer = HIT_FLASH_DURATION;

    // Flash the body white
    (enemy.bodyMesh.material as THREE.MeshLambertMaterial).emissive.setHex(0xffffff);
    (enemy.bodyMesh.material as THREE.MeshLambertMaterial).emissiveIntensity = 1;

    if (enemy.health <= 0) {
      this.removeEnemy(id);
      this.onEnemyKilled?.(enemy.kind);
    }
  }

  private removeEnemy(id: string): void {
    const enemy = this.enemies.get(id);
    if (!enemy) return;
    this.scene.remove(enemy.group);
    this.enemies.delete(id);
  }

  // ── per-frame tick ──────────────────────────────────────────────────────

  /**
   * Advance all enemies by `dt` seconds.
   *
   * @param dt             Delta time in seconds
   * @param playerPos      Current player world position
   * @param survivalTime   Elapsed game seconds (for difficulty scaling)
   */
  tick(dt: number, playerPos: THREE.Vector3, survivalTime: number): void {
    const tier = getTier(survivalTime);

    // ── spawn timer ──────────────────────────────────────────────────────
    if (this.enemies.size < tier.maxEnemies) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        const kind: EnemyKind =
          Math.random() < tier.armoredChance ? "armored" : "standard";
        this.spawnEnemy(playerPos, kind);
        this.spawnTimer = tier.spawnInterval;
      }
    }

    // ── move + animate enemies ───────────────────────────────────────────
    const toPlayer = new THREE.Vector3();
    const toRemove: string[] = [];

    for (const [id, enemy] of this.enemies) {
      const pos = enemy.group.position;

      // Direction toward player
      toPlayer.copy(playerPos).sub(pos);
      const distToPlayer = toPlayer.length();

      // Contact → damage player
      if (distToPlayer < CONTACT_RADIUS) {
        toRemove.push(id);
        this.onPlayerHit?.();
        continue;
      }

      // Move toward player
      const speed = tier.speed;
      toPlayer.normalize().multiplyScalar(speed * dt);
      pos.add(toPlayer);

      // Face toward the player (yaw only)
      enemy.group.lookAt(
        playerPos.x,
        pos.y, // keep level look so it doesn't tilt
        playerPos.z
      );
      // lookAt points the -Z axis at the target; pigs face +Z,
      // so rotate 180° on Y
      enemy.group.rotation.y += Math.PI;

      // ── wing flap animation ──────────────────────────────────────────
      // Speed of flap increases with difficulty tier
      const flapSpeed = 6 + tier.speed * 0.5;
      enemy.flapPhase += dt * flapSpeed;
      const wingLeft  = enemy.group.userData.wingLeft  as THREE.Mesh | undefined;
      const wingRight = enemy.group.userData.wingRight as THREE.Mesh | undefined;
      if (wingLeft && wingRight) {
        const flapAngle = Math.sin(enemy.flapPhase) * 0.6;
        wingLeft.rotation.z  =  flapAngle;
        wingRight.rotation.z = -flapAngle;
      }

      // ── vertical bob ────────────────────────────────────────────────
      enemy.bobPhase += dt * 1.8;
      pos.y += Math.sin(enemy.bobPhase) * 0.018;

      // ── hit flash fade ───────────────────────────────────────────────
      if (enemy.hitFlashTimer > 0) {
        enemy.hitFlashTimer -= dt;
        const t = Math.max(0, enemy.hitFlashTimer / HIT_FLASH_DURATION);
        const mat = enemy.bodyMesh.material as THREE.MeshLambertMaterial;
        mat.emissiveIntensity = t;
        if (enemy.hitFlashTimer <= 0) {
          mat.emissive.setHex(0x000000);
          mat.emissiveIntensity = 0;
        }
      }

      // ── armored glow pulse ───────────────────────────────────────────
      if (enemy.kind === "armored") {
        const glowRing = enemy.group.userData.glowRing as THREE.Mesh | undefined;
        if (glowRing) {
          const pulse = 0.55 + 0.3 * Math.sin(enemy.flapPhase * 0.8);
          (glowRing.material as THREE.MeshBasicMaterial).opacity = pulse;
          glowRing.rotation.z += dt * 1.2;
        }
      }
    }

    // Remove enemies that contacted the player
    for (const id of toRemove) {
      this.removeEnemy(id);
    }
  }

  // ── cleanup ─────────────────────────────────────────────────────────────

  /** Remove all enemies from the scene (call on game reset) */
  clear(): void {
    for (const id of this.enemies.keys()) {
      this.removeEnemy(id);
    }
    this.spawnTimer = 0;
  }

  get activeCount(): number {
    return this.enemies.size;
  }
}
