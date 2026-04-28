"use client";
/**
 * HitParticles — CSS-animated particle burst shown when a bullet hits.
 * Each hit spawns N particles that scatter outward from the screen-space
 * impact point.  Since this is first-person and hits always happen near
 * the crosshair, we spawn from screen-centre (50%, 50%).
 *
 * The animation uses a unique `@keyframes` per particle (keyed by id)
 * so each particle can encode its own destination in the keyframe definition.
 *
 * Usage:
 *   const { particles, spawnParticles } = useHitParticles();
 *   <HitParticles particles={particles} />
 *   // call spawnParticles() on each confirmed hit
 */

import { useCallback, useRef, useState } from "react";

export interface Particle {
  id: number;
  /** screen-space origin (percentage) */
  x: number;
  y: number;
  /** final offset from origin (px) */
  tx: number;
  ty: number;
  color: string;
  size: number;
  born: number;
}

const PARTICLE_COUNT = 10;
const PARTICLE_LIFETIME_MS = 500;
const PARTICLE_SPREAD = 80; // max px from origin

const COLORS = [
  "#7de8c8",
  "#5bc8e8",
  "#fff5a0",
  "#ffb3ba",
  "#b0f0d0",
  "#f8c8ff",
];

let _id = 0;

export function useHitParticles() {
  const [particles, setParticles] = useState<Particle[]>([]);
  const cleanupRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const spawnParticles = useCallback((screenX = 50, screenY = 50) => {
    const now = Date.now();
    const newParticles: Particle[] = Array.from(
      { length: PARTICLE_COUNT },
      () => {
        const angle = Math.random() * Math.PI * 2;
        const dist = PARTICLE_SPREAD * (0.3 + Math.random() * 0.7);
        return {
          id: _id++,
          x: screenX,
          y: screenY,
          tx: Math.cos(angle) * dist,
          ty: Math.sin(angle) * dist,
          color: COLORS[Math.floor(Math.random() * COLORS.length)],
          size: 5 + Math.random() * 6,
          born: now,
        };
      }
    );

    setParticles((prev) => [...prev, ...newParticles]);

    // prune after lifetime
    if (cleanupRef.current) clearTimeout(cleanupRef.current);
    cleanupRef.current = setTimeout(() => {
      const cutoff = Date.now() - PARTICLE_LIFETIME_MS;
      setParticles((prev) => prev.filter((p) => p.born > cutoff));
    }, PARTICLE_LIFETIME_MS + 50);
  }, []);

  return { particles, spawnParticles };
}

interface HitParticlesProps {
  particles: Particle[];
}

export default function HitParticles({ particles }: HitParticlesProps) {
  if (particles.length === 0) return null;

  return (
    <>
      {particles.map((p) => {
        const kf = `hp_${p.id}`;
        return (
          <div key={p.id}>
            {/* Unique keyframe per particle encodes its tx/ty destination */}
            <style>{`
              @keyframes ${kf} {
                0%   { transform: translate(-50%,-50%) scale(1.2); opacity: 1; }
                70%  { opacity: 0.7; }
                100% { transform: translate(calc(-50% + ${p.tx}px), calc(-50% + ${p.ty}px)) scale(0.2); opacity: 0; }
              }
            `}</style>
            <div
              style={{
                position: "absolute",
                left: `${p.x}%`,
                top: `${p.y}%`,
                width: p.size,
                height: p.size,
                borderRadius: "50%",
                background: p.color,
                pointerEvents: "none",
                zIndex: 21,
                animation: `${kf} ${PARTICLE_LIFETIME_MS}ms ease-out forwards`,
                boxShadow: `0 0 6px 1px ${p.color}`,
              }}
            />
          </div>
        );
      })}
    </>
  );
}
