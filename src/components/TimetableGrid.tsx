"use client";

import { Fragment } from "react";
import { AnimatePresence, LayoutGroup, motion } from "framer-motion";
import {
  AlertOctagon,
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Eye,
  FlaskConical,
  History,
  MapPin,
  RotateCcw,
  User,
  X,
} from "lucide-react";
import { PERIODS, type TimetableSlot } from "@/lib/data";
import type { ResourceHighlight } from "./ResourceMatrix";
import {
  DISPLAY_CLASSES,
  type BaselineDiffEntry,
  type PreviewPlan,
  type SlotChangeRecord,
  type TimeMachineStep,
  computeBaselineDiffMap,
  getBaselineTimetableSlots,
} from "./types";

interface TimetableGridProps {
  timetable: TimetableSlot[];
  viewBaseline: boolean;
  onToggleBaseline: () => void;
  highlightedResource?: ResourceHighlight | null;
  previewPlan?: PreviewPlan | null;
  onApprovePreview?: () => void;
  onCancelPreview?: () => void;
  timeMachineSteps?: TimeMachineStep[];
  timeMachineIndex?: number;
  isTimeMachineReadOnly?: boolean;
  onTimeMachineChange?: (stepIndex: number) => void;
  onReturnToLive?: () => void;
}

interface SlotCardProps {
  slot: TimetableSlot;
  isBaselineView: boolean;
  baselineDiff?: BaselineDiffEntry;
  introDelay: number;
  highlightState: "none" | "match" | "dim";
}

const CARD_SPRING = {
  type: "spring" as const,
  stiffness: 320,
  damping: 28,
};

const FLAP_SPRING = {
  type: "spring" as const,
  stiffness: 290,
  damping: 25,
  mass: 0.72,
};

function matchesHighlight(
  slot: TimetableSlot,
  highlighted: ResourceHighlight | null | undefined
): boolean {
  if (!highlighted) return false;
  const target = highlighted.name.trim().toLowerCase();
  return highlighted.kind === "teacher"
    ? slot.faculty.trim().toLowerCase() === target
    : slot.room.trim().toLowerCase() === target;
}

function formatTimeMachineStepLabel(step: TimeMachineStep): string {
  const trimmed = step.label.trim();
  if (step.stepIndex === 0 || /^step\s*00\s*:\s*baseline$/i.test(trimmed)) {
    return "Start of Day";
  }
  return trimmed;
}

