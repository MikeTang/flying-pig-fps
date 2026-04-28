"use client";
/**
 * Root page — full-screen Flying Pig FPS.
 * Hosts the Three.js scene, HUD, and Game-Over overlay.
 */

import dynamic from "next/dynamic";
import { useCallback, useEffect, useState } from "react";
import { GameState, resetGame, state, subscribe } from "@/lib/gameState";
import HUD from "@/components/HUD";
import GameOverScreen from "@/components/GameOverScreen";
import MuzzleFlash, { useMuzzleFlash } from "@/components/MuzzleFlash";
import HitParticles, { useHitParticles } from "@/components/HitParticles";

// Lazy-load the heavy Three.js scene; SSR must be off.
const ForestScene = dynamic(() => import("@/components/ForestScene"), {
  ssr: false,
  loading: () => (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "linear-gradient(160deg, #b8e8f5 0%, #d4f5e2 40%, #e8f7c8 100%)",
        fontFamily: "'Nunito', sans-serif",
        fontSize: "1.5rem",
        fontWeight: 700,
        color: "#0c4a6e",
      }}
    >
      Loading forest… 🐷
    </div>
  ),
});

export default function Home() {
  const [gs, setGs] = useState<GameState>({ ...state });
  // sceneKey forces a full unmount/remount of ForestScene on restart
  const [sceneKey, setSceneKey] = useState(0);

  const { flash, triggerFlash } = useMuzzleFlash();
  const { particles, spawnParticles } = useHitParticles();

  // subscribe to gameState changes (from Three.js loop or HUD interactions)
  useEffect(() => {
    const unsub = subscribe((s) => setGs({ ...s }));
    return unsub;
  }, []);

  const handleRestart = useCallback(() => {
    resetGame();
    setSceneKey((k) => k + 1);
  }, []);

  // callback from the scene whenever it dispatches (timer ticks)
  const handleStateChange = useCallback(() => {
    setGs({ ...state });
  }, []);

  // Called by ForestScene on each shot fired
  const handleFire = useCallback(() => {
    triggerFlash();
  }, [triggerFlash]);

  // Called by ForestScene on each confirmed hit
  const handleHit = useCallback(() => {
    // Spawn hit particles at screen centre (crosshair position)
    spawnParticles(50, 50);
  }, [spawnParticles]);

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        overflow: "hidden",
        background: "#000",
      }}
    >
      {/* Three.js canvas fills the viewport */}
      <div style={{ position: "absolute", inset: 0 }}>
        <ForestScene
          key={sceneKey}
          onStateChange={handleStateChange}
          onFire={handleFire}
          onHit={handleHit}
        />
      </div>

      {/* HUD overlay — only while playing */}
      {gs.phase === "playing" && <HUD gameState={gs} />}

      {/* Muzzle flash overlay */}
      {gs.phase === "playing" && <MuzzleFlash flash={flash} />}

      {/* Hit particle bursts */}
      {gs.phase === "playing" && <HitParticles particles={particles} />}

      {/* Game Over screen */}
      {gs.phase === "dead" && (
        <GameOverScreen gameState={gs} onRestart={handleRestart} />
      )}
    </div>
  );
}
