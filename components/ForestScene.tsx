"use client";
/**
 * ForestScene — Three.js first-person flying pig renderer.
 *
 * Controls:
 *   Mouse drag (pointer lock)  → look around
 *   W/S                        → fly forward / back
 *   A/D                        → strafe left / right
 *   Space                      → ascend
 *   Shift                      → descend
 *   Left-click (pointer locked) → shoot
 *
 * The scene owns the game clock and health.  It emits updates to
 * gameState so sibling components (HUD, GameOver) can react.
 */

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { dispatch, state, resetGame } from "@/lib/gameState";
import {
  createBullet,
  tickBullets,
  Bullet,
  BULLET_RADIUS,
} from "@/lib/bulletSystem";
import { EnemySpawner } from "@/lib/enemySystem";

// ─── constants ──────────────────────────────────────────────────────────────
const FOREST_RADIUS = 120;
const TREE_COUNT = 380;
const FLY_SPEED = 14; // units / second
const MOUSE_SENSITIVITY = 0.0018;
const MAX_PITCH = Math.PI / 2 - 0.05;
const TICK_MS = 250; // how often we tick the survival timer

// Bullet origin offset — slightly in front of the camera
const BULLET_SPAWN_OFFSET = 0.5;

// ─── procedural forest helpers ──────────────────────────────────────────────

/** Create a single billboard-style tree (two crossed quads) */
function makeTree(rng: () => number): THREE.Group {
  const group = new THREE.Group();

  // trunk
  const trunkH = 3 + rng() * 4;
  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.26, trunkH, 6);
  const trunkMat = new THREE.MeshLambertMaterial({ color: 0x8b6040 });
  const trunk = new THREE.Mesh(trunkGeo, trunkMat);
  trunk.position.y = trunkH / 2;
  group.add(trunk);

  // foliage — 2–3 stacked spheroids (pastel mint/teal greens)
  const foliageColors = [0x90e8b8, 0xa8f0c8, 0x78d8a8, 0x60c898, 0xb0f0d0];
  const layers = 2 + Math.floor(rng() * 2);
  for (let i = 0; i < layers; i++) {
    const r = 2.2 - i * 0.4 + rng() * 0.6;
    const geo = new THREE.SphereGeometry(r, 7, 6);
    const mat = new THREE.MeshLambertMaterial({
      color: foliageColors[Math.floor(rng() * foliageColors.length)],
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = trunkH + i * 1.4 + r * 0.6;
    mesh.scale.set(1, 0.85, 1);
    group.add(mesh);
  }

  return group;
}

function buildForest(scene: THREE.Scene) {
  // seeded RNG so the forest is stable on every reset
  let seed = 42;
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) & 0xffffffff;
    return (seed >>> 0) / 0xffffffff;
  };

  for (let i = 0; i < TREE_COUNT; i++) {
    const angle = rng() * Math.PI * 2;
    // cluster more trees toward the edges, sparse middle
    const radius = 8 + rng() * FOREST_RADIUS;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const tree = makeTree(rng);
    tree.position.set(x, 0, z);
    tree.rotation.y = rng() * Math.PI * 2;
    const s = 0.6 + rng() * 0.9;
    tree.scale.setScalar(s);
    scene.add(tree);
  }
}

// ─── muzzle-flash mesh (3-D lens flare in world space) ─────────────────────
function makeMuzzleFlashMesh(): THREE.Mesh {
  const geo = new THREE.SphereGeometry(0.06, 8, 6);
  const mat = new THREE.MeshBasicMaterial({
    color: 0xfff8b0,
    transparent: true,
    opacity: 0,
  });
  return new THREE.Mesh(geo, mat);
}

// ─── main component ──────────────────────────────────────────────────────────

interface ForestSceneProps {
  /** called by scene when game phase changes so parent can re-render HUD */
  onStateChange?: () => void;
  /** called when the player fires (for React-layer muzzle flash) */
  onFire?: () => void;
  /** called when a bullet hits something (for React-layer hit particles) */
  onHit?: () => void;
}

