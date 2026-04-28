"use client";
/**
 * GameOverScreen — frosted-glass overlay with final stats, personal best,
 * and restart button. Matches the design mockup's Screen 2.
 *
 * Personal best is loaded on mount via lib/personalBest.ts (Vercel Blob
 * storage, per-browser cookie identity). The new best is saved here as
 * soon as the component mounts with the final game state.
 */

import { useEffect, useState } from "react";
import { GameState } from "@/lib/gameState";
import {
  PersonalBest,
  loadPersonalBest,
  updatePersonalBest,
} from "@/lib/personalBest";

interface GameOverScreenProps {
  gameState: GameState;
  onRestart: () => void;
}

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export default function GameOverScreen({
  gameState,
  onRestart,
}: GameOverScreenProps) {
  const { kills, survivalTime } = gameState;

  // null = still loading; PersonalBest once resolved
  const [best, setBest] = useState<PersonalBest | null>(null);
  const [isNewBest, setIsNewBest] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function syncBest() {
      try {
        const stored = await loadPersonalBest();
        const updated = await updatePersonalBest(
          { kills, survivalTime },
          stored
        );
        if (cancelled) return;
        setBest(updated);
        // A new best = stored was null (first run) OR the run improved it
        const improved =
          stored === null ||
          kills > stored.kills ||
          (kills === stored.kills && survivalTime > stored.survivalTime);
        setIsNewBest(improved);
      } catch (err) {
        // Non-fatal — best-effort persistence; don't crash the screen
        console.error("Failed to sync personal best:", err);
      }
    }

    syncBest();
    return () => {
      cancelled = true;
    };
  // We intentionally capture the snapshot at mount; kills/survivalTime won't
  // change while dead, so the empty-array dep is correct.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const statCardStyle: React.CSSProperties = {
    background: "rgba(255,255,255,0.55)",
    border: "1.5px solid rgba(255,255,255,0.8)",
    borderRadius: "1rem",
    padding: "0.75rem 1.25rem",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "0.2rem",
    minWidth: 90,
  };

  return (
    <div
      className="absolute inset-0 flex items-center justify-center"
      style={{
        background: "rgba(100,180,220,0.35)",
        backdropFilter: "blur(12px)",
        WebkitBackdropFilter: "blur(12px)",
        fontFamily: "'Nunito', sans-serif",
      }}
    >
      <div
        style={{
          background: "rgba(180,230,245,0.45)",
          backdropFilter: "blur(12px)",
          WebkitBackdropFilter: "blur(12px)",
          border: "1.5px solid rgba(255,255,255,0.6)",
          borderRadius: "1.5rem",
          padding: "2.5rem 3rem",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: "1.25rem",
          boxShadow: "0 8px 40px rgba(80,160,200,0.25)",
          minWidth: 320,
        }}
      >
        {/* Title */}
        <h1
          style={{
            fontSize: "3rem",
            fontWeight: 900,
            color: "#0c4a6e",
            textShadow: "0 2px 12px rgba(80,160,200,0.3)",
            letterSpacing: "-0.01em",
            lineHeight: 1,
            margin: 0,
          }}
        >
          GAME OVER
        </h1>

        {/* ── This-run stats ──────────────────────────────────── */}
        <div style={{ display: "flex", gap: "1.5rem", marginTop: "0.5rem" }}>
          {/* Kills */}
          <div style={statCardStyle}>
            <span style={{ fontSize: "2rem" }}>🐷</span>
            <span
              style={{
                fontSize: "0.6rem",
                fontWeight: 800,
                color: "#0d9488",
                letterSpacing: "0.1em",
                textTransform: "uppercase",
              }}
            >
              Kills
            </span>
            <span
              style={{
                fontSize: "2rem",
                fontWeight: 900,
                color: "#134e4a",
                lineHeight: 1,
              }}
            >
              {kills}
            </span>
          </div>

          {/* Time survived */}
          <div style={statCardStyle}>
            <span style={{ fontSize: "2rem" }}>⏱️</span>
            <span
              style={{
                fontSize: "0.6rem",
                fontWeight: 800,
                color: "#0284c7",
                letterSpacing: "0.1em",
                textTransform: "uppercase",
              }}
            >
              Time
            </span>
            <span
              style={{
                fontSize: "2rem",
                fontWeight: 900,
                color: "#0c4a6e",
                lineHeight: 1,
              }}
            >
              {formatTime(survivalTime)}
            </span>
          </div>
        </div>

        {/* ── Personal Best ───────────────────────────────────── */}
        {best !== null && (
          <div
            style={{
              width: "100%",
              borderTop: "1px solid rgba(255,255,255,0.5)",
              paddingTop: "1rem",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: "0.5rem",
            }}
          >
            <span
              style={{
                fontSize: "0.65rem",
                fontWeight: 800,
                color: "#0369a1",
                letterSpacing: "0.12em",
                textTransform: "uppercase",
              }}
            >
              {isNewBest ? "🏆 New Personal Best!" : "Personal Best"}
            </span>
            <div style={{ display: "flex", gap: "0.75rem" }}>
              {/* Best kills */}
              <div
                style={{
                  ...statCardStyle,
                  padding: "0.5rem 1rem",
                  background: isNewBest
                    ? "rgba(125,232,200,0.35)"
                    : "rgba(255,255,255,0.45)",
                  border: isNewBest
                    ? "1.5px solid rgba(125,232,200,0.7)"
                    : "1.5px solid rgba(255,255,255,0.8)",
                }}
              >
                <span style={{ fontSize: "1.25rem" }}>🐷</span>
                <span
                  style={{
                    fontSize: "0.55rem",
                    fontWeight: 800,
                    color: "#0d9488",
                    letterSpacing: "0.1em",
                    textTransform: "uppercase",
                  }}
                >
                  Best Kills
                </span>
                <span
                  style={{
                    fontSize: "1.4rem",
                    fontWeight: 900,
                    color: "#134e4a",
                    lineHeight: 1,
                  }}
                >
                  {best.kills}
                </span>
              </div>

              {/* Best time */}
              <div
                style={{
                  ...statCardStyle,
                  padding: "0.5rem 1rem",
                  background: isNewBest
                    ? "rgba(125,232,200,0.35)"
                    : "rgba(255,255,255,0.45)",
                  border: isNewBest
                    ? "1.5px solid rgba(125,232,200,0.7)"
                    : "1.5px solid rgba(255,255,255,0.8)",
                }}
              >
                <span style={{ fontSize: "1.25rem" }}>⏱️</span>
                <span
                  style={{
                    fontSize: "0.55rem",
                    fontWeight: 800,
                    color: "#0284c7",
                    letterSpacing: "0.1em",
                    textTransform: "uppercase",
                  }}
                >
                  Best Time
                </span>
                <span
                  style={{
                    fontSize: "1.4rem",
                    fontWeight: 900,
                    color: "#0c4a6e",
                    lineHeight: 1,
                  }}
                >
                  {formatTime(best.survivalTime)}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Restart button */}
        <button
          onClick={onRestart}
          style={{
            marginTop: "0.5rem",
            background: "linear-gradient(135deg, #7de8c8 0%, #5bc8e8 100%)",
            boxShadow: "0 6px 24px rgba(91,200,232,0.35)",
            borderRadius: "999px",
            border: "none",
            padding: "0.85rem 2.5rem",
            fontSize: "1.1rem",
            fontWeight: 900,
            color: "#0c4a6e",
            cursor: "pointer",
            letterSpacing: "0.02em",
            transition: "transform 0.15s",
            fontFamily: "'Nunito', sans-serif",
          }}
          onMouseEnter={(e) =>
            ((e.currentTarget as HTMLButtonElement).style.transform =
              "scale(1.05)")
          }
          onMouseLeave={(e) =>
            ((e.currentTarget as HTMLButtonElement).style.transform = "scale(1)")
          }
        >
          🔄 Play Again
        </button>
      </div>
    </div>
  );
}