function SlotCard({
  slot,
  isBaselineView,
  baselineDiff,
  introDelay,
  highlightState,
}: SlotCardProps) {
  const status = isBaselineView ? "scheduled" : slot.status;
  const flapKey = `${slot.id}-${slot.period}-${slot.faculty}-${slot.room}-${slot.status}-${isBaselineView ? "base" : "live"}`;
  const isMatched = highlightState === "match";
  const isDimmed = highlightState === "dim";

  if (status === "unsolvable") {
    return (
      <motion.article
        layout
        layoutId={slot.id}
        transition={CARD_SPRING}
        style={{ transformPerspective: 800 }}
        className={[
          "hazard-stripe relative border-2 border-[#111111] p-[6px] transition-all duration-150",
          isMatched
            ? "ring-[3px] ring-[#FF4F00] ring-offset-2 ring-offset-[#F4F1EA] shadow-[6px_6px_0px_#FF4F00]"
            : "shadow-[5px_5px_0px_#111111]",
          isDimmed ? "opacity-40" : "opacity-100",
        ].join(" ")}
      >
        <motion.div
          key={flapKey}
          initial={{ rotateX: -85, opacity: 0 }}
          animate={{ rotateX: 0, opacity: 1 }}
          transition={{ ...FLAP_SPRING, delay: introDelay }}
          style={{
            transformOrigin: "top center",
            backfaceVisibility: "hidden",
          }}
          className="relative border-2 border-[#111111] bg-[#FFFDF8] p-3.5 sm:p-4"
        >
          {/* Tilted Rubber-Stamp Badge */}
          <span
            aria-label="Affected slot stamp"
            className="stamp-badge stamp-disrupted absolute right-2.5 top-2.5 z-10"
          >
            AFFECTED
          </span>

          <div className="mb-2 flex flex-wrap items-center gap-1.5 pr-20">
            <span className="inline-flex items-center gap-1 border-2 border-[#111111] bg-[#E11D48] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#FFFDF8]">
              <AlertOctagon className="h-3 w-3 shrink-0" aria-hidden="true" />
              Needs Help — No Free Teacher or Room
            </span>
            {slot.isLab && (
              <span className="inline-flex items-center gap-1 border border-[#111111] bg-[#111111] px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-[#FFFDF8]">
                <FlaskConical className="h-2.5 w-2.5" aria-hidden="true" />
                LAB
              </span>
            )}
          </div>

          <h3 className="font-sans text-lg font-bold leading-tight tracking-tight text-[#111111]">
            {slot.subject}
          </h3>

          <div className="mt-2.5 space-y-1.5 font-mono text-xs text-[#111111]">
            <p className="flex items-center gap-1.5">
              <User className="h-3.5 w-3.5 shrink-0 text-[#E11D48]" aria-hidden="true" />
              <span className="font-semibold">{slot.faculty}</span>
            </p>
            <p className="flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-[#E11D48]" aria-hidden="true" />
              <span className="font-semibold">{slot.room}</span>
            </p>
          </div>

          {slot.changeReason && (
            <div className="mt-3 border-t-2 border-[#111111] bg-[#FFE4E6] px-2.5 py-1.5 font-mono text-[11px] leading-snug text-[#111111]">
              <span className="font-bold text-[#E11D48]">Reason: </span>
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
        "brutal-card relative overflow-visible transition-all duration-150",
        isRescheduled ? "bg-[#F8FBFF]" : "bg-[#FFFDF8]",
        isMatched
          ? "ring-[3px] ring-[#FF4F00] ring-offset-2 ring-offset-[#F4F1EA] shadow-[6px_6px_0px_#FF4F00]"
          : "",
        isDimmed ? "opacity-40" : "opacity-100",
      ].join(" ")}
    >
      {/* Tilted FIXED Rubber-Stamp Badge for Swapped / Rescheduled */}
      {!isBaselineView && (isSwapped || isRescheduled) && (
        <span
          aria-label="Fixed slot stamp"
          className="stamp-badge stamp-rescued absolute -top-2.5 right-2.5 z-10"
        >
          FIXED
        </span>
      )}

      {/* Trace Match Pill when hovering ResourceMatrix */}
      {isMatched && (
        <span className="absolute -top-2.5 left-2.5 z-10 inline-flex items-center gap-1 border-2 border-[#111111] bg-[#FF4F00] px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider text-[#FFFDF8] shadow-[2px_2px_0px_#111111]">
          <Crosshair className="h-2.5 w-2.5" aria-hidden="true" />
          TRACE
        </span>
      )}

      <motion.div
        key={flapKey}
        initial={{ rotateX: -85, opacity: 0 }}
        animate={{ rotateX: 0, opacity: 1 }}
        transition={{ ...FLAP_SPRING, delay: introDelay }}
        style={{
          transformOrigin: "top center",
          backfaceVisibility: "hidden",
        }}
        className="overflow-hidden"
      >
        {/* Top Status Bar */}
        {isSwapped && (
          <div className="flex items-center justify-between gap-2 border-b-2 border-[#111111] bg-[#B8F229] px-3.5 py-1 pr-20">
            <span className="font-mono text-[10px] font-bold tracking-wider text-[#111111]">
              Substitute
            </span>
            <span className="font-mono text-[10px] font-bold text-[#111111]/80">
              Teacher Changed
            </span>
          </div>
        )}

        {isRescheduled && (
          <div className="flex items-center justify-between gap-2 border-b-2 border-[#111111] bg-[#1D4ED8] px-3.5 py-1 pr-20 text-[#FFFDF8]">
            <span className="font-mono text-[10px] font-bold tracking-wider">
              Moved
            </span>
            <span className="font-mono text-[10px] font-bold text-[#DBEAFE]">
              Later Period
            </span>
          </div>
        )}

        <div className="p-3.5 sm:p-4">
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-sans text-lg font-bold leading-tight tracking-tight text-[#111111]">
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

          <div className="mt-3 space-y-1.5 font-mono text-xs text-[#111111]">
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
              "border-t-2 border-[#111111] px-3.5 py-2 font-mono text-[11px] leading-snug text-[#111111]",
              isSwapped ? "bg-[#ECFCCB]" : "bg-[#DBEAFE]",
            ].join(" ")}
          >
            <span className="font-bold">Reason: </span>
            {slot.changeReason}
          </div>
        )}
      </motion.div>
    </motion.article>
  );
}