export default function ForestScene({
  onStateChange,
  onFire,
  onHit,
}: ForestSceneProps) {
  const mountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!mountRef.current) return;
    const container = mountRef.current;

    // ── renderer ──────────────────────────────────────────────────────────
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    // ── scene ─────────────────────────────────────────────────────────────
    const scene = new THREE.Scene();

    // Pastel sky gradient via fog + bg color
    const skyColor = new THREE.Color(0xb8e8f5);
    const horizonColor = new THREE.Color(0xd4f5e2);
    scene.background = skyColor;
    scene.fog = new THREE.FogExp2(horizonColor, 0.022);

    // ── camera (first-person) ─────────────────────────────────────────────
    const camera = new THREE.PerspectiveCamera(
      75,
      container.clientWidth / container.clientHeight,
      0.1,
      300
    );
    camera.position.set(0, 8, 0);

    // Yaw object wraps camera so we can rotate independently
    const yawObject = new THREE.Object3D();
    yawObject.add(camera);
    scene.add(yawObject);
    yawObject.position.copy(camera.position);
    camera.position.set(0, 0, 0);

    // ── lighting ──────────────────────────────────────────────────────────
    const ambient = new THREE.AmbientLight(0xd0f4ff, 0.7);
    scene.add(ambient);

    const sun = new THREE.DirectionalLight(0xfff5e0, 1.1);
    sun.position.set(60, 80, 40);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    scene.add(sun);

    // soft fill from opposite side
    const fill = new THREE.DirectionalLight(0xe0f8f8, 0.4);
    fill.position.set(-40, 30, -60);
    scene.add(fill);

    // ── ground ────────────────────────────────────────────────────────────
    const groundGeo = new THREE.PlaneGeometry(500, 500, 30, 30);
    const groundMat = new THREE.MeshLambertMaterial({ color: 0xc8f0d8 });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    // ── clouds (simple billboards) ────────────────────────────────────────
    const cloudMat = new THREE.MeshLambertMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.82,
    });
    for (let i = 0; i < 18; i++) {
      const g = new THREE.Group();
      const angle = (i / 18) * Math.PI * 2;
      const r = 30 + Math.random() * 70;
      g.position.set(
        Math.cos(angle) * r,
        22 + Math.random() * 18,
        Math.sin(angle) * r
      );
      // cluster of spheres per cloud
      for (let j = 0; j < 4; j++) {
        const geo = new THREE.SphereGeometry(3 + Math.random() * 3, 7, 5);
        const mesh = new THREE.Mesh(geo, cloudMat);
        mesh.position.set(
          (Math.random() - 0.5) * 8,
          (Math.random() - 0.5) * 2,
          (Math.random() - 0.5) * 5
        );
        g.add(mesh);
      }
      scene.add(g);
    }

    // ── forest ────────────────────────────────────────────────────────────
    buildForest(scene);

    // ── enemy spawner ─────────────────────────────────────────────────────
    const spawner = new EnemySpawner(scene);
    spawner.onEnemyKilled = (_kind) => {
      const newKills = state.kills + 1;
      dispatch({ kills: newKills });
      onStateChange?.();
    };
    spawner.onPlayerHit = () => {
      if (state.phase !== "playing") return;
      const newHealth = state.health - 1;
      if (newHealth <= 0) {
        dispatch({ health: 0, phase: "dead" });
      } else {
        dispatch({ health: newHealth });
      }
      onStateChange?.();
    };

    // ── muzzle flash 3-D glow (tiny bright sphere just in front of camera) ─
    const muzzleFlashMesh = makeMuzzleFlashMesh();
    camera.add(muzzleFlashMesh);
    muzzleFlashMesh.position.set(0.25, -0.18, -0.6);
    let muzzleFlashTimer = 0;
    const MUZZLE_FLASH_DURATION = 0.07; // seconds

    // ── bullet system ─────────────────────────────────────────────────────
    const bullets: Bullet[] = [];
    // Raycaster for hit detection — we cast along the bullet direction against
    // ALL scene objects.  Enemies (added later) will automatically be checked.
    const raycaster = new THREE.Raycaster();

    // Helper: get world-space camera forward direction
    const getCameraForward = (): THREE.Vector3 => {
      const dir = new THREE.Vector3(0, 0, -1);
      dir.applyQuaternion(camera.getWorldQuaternion(new THREE.Quaternion()));
      return dir.normalize();
    };

    // Helper: get world-space camera position
    const getCameraWorldPos = (): THREE.Vector3 => {
      const pos = new THREE.Vector3();
      camera.getWorldPosition(pos);
      return pos;
    };

    // Fire a single bullet
    const fireBullet = () => {
      if (state.phase !== "playing") return;

      const forward = getCameraForward();
      const origin = getCameraWorldPos().addScaledVector(
        forward,
        BULLET_SPAWN_OFFSET
      );

      // Raycaster check: did the shot hit anything immediately along the ray?
      // (This covers enemies that will be added in later tasks.)
      raycaster.set(origin.clone().addScaledVector(forward, -BULLET_SPAWN_OFFSET), forward);
      raycaster.far = 200;

      // Gather all hittable scene children (exclude ground/clouds by checking
      // for userData.hittable once enemies are added; for now collect meshes).
      const hittableMeshes: THREE.Object3D[] = [];
      scene.traverse((obj) => {
        if (
          obj instanceof THREE.Mesh &&
          obj !== ground &&
          obj !== muzzleFlashMesh &&
          !(obj.material instanceof THREE.MeshBasicMaterial &&
            (obj.material as THREE.MeshBasicMaterial).color.getHex() === 0xfff8b0)
        ) {
          // Only check objects tagged as hittable (enemies set this flag).
          // Trees are currently NOT hittable to keep shots feel punchy.
          if (obj.userData.hittable) {
            hittableMeshes.push(obj);
          }
        }
      });

      const intersects = raycaster.intersectObjects(hittableMeshes, false);
      if (intersects.length > 0) {
        // Instant hit — no travelling bullet needed, just show effects
        onHit?.();
        onFire?.();
        // Notify enemy of hit via userData callback if present
        const hitObj = intersects[0].object;
        if (typeof hitObj.userData.onHit === "function") {
          hitObj.userData.onHit(hitObj, intersects[0]);
        }
        // Flash muzzle
        (muzzleFlashMesh.material as THREE.MeshBasicMaterial).opacity = 1;
        muzzleFlashMesh.scale.setScalar(1);
        muzzleFlashTimer = MUZZLE_FLASH_DURATION;
        return;
      }

      // No immediate hit — spawn a travelling bullet
      const bullet = createBullet(origin, forward);
      scene.add(bullet.mesh);
      bullets.push(bullet);

      // Muzzle flash 3-D glow
      (muzzleFlashMesh.material as THREE.MeshBasicMaterial).opacity = 1;
      muzzleFlashMesh.scale.setScalar(1);
      muzzleFlashTimer = MUZZLE_FLASH_DURATION;

      onFire?.();
    };

    // ── input state ───────────────────────────────────────────────────────
    const keys: Record<string, boolean> = {};
    let pitch = 0; // camera pitch (radians)
    let yaw = 0;   // camera yaw (radians)
    let isLocked = false;

    const onKeyDown = (e: KeyboardEvent) => {
      keys[e.code] = true;
      // prevent browser scroll
      if (["Space", "ShiftLeft", "ShiftRight"].includes(e.code))
        e.preventDefault();
    };
    const onKeyUp = (e: KeyboardEvent) => { keys[e.code] = false; };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);

    // pointer lock + shooting on click
    const canvas = renderer.domElement;
    const onClick = () => {
      if (state.phase !== "playing") return;
      if (!isLocked) {
        canvas.requestPointerLock();
        return;
      }
      // Already locked → fire
      fireBullet();
    };
    canvas.addEventListener("click", onClick);

    const onPointerLockChange = () => {
      isLocked = document.pointerLockElement === canvas;
    };
    document.addEventListener("pointerlockchange", onPointerLockChange);

    const onMouseMove = (e: MouseEvent) => {
      if (!isLocked || state.phase !== "playing") return;
      yaw -= e.movementX * MOUSE_SENSITIVITY;
      pitch -= e.movementY * MOUSE_SENSITIVITY;
      pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, pitch));
    };
    document.addEventListener("mousemove", onMouseMove);

    // ── game clock (survival timer) ───────────────────────────────────────
    let lastTick = performance.now();
    const tickInterval = setInterval(() => {
      if (state.phase !== "playing") return;
      const now = performance.now();
      const dt = (now - lastTick) / 1000;
      lastTick = now;
      dispatch({ survivalTime: state.survivalTime + dt });
      onStateChange?.();
    }, TICK_MS);

    // ── damage demo: press H to take a hit (for testing) ─────────────────
    const onHitKey = (e: KeyboardEvent) => {
      if (e.code === "KeyH" && state.phase === "playing") {
        const newHealth = state.health - 1;
        if (newHealth <= 0) {
          dispatch({ health: 0, phase: "dead" });
        } else {
          dispatch({ health: newHealth });
        }
        onStateChange?.();
      }
    };
    window.addEventListener("keydown", onHitKey);

    // ── render loop ───────────────────────────────────────────────────────
    let animId = 0;
    let prevTime = performance.now();

    const animate = () => {
      animId = requestAnimationFrame(animate);
      if (state.phase !== "playing") return;

      const now = performance.now();
      const dt = Math.min((now - prevTime) / 1000, 0.1); // cap at 100ms
      prevTime = now;

      // ── player movement ────────────────────────────────────────────────
      const move = new THREE.Vector3();
      if (keys["KeyW"]) move.z -= 1;
      if (keys["KeyS"]) move.z += 1;
      if (keys["KeyA"]) move.x -= 1;
      if (keys["KeyD"]) move.x += 1;
      if (keys["Space"]) move.y += 1;
      if (keys["ShiftLeft"] || keys["ShiftRight"]) move.y -= 1;

      if (move.lengthSq() > 0) {
        move.normalize().multiplyScalar(FLY_SPEED * dt);
        const forward = new THREE.Vector3(
          Math.sin(yaw) * -1,
          0,
          Math.cos(yaw) * -1
        );
        const right = new THREE.Vector3(
          Math.cos(yaw),
          0,
          Math.sin(yaw) * -1
        );
        yawObject.position.addScaledVector(forward, -move.z);
        yawObject.position.addScaledVector(right, move.x);
        yawObject.position.y += move.y;
        yawObject.position.y = Math.max(0.5, yawObject.position.y);
      }

      // apply look rotation
      yawObject.rotation.y = yaw;
      camera.rotation.x = pitch;

      // ── bullet system tick ─────────────────────────────────────────────
      // Advance travelling bullets
      const expired = tickBullets(bullets, dt);

      // Remove expired bullets (out of range)
      for (const b of expired) {
        scene.remove(b.mesh);
      }

      // Check travelling bullets for hits each frame
      // We use the bullet's direction as a ray and check if any hittable mesh
      // is within BULLET_SPEED * dt distance (one step ahead).
      const stepDist = 120 * dt + BULLET_RADIUS * 2; // generous check window
      const hittableInScene: THREE.Object3D[] = [];
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh && obj.userData.hittable) {
          hittableInScene.push(obj);
        }
      });

      for (let i = bullets.length - 1; i >= 0; i--) {
        const b = bullets[i];
        if (hittableInScene.length === 0) break;

        raycaster.set(b.mesh.position, b.direction);
        raycaster.far = stepDist;
        const hits = raycaster.intersectObjects(hittableInScene, false);
        if (hits.length > 0) {
          // Hit confirmed
          scene.remove(b.mesh);
          bullets.splice(i, 1);
          onHit?.();
          const hitObj = hits[0].object;
          if (typeof hitObj.userData.onHit === "function") {
            hitObj.userData.onHit(hitObj, hits[0]);
          }
        }
      }

      // ── muzzle flash fade ──────────────────────────────────────────────
      if (muzzleFlashTimer > 0) {
        muzzleFlashTimer -= dt;
        const t = Math.max(0, muzzleFlashTimer / MUZZLE_FLASH_DURATION);
        const mat = muzzleFlashMesh.material as THREE.MeshBasicMaterial;
        mat.opacity = t;
        muzzleFlashMesh.scale.setScalar(0.5 + t * 0.5);
        if (muzzleFlashTimer <= 0) {
          mat.opacity = 0;
          muzzleFlashTimer = 0;
        }
      }


      // ── enemy spawner tick ─────────────────────────────────────────────
      const playerWorldPos = getCameraWorldPos();
      spawner.tick(dt, playerWorldPos, state.survivalTime);

      renderer.render(scene, camera);
    };

    prevTime = performance.now();
    animate();

    // ── resize ────────────────────────────────────────────────────────────
    const onResize = () => {
      const w = container.clientWidth;
      const h = container.clientHeight;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    window.addEventListener("resize", onResize);

    // ── cleanup ───────────────────────────────────────────────────────────
    return () => {
      cancelAnimationFrame(animId);
      clearInterval(tickInterval);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("keydown", onHitKey);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("pointerlockchange", onPointerLockChange);
      canvas.removeEventListener("click", onClick);
      // Remove any remaining bullets
      for (const b of bullets) scene.remove(b.mesh);
      renderer.dispose();
      if (container.contains(renderer.domElement))
        container.removeChild(renderer.domElement);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div
      ref={mountRef}
      style={{ width: "100%", height: "100%", display: "block" }}
    />
  );
}
