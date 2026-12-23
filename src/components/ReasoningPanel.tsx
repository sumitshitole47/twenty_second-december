"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  AlertOctagon,
  ArrowLeftRight,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cpu,
  FlaskConical,
  HelpCircle,
  History,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Terminal,
  XCircle,
} from "lucide-react";
import type { Period, SlotPatch, TimetableSlot } from "@/lib/data";
import {
  explainPatchCandidates,
  type CandidateExplanation,
  type PeriodCandidateEvaluation,
} from "./explainer";
import type {
  CommandLogEntry,
  RepairStatus,
  SlotChangeRecord,
} from "./types";

interface ReasoningPanelProps {
  latestCommand: CommandLogEntry | null;
  commandLog: CommandLogEntry[];
  timetable: TimetableSlot[];
}

function formatCandidateReason(reason: string): string {
  const trimmed = reason.trim();
  if (trimmed === "unavailable") return "Not available today";
  if (trimmed === "not a lab room") return "Not a computer lab";
  if (trimmed === "lab room (lecture needs classroom)") {
    return "Computer lab (class needs a regular room)";
  }
  if (trimmed === "available in free pool") return "Free in this period";
  if (trimmed === "kept (still valid in this period)") {
    return "Kept (still free in this period)";
  }
  if (trimmed === "kept (free in rescheduled period)") {
    return "Kept (free in the new period)";
  }
  if (trimmed === "chosen (first valid free teacher)") {
    return "Selected (first free teacher)";
  }
  if (trimmed === "chosen (first valid free lab room)") {
    return "Selected (first free computer lab)";
  }
  if (trimmed === "chosen (first valid free room)") {
    return "Selected (first free room)";
  }

  const teachingMatch = /^busy \(teaching (.+)\)$/i.exec(trimmed);
  if (teachingMatch) return `Already teaching ${teachingMatch[1]}`;

  const hostingMatch = /^busy \(hosting (.+)\)$/i.exec(trimmed);
  if (hostingMatch) return `Already used by ${hostingMatch[1]}`;

  if (/^not in free pool for /i.test(trimmed)) {
    return "Not free in this period";
  }

  const lowerPriorityMatch = /^eligible — lower priority than (.+)$/i.exec(
    trimmed
  );
  if (lowerPriorityMatch) return `Free (picked ${lowerPriorityMatch[1]} first)`;

  const blockedRoomMatch = /^valid at (.+) \(blocked by room shortage\)$/i.exec(
    trimmed
  );
  if (blockedRoomMatch) return `Free at ${blockedRoomMatch[1]} (no free room)`;

  const blockedFacultyMatch =
    /^valid at (.+) \(blocked by faculty shortage\)$/i.exec(trimmed);
  if (blockedFacultyMatch) {
    return `Free at ${blockedFacultyMatch[1]} (no free teacher)`;
  }

  return trimmed;
}

function getPatchBadgeConfig(patchType: SlotChangeRecord["patchType"]) {
  if (patchType === "swapped") {
    return {
      label: "Substitute",
      className: "bg-[#B8F229] text-[#111111]",
      rowAccent: "bg-[#FFFDF8]",
      Icon: ArrowLeftRight,
    };
  }
  if (patchType === "rescheduled") {
    return {
      label: "Moved",
      className: "bg-[#DBEAFE] text-[#1D4ED8]",
      rowAccent: "bg-[#F8FBFF]",
      Icon: CalendarClock,
    };
  }
  return {
    label: "Needs Help",
    className: "bg-[#E11D48] text-[#FFFDF8]",
    rowAccent: "bg-[#FFF5F7]",
    Icon: AlertOctagon,
  };
}

function getRepairBadgeConfig(status: RepairStatus) {
  if (status === "repaired") {
    return {
      label: "Updated Earlier Fix",
      className: "border-2 border-[#111111] bg-[#FF4F00] text-[#FFFDF8]",
      Icon: RefreshCw,
    };
  }
  if (status === "preserved") {
    return {
      label: "Unchanged",
      className: "border border-[#111111] bg-[#B8F229] text-[#111111]",
      Icon: ShieldCheck,
    };
  }
  return {
    label: "Updated",
    className: "border border-[#111111]/40 bg-[#F4F1EA] text-[#111111]/80",
    Icon: null,
  };
}