function PreviewOriginGhost({ change }: { change: SlotChangeRecord }) {
  const facultyChanged = change.previousFaculty !== change.newFaculty;
  return (
    <article
      key={`preview-origin-${change.slotId}`}
      aria-label={`Preview moving out: ${change.subject}`}
      className="relative border-2 border-dashed border-[#0047AB] bg-[#EFF6FF]/90 p-3.5 text-[#111111] shadow-[3px_3px_0px_#0047AB]"
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-1.5">
        <span className="inline-flex items-center gap-1 border border-[#0047AB] bg-[#0047AB] px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#FFFDF8]">
          GHOST • MOVING OUT
        </span>
        {change.isLab && (
          <span className="inline-flex items-center gap-1 border border-[#111111]/40 bg-[#FFFDF8] px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-[#111111]/70">
            <FlaskConical className="h-2.5 w-2.5" aria-hidden="true" />
            LAB
          </span>
        )}
      </div>

      <h3 className="font-sans text-base font-bold leading-tight text-[#111111]/60 line-through">
        {change.subject}
      </h3>

      <div className="mt-2 space-y-1 font-mono text-xs text-[#111111]/65 line-through">
        <p className="flex items-center gap-1.5">
          <User className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span>{change.previousFaculty}</span>
        </p>
        <p className="flex items-center gap-1.5">
          <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span>{change.previousRoom}</span>
        </p>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-1 border-2 border-[#0047AB] bg-[#DBEAFE] px-2 py-1.5 font-mono text-[11px] font-bold text-[#0047AB]">
        <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>
          MOVING TO {change.newPeriod} / {change.newRoom}
          {facultyChanged ? ` • ${change.newFaculty}` : ""}
        </span>
      </div>
    </article>
  );
}

function PreviewTargetGhost({ change }: { change: SlotChangeRecord }) {
  const isRescheduled = change.patchType === "rescheduled";
  const isUnsolvable = change.patchType === "unsolvable";
  const facultyChanged = change.previousFaculty !== change.newFaculty;
  const roomChanged = change.previousRoom !== change.newRoom;
  const periodChanged = change.previousPeriod !== change.newPeriod;

  if (isUnsolvable) {
    return (
      <article
        key={`preview-unsolvable-${change.slotId}`}
        aria-label={`Preview needs help: ${change.subject}`}
        className="hazard-stripe relative border-2 border-dashed border-[#E11D48] p-[5px] shadow-[4px_4px_0px_#E11D48]"
      >
        <div className="relative border-2 border-dashed border-[#E11D48] bg-[#FFFDF8] p-3.5">
          <span className="stamp-badge stamp-disrupted absolute right-2 top-2 z-10">
            AFFECTED
          </span>
          <div className="mb-2 flex flex-wrap items-center gap-1.5 pr-20">
            <span className="inline-flex items-center gap-1 border border-[#111111] bg-[#E11D48] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#FFFDF8]">
              <AlertOctagon className="h-3 w-3 shrink-0" aria-hidden="true" />
              Preview: Needs Help
            </span>
          </div>
          <h3 className="font-sans text-lg font-bold leading-tight text-[#111111]">
            {change.subject}
          </h3>
          <div className="mt-2 space-y-1 font-mono text-xs text-[#111111]">
            <p className="flex items-center gap-1.5">
              <User className="h-3.5 w-3.5 shrink-0 text-[#E11D48]" aria-hidden="true" />
              <span className="font-semibold">{change.previousFaculty}</span>
            </p>
            <p className="flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-[#E11D48]" aria-hidden="true" />
              <span className="font-semibold">{change.previousRoom}</span>
            </p>
          </div>
          <div className="mt-3 border-t-2 border-dashed border-[#E11D48] bg-[#FFE4E6] px-2.5 py-1.5 font-mono text-[11px] leading-snug text-[#111111]">
            <span className="font-bold text-[#E11D48]">Reason: </span>
            {change.reason}
          </div>
        </div>
      </article>
    );
  }

  return (
    <article
      key={`preview-target-${change.slotId}`}
      aria-label={`Preview proposed fix: ${change.subject}`}
      className="relative border-2 border-dashed border-[#0047AB] bg-[#F0F6FF] shadow-[4px_4px_0px_#0047AB]"
    >
      <div className="flex flex-wrap items-center justify-between gap-1.5 border-b-2 border-dashed border-[#0047AB] bg-[#0047AB] px-3 py-1 text-[#FFFDF8]">
        <span className="font-mono text-[10px] font-bold tracking-wider">
          {isRescheduled ? "Preview • Moved" : "Preview • Substitute"}
        </span>
        {change.repairStatus === "repaired" && (
          <span className="border border-[#FFFDF8] bg-[#B8F229] px-1 py-0 font-mono text-[9px] font-bold uppercase text-[#111111]">
            REPAIR
          </span>
        )}
      </div>

      <div className="p-3.5">
        <div className="flex items-start justify-between gap-2">
          <h3 className="font-sans text-lg font-bold leading-tight text-[#111111]">
            {change.subject}
          </h3>
          {change.isLab && (
            <span className="inline-flex shrink-0 items-center gap-1 border border-[#111111] bg-[#111111] px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-[#FFFDF8]">
              <FlaskConical className="h-2.5 w-2.5" aria-hidden="true" />
              LAB
            </span>
          )}
        </div>

        <div className="mt-2 inline-flex flex-wrap items-center gap-1 border border-[#0047AB] bg-[#DBEAFE] px-2 py-0.5 font-mono text-[11px] font-bold text-[#0047AB]">
          <ArrowLeft className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span>
            FROM {change.previousPeriod} / {change.previousRoom}
          </span>
        </div>

        <div className="mt-2.5 space-y-1.5 font-mono text-xs text-[#111111]">
          {periodChanged && (
            <p className="inline-flex items-center gap-1 font-bold text-[#0047AB]">
              <span className="line-through opacity-65">{change.previousPeriod}</span>
              <ArrowRight className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>{change.newPeriod}</span>
            </p>
          )}
          <div className="flex flex-wrap items-center gap-1.5">
            <User className="h-3.5 w-3.5 shrink-0 text-[#0047AB]" aria-hidden="true" />
            {facultyChanged ? (
              <span className="inline-flex flex-wrap items-center gap-1">
                <span className="text-[#111111]/55 line-through">
                  {change.previousFaculty}
                </span>
                <ArrowRight className="h-3 w-3 shrink-0 text-[#0047AB]" aria-hidden="true" />
                <span className="font-bold text-[#0047AB]">{change.newFaculty}</span>
              </span>
            ) : (
              <span className="font-semibold">{change.newFaculty}</span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-[#0047AB]" aria-hidden="true" />
            {roomChanged ? (
              <span className="inline-flex flex-wrap items-center gap-1">
                <span className="text-[#111111]/55 line-through">
                  {change.previousRoom}
                </span>
                <ArrowRight className="h-3 w-3 shrink-0 text-[#0047AB]" aria-hidden="true" />
                <span className="font-bold text-[#0047AB]">{change.newRoom}</span>
              </span>
            ) : (
              <span className="font-semibold">{change.newRoom}</span>
            )}
          </div>
        </div>
      </div>

      <div className="border-t-2 border-dashed border-[#0047AB] bg-[#DBEAFE]/70 px-3.5 py-2 font-mono text-[11px] leading-snug text-[#111111]">
        <span className="font-bold text-[#0047AB]">Reason: </span>
        {change.reason}
      </div>
    </article>
  );
}

export function TimetableGrid({
  timetable,
  viewBaseline,
  onToggleBaseline,
  highlightedResource = null,
  previewPlan = null,
  onApprovePreview,
  onCancelPreview,
  timeMachineSteps = [],
  timeMachineIndex = 0,
  isTimeMachineReadOnly = false,
  onTimeMachineChange,
  onReturnToLive,
}: TimetableGridProps) {
  const baselineSlots = getBaselineTimetableSlots();
  const effectiveViewBaseline = viewBaseline && !isTimeMachineReadOnly;
  const isPreviewActive =
    previewPlan !== null && !effectiveViewBaseline && !isTimeMachineReadOnly;
  const displaySlots = effectiveViewBaseline ? baselineSlots : timetable;
  const baselineDiffMap = computeBaselineDiffMap(timetable);
  const showTimeMachine = timeMachineSteps.length > 1 && Boolean(onTimeMachineChange);
  const maxStepIndex = Math.max(0, timeMachineSteps.length - 1);
  const activeStep =
    timeMachineSteps[Math.min(Math.max(0, timeMachineIndex), maxStepIndex)];
  const stepCode = String(timeMachineIndex).padStart(2, "0");

  const previewChangesBySlotId = new Map<string, SlotChangeRecord>();
  if (isPreviewActive) {
    for (const change of previewPlan.changes) {
      previewChangesBySlotId.set(change.slotId, change);
    }
  }

  const swappedCount = timetable.filter((slot) => slot.status === "swapped").length;
  const rescheduledCount = timetable.filter(
    (slot) => slot.status === "rescheduled"
  ).length;
  const unsolvableCount = timetable.filter(
    (slot) => slot.status === "unsolvable"
  ).length;

  const hasHighlight = highlightedResource !== null;

  return (
    <section
      aria-label="Today's Timetable"
      className="no-print brutal-card overflow-hidden"
    >
      {/* Matrix Header */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b-[3px] border-[#111111] bg-[#FFFDF8] px-4 py-3">
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <h2 className="font-sans text-lg font-bold tracking-tight text-[#111111]">
            Today&apos;s Timetable
          </h2>
          <p className="font-mono text-[11px] font-bold text-[#111111]/80">
            <span
              className={
                swappedCount > 0
                  ? "border border-[#111111] bg-[#B8F229] px-1.5 py-0.5 text-[#111111]"
                  : ""
              }
            >
              {swappedCount} Substitute
            </span>
            <span className="mx-1.5 text-[#111111]/40">•</span>
            <span
              className={
                rescheduledCount > 0
                  ? "border border-[#111111] bg-[#1D4ED8] px-1.5 py-0.5 text-[#FFFDF8]"
                  : ""
              }
            >
              {rescheduledCount} Moved
            </span>
            <span className="mx-1.5 text-[#111111]/40">•</span>
            <span
              className={
                unsolvableCount > 0
                  ? "border border-[#111111] bg-[#E11D48] px-1.5 py-0.5 text-[#FFFDF8]"
                  : ""
              }
            >
              {unsolvableCount} Needs Help
            </span>
          </p>

          {highlightedResource && (
            <span className="inline-flex items-center gap-1 border-2 border-[#111111] bg-[#FF4F00] px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-[#FFFDF8]">
              <Crosshair className="h-3 w-3" aria-hidden="true" />
              TRACING: {highlightedResource.name}
            </span>
          )}
        </div>

        <button
          type="button"
          disabled={isTimeMachineReadOnly}
          onClick={onToggleBaseline}
          className={[
            "brutal-btn-sm inline-flex items-center gap-1.5 px-3 py-1 font-mono text-[11px] font-bold disabled:cursor-not-allowed disabled:opacity-45",
            effectiveViewBaseline
              ? "bg-[#FEF3C7] text-[#92400E]"
              : "bg-[#FFFDF8] text-[#111111] hover:bg-[#F4F1EA]",
          ].join(" ")}
        >
          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{effectiveViewBaseline ? "Today's Plan" : "Original Plan"}</span>
        </button>
      </div>

      {/* Time Machine Step Scrubber */}
      {showTimeMachine && onTimeMachineChange && (
        <div
          role="region"
          aria-label="History step viewer"
          className={[
            "border-b-2 border-[#111111] px-4 py-2.5 transition-colors",
            isTimeMachineReadOnly ? "bg-[#FEF3C7]" : "bg-[#F4F1EA]",
          ].join(" ")}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 border border-[#111111] bg-[#111111] px-1.5 py-0.5 font-mono text-[10px] font-bold tracking-wider text-[#FFFDF8]">
                <History className="h-3 w-3 shrink-0" aria-hidden="true" />
                History
              </span>
              <span className="font-mono text-[11px] font-bold text-[#111111]">
                {activeStep
                  ? formatTimeMachineStepLabel(activeStep)
                  : `Step ${stepCode}`}
              </span>
              {activeStep?.detail && (
                <span className="max-w-[320px] truncate font-mono text-[10px] text-[#111111]/70">
                  {activeStep.detail}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Previous step"
                disabled={timeMachineIndex <= 0}
                onClick={() => onTimeMachineChange(Math.max(0, timeMachineIndex - 1))}
                className="border-2 border-[#111111] bg-[#FFFDF8] p-1 text-[#111111] hover:bg-[#111111] hover:text-[#FFFDF8] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Next step"
                disabled={timeMachineIndex >= maxStepIndex}
                onClick={() =>
                  onTimeMachineChange(Math.min(maxStepIndex, timeMachineIndex + 1))
                }
                className="border-2 border-[#111111] bg-[#FFFDF8] p-1 text-[#111111] hover:bg-[#111111] hover:text-[#FFFDF8] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-2.5">
            <input
              type="range"
              aria-label="Choose timetable history step"
              min={0}
              max={maxStepIndex}
              step={1}
              value={timeMachineIndex}
              onChange={(event) => onTimeMachineChange(Number(event.target.value))}
              className="h-2 min-w-[140px] flex-1 cursor-pointer appearance-none border border-[#111111] bg-[#FFFDF8] accent-[#111111]"
            />
            <div className="flex flex-wrap items-center gap-1">
              {timeMachineSteps.map((step) => {
                const isSelected = step.stepIndex === timeMachineIndex;
                return (
                  <button
                    key={`tm-step-${step.stepIndex}`}
                    type="button"
                    onClick={() => onTimeMachineChange(step.stepIndex)}
                    title={formatTimeMachineStepLabel(step)}
                    className={[
                      "border border-[#111111] px-1.5 py-0.5 font-mono text-[10px] font-bold transition-colors",
                      isSelected
                        ? step.isLive
                          ? "bg-[#B8F229] text-[#111111]"
                          : "bg-[#92400E] text-[#FFFDF8]"
                        : "bg-[#FFFDF8] text-[#111111] hover:bg-[#111111] hover:text-[#FFFDF8]",
                    ].join(" ")}
                  >
                    {step.isLive
                      ? "Today"
                      : String(step.stepIndex).padStart(2, "0")}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Time Machine Read-Only Amber Banner */}
      <AnimatePresence initial={false}>
        {isTimeMachineReadOnly && (
          <motion.div
            key="time-machine-banner"
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            className="overflow-hidden border-b-[3px] border-[#111111] bg-[#FEF3C7] text-[#92400E]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2.5 px-4 py-2.5">
              <div className="min-w-0">
                <p className="font-mono text-xs font-bold tracking-wider">
                  History — Step {stepCode} (View Only)
                </p>
                <p className="mt-0.5 font-mono text-[10px] text-[#92400E]/85">
                  Changes are paused until you return to today&apos;s plan.
                </p>
              </div>
              {onReturnToLive && (
                <button
                  type="button"
                  onClick={onReturnToLive}
                  className="brutal-btn-sm inline-flex shrink-0 items-center gap-1.5 bg-[#111111] px-3 py-1.5 font-mono text-[11px] font-bold text-[#FFFDF8] hover:bg-[#92400E]"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Back to Today</span>
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* High-Contrast Cobalt Preview Mode Banner */}
      <AnimatePresence initial={false}>
        {previewPlan && !isTimeMachineReadOnly && (
          <motion.div
            key="preview-banner"
            role="region"
            aria-label="Preview confirmation"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="overflow-hidden border-b-[3px] border-[#111111] bg-[#0047AB] text-[#FFFDF8]"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <p className="font-mono text-xs font-bold tracking-wider">
                  Preview — Nothing changed yet
                </p>
                <p className="mt-0.5 font-mono text-[11px] text-[#DBEAFE]">
                  {previewPlan.changes.length === 0
                    ? "0 slots affected by this command."
                    : `${previewPlan.changes.length} proposed slot change(s) shown as dashed ghosts below.`}
                  {previewPlan.verification.unresolvedSlotIds.length > 0
                    ? ` • ${previewPlan.verification.unresolvedSlotIds.length} need help`
                    : previewPlan.verification.valid
                      ? " • 0 clashes verified"
                      : ""}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {onApprovePreview && (
                  <button
                    type="button"
                    onClick={onApprovePreview}
                    className="brutal-btn-sm inline-flex items-center gap-1.5 bg-[#B8F229] px-3 py-1.5 font-mono text-xs font-bold text-[#111111] hover:bg-[#a6e01a]"
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Confirm Change</span>
                  </button>
                )}
                {onCancelPreview && (
                  <button
                    type="button"
                    onClick={onCancelPreview}
                    className="brutal-btn-sm inline-flex items-center gap-1.5 bg-[#FFFDF8] px-3 py-1.5 font-mono text-xs font-bold text-[#111111] hover:bg-[#F4F1EA]"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Cancel</span>
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Amber Baseline Warning Banner */}
      <AnimatePresence initial={false}>
        {effectiveViewBaseline && (
          <motion.button
            key="baseline-banner"
            type="button"
            onClick={onToggleBaseline}
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="flex w-full items-center justify-center gap-2 overflow-hidden border-b-2 border-[#111111] bg-[#FEF3C7] px-4 py-2 text-center font-mono text-xs font-bold tracking-wide text-[#92400E] hover:bg-[#FDE68A]"
          >
            <span>
              Viewing Original Plan — Click to return to Today&apos;s Plan
            </span>
          </motion.button>
        )}
      </AnimatePresence>

      {/* Matrix Grid */}
      <div className="overflow-x-auto bg-[#F4F1EA] p-3 sm:p-4">
        <LayoutGroup id="timetable-matrix">
          <div className="grid min-w-[520px] grid-cols-[88px_minmax(0,1fr)_minmax(0,1fr)] gap-x-3 gap-y-4 sm:grid-cols-[96px_minmax(0,1fr)_minmax(0,1fr)] sm:gap-x-3.5">
            {/* Column Headers */}
            <div className="flex items-end pb-1 font-mono text-[10px] font-bold uppercase tracking-widest text-[#111111]/65">
              PERIOD
            </div>
            {DISPLAY_CLASSES.map((className) => (
              <div
                key={className}
                className="border-2 border-[#111111] bg-[#111111] px-3 py-2 text-center font-mono text-xs font-bold uppercase tracking-[0.18em] text-[#FFFDF8] shadow-[3px_3px_0px_#FF4F00]"
              >
                {className}
              </div>
            ))}

            {/* Rows */}
            {PERIODS.map((period, periodIdx) => (
              <Fragment key={period}>
                <div className="flex flex-col items-center justify-center border-2 border-[#111111] bg-[#FFFDF8] px-2 py-4 font-mono text-xs font-bold text-[#111111] shadow-[3px_3px_0px_#111111]">
                  <span>{period}</span>
                  <span className="mt-1 font-mono text-[8px] font-bold uppercase tracking-widest text-[#111111]/45">
                    SLOT {periodIdx + 1}
                  </span>
                </div>

                {DISPLAY_CLASSES.map((className, classIdx) => {
                  const cellSlots = displaySlots.filter(
                    (slot) => slot.period === period && slot.className === className
                  );
                  const incomingGhosts = isPreviewActive
                    ? previewPlan.changes.filter(
                        (change) =>
                          change.className === className &&
                          change.patchType === "rescheduled" &&
                          change.previousPeriod !== change.newPeriod &&
                          change.newPeriod === period
                      )
                    : [];
                  const deterministicDelay = periodIdx * 0.09 + classIdx * 0.06;

                  if (cellSlots.length === 0 && incomingGhosts.length === 0) {
                    return (
                      <div
                        key={`${period}-${className}`}
                        className="flex min-h-[138px] flex-col items-center justify-center gap-1 border-2 border-dashed border-[#111111]/35 bg-[#FFFDF8]/60 px-3 py-4 text-center font-mono text-[11px] font-bold uppercase tracking-wider text-[#111111]/45"
                      >
                        <span>[ FREE PERIOD ]</span>
                        <span className="text-[9px] font-semibold tracking-normal text-[#111111]/35">
                          Open slot for reschedule
                        </span>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={`${period}-${className}`}
                      className="flex flex-col gap-2.5"
                    >
                      {cellSlots.map((slot) => {
                        const previewChange = previewChangesBySlotId.get(slot.id);
                        if (previewChange) {
                          if (
                            previewChange.patchType === "rescheduled" &&
                            previewChange.previousPeriod !== previewChange.newPeriod
                          ) {
                            return (
                              <PreviewOriginGhost
                                key={`origin-${slot.id}`}
                                change={previewChange}
                              />
                            );
                          }
                          return (
                            <PreviewTargetGhost
                              key={`inplace-${slot.id}`}
                              change={previewChange}
                            />
                          );
                        }

                        const matched = matchesHighlight(slot, highlightedResource);
                        const highlightState = !hasHighlight
                          ? isPreviewActive
                            ? "dim"
                            : "none"
                          : matched
                            ? "match"
                            : "dim";
                        return (
                          <SlotCard
                            key={slot.id}
                            slot={slot}
                            isBaselineView={effectiveViewBaseline}
                            baselineDiff={baselineDiffMap.get(slot.id)}
                            introDelay={deterministicDelay}
                            highlightState={highlightState}
                          />
                        );
                      })}
                      {incomingGhosts.map((change) => (
                        <PreviewTargetGhost
                          key={`incoming-${change.slotId}`}
                          change={change}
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
