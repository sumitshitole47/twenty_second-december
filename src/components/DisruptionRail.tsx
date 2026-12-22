"use client";

import { AnimatePresence, motion } from "framer-motion";
import type { DisruptionEntityType, DisruptionHistoryEntry } from "@/lib/data";

export interface DisruptionRailProps {
  history: DisruptionHistoryEntry[];
}

const ENTITY_TYPE_STYLES: Record<
  DisruptionEntityType,
  { label: string; className: string }
> = {
  teacher: {
    label: "TEACHER",
    className: "bg-[#DBEAFE] text-[#1D4ED8]",
  },
  room: {
    label: "ROOM",
    className: "bg-[#FEF3C7] text-[#92400E]",
  },
  lab: {
    label: "LAB",
    className: "bg-[#FF4F00] text-[#FFFDF8]",
  },
};

export function DisruptionRail({ history }: DisruptionRailProps) {
  if (history.length === 0) {
    return (
      <section
        aria-label="Active disruption stack"
        className="no-print flex flex-wrap items-center justify-between gap-2 border-2 border-dashed border-[#111111]/45 bg-[#FFFDF8]/85 px-3.5 py-2 font-mono text-[11px] font-bold uppercase tracking-wider text-[#111111]/75"
      >
        <div className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="inline-block h-2.5 w-2.5 shrink-0 border-2 border-[#111111] bg-[#B8F229]"
          />
          <span>ACTIVE STACK: 0 DISRUPTIONS — BASELINE NOMINAL</span>
        </div>
        <span className="border border-[#111111]/35 bg-[#F4F1EA] px-1.5 py-0.5 text-[9px] font-bold tracking-widest text-[#111111]/65">
          STANDBY
        </span>
      </section>
    );
  }

  return (
    <section
      aria-label="Active disruption stack"
      className="no-print brutal-card-sm bg-[#FFFDF8] px-3 py-2 sm:px-4"
    >
      <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
        <span className="inline-flex shrink-0 items-center gap-1.5 border-2 border-[#111111] bg-[#111111] px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#FFFDF8]">
          <span
            aria-hidden="true"
            className="inline-block h-2 w-2 bg-[#FF4F00]"
          />
          <span>ACTIVE STACK ({history.length})</span>
        </span>

        <AnimatePresence mode="popLayout">
          {history.map((entry, index) => {
            const entityMeta = ENTITY_TYPE_STYLES[entry.disruption.entityType];
            const changedCount = entry.changedSlotIds.length;
            const periodsText =
              entry.disruption.affectedPeriods.length > 0
                ? entry.disruption.affectedPeriods.join(", ")
                : "unspecified";
            const chipKey = `${entry.step}-${entry.disruption.entityType}-${entry.disruption.entityName}-${periodsText}`;

            return (
              <motion.div
                key={chipKey}
                layout
                initial={{ opacity: 0, scale: 0.9, y: 6 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.9, x: -8 }}
                transition={{ type: "spring", stiffness: 380, damping: 28 }}
                className="inline-flex shrink-0 items-center gap-2"
              >
                {index > 0 && (
                  <span
                    aria-hidden="true"
                    className="select-none font-mono text-sm font-bold text-[#FF4F00]"
                  >
                    →
                  </span>
                )}

                <div
                  title={entry.disruption.rawMessage}
                  className={`inline-flex items-center gap-2 border-2 border-[#111111] px-2.5 py-1 font-mono text-[11px] font-bold text-[#111111] shadow-[2px_2px_0px_#111111] ${
                    entry.valid ? "bg-[#F4F1EA]" : "bg-[#FFE4E6]"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`inline-block h-2.5 w-2.5 shrink-0 border border-[#111111] ${
                      entry.valid ? "bg-[#B8F229]" : "bg-[#E11D48]"
                    }`}
                  />

                  <span
                    className={`border border-[#111111] px-1.5 py-0.5 text-[9px] font-bold uppercase leading-none tracking-wider ${entityMeta.className}`}
                  >
                    {entityMeta.label}
                  </span>

                  <span className="whitespace-nowrap">
                    #{entry.step} {entry.disruption.entityName} unavailable (
                    {periodsText})
                  </span>

                  <span
                    className={`border border-[#111111] px-1.5 py-0.5 text-[9px] font-bold uppercase leading-none tracking-wider ${
                      entry.valid
                        ? "bg-[#B8F229] text-[#111111]"
                        : "bg-[#E11D48] text-[#FFFDF8]"
                    }`}
                  >
                    {entry.valid ? "VALID" : "FLAGGED"}
                    {changedCount > 0 ? ` · ${changedCount}` : ""}
                  </span>
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </section>
  );
}