function DiffField({
  label,
  before,
  after,
  unsolvable,
}: {
  label: string;
  before: string;
  after: string;
  unsolvable: boolean;
}) {
  const changed = !unsolvable && before !== after;

  return (
    <div
      className={[
        "flex flex-wrap items-center gap-1 border px-1.5 py-0.5 font-mono text-[11px]",
        unsolvable
          ? "border-[#E11D48]/60 bg-[#FFE4E6]/70 text-[#111111]"
          : changed
            ? "border-[#111111] bg-[#111111] text-[#FFFDF8]"
            : "border-[#111111]/25 bg-[#F4F1EA] text-[#111111]/75",
      ].join(" ")}
    >
      <span
        className={[
          "text-[9px] font-bold uppercase tracking-wider",
          changed ? "text-[#B8F229]" : "text-[#111111]/55",
        ].join(" ")}
      >
        {label}
      </span>
      {changed ? (
        <>
          <span className="line-through opacity-70">{before}</span>
          <ArrowRight className="h-2.5 w-2.5 shrink-0 text-[#B8F229]" aria-hidden="true" />
          <span className="font-bold">{after}</span>
        </>
      ) : unsolvable ? (
        <>
          <span>{before}</span>
          <ArrowRight className="h-2.5 w-2.5 shrink-0 text-[#E11D48]" aria-hidden="true" />
          <span className="font-bold text-[#E11D48]">BLOCKED</span>
        </>
      ) : (
        <span>{after}</span>
      )}
    </div>
  );
}

function getCandidateBadgeStyle(status: CandidateExplanation["status"]) {
  if (status === "chosen" || status === "kept") {
    return {
      label: status === "kept" ? "KEPT" : "CHOSEN",
      className: "border-[#111111] bg-[#B8F229] text-[#111111]",
      rowClassName: "border-[#111111] bg-[#B8F229]/25",
      Icon: CheckCircle2,
    };
  }
  if (status === "eligible") {
    return {
      label: "ELIGIBLE",
      className: "border-[#1D4ED8]/60 bg-[#DBEAFE] text-[#1D4ED8]",
      rowClassName: "border-[#111111]/25 bg-[#F8FBFF]",
      Icon: CheckCircle2,
    };
  }
  return {
    label: "REJECTED",
    className: "border-[#E11D48] bg-[#E11D48] text-[#FFFDF8]",
    rowClassName: "border-[#E11D48]/35 bg-[#FFF5F7]",
    Icon: XCircle,
  };
}

