"use client";
/**
 * MuzzleFlash — a brief full-screen white burst that fades out on each shot.
 * Rendered as an absolutely-positioned overlay so it sits on top of the
 * Three.js canvas without touching the WebGL context.
 *
 * Usage:
 *   const { flash, triggerFlash } = useMuzzleFlash();
 *   <MuzzleFlash flash={flash} />
 *   // call triggerFlash() whenever the player fires
 */

import { useCallback, useRef, useState } from "react";

export interface FlashState {
  /** 0 = invisible, 1 = fully visible */
  opacity: number;
  active: boolean;
}

const FLASH_DURATION_MS = 80;

export function useMuzzleFlash() {
  const [flash, setFlash] = useState<FlashState>({ opacity: 0, active: false });
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const triggerFlash = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setFlash({ opacity: 1, active: true });
    timerRef.current = setTimeout(() => {
      setFlash({ opacity: 0, active: false });
    }, FLASH_DURATION_MS);
  }, []);

  return { flash, triggerFlash };
}

interface MuzzleFlashProps {
  flash: FlashState;
}

export default function MuzzleFlash({ flash }: MuzzleFlashProps) {
  if (!flash.active && flash.opacity === 0) return null;

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        zIndex: 20,
        // Radial burst from screen center — brighter in the middle
        background:
          "radial-gradient(ellipse 40% 30% at 50% 52%, rgba(255,248,180,0.65) 0%, rgba(255,220,80,0.18) 55%, transparent 100%)",
        opacity: flash.opacity,
        transition: flash.active
          ? "opacity 0ms"
          : `opacity ${120}ms ease-out`,
      }}
    />
  );
}
