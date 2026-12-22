"use client";

import { Fragment } from "react";
import { AnimatePresence, LayoutGroup, motion } from "framer-motion";
import { AlertOctagon, ArrowRight, Eye, FlaskConical, MapPin, User } from "lucide-react";
import { PERIODS, type TimetableSlot } from "@/lib/data";
import {
  DISPLAY_CLASSES,
  type BaselineDiffEntry,
  computeBaselineDiffMap,
  getBaselineTimetableSlots,
} from "./types";

interface TimetableGridProps {
  timetable: TimetableSlot[];
  viewBaseline: boolean;
  onToggleBaseline: () => void;
}

interface SlotCardProps {
  slot: TimetableSlot;
  isBaselineView: boolean;
  baselineDiff?: BaselineDiffEntry;
}

const CARD_SPRING = {
  type: "spring" as const,
  stiffness: 320,
  damping: 28,
};

const FLAP_SPRING = {
  type: "spring" as const,
  stiffness: 280,
  damping: 26,
  mass: 0.75,
};

function SlotCard({ slot, isBaselineView, baselineDiff }: SlotCardProps) {
  const status = isBaselineView ? "scheduled" : slot.status;
  const flapKey = `${slot.id}-${slot.period}-${slot.faculty}-${slot.room}-${slot.status}-${isBaselineView ? "base" : "live"}`;

  if (status === "unsolvable") {
    return (
      <motion.article
        layout
        layoutId={slot.id}
        transition={CARD_SPRING}
        style={{ transformPerspective: 800 }}
        className="hazard-stripe border-2 border-[#111111] p-[6px] shadow-[4px_4px_0px_#111111]"
      >
        <motion.div
          key={flapKey}
          initial={{ rotateX: -85, opacity: 0 }}
          animate={{ rotateX: 0, opacity: 1 }}
          transition={FLAP_SPRING}
          style={{
            transformOrigin: "top center",
            backfaceVisibility: "hidden",
          }}
          className="border-2 border-[#111111] bg-[#FFFDF8] p-3"
        >
          <div className="mb-2 flex flex-wrap items-center justify-between gap-1.5">
            <span className="inline-flex items-center gap-1 border-2 border-[#111111] bg-[#E11D48] px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-[#FFFDF8]">
              <AlertOctagon className="h-3 w-3" aria-hidden="true" />
              UNSOLVABLE — NO FREE RESOURCE
            </span>
            {slot.isLab && (
              <span className="inline-flex items-center gap-1 border border-[#111111] bg-[#111111] px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-[#FFFDF8]">
                <FlaskConical className="h-2.5 w-2.5" aria-hidden="true" />
                LAB
              </span>
            )}
          </div>

          <h3 className="font-sans text-base font-bold text-[#111111]">
            {slot.subject}
          </h3>

          <div className="mt-2 space-y-1 font-mono text-xs text-[#111111]">
            <p className="flex items-center gap-1.5">
              <User className="h-3.5 w-3.5 shrink-0 text-[#E11D48]" aria-hidden="true" />
              <span>{slot.faculty}</span>
            </p>
            <p className="flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-[#E11D48]" aria-hidden="true" />
              <span>{slot.room}</span>
            </p>
          </div>

          {slot.changeReason && (
            <div className="mt-2.5 border-t-2 border-[#111111] bg-[#FFE4E6] px-2 py-1.5 font-mono text-[11px] leading-snug text-[#111111]">
              <span className="font-bold uppercase text-[#E11D48]">REASON: </span>
              {slot.changeReason}
            </div>
          )}
        </motion.div>
      </motion.article>
    );
  }

  const isSwapped = status === "swapped";
  const isRescheduled = status === "rescheduled";

  const facultyChanged =
    Boolean(slot.previousFaculty) && slot.previousFaculty !== slot.faculty;
  const roomChanged =
    Boolean(slot.previousRoom) && slot.previousRoom !== slot.room;
  const periodChanged =
    Boolean(slot.previousPeriod) && slot.previousPeriod !== slot.period;

  const baseFacultyDiff =
    Boolean(baselineDiff?.facultyChanged) &&
    baselineDiff?.previousFaculty !== slot.faculty;
  const baseRoomDiff =
    Boolean(baselineDiff?.roomChanged) &&
    baselineDiff?.previousRoom !== slot.room;
  const basePeriodDiff =
    Boolean(baselineDiff?.periodChanged) &&
    baselineDiff?.previousPeriod !== slot.period;

  const showFacultyDiff = !isBaselineView && (facultyChanged || baseFacultyDiff);
  const showRoomDiff = !isBaselineView && (roomChanged || baseRoomDiff);
  const showPeriodDiff = !isBaselineView && (periodChanged || basePeriodDiff);

  const prevFaculty = facultyChanged
    ? slot.previousFaculty
    : baselineDiff?.previousFaculty;
  const prevRoom = roomChanged ? slot.previousRoom : baselineDiff?.previousRoom;
  const prevPeriod = periodChanged
    ? slot.previousPeriod
    : baselineDiff?.previousPeriod;

  return (
    <motion.article
      layout
      layoutId={slot.id}
      transition={CARD_SPRING}
      style={{ transformPerspective: 800 }}
      className={[
        "brutal-card overflow-hidden",
        isRescheduled ? "bg-[#F8FBFF]" : "bg-[#FFFDF8]",
      ].join(" ")}
    >
      <motion.div
        key={flapKey}
        initial={{ rotateX: -85, opacity: 0 }}
        animate={{ rotateX: 0, opacity: 1 }}
        transition={FLAP_SPRING}
        style={{
          transformOrigin: "top center",
          backfaceVisibility: "hidden",
        }}
      >
        {/* Top Status Bar */}
        {isSwapped && (
          <div className="flex items-center justify-between gap-2 border-b-2 border-[#111111] bg-[#B8F229] px-3 py-1">
            <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#111111]">
              SWAPPED
            </span>
            <span className="font-mono text-[10px] font-bold uppercase text-[#111111]/80">
              IN-PLACE PATCH
            </span>
          </div>
        )}

        {isRescheduled && (
          <div className="flex items-center justify-between gap-2 border-b-2 border-[#111111] bg-[#1D4ED8] px-3 py-1 text-[#FFFDF8]">
            <span className="font-mono text-[10px] font-bold uppercase tracking-wider">
              RESCHEDULED
            </span>
            <span className="font-mono text-[10px] font-bold uppercase text-[#DBEAFE]">
              LATER SLOT
            </span>
          </div>
        )}

        <div className="p-3">
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-sans text-base font-bold leading-tight text-[#111111]">
              {slot.subject}
            </h3>
            {slot.isLab && (
              <span className="inline-flex shrink-0 items-center gap-1 border border-[#111111] bg-[#111111] px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-[#FFFDF8]">
                <FlaskConical className="h-2.5 w-2.5" aria-hidden="true" />
                LAB
              </span>
            )}
          </div>

          {/* Period diff badge for rescheduled slots */}
          {showPeriodDiff && prevPeriod && (
            <div className="mt-2 inline-flex flex-wrap items-center gap-1 border border-[#111111] bg-[#DBEAFE] px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#1D4ED8]">
              <span className="line-through opacity-75">{prevPeriod}</span>
              <ArrowRight className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>{slot.period}</span>
            </div>
          )}

          <div className="mt-2.5 space-y-1.5 font-mono text-xs text-[#111111]">
            <div className="flex flex-wrap items-center gap-1.5">
              <User
                className="h-3.5 w-3.5 shrink-0 text-[#111111]/65"
                aria-hidden="true"
              />
              {showFacultyDiff && prevFaculty ? (
                <span className="inline-flex flex-wrap items-center gap-1">
                  <span className="text-[#111111]/55 line-through">
                    {prevFaculty}
                  </span>
                  <ArrowRight className="h-3 w-3 shrink-0 text-[#111111]" aria-hidden="true" />
                  <span className="font-bold">{slot.faculty}</span>
                </span>
              ) : (
                <span className="font-semibold">{slot.faculty}</span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <MapPin
                className="h-3.5 w-3.5 shrink-0 text-[#111111]/65"
                aria-hidden="true"
              />
              {showRoomDiff && prevRoom ? (
                <span className="inline-flex flex-wrap items-center gap-1">
                  <span className="text-[#111111]/55 line-through">
                    {prevRoom}
                  </span>
                  <ArrowRight className="h-3 w-3 shrink-0 text-[#111111]" aria-hidden="true" />
                  <span className="font-bold">{slot.room}</span>
                </span>
              ) : (
                <span className="font-semibold">{slot.room}</span>
              )}
            </div>
          </div>
        </div>

        {/* WHY Strip */}
        {!isBaselineView && (isSwapped || isRescheduled) && slot.changeReason && (
          <div
            className={[
              "border-t-2 border-[#111111] px-3 py-1.5 font-mono text-[11px] leading-snug text-[#111111]",
              isSwapped ? "bg-[#ECFCCB]" : "bg-[#DBEAFE]",
            ].join(" ")}
          >
            <span className="font-bold uppercase">WHY: </span>
            {slot.changeReason}
          </div>
        )}
      </motion.div>
    </motion.article>
  );
}

export function TimetableGrid({
  timetable,
  viewBaseline,
  onToggleBaseline,
}: TimetableGridProps) {
  const baselineSlots = getBaselineTimetableSlots();
  const displaySlots = viewBaseline ? baselineSlots : timetable;
  const baselineDiffMap = computeBaselineDiffMap(timetable);

  const swappedCount = timetable.filter((slot) => slot.status === "swapped").length;
  const rescheduledCount = timetable.filter(
    (slot) => slot.status === "rescheduled"
  ).length;
  const unsolvableCount = timetable.filter(
    (slot) => slot.status === "unsolvable"
  ).length;

  return (
    <section
      aria-label="Live timetable matrix"
      className="brutal-card overflow-hidden"
    >
      {/* Matrix Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#111111] bg-[#FFFDF8] px-4 py-3">
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <h2 className="font-sans text-base font-bold uppercase tracking-tight text-[#111111]">
            Timetable Matrix
          </h2>
          <p className="font-mono text-[11px] font-bold uppercase text-[#111111]/80">
            <span className={swappedCount > 0 ? "text-[#111111] bg-[#B8F229] px-1 border border-[#111111]" : ""}>
              {swappedCount} SWAPPED
            </span>
            <span className="mx-1.5 text-[#111111]/40">•</span>
            <span className={rescheduledCount > 0 ? "text-[#FFFDF8] bg-[#1D4ED8] px-1 border border-[#111111]" : ""}>
              {rescheduledCount} RESCHEDULED
            </span>
            <span className="mx-1.5 text-[#111111]/40">•</span>
            <span className={unsolvableCount > 0 ? "text-[#FFFDF8] bg-[#E11D48] px-1 border border-[#111111]" : ""}>
              {unsolvableCount} UNSOLVABLE
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={onToggleBaseline}
          className={[
            "brutal-btn-sm inline-flex items-center gap-1.5 px-3 py-1 font-mono text-[11px] font-bold uppercase",
            viewBaseline
              ? "bg-[#FEF3C7] text-[#92400E]"
              : "bg-[#FFFDF8] text-[#111111] hover:bg-[#F4F1EA]",
          ].join(" ")}
        >
          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{viewBaseline ? "View Live" : "View Baseline"}</span>
        </button>
      </div>

      {/* Amber Baseline Warning Banner */}
      <AnimatePresence initial={false}>
        {viewBaseline && (
          <motion.button
            key="baseline-banner"
            type="button"
            onClick={onToggleBaseline}
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="flex w-full items-center justify-center gap-2 overflow-hidden border-b-2 border-[#111111] bg-[#FEF3C7] px-4 py-2 text-center font-mono text-xs font-bold uppercase tracking-wide text-[#92400E] hover:bg-[#FDE68A]"
          >
            <span>
              VIEWING ORIGINAL TIMETABLE — CLICK TO RETURN TO LIVE PATCHES
            </span>
          </motion.button>
        )}
      </AnimatePresence>

      {/* Matrix Grid */}
      <div className="overflow-x-auto bg-[#F4F1EA] p-3 sm:p-4">
        <LayoutGroup id="timetable-matrix">
          <div className="grid min-w-[540px] grid-cols-[96px_minmax(0,1fr)_minmax(0,1fr)] gap-3">
            {/* Column Headers */}
            <div className="flex items-end pb-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#111111]/60">
              PERIOD
            </div>
            {DISPLAY_CLASSES.map((className) => (
              <div
                key={className}
                className="border-2 border-[#111111] bg-[#111111] px-3 py-1.5 text-center font-mono text-xs font-bold uppercase tracking-widest text-[#FFFDF8]"
              >
                {className}
              </div>
            ))}

            {/* Rows */}
            {PERIODS.map((period) => (
              <Fragment key={period}>
                <div className="flex items-center justify-center border-2 border-[#111111] bg-[#FFFDF8] px-2 py-4 font-mono text-xs font-bold text-[#111111] shadow-[2px_2px_0px_#111111]">
                  {period}
                </div>

                {DISPLAY_CLASSES.map((className) => {
                  const cellSlots = displaySlots.filter(
                    (slot) => slot.period === period && slot.className === className
                  );

                  if (cellSlots.length === 0) {
                    return (
                      <div
                        key={`${period}-${className}`}
                        className="flex min-h-[124px] items-center justify-center border-2 border-dashed border-[#111111]/30 bg-[#FFFDF8]/50 px-3 py-4 font-mono text-[11px] font-bold uppercase tracking-wider text-[#111111]/40"
                      >
                        [ FREE PERIOD ]
                      </div>
                    );
                  }

                  return (
                    <div
                      key={`${period}-${className}`}
                      className="flex flex-col gap-2"
                    >
                      {cellSlots.map((slot) => (
                        <SlotCard
                          key={slot.id}
                          slot={slot}
                          isBaselineView={viewBaseline}
                          baselineDiff={baselineDiffMap.get(slot.id)}
                        />
                      ))}
                    </div>
                  );
                })}
              </Fragment>
            ))}
          </div>
        </LayoutGroup>
      </div>
    </section>
  );
}
