"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { HelpCircle, RotateCcw, Undo2, X } from "lucide-react";
import type { ClashVerificationResult } from "@/lib/solver";
import type { ParserMode } from "@/lib/fallbackParser";
import { RUBRIC_ITEMS } from "./types";

interface HeaderBarProps {
  activeDisruptionCount: number;
  parserMode: ParserMode | null;
  fallbackReason?: string;
  verification: ClashVerificationResult;
  canUndo: boolean;
  onUndo: () => void;
  onReset: () => void;
}

interface AuditPillProps {
  ok: boolean;
  okLabel: string;
  failLabel: string;
  pulseOnFail?: boolean;
}

function AuditPill({ ok, okLabel, failLabel, pulseOnFail = false }: AuditPillProps) {
  if (!ok && pulseOnFail) {
    return (
      <motion.span
        animate={{ opacity: [1, 0.72, 1], scale: [1, 1.04, 1] }}
        transition={{ duration: 1.2, repeat: Infinity, ease: "easeInOut" }}
        className="inline-flex items-center border-2 border-[#111111] bg-[#E11D48] px-2.5 py-1 font-mono text-[11px] font-bold tracking-tight whitespace-nowrap text-[#FFFDF8] shadow-[2px_2px_0px_#111111]"
      >
        {failLabel}
      </motion.span>
    );
  }

  return (
    <span
      className={[
        "inline-flex items-center px-2.5 py-1 border-2 border-[#111111] font-mono text-[11px] font-bold tracking-tight whitespace-nowrap shadow-[2px_2px_0px_#111111]",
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
      ? "PARSER: GEMINI AI"
      : parserMode === "local-fallback"
        ? "PARSER: LOCAL ENGINE"
        : "PARSER: READY";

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
      <header className="w-full border-b-2 border-[#111111] bg-[#FFFDF8]">
        <div className="mx-auto max-w-7xl px-4 py-3 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Left: Wordmark, status dot, disruption counter, parser pill */}
            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
              <div className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="inline-block h-3 w-3 shrink-0 rounded-full border-2 border-[#111111] bg-[#FF4F00] animate-pulse"
                />
                <h1 className="font-sans text-lg font-bold tracking-tight uppercase text-[#111111] sm:text-xl">
                  CLASSRESCUE <span className="text-[#FF4F00]">{"//"}</span> LIVE DISPATCH
                </h1>
              </div>

              <span className="inline-flex items-center border-2 border-[#111111] bg-[#111111] px-2 py-0.5 font-mono text-[11px] font-bold uppercase text-[#FFFDF8]">
                {activeDisruptionCount}{" "}
                {activeDisruptionCount === 1 ? "DISRUPTION" : "DISRUPTIONS"}
              </span>

              <span
                title={
                  parserMode === "local-fallback" && fallbackReason
                    ? `Fallback reason: ${fallbackReason}`
                    : undefined
                }
                className={`inline-flex items-center border-2 border-[#111111] px-2 py-0.5 font-mono text-[11px] font-bold uppercase ${parserBadgeClass}`}
              >
                {parserLabel}
              </span>
            </div>

            {/* Right: Rubric guide, Undo Last, Reset Board */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setRubricOpen(true)}
                className="brutal-btn-sm inline-flex items-center gap-1.5 bg-[#FFFDF8] px-2.5 py-1.5 font-mono text-xs font-bold uppercase text-[#111111] hover:bg-[#DBEAFE]"
              >
                <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                <span>[? RUBRIC GUIDE]</span>
              </button>

              <button
                type="button"
                onClick={onUndo}
                disabled={!canUndo}
                className="brutal-btn-sm inline-flex items-center gap-1.5 bg-[#FFFDF8] px-2.5 py-1.5 font-mono text-xs font-bold uppercase text-[#111111] hover:bg-[#FEF3C7]"
              >
                <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Undo Last</span>
              </button>

              <button
                type="button"
                onClick={onReset}
                className="brutal-btn-sm inline-flex items-center gap-1.5 bg-[#111111] px-2.5 py-1.5 font-mono text-xs font-bold uppercase text-[#FFFDF8] hover:bg-[#E11D48]"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Reset Board</span>
              </button>
            </div>
          </div>
        </div>

        {/* Live Clash-Audit Strip */}
        <div className="border-t-2 border-[#111111] bg-[#F4F1EA]">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-2 px-4 py-2 sm:px-6">
            <span className="mr-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#111111]/70">
              LIVE AUDIT:
            </span>

            <AuditPill
              ok={checks.teacherClash}
              okLabel="[✓ 0 TEACHER CLASHES]"
              failLabel="[✕ TEACHER CLASH]"
            />
            <AuditPill
              ok={checks.classClash}
              okLabel="[✓ 0 CLASS CLASHES]"
              failLabel="[✕ CLASS CLASH]"
            />
            <AuditPill
              ok={checks.roomClash}
              okLabel="[✓ 0 ROOM CLASHES]"
              failLabel="[✕ ROOM CLASH]"
            />
            <AuditPill
              ok={checks.labConstraint}
              okLabel="[✓ LAB RULES OK]"
              failLabel="[✕ LAB RULE FAIL]"
            />
            <AuditPill
              ok={unresolvedCount === 0}
              okLabel="[✓ ALL RESOLVED]"
              failLabel={`[✕ ${unresolvedCount} UNRESOLVED]`}
              pulseOnFail
            />

            {!checks.availabilityConstraint && (
              <span className="inline-flex items-center border-2 border-[#111111] bg-[#E11D48] px-2.5 py-1 font-mono text-[11px] font-bold tracking-tight text-[#FFFDF8] shadow-[2px_2px_0px_#111111] animate-pulse">
                [⚠ AVAILABILITY VIOLATED]
              </span>
            )}
          </div>
        </div>
      </header>

      {/* Rubric Guide Modal */}
      <AnimatePresence>
        {rubricOpen && (
          <motion.div
            key="rubric-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#111111]/60 p-4"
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
                    20-SECOND JUDGE AUDIT
                  </p>
                  <h2
                    id="rubric-modal-title"
                    className="font-sans text-xl font-bold uppercase tracking-tight text-[#111111]"
                  >
                    Competition Rubric Guide
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setRubricOpen(false)}
                  aria-label="Close rubric guide"
                  className="brutal-btn-sm inline-flex h-8 w-8 shrink-0 items-center justify-center bg-[#FFFDF8] text-[#111111] hover:bg-[#FF4F00] hover:text-[#FFFDF8]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <div className="space-y-3">
                {RUBRIC_ITEMS.map((item) => (
                  <div
                    key={item.number}
                    className="border-2 border-[#111111] bg-[#F4F1EA] p-3"
                  >
                    <div className="mb-1 flex items-center gap-2">
                      <span className="inline-flex items-center border border-[#111111] bg-[#111111] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#B8F229]">
                        REQ {item.number}
                      </span>
                      <h3 className="font-sans text-sm font-bold text-[#111111]">
                        {item.requirement}
                      </h3>
                    </div>
                    <p className="font-mono text-xs text-[#111111]">
                      <span className="font-bold">Test:</span> {item.howToTest}
                    </p>
                    <p className="mt-1 font-sans text-xs text-[#111111]/80">
                      <span className="font-bold text-[#111111]">Verify:</span>{" "}
                      {item.expectedOutcome}
                    </p>
                  </div>
                ))}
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
