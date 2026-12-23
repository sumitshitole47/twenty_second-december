"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { HelpCircle, RotateCcw, Undo2, X, Zap } from "lucide-react";
import type { ClashVerificationResult } from "@/lib/solver";
import type { ParserMode } from "@/lib/fallbackParser";
import { RUBRIC_ITEMS } from "./types";

interface HeaderBarProps {
  activeDisruptionCount: number;
  parserMode: ParserMode | null;
  fallbackReason?: string;
  verification: ClashVerificationResult;
  canUndo: boolean;
  onOpenStressTest: () => void;
  onUndo: () => void;
  onReset: () => void;
}

interface AuditPillProps {
  ok: boolean;
  okLabel: string;
  failLabel: string;
  pulseOnFail?: boolean;
}

const FRIENDLY_GUIDE_ITEMS: Record<
  string,
  { requirement: string; howToTest: string; expectedOutcome: string }
> = {
  "01": {
    requirement: "Automatic Teacher Substitute",
    howToTest: 'Click "Patil sir out after 11"',
    expectedOutcome:
      "SY-B DSA switches from Patil to Joshi at 11-12 automatically with no clashes.",
  },
  "02": {
    requirement: "Move Class When a Lab Fails",
    howToTest: 'Click "Lab 2 PCs down"',
    expectedOutcome:
      "SY-A DBMS Lab moves to a free later lab slot (12-1 / Lab 1), never to a regular classroom.",
  },
  "03": {
    requirement: "Update an Earlier Fix",
    howToTest: 'After the first example, click "Joshi sir also out"',
    expectedOutcome:
      "SY-B DSA updates again from Joshi to Deshmukh while respecting all earlier changes.",
  },
  "04": {
    requirement: "Flag Classes That Need Help",
    howToTest: 'Click "All labs down"',
    expectedOutcome:
      "DBMS Lab is clearly marked as needing help with the reason why, and the status bar turns red.",
  },
  "05": {
    requirement: "Ask Before Guessing",
    howToTest: 'Click "Unclear request", then reply "Patil sir after 11"',
    expectedOutcome:
      "The timetable stays unchanged until you share the missing detail, then updates cleanly.",
  },
  "06": {
    requirement: "Live Checks, Undo & Student Notice",
    howToTest: 'Check the 5 status badges at the top, click "Undo", or copy the student notice.',
    expectedOutcome:
      "Every badge updates live; Undo reverses the last change; the notice lists every updated class.",
  },
};

const SPLIT_FLAP_TITLE = ["CLASS", "RESCUE"] as const;

function AuditPill({ ok, okLabel, failLabel, pulseOnFail = false }: AuditPillProps) {
  if (!ok && pulseOnFail) {
    return (
      <motion.span
        animate={{ opacity: [1, 0.72, 1], scale: [1, 1.04, 1] }}
        transition={{ duration: 1.2, repeat: Infinity, ease: "easeInOut" }}
        className="inline-flex items-center border-2 border-[#111111] bg-[#E11D48] px-2 py-0.5 font-mono text-[10px] font-bold tracking-tight whitespace-nowrap text-[#FFFDF8] shadow-[2px_2px_0px_#111111] sm:px-2.5 sm:py-1 sm:text-[11px]"
      >
        {failLabel}
      </motion.span>
    );
  }

  return (
    <span
      className={[
        "inline-flex items-center border-2 border-[#111111] px-2 py-0.5 font-mono text-[10px] font-bold tracking-tight whitespace-nowrap shadow-[2px_2px_0px_#111111] sm:px-2.5 sm:py-1 sm:text-[11px]",
        ok
          ? "bg-[#B8F229] text-[#111111]"
          : "bg-[#E11D48] text-[#FFFDF8]",
      ].join(" ")}
    >
      {ok ? okLabel : failLabel}
    </span>
  );
}