function CandidateList({
  heading,
  items,
}: {
  heading: string;
  items: CandidateExplanation[];
}) {
  return (
    <div>
      <p className="mb-1 font-mono text-[9px] font-bold uppercase tracking-wider text-[#111111]/65">
        {heading}
      </p>
      <ul className="space-y-1">
        {items.map((item) => {
          const badge = getCandidateBadgeStyle(item.status);
          const StatusIcon = badge.Icon;
          return (
            <li
              key={`${item.kind}-${item.period}-${item.name}`}
              className={[
                "flex flex-wrap items-center justify-between gap-1 border px-2 py-1 font-mono text-[10px] leading-tight",
                badge.rowClassName,
              ].join(" ")}
            >
              <div className="flex min-w-0 items-center gap-1.5">
                <span
                  className={[
                    "inline-flex shrink-0 items-center gap-0.5 border px-1 py-[1px] text-[8px] font-bold uppercase",
                    badge.className,
                  ].join(" ")}
                >
                  <StatusIcon className="h-2 w-2 shrink-0" aria-hidden="true" />
                  {badge.label}
                </span>
                <span className="font-bold text-[#111111]">{item.name}</span>
                {item.kind === "room" && item.isLab && (
                  <span className="border border-[#111111]/40 bg-[#F4F1EA] px-1 text-[8px] font-bold uppercase text-[#111111]/80">
                    LAB
                  </span>
                )}
              </div>
              <span
                className={[
                  "text-[9px]",
                  item.status === "rejected"
                    ? "font-semibold text-[#BE123C]"
                    : item.status === "chosen" || item.status === "kept"
                      ? "font-semibold text-[#111111]"
                      : "text-[#111111]/70",
                ].join(" ")}
              >
                {formatCandidateReason(item.reason)}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function CandidateExplainerDrawer({
  change,
  drawerId,
  isOpen,
  onToggle,
}: {
  change: SlotChangeRecord;
  drawerId: string;
  isOpen: boolean;
  onToggle: () => void;
}) {
  const [selectedPeriod, setSelectedPeriod] = useState<Period | null>(null);

  if (!change.prePatchTimetable || !change.prePatchUnavailable) {
    return null;
  }

  const patch: SlotPatch = change.patch ?? {
    slotId: change.slotId,
    className: change.className,
    subject: change.subject,
    patchType: change.patchType,
    previousPeriod: change.previousPeriod,
    previousFaculty: change.previousFaculty,
    previousRoom: change.previousRoom,
    newPeriod: change.newPeriod,
    newFaculty: change.newFaculty,
    newRoom: change.newRoom,
    reason: change.reason,
  };

  const explanation = explainPatchCandidates(
    patch,
    change.prePatchTimetable,
    change.prePatchUnavailable
  );

  const rejectedCount =
    explanation.teachers.filter((item) => item.status === "rejected").length +
    explanation.rooms.filter((item) => item.status === "rejected").length;

  const activePeriod =
    selectedPeriod &&
    explanation.evaluations.some((ev) => ev.period === selectedPeriod)
      ? selectedPeriod
      : explanation.primaryPeriod;

  const activeEvaluation: PeriodCandidateEvaluation | undefined =
    explanation.evaluations.find((ev) => ev.period === activePeriod) ??
    explanation.evaluations[0];

  return (
    <div className="mt-2 border-t border-[#111111]/20 pt-2">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        aria-controls={drawerId}
        className="flex w-full cursor-pointer items-center justify-between gap-2 border border-[#111111] bg-[#F4F1EA] px-2 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#111111] transition-colors hover:bg-[#EAE5DA]"
      >
        <span className="inline-flex items-center gap-1.5">
          <HelpCircle className="h-3 w-3 shrink-0" aria-hidden="true" />
          Why not others?
          <span className="border border-[#E11D48]/60 bg-[#FFE4E6] px-1 text-[9px] font-bold text-[#BE123C]">
            {rejectedCount} rejected
          </span>
        </span>
        {isOpen ? (
          <ChevronUp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        ) : (
          <ChevronDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        )}
      </button>

      <AnimatePresence initial={false}>
        {isOpen && activeEvaluation && (
          <motion.div
            id={drawerId}
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            className="overflow-hidden"
          >
            <div className="mt-1.5 space-y-2 border-2 border-[#111111] bg-[#F4F1EA] p-2">
              {explanation.originNote && (
                <p className="border border-[#111111]/40 bg-[#FFFDF8] px-2 py-1 font-mono text-[10px] leading-snug text-[#111111]/85">
                  <span className="font-bold text-[#111111]">
                    Original period:{" "}
                  </span>
                  {explanation.originNote}
                </p>
              )}

              {explanation.evaluations.length > 1 && (
                <div
                  className="flex flex-wrap items-center gap-1"
                  role="tablist"
                  aria-label="Evaluated periods"
                >
                  {explanation.evaluations.map((ev) => {
                    const isSelected = ev.period === activeEvaluation.period;
                    const roleLabel =
                      ev.role === "target"
                        ? "TARGET"
                        : ev.role === "origin"
                          ? "ORIGIN"
                          : "LATER";
                    return (
                      <button
                        key={`${ev.role}-${ev.period}`}
                        type="button"
                        role="tab"
                        aria-selected={isSelected}
                        onClick={() => setSelectedPeriod(ev.period)}
                        className={[
                          "cursor-pointer border px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase transition-colors",
                          isSelected
                            ? "border-[#111111] bg-[#111111] text-[#B8F229]"
                            : "border-[#111111]/50 bg-[#FFFDF8] text-[#111111] hover:bg-[#EAE5DA]",
                        ].join(" ")}
                      >
                        {ev.period} · {roleLabel}
                      </button>
                    );
                  })}
                </div>
              )}

              <p className="font-mono text-[9px] font-semibold uppercase tracking-wide text-[#111111]/70">
                {activeEvaluation.summary}
              </p>

              {activeEvaluation.classBlockedBy && (
                <div className="border border-[#E11D48] bg-[#FFE4E6] px-2 py-1 font-mono text-[10px] font-bold text-[#BE123C]">
                  Class clash: {activeEvaluation.classBlockedBy} already scheduled at{" "}
                  {activeEvaluation.period}
                </div>
              )}

              <CandidateList
                heading={`Teachers at ${activeEvaluation.period}`}
                items={activeEvaluation.teachers}
              />
              <CandidateList
                heading={`Rooms & Labs at ${activeEvaluation.period}`}
                items={activeEvaluation.rooms}
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function ReasoningPanel({
  latestCommand,
  commandLog,
  timetable,
}: ReasoningPanelProps) {
  const [historyOpen, setHistoryOpen] = useState(false);
  const [openDrawerKey, setOpenDrawerKey] = useState<string | null>(null);

  const slotLookup = new Map<string, TimetableSlot>();
  for (const slot of timetable) {
    slotLookup.set(slot.id, slot);
  }

  const totalSteps = commandLog.length;
  const activeStepNumber = latestCommand
    ? (() => {
        const idx = commandLog.findIndex((entry) => entry.id === latestCommand.id);
        return idx >= 0 ? idx + 1 : totalSteps;
      })()
    : 0;

  const priorCommands = latestCommand
    ? commandLog.filter((entry) => entry.id !== latestCommand.id).slice().reverse()
    : [];

  return (
    <section
      aria-label="Affected classes and reasoning log"
      className="brutal-card flex flex-col overflow-hidden"
    >
      {/* Panel Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#111111] bg-[#111111] px-3.5 py-2 text-[#FFFDF8]">
        <div className="flex items-center gap-2">
          <Terminal className="h-3.5 w-3.5 shrink-0 text-[#B8F229]" aria-hidden="true" />
          <h2 className="font-mono text-[11px] font-bold tracking-wider">
            What Changed &amp; Why
          </h2>
        </div>

        <div className="flex items-center gap-1.5">
          {latestCommand ? (
            <>
              <span className="border border-[#FFFDF8]/40 bg-[#FFFDF8]/10 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#FFFDF8]">
                Change {String(activeStepNumber).padStart(2, "0")}/{String(totalSteps).padStart(2, "0")}
              </span>
              <span
                title={
                  latestCommand.parserMode === "gemini"
                    ? "Parsed via Smart AI"
                    : latestCommand.fallbackReason || "Parsed via Backup Rules"
                }
                className={[
                  "inline-flex items-center gap-1 border border-[#111111] px-1.5 py-0.5 font-mono text-[10px] font-bold",
                  latestCommand.parserMode === "gemini"
                    ? "bg-[#B8F229] text-[#111111]"
                    : "bg-[#DBEAFE] text-[#1D4ED8]",
                ].join(" ")}
              >
                {latestCommand.parserMode === "gemini" ? (
                  <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
                ) : (
                  <Cpu className="h-2.5 w-2.5" aria-hidden="true" />
                )}
                {latestCommand.parserMode === "gemini" ? "Smart AI" : "Backup Rules"}
              </span>
            </>
          ) : (
            <span className="inline-flex items-center gap-1 border border-[#B8F229]/60 bg-[#B8F229]/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#B8F229]">
              <Activity className="h-2.5 w-2.5" aria-hidden="true" />
              All Clear
            </span>
          )}
        </div>
      </div>

      {/* Body */}
      <div className="p-3.5">
        {!latestCommand ? (
          <div className="border-2 border-dashed border-[#111111]/35 bg-[#F4F1EA] px-3.5 py-5 text-center">
            <p className="font-sans text-sm font-semibold leading-snug text-[#111111]">
              All classes are running as planned. Type any change above to update today&apos;s timetable.
            </p>
            <p className="mt-1.5 font-mono text-[11px] text-[#111111]/70">
              {timetable.length} classes scheduled · 0 changes today.
            </p>
          </div>
        ) : (
          <AnimatePresence mode="wait">
            <motion.div
              key={latestCommand.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.2, ease: "easeOut" }}
              className="space-y-3"
            >
              {/* Command Quote Header */}
              <div className="border-2 border-[#111111] bg-[#F4F1EA] px-3 py-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] font-bold tracking-wider text-[#111111]/60">
                    Change #{activeStepNumber}
                  </span>
                  <span className="font-mono text-[10px] font-bold text-[#111111]/60">
                    {latestCommand.changes.length === 0
                      ? "0 affected"
                      : `${latestCommand.changes.length} ${
                          latestCommand.changes.length === 1 ? "class" : "classes"
                        } affected`}
                  </span>
                </div>
                <p className="mt-1 font-sans text-sm font-semibold leading-snug text-[#111111]">
                  &ldquo;{latestCommand.rawMessage}&rdquo;
                </p>
              </div>

              {/* Preserved Earlier Patches Strip */}
              {latestCommand.preservedSlotIds.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 border-2 border-[#111111] bg-[#B8F229] px-2.5 py-2">
                  <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold tracking-wider text-[#111111]">
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    Kept as fixed:
                  </span>
                  {latestCommand.preservedSlotIds.map((slotId) => {
                    const slot = slotLookup.get(slotId);
                    const label = slot
                      ? `${slot.className} ${slot.subject}`
                      : slotId;
                    return (
                      <span
                        key={slotId}
                        className="border border-[#111111] bg-[#FFFDF8] px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-[#111111]"
                      >
                        {label}
                      </span>
                    );
                  })}
                </div>
              )}

              {/* Changes List or No-Op Card */}
              {latestCommand.changes.length === 0 ? (
                <div className="flex items-start gap-2.5 border-2 border-[#111111] bg-[#B8F229]/25 px-3 py-3">
                  <CheckCircle2
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#111111]"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="font-mono text-xs font-bold tracking-wider text-[#111111]">
                      No classes affected
                    </p>
                    <p className="mt-0.5 font-sans text-xs text-[#111111]/80">
                      All scheduled classes are still running with no clashes; no changes were needed.
                    </p>
                  </div>
                </div>
              ) : (
                <ul className="space-y-2.5">
                  {latestCommand.changes.map((change, index) => {
                    const patchMeta = getPatchBadgeConfig(change.patchType);
                    const repairMeta = getRepairBadgeConfig(change.repairStatus);
                    const PatchIcon = patchMeta.Icon;
                    const RepairIcon = repairMeta.Icon;
                    const isUnsolvable = change.patchType === "unsolvable";

                    return (
                      <motion.li
                        key={`${latestCommand.id}-${change.slotId}`}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{
                          duration: 0.22,
                          delay: index * 0.05,
                          ease: "easeOut",
                        }}
                        className={[
                          "border-2 border-[#111111] shadow-[2px_2px_0px_#111111] overflow-hidden",
                          isUnsolvable ? "hazard-stripe pl-[6px]" : "",
                        ].join(" ")}
                      >
                        <div
                          className={[
                            "p-2.5",
                            patchMeta.rowAccent,
                            isUnsolvable ? "border-l-2 border-[#111111]" : "",
                          ].join(" ")}
                        >
                          {/* Row Header: Class + Subject + Badges */}
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="border border-[#111111] bg-[#111111] px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-[#FFFDF8]">
                                {change.className}
                              </span>
                              <span className="font-sans text-sm font-bold text-[#111111]">
                                {change.subject}
                              </span>
                              {change.isLab && (
                                <span className="inline-flex items-center gap-0.5 border border-[#111111] bg-[#F4F1EA] px-1 py-0.5 font-mono text-[9px] font-bold uppercase text-[#111111]">
                                  <FlaskConical className="h-2.5 w-2.5" aria-hidden="true" />
                                  LAB
                                </span>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-1">
                              <span
                                className={[
                                  "inline-flex items-center gap-1 border border-[#111111] px-1.5 py-0.5 font-mono text-[10px] font-bold",
                                  patchMeta.className,
                                ].join(" ")}
                              >
                                <PatchIcon className="h-2.5 w-2.5" aria-hidden="true" />
                                {patchMeta.label}
                              </span>
                              <span
                                className={[
                                  "inline-flex items-center gap-1 px-1.5 py-0.5 font-mono text-[9px] font-bold",
                                  repairMeta.className,
                                ].join(" ")}
                              >
                                {RepairIcon && (
                                  <RepairIcon className="h-2.5 w-2.5" aria-hidden="true" />
                                )}
                                {repairMeta.label}
                              </span>
                            </div>
                          </div>

                          {/* Exact Before -> After Diff */}
                          <div className="mt-2 flex flex-wrap items-center gap-1.5">
                            <DiffField
                              label="PERIOD"
                              before={change.previousPeriod}
                              after={change.newPeriod}
                              unsolvable={isUnsolvable}
                            />
                            <DiffField
                              label="FACULTY"
                              before={change.previousFaculty}
                              after={change.newFaculty}
                              unsolvable={isUnsolvable}
                            />
                            <DiffField
                              label="ROOM"
                              before={change.previousRoom}
                              after={change.newRoom}
                              unsolvable={isUnsolvable}
                            />
                          </div>

                          {/* Exact Reason String */}
                          <div
                            className={[
                              "mt-2 border-t border-[#111111]/25 pt-1.5 font-mono text-[11px] leading-snug text-[#111111]",
                              isUnsolvable ? "text-[#111111]" : "text-[#111111]/85",
                            ].join(" ")}
                          >
                            <span
                              className={[
                                "font-bold",
                                isUnsolvable ? "text-[#E11D48]" : "text-[#111111]",
                              ].join(" ")}
                            >
                              {isUnsolvable ? "Blocker: " : "Reason: "}
                            </span>
                            {change.reason}
                          </div>

                          {/* Expandable "Why not others?" Candidate Explainer */}
                          <CandidateExplainerDrawer
                            change={change}
                            drawerId={`explainer-${latestCommand.id}-${change.slotId}`}
                            isOpen={
                              openDrawerKey ===
                              `${latestCommand.id}-${change.slotId}`
                            }
                            onToggle={() => {
                              const key = `${latestCommand.id}-${change.slotId}`;
                              setOpenDrawerKey((prev) =>
                                prev === key ? null : key
                              );
                            }}
                          />
                        </div>
                      </motion.li>
                    );
                  })}
                </ul>
              )}

              {/* Collapsible Prior Commands History */}
              {commandLog.length > 1 && (
                <div className="border-t-2 border-[#111111]/20 pt-2">
                  <button
                    type="button"
                    onClick={() => setHistoryOpen((prev) => !prev)}
                    aria-expanded={historyOpen}
                    className="flex w-full items-center justify-between gap-2 border border-[#111111] bg-[#F4F1EA] px-2.5 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#111111] hover:bg-[#EAE5DA] cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <History className="h-3 w-3" aria-hidden="true" />
                      Earlier Changes ({priorCommands.length})
                    </span>
                    {historyOpen ? (
                      <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                  </button>

                  <AnimatePresence initial={false}>
                    {historyOpen && (
                      <motion.ul
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.18 }}
                        className="mt-1.5 max-h-40 space-y-1.5 overflow-y-auto pr-0.5"
                      >
                        {priorCommands.map((entry) => {
                          const entryIndex =
                            commandLog.findIndex((item) => item.id === entry.id) + 1;
                          return (
                            <li
                              key={entry.id}
                              className="border border-[#111111]/40 bg-[#FFFDF8] px-2.5 py-1.5 font-mono text-[10px]"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold text-[#111111]">
                                  #{entryIndex} &ldquo;{entry.rawMessage}&rdquo;
                                </span>
                                <span className="shrink-0 text-[#111111]/60">
                                  {entry.parserMode === "gemini" ? "Smart AI" : "Backup Rules"} ·{" "}
                                  {entry.changes.length}Δ
                                </span>
                              </div>
                            </li>
                          );
                        })}
                      </motion.ul>
                    )}
                  </AnimatePresence>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        )}
      </div>
    </section>
  );
}
