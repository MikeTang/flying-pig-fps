"use client";
/**
 * HUD — kill counter (top-left), survival timer (top-right),
 * health hearts (bottom-center), and crosshair (center).
 * Matches the design mockup exactly.
 */

import { GameState } from "@/lib/gameState";

interface HUDProps {
  gameState: GameState;
}

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export default function HUD({ gameState }: HUDProps) {
  const { kills, survivalTime, health, maxHealth } = gameState;

  return (
    <>
      {/* ── Top-left: Kill Counter ────────────────────────────── */}
      <div
        className="absolute top-4 left-4 flex items-center gap-2 px-4 py-2"
        style={{
          background: "rgba(255,255,255,0.55)",
          backdropFilter: "blur(8px)",
          WebkitBackdropFilter: "blur(8px)",
          border: "1.5px solid rgba(255,255,255,0.8)",
          borderRadius: "999px",
          boxShadow: "0 4px 16px rgba(100,200,220,0.18)",
          fontFamily: "'Nunito', sans-serif",
        }}
      >
        <span style={{ fontSize: "1.5rem" }}>🐷</span>
        <div className="flex flex-col leading-tight">
          <span
            style={{
              fontSize: "0.625rem",
              color: "#0d9488",
              fontWeight: 800,
              letterSpacing: "0.1em",
              textTransform: "uppercase",
            }}
          >
            Kills
          </span>
          <span
            style={{
              fontSize: "1.5rem",
              fontWeight: 900,
              color: "#134e4a",
              lineHeight: 1,
            }}
          >
            {kills}
          </span>
        </div>
      </div>

      {/* ── Top-right: Survival Timer ─────────────────────────── */}
      <div
        className="absolute top-4 right-4 flex items-center gap-2 px-4 py-2"
        style={{
          background: "rgba(255,255,255,0.55)",
          backdropFilter: "blur(8px)",
          WebkitBackdropFilter: "blur(8px)",
          border: "1.5px solid rgba(255,255,255,0.8)",
          borderRadius: "999px",
          boxShadow: "0 4px 16px rgba(100,200,220,0.18)",
          fontFamily: "'Nunito', sans-serif",
        }}
      >
        <div className="flex flex-col items-end leading-tight">
          <span
            style={{
              fontSize: "0.625rem",
              color: "#0284c7",
              fontWeight: 800,
              letterSpacing: "0.1em",
              textTransform: "uppercase",
            }}
          >
            Time
          </span>
          <span
            style={{
              fontSize: "1.5rem",
              fontWeight: 900,
              color: "#0c4a6e",
              lineHeight: 1,
            }}
          >
            {formatTime(survivalTime)}
          </span>
        </div>
        <span style={{ fontSize: "1.5rem" }}>⏱️</span>
      </div>

      {/* ── Bottom-center: Health Hearts ──────────────────────── */}
      <div
        className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-1 px-5 py-2"
        style={{
          background: "rgba(255,255,255,0.55)",
          backdropFilter: "blur(8px)",
          WebkitBackdropFilter: "blur(8px)",
          border: "1.5px solid rgba(255,255,255,0.8)",
          borderRadius: "999px",
          boxShadow: "0 4px 16px rgba(100,200,220,0.18)",
        }}
      >
        {Array.from({ length: maxHealth }).map((_, i) => (
          <span
            key={i}
            style={{
              fontSize: "1.6rem",
              filter:
                i < health
                  ? "drop-shadow(0 2px 4px rgba(255,120,150,0.3))"
                  : "none",
              opacity: i < health ? 1 : 0.25,
              ...(i >= health ? { filter: "grayscale(1)" } : {}),
              transition: "opacity 0.3s, filter 0.3s",
            }}
          >
            ❤️
          </span>
        ))}
      </div>

      {/* ── Center: Crosshair ─────────────────────────────────── */}
      <div
        className="absolute inset-0 flex items-center justify-center pointer-events-none"
      >
        <div style={{ position: "relative", width: 28, height: 28 }}>
          {/* ring */}
          <div
            style={{
              position: "absolute",
              inset: 0,
              border: "2px solid rgba(255,255,255,0.6)",
              borderRadius: "50%",
            }}
          />
          {/* vertical bar */}
          <div
            style={{
              position: "absolute",
              left: "50%",
              top: "50%",
              transform: "translate(-50%, -50%)",
              width: 2,
              height: 18,
              background: "rgba(255,255,255,0.85)",
              borderRadius: 2,
            }}
          />
          {/* horizontal bar */}
          <div
            style={{
              position: "absolute",
              left: "50%",
              top: "50%",
              transform: "translate(-50%, -50%)",
              width: 18,
              height: 2,
              background: "rgba(255,255,255,0.85)",
              borderRadius: 2,
            }}
          />
        </div>
      </div>

      {/* ── Click-to-start / controls hint ───────────────────── */}
      <div
        className="absolute bottom-16 left-1/2 -translate-x-1/2 pointer-events-none"
        style={{
          background: "rgba(0,0,0,0.3)",
          color: "rgba(255,255,255,0.9)",
          borderRadius: "999px",
          padding: "6px 18px",
          fontSize: "0.75rem",
          fontFamily: "'Nunito', sans-serif",
          fontWeight: 700,
          letterSpacing: "0.06em",
          whiteSpace: "nowrap",
        }}
      >
        Click to capture mouse · WASD fly · Space↑ Shift↓ · Left-click to shoot · H = take hit
      </div>
    </>
  );
}