export function HeaderBar({
  activeDisruptionCount,
  parserMode,
  fallbackReason,
  verification,
  canUndo,
  onOpenStressTest,
  onUndo,
  onReset,
}: HeaderBarProps) {
  const [rubricOpen, setRubricOpen] = useState(false);

  useEffect(() => {
    if (!rubricOpen) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setRubricOpen(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [rubricOpen]);

  const parserLabel =
    parserMode === "gemini"
      ? "Smart AI"
      : parserMode === "local-fallback"
        ? "Backup Rules"
        : "Ready";

  const parserBadgeClass =
    parserMode === "gemini"
      ? "bg-[#DBEAFE] text-[#1D4ED8]"
      : parserMode === "local-fallback"
        ? "bg-[#FEF3C7] text-[#92400E]"
        : "bg-[#FFFDF8] text-[#111111]";

  const unresolvedCount = verification.unresolvedSlotIds.length;
  const { checks } = verification;

  return (
    <>
      <header className="no-print w-full border-b-[3px] border-[#111111] bg-[#FFFDF8]">
        <div className="mx-auto max-w-7xl px-4 py-2.5 sm:px-6 sm:py-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
            {/* Left: Bold Swiss-Brutalist Display Wordmark + status badges */}
            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              <div className="flex items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className="inline-block h-3.5 w-3.5 shrink-0 border-2 border-[#111111] bg-[#FF4F00] shadow-[2px_2px_0px_#111111]"
                />
                <h1
                  className="flex flex-wrap items-baseline gap-x-1.5 font-sans text-xl font-bold uppercase leading-none tracking-[-0.03em] text-[#111111] sm:text-2xl"
                  style={{ perspective: 700 }}
                >
                  <span className="inline-flex items-center">
                    {SPLIT_FLAP_TITLE.map((segment, idx) => (
                      <motion.span
                        key={segment}
                        initial={{ rotateX: -85, opacity: 0 }}
                        animate={{ rotateX: 0, opacity: 1 }}
                        transition={{
                          duration: 0.42,
                          delay: idx * 0.12,
                          ease: [0.22, 1, 0.36, 1],
                        }}
                        style={{
                          transformOrigin: "center bottom",
                          backfaceVisibility: "hidden",
                        }}
                        className={[
                          "inline-block border-2 border-[#111111] px-1.5 py-0.5 leading-none",
                          idx === 0
                            ? "bg-[#111111] text-[#FFFDF8]"
                            : "-ml-[2px] bg-[#FF4F00] text-[#FFFDF8]",
                        ].join(" ")}
                      >
                        {segment}
                      </motion.span>
                    ))}
                  </span>
                  <motion.span
                    initial={{ opacity: 0, x: -6 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.32, delay: 0.24, ease: "easeOut" }}
                    className="font-mono text-xs font-bold normal-case tracking-wide text-[#111111]/80 sm:text-sm"
                  >
                    · Today&apos;s Schedule
                  </motion.span>
                </h1>
              </div>

              <span className="inline-flex items-center border-2 border-[#111111] bg-[#111111] px-2 py-0.5 font-mono text-[10px] font-bold text-[#B8F229] sm:text-[11px]">
                {activeDisruptionCount}{" "}
                {activeDisruptionCount === 1 ? "Change" : "Changes"}
              </span>

              <span
                title={
                  parserMode === "local-fallback" && fallbackReason
                    ? `Using backup rules: ${fallbackReason}`
                    : undefined
                }
                className={`inline-flex items-center border-2 border-[#111111] px-2 py-0.5 font-mono text-[10px] font-bold sm:text-[11px] ${parserBadgeClass}`}
              >
                {parserLabel}
              </span>
            </div>

            {/* Right: Backup Check, How to Use, Undo, Start Over */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onOpenStressTest}
                className="brutal-btn-sm inline-flex items-center gap-1.5 bg-[#B8F229] px-2.5 py-1.5 font-mono text-[11px] font-bold text-[#111111] hover:bg-[#FF4F00] hover:text-[#FFFDF8] sm:text-xs"
              >
                <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Backup Check</span>
              </button>

              <button
                type="button"
                onClick={() => setRubricOpen(true)}
                className="brutal-btn-sm inline-flex items-center gap-1.5 bg-[#FFFDF8] px-2.5 py-1.5 font-mono text-[11px] font-bold text-[#111111] hover:bg-[#DBEAFE] sm:text-xs"
              >
                <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                <span>How to Use</span>
              </button>

              <button
                type="button"
                onClick={onUndo}
                disabled={!canUndo}
                className="brutal-btn-sm inline-flex items-center gap-1.5 bg-[#FFFDF8] px-2.5 py-1.5 font-mono text-[11px] font-bold text-[#111111] hover:bg-[#FEF3C7] sm:text-xs"
              >
                <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Undo</span>
              </button>

              <button
                type="button"
                onClick={onReset}
                className="brutal-btn-sm inline-flex items-center gap-1.5 bg-[#111111] px-2.5 py-1.5 font-mono text-[11px] font-bold text-[#FFFDF8] hover:bg-[#E11D48] sm:text-xs"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Start Over</span>
              </button>
            </div>
          </div>
        </div>

        {/* Live Clash-Audit Strip */}
        <div className="border-t-2 border-[#111111] bg-[#F4F1EA]">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-1.5 px-4 py-1.5 sm:gap-2 sm:px-6 sm:py-2">
            <span className="mr-1 font-mono text-[10px] font-bold tracking-wider text-[#111111]/75">
              Status:
            </span>

            <AuditPill
              ok={checks.teacherClash}
              okLabel="Teachers OK"
              failLabel="Teacher Clash"
            />
            <AuditPill
              ok={checks.classClash}
              okLabel="Classes OK"
              failLabel="Class Clash"
            />
            <AuditPill
              ok={checks.roomClash}
              okLabel="Rooms OK"
              failLabel="Room Clash"
            />
            <AuditPill
              ok={checks.labConstraint}
              okLabel="Labs OK"
              failLabel="Lab Issue"
            />
            <AuditPill
              ok={unresolvedCount === 0}
              okLabel="All Fixed"
              failLabel={
                unresolvedCount === 1
                  ? "Needs Help (1)"
                  : `Needs Help (${unresolvedCount})`
              }
              pulseOnFail
            />

            {!checks.availabilityConstraint && (
              <span className="inline-flex items-center border-2 border-[#111111] bg-[#E11D48] px-2.5 py-1 font-mono text-[11px] font-bold tracking-tight text-[#FFFDF8] shadow-[2px_2px_0px_#111111] animate-pulse">
                Availability Issue
              </span>
            )}
          </div>
        </div>
      </header>

      {/* How To Test Modal */}
      <AnimatePresence>
        {rubricOpen && (
          <motion.div
            key="rubric-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            className="no-print fixed inset-0 z-50 flex items-center justify-center bg-[#111111]/65 p-4"
            onClick={() => setRubricOpen(false)}
            role="dialog"
            aria-modal="true"
            aria-labelledby="rubric-modal-title"
          >
            <motion.div
              key="rubric-dialog"
              initial={{ opacity: 0, scale: 0.94, y: 14 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              transition={{ type: "spring", stiffness: 360, damping: 28 }}
              className="brutal-card relative max-h-[88vh] w-full max-w-2xl overflow-y-auto p-5 sm:p-6"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="mb-4 flex items-start justify-between gap-4 border-b-2 border-[#111111] pb-3">
                <div>
                  <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#FF4F00]">
                    Quick Walkthrough
                  </p>
                  <h2
                    id="rubric-modal-title"
                    className="font-sans text-xl font-bold tracking-tight text-[#111111]"
                  >
                    How to Use ClassRescue
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setRubricOpen(false)}
                  aria-label="Close guide"
                  className="brutal-btn-sm inline-flex h-8 w-8 shrink-0 items-center justify-center bg-[#FFFDF8] text-[#111111] hover:bg-[#FF4F00] hover:text-[#FFFDF8]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <div className="space-y-3">
                {RUBRIC_ITEMS.map((item) => {
                  const friendly = FRIENDLY_GUIDE_ITEMS[item.number] ?? item;
                  return (
                    <div
                      key={item.number}
                      className="border-2 border-[#111111] bg-[#F4F1EA] p-3"
                    >
                      <div className="mb-1 flex items-center gap-2">
                        <span className="inline-flex items-center border border-[#111111] bg-[#111111] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#B8F229]">
                          STEP {item.number}
                        </span>
                        <h3 className="font-sans text-sm font-bold text-[#111111]">
                          {friendly.requirement}
                        </h3>
                      </div>
                      <p className="font-mono text-xs text-[#111111]">
                        <span className="font-bold">Try:</span> {friendly.howToTest}
                      </p>
                      <p className="mt-1 font-sans text-xs text-[#111111]/80">
                        <span className="font-bold text-[#111111]">Result:</span>{" "}
                        {friendly.expectedOutcome}
                      </p>
                    </div>
                  );
                })}
              </div>

              <div className="mt-5 flex justify-end border-t-2 border-[#111111] pt-3">
                <button
                  type="button"
                  onClick={() => setRubricOpen(false)}
                  className="brutal-btn-sm bg-[#FF4F00] px-4 py-1.5 font-mono text-xs font-bold uppercase text-[#FFFDF8]"
                >
                  Close Guide
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
