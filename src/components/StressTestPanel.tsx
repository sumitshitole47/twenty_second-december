"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FlaskConical,
  MinusCircle,
  Play,
  ShieldAlert,
  ShieldCheck,
  X,
  Zap,
} from "lucide-react";
import {
  createInitialState,
  FREE_ROOMS,
  FREE_TEACHERS,
  PERIODS,
  ROOM_METADATA,
  type Disruption,
  type DisruptionEntityType,
  type Period,
  type SlotPatch,
  type TimetableState,
} from "@/lib/data";
import { resolveDisruption, type SolveResult } from "@/lib/solver";

export type StressTestBaseMode = "baseline" | "current";

export interface StressTestPanelProps {
  isOpen: boolean;
  currentState: TimetableState;
  onClose: () => void;
  onLoadScenario: (disruption: Disruption, baseMode: StressTestBaseMode) => void;
}

type CellVerdict = "FIXED" | "UNSOLVABLE" | "UNAFFECTED";

interface PeriodCellSummary {
  period: Period;
  verdict: CellVerdict;
  patches: SlotPatch[];
  swappedCount: number;
  rescheduledCount: number;
  unsolvableCount: number;
  alreadyDown: boolean;
  inFreePool: boolean;
  hasPreexistingUnsolvable: boolean;
}

interface StressEntityResult {
  key: string;
  entityType: DisruptionEntityType;
  entityName: string;
  isLab: boolean;
  disruption: Disruption;
  result: SolveResult;
  overallVerdict: CellVerdict;
  periodCells: PeriodCellSummary[];
  swappedCount: number;
  rescheduledCount: number;
  unsolvableCount: number;
}

function normalizeName(value: string): string {
  return value.trim().toLowerCase();
}

const FREE_TEACHERS_BY_KEY = new Map<string, readonly Period[]>(
  Object.entries(FREE_TEACHERS).map(([name, periods]) => [
    normalizeName(name),
    periods,
  ])
);

const FREE_ROOMS_BY_KEY = new Map<string, readonly Period[]>(
  Object.entries(FREE_ROOMS).map(([name, info]) => [
    normalizeName(name),
    info.freePeriods,
  ])
);

function isEntityInUnavailable(
  state: TimetableState,
  entityType: DisruptionEntityType,
  entityName: string,
  period: Period
): boolean {
  const bucket =
    entityType === "teacher" ? state.unavailable.teachers : state.unavailable.rooms;
  const list = bucket[period];
  if (!list || list.length === 0) return false;
  const target = normalizeName(entityName);
  return list.some((entry) => normalizeName(entry) === target);
}

function buildTeacherList(currentState: TimetableState): string[] {
  const ordered = ["Patil", "Joshi", "Deshmukh", "Kulkarni"];
  const seen = new Set(ordered.map(normalizeName));
  const baseline = createInitialState();
  const candidates = [
    ...baseline.timetable.map((slot) => slot.faculty),
    ...Object.keys(FREE_TEACHERS),
    ...currentState.timetable.map((slot) => slot.faculty),
  ];

  for (const name of candidates) {
    const trimmed = name.trim();
    if (trimmed && !seen.has(normalizeName(trimmed))) {
      seen.add(normalizeName(trimmed));
      ordered.push(trimmed);
    }
  }

  return ordered;
}

function buildRoomList(
  currentState: TimetableState
): Array<{ name: string; isLab: boolean }> {
  const ordered: Array<{ name: string; isLab: boolean }> = [];
  const seen = new Set<string>();

  const pushRoom = (name: string, isLab: boolean) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const key = normalizeName(trimmed);
    if (seen.has(key)) return;
    seen.add(key);
    ordered.push({ name: trimmed, isLab });
  };

  for (const [name, meta] of Object.entries(ROOM_METADATA)) {
    pushRoom(name, meta.isLab);
  }
  for (const [name, info] of Object.entries(FREE_ROOMS)) {
    pushRoom(name, info.isLab);
  }
  for (const slot of currentState.timetable) {
    const meta = ROOM_METADATA[slot.room];
    pushRoom(slot.room, meta ? meta.isLab : slot.isLab);
  }

  return ordered;
}

function simulateEntity(
  entityType: DisruptionEntityType,
  entityName: string,
  isLab: boolean,
  baseMode: StressTestBaseMode,
  currentState: TimetableState
): StressEntityResult {
  const baseState =
    baseMode === "baseline" ? createInitialState() : currentState;
  const fullDayPeriods: Period[] = [...PERIODS];

  const disruption: Disruption = {
    entityType,
    entityName,
    affectedPeriods: fullDayPeriods,
    rawMessage: `${entityName} is unavailable full day (${fullDayPeriods.join(", ")})`,
  };

  const result = resolveDisruption(baseState, disruption);

  const swappedCount = result.patches.filter(
    (patch) => patch.patchType === "swapped"
  ).length;
  const rescheduledCount = result.patches.filter(
    (patch) => patch.patchType === "rescheduled"
  ).length;
  const unsolvableCount = result.patches.filter(
    (patch) => patch.patchType === "unsolvable"
  ).length;

  const overallVerdict: CellVerdict =
    unsolvableCount > 0
      ? "UNSOLVABLE"
      : result.patches.length > 0
        ? "FIXED"
        : "UNAFFECTED";

  const target = normalizeName(entityName);
  const freePeriods =
    entityType === "teacher"
      ? FREE_TEACHERS_BY_KEY.get(target)
      : FREE_ROOMS_BY_KEY.get(target);

  const periodCells: PeriodCellSummary[] = PERIODS.map((period) => {
    const patches = result.patches.filter(
      (patch) => patch.previousPeriod === period
    );
    const pSwapped = patches.filter((p) => p.patchType === "swapped").length;
    const pRescheduled = patches.filter(
      (p) => p.patchType === "rescheduled"
    ).length;
    const pUnsolvable = patches.filter(
      (p) => p.patchType === "unsolvable"
    ).length;

    const verdict: CellVerdict =
      pUnsolvable > 0
        ? "UNSOLVABLE"
        : patches.length > 0
          ? "FIXED"
          : "UNAFFECTED";

    const hasPreexistingUnsolvable = baseState.timetable.some(
      (slot) =>
        slot.status === "unsolvable" &&
        slot.period === period &&
        normalizeName(entityType === "teacher" ? slot.faculty : slot.room) ===
          target
    );

    return {
      period,
      verdict,
      patches,
      swappedCount: pSwapped,
      rescheduledCount: pRescheduled,
      unsolvableCount: pUnsolvable,
      alreadyDown: isEntityInUnavailable(
        baseState,
        entityType,
        entityName,
        period
      ),
      inFreePool: freePeriods?.includes(period) ?? false,
      hasPreexistingUnsolvable,
    };
  });

  return {
    key: `${entityType}::${target}`,
    entityType,
    entityName,
    isLab,
    disruption,
    result,
    overallVerdict,
    periodCells,
    swappedCount,
    rescheduledCount,
    unsolvableCount,
  };
}

function getVerdictLabel(verdict: CellVerdict): string {
  switch (verdict) {
    case "FIXED":
      return "Covered";
    case "UNSOLVABLE":
      return "No Backup";
    case "UNAFFECTED":
      return "No Impact";
  }
}

function getVerdictBadgeClasses(verdict: CellVerdict): string {
  switch (verdict) {
    case "FIXED":
      return "border-[#111111] bg-[#B8F229] text-[#111111]";
    case "UNSOLVABLE":
      return "border-[#111111] bg-[#E11D48] text-[#FFFDF8]";
    case "UNAFFECTED":
      return "border-[#111111]/40 bg-[#F4F1EA] text-[#111111]/70";
  }
}

function getVerdictShortSublabel(cell: PeriodCellSummary): string {
  if (cell.verdict === "UNSOLVABLE") {
    return cell.unsolvableCount > 1 ? `${cell.unsolvableCount} BLOCK` : "BLOCKED";
  }
  if (cell.verdict === "FIXED") {
    if (cell.swappedCount > 0 && cell.rescheduledCount > 0) return "SWP+MOV";
    if (cell.rescheduledCount > 0) {
      return cell.rescheduledCount > 1 ? `${cell.rescheduledCount} MOV` : "MOVED";
    }
    return cell.swappedCount > 1 ? `${cell.swappedCount} SWP` : "SWAPPED";
  }
  if (cell.hasPreexistingUnsolvable) return "PRE-UNSOLV";
  if (cell.alreadyDown) return "DOWN NOW";
  if (cell.inFreePool) return "FREE POOL";
  return "NO CLASS";
}

function getPatchTypeBadge(patchType: SlotPatch["patchType"]): {
  label: string;
  classes: string;
} {
  switch (patchType) {
    case "swapped":
      return {
        label: "SWAPPED",
        classes: "bg-[#B8F229] text-[#111111]",
      };
    case "rescheduled":
      return {
        label: "RESCHEDULED",
        classes: "bg-[#DBEAFE] text-[#1D4ED8]",
      };
    case "unsolvable":
      return {
        label: "No Backup",
        classes: "bg-[#E11D48] text-[#FFFDF8]",
      };
  }
}

const HAZARD_STRIPE_STYLE = {
  backgroundImage:
    "repeating-linear-gradient(-45deg, rgba(17,17,17,0.18) 0px, rgba(17,17,17,0.18) 4px, transparent 4px, transparent 8px)",
};

export function StressTestPanel({
  isOpen,
  currentState,
  onClose,
  onLoadScenario,
}: StressTestPanelProps) {
  const [baseMode, setBaseMode] = useState<StressTestBaseMode>("baseline");
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [selectedPeriod, setSelectedPeriod] = useState<Period | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  const { teacherRows, roomRows, allRows } = useMemo(() => {
    const teachers = buildTeacherList(currentState);
    const rooms = buildRoomList(currentState);

    const tRows = teachers.map((name) =>
      simulateEntity("teacher", name, false, baseMode, currentState)
    );
    const rRows = rooms.map(({ name, isLab }) =>
      simulateEntity(isLab ? "lab" : "room", name, isLab, baseMode, currentState)
    );

    return {
      teacherRows: tRows,
      roomRows: rRows,
      allRows: [...tRows, ...rRows],
    };
  }, [baseMode, currentState]);

  const counts = useMemo(() => {
    let fixed = 0;
    let unsolvable = 0;
    let unaffected = 0;

    for (const row of allRows) {
      if (row.overallVerdict === "FIXED") fixed += 1;
      else if (row.overallVerdict === "UNSOLVABLE") unsolvable += 1;
      else unaffected += 1;
    }

    return { total: allRows.length, fixed, unsolvable, unaffected };
  }, [allRows]);

  const activeRow = useMemo(() => {
    if (allRows.length === 0) return null;
    if (selectedKey) {
      const match = allRows.find((row) => row.key === selectedKey);
      if (match) return match;
    }
    return (
      allRows.find((row) => row.overallVerdict === "UNSOLVABLE") ??
      allRows.find((row) => row.overallVerdict === "FIXED") ??
      allRows[0]
    );
  }, [allRows, selectedKey]);

  const renderGroupRows = (rows: StressEntityResult[], groupLabel: string) => (
    <>
      <tr className="border-y-2 border-[#111111] bg-[#F4F1EA]">
        <th
          scope="colgroup"
          colSpan={PERIODS.length + 2}
          className="px-3 py-1.5 text-left font-mono text-[10px] font-bold uppercase tracking-widest text-[#111111]/75"
        >
          {groupLabel} ({rows.length})
        </th>
      </tr>
      {rows.map((row) => {
        const isRowSelected = activeRow?.key === row.key;
        return (
          <tr
            key={row.key}
            className={[
              "border-b border-[#111111]/20 transition-colors",
              isRowSelected ? "bg-[#FEF3C7]/60" : "bg-[#FFFDF8] hover:bg-[#F4F1EA]/70",
            ].join(" ")}
          >
            <th
              scope="row"
              className={[
                "whitespace-nowrap px-3 py-2 text-left align-middle font-mono text-xs font-bold text-[#111111]",
                isRowSelected ? "border-l-4 border-l-[#111111]" : "border-l-4 border-l-transparent",
              ].join(" ")}
            >
              <button
                type="button"
                onClick={() => {
                  setSelectedKey(row.key);
                  setSelectedPeriod(null);
                }}
                className="flex items-center gap-1.5 text-left hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111111]"
              >
                <span>{row.entityName}</span>
                {row.isLab ? (
                  <span className="border border-[#111111] bg-[#DBEAFE] px-1 py-0 font-mono text-[9px] font-bold uppercase leading-[1.35] text-[#1D4ED8]">
                    LAB
                  </span>
                ) : null}
              </button>
            </th>

            {row.periodCells.map((cell) => {
              const isCellSelected =
                isRowSelected && selectedPeriod === cell.period;
              return (
                <td key={cell.period} className="px-1.5 py-1.5 text-center align-middle">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedKey(row.key);
                      setSelectedPeriod(cell.period);
                    }}
                    style={
                      cell.verdict === "UNSOLVABLE"
                        ? HAZARD_STRIPE_STYLE
                        : undefined
                    }
                    aria-label={`${row.entityName} at ${cell.period}: ${getVerdictLabel(cell.verdict)}`}
                    className={[
                      "flex min-h-[42px] w-full min-w-[74px] flex-col items-center justify-center border-2 px-1.5 py-1 font-mono leading-tight transition-transform active:translate-y-px",
                      getVerdictBadgeClasses(cell.verdict),
                      isCellSelected
                        ? "ring-2 ring-[#111111] ring-offset-1 shadow-[2px_2px_0px_#111111]"
                        : "hover:-translate-y-0.5 hover:shadow-[2px_2px_0px_#111111]",
                    ].join(" ")}
                  >
                    <span className="text-[10px] font-bold uppercase tracking-wide">
                      {getVerdictLabel(cell.verdict)}
                    </span>
                    <span
                      className={[
                        "mt-0.5 text-[8px] font-bold uppercase tracking-wider",
                        cell.verdict === "UNSOLVABLE"
                          ? "text-[#FFFDF8]/90"
                          : "opacity-75",
                      ].join(" ")}
                    >
                      {getVerdictShortSublabel(cell)}
                    </span>
                  </button>
                </td>
              );
            })}

            <td className="px-2 py-1.5 text-center align-middle">
              <button
                type="button"
                onClick={() => {
                  setSelectedKey(row.key);
                  setSelectedPeriod(null);
                }}
                style={
                  row.overallVerdict === "UNSOLVABLE"
                    ? HAZARD_STRIPE_STYLE
                    : undefined
                }
                aria-label={`${row.entityName} full-day verdict: ${getVerdictLabel(row.overallVerdict)}`}
                className={[
                  "inline-flex min-h-[42px] w-full min-w-[88px] flex-col items-center justify-center border-2 px-2 py-1 font-mono shadow-[2px_2px_0px_#111111] transition-transform hover:-translate-y-0.5",
                  getVerdictBadgeClasses(row.overallVerdict),
                  isRowSelected && selectedPeriod === null
                    ? "ring-2 ring-[#111111] ring-offset-1"
                    : "",
                ].join(" ")}
              >
                <span className="text-[10px] font-bold uppercase tracking-wider">
                  {getVerdictLabel(row.overallVerdict)}
                </span>
                <span className="mt-0.5 text-[8px] font-bold uppercase opacity-80">
                  {row.result.patches.length === 0
                    ? "0 SLOTS"
                    : `${row.result.patches.length} ${
                        row.result.patches.length === 1 ? "SLOT" : "SLOTS"
                      }`}
                </span>
              </button>
            </td>
          </tr>
        );
      })}
    </>
  );

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="stresstest-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16, ease: "easeOut" }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111111]/65 p-3 sm:p-5 print:hidden"
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-labelledby="stresstest-modal-title"
        >
          <motion.div
            key="stresstest-dialog"
            initial={{ opacity: 0, scale: 0.95, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8 }}
            transition={{ type: "spring", stiffness: 360, damping: 28 }}
            className="brutal-card relative flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden bg-[#FFFDF8]"
            onClick={(event) => event.stopPropagation()}
          >
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#111111] bg-[#FFFDF8] px-4 py-3 sm:px-5">
              <div>
                <h2
                  id="stresstest-modal-title"
                  className="flex items-center gap-2 font-sans text-xl font-bold uppercase tracking-tight text-[#111111]"
                >
                  <Zap className="h-4 w-4 text-[#FF4F00]" aria-hidden="true" />
                  <span>Backup Readiness Check</span>
                </h2>
                <p className="mt-0.5 font-mono text-[11px] text-[#111111]/75">
                  Checks if today&apos;s classes can still run if any one teacher or room becomes unavailable.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {/* Base mode segmented toggle */}
                <div
                  role="group"
                  aria-label="Timetable to check"
                  className="inline-flex border-2 border-[#111111] bg-[#F4F1EA] shadow-[2px_2px_0px_#111111]"
                >
                  <button
                    type="button"
                    aria-pressed={baseMode === "baseline"}
                    onClick={() => setBaseMode("baseline")}
                    className={[
                      "px-3 py-1.5 font-mono text-[11px] font-bold uppercase tracking-wide transition-colors",
                      baseMode === "baseline"
                        ? "bg-[#111111] text-[#B8F229]"
                        : "bg-[#F4F1EA] text-[#111111] hover:bg-[#FFFDF8]",
                    ].join(" ")}
                  >
                    Original Timetable
                  </button>
                  <button
                    type="button"
                    aria-pressed={baseMode === "current"}
                    onClick={() => setBaseMode("current")}
                    className={[
                      "border-l-2 border-[#111111] px-3 py-1.5 font-mono text-[11px] font-bold uppercase tracking-wide transition-colors",
                      baseMode === "current"
                        ? "bg-[#111111] text-[#B8F229]"
                        : "bg-[#F4F1EA] text-[#111111] hover:bg-[#FFFDF8]",
                    ].join(" ")}
                  >
                    Current Timetable ({currentState.history.length})
                  </button>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close backup readiness check"
                  className="brutal-btn-sm inline-flex h-9 w-9 shrink-0 items-center justify-center bg-[#FFFDF8] text-[#111111] hover:bg-[#FF4F00] hover:text-[#FFFDF8]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Summary KPI bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#111111] bg-[#F4F1EA] px-4 py-2 sm:px-5">
              <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] font-bold uppercase">
                <span className="border-2 border-[#111111] bg-[#FFFDF8] px-2 py-0.5 text-[#111111]">
                  {counts.total} FULL-DAY TESTS
                </span>
                <span className="inline-flex items-center gap-1 border-2 border-[#111111] bg-[#B8F229] px-2 py-0.5 text-[#111111]">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  {counts.fixed} Covered
                </span>
                <span className="inline-flex items-center gap-1 border-2 border-[#111111] bg-[#E11D48] px-2 py-0.5 text-[#FFFDF8]">
                  <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                  {counts.unsolvable} No Backup
                </span>
                <span className="inline-flex items-center gap-1 border-2 border-[#111111] bg-[#FFFDF8] px-2 py-0.5 text-[#111111]/75">
                  <MinusCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  {counts.unaffected} No Impact
                </span>
              </div>

              <p className="font-mono text-[10px] font-bold text-[#111111]/70">
                {baseMode === "baseline"
                  ? "Tests against the original morning timetable · Full day (10-11, 11-12, 12-1)"
                  : `Tests on top of today's changes so far (${currentState.history.length} ${
                      currentState.history.length === 1
                        ? "change"
                        : "changes"
                    })`}
              </p>
            </div>

            {/* Main content: Heatmap Grid + Detail Inspector */}
            <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-12">
              {/* Left: Heatmap Table */}
              <div className="border-b-2 border-[#111111] bg-[#FFFDF8] lg:col-span-7 lg:overflow-y-auto lg:border-r-2 lg:border-b-0">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse">
                    <thead className="sticky top-0 z-10 border-b-2 border-[#111111] bg-[#111111] text-[#FFFDF8]">
                      <tr>
                        <th
                          scope="col"
                          className="px-3 py-2 text-left font-mono text-[10px] font-bold uppercase tracking-wider"
                        >
                          ENTITY
                        </th>
                        {PERIODS.map((period) => (
                          <th
                            key={period}
                            scope="col"
                            className="px-1.5 py-2 text-center font-mono text-[10px] font-bold uppercase tracking-wider"
                          >
                            {period}
                          </th>
                        ))}
                        <th
                          scope="col"
                          className="px-2 py-2 text-center font-mono text-[10px] font-bold uppercase tracking-wider"
                        >
                          FULL DAY
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {renderGroupRows(teacherRows, "FACULTY")}
                      {renderGroupRows(roomRows, "ROOMS & LABS")}
                    </tbody>
                  </table>
                </div>
                <p className="border-t border-[#111111]/20 bg-[#F4F1EA]/70 px-3 py-2 font-mono text-[10px] text-[#111111]/70">
                  Every row runs the schedule checker{" "}
                  for the full day (<span className="font-bold">{PERIODS.join(", ")}</span>)
                  without mutating the live board. Click any cell to inspect patch &amp; blocker details.
                </p>
              </div>

              {/* Right: Click-to-Inspect Detail Panel */}
              <div className="flex flex-col bg-[#F4F1EA] lg:col-span-5 lg:overflow-y-auto">
                {activeRow ? (
                  <div className="flex flex-1 flex-col gap-3 p-4">
                    {/* Selected entity header */}
                    <div className="brutal-card-sm bg-[#FFFDF8] p-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="border border-[#111111] bg-[#111111] px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase text-[#FFFDF8]">
                              {activeRow.entityType}
                            </span>
                            <span className="border border-[#111111] bg-[#F4F1EA] px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase text-[#111111]">
                              FULL DAY · {PERIODS.join(", ")}
                            </span>
                          </div>
                          <h3 className="mt-1.5 font-sans text-lg font-bold tracking-tight text-[#111111]">
                            {activeRow.entityName} Down
                          </h3>
                        </div>

                        <span
                          style={
                            activeRow.overallVerdict === "UNSOLVABLE"
                              ? HAZARD_STRIPE_STYLE
                              : undefined
                          }
                          className={[
                            "inline-flex shrink-0 items-center border-2 border-[#111111] px-2.5 py-1 font-mono text-[11px] font-bold uppercase shadow-[2px_2px_0px_#111111]",
                            getVerdictBadgeClasses(activeRow.overallVerdict),
                          ].join(" ")}
                        >
                          {getVerdictLabel(activeRow.overallVerdict)}
                        </span>
                      </div>

                      {selectedPeriod ? (
                        <div className="mt-2 flex items-center justify-between gap-2 border-t border-[#111111]/20 pt-2">
                          <span className="font-mono text-[10px] font-bold uppercase text-[#1D4ED8]">
                            FOCUSED PERIOD: {selectedPeriod}
                          </span>
                          <button
                            type="button"
                            onClick={() => setSelectedPeriod(null)}
                            className="font-mono text-[10px] font-bold uppercase underline hover:text-[#FF4F00]"
                          >
                            Show All
                          </button>
                        </div>
                      ) : null}
                    </div>

                    {/* Verification status card */}
                    <div className="brutal-card-sm bg-[#FFFDF8] p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#111111]/70">
                          VERIFY ZERO CLASHES
                        </span>
                        {activeRow.result.verification.valid ? (
                          <span className="inline-flex items-center gap-1 border border-[#111111] bg-[#B8F229] px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-[#111111]">
                            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                            VALID · 0 CLASHES
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 border border-[#111111] bg-[#E11D48] px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-[#FFFDF8]">
                            <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                            {activeRow.result.verification.unresolvedSlotIds.length}{" "}
                            UNRESOLVED
                          </span>
                        )}
                      </div>

                      <div className="mt-2 flex flex-wrap gap-1.5 font-mono text-[9px] font-bold uppercase">
                        {[
                          {
                            label: "TEACHER",
                            ok: activeRow.result.verification.checks.teacherClash,
                          },
                          {
                            label: "CLASS",
                            ok: activeRow.result.verification.checks.classClash,
                          },
                          {
                            label: "ROOM",
                            ok: activeRow.result.verification.checks.roomClash,
                          },
                          {
                            label: "LAB",
                            ok: activeRow.result.verification.checks.labConstraint,
                          },
                          {
                            label: "AVAIL",
                            ok: activeRow.result.verification.checks
                              .availabilityConstraint,
                          },
                        ].map((check) => (
                          <span
                            key={check.label}
                            className={[
                              "border border-[#111111] px-1.5 py-0.5",
                              check.ok
                                ? "bg-[#B8F229] text-[#111111]"
                                : "bg-[#E11D48] text-[#FFFDF8]",
                            ].join(" ")}
                          >
                            {check.ok ? "✓" : "✕"} {check.label}
                          </span>
                        ))}
                      </div>

                      {activeRow.result.verification.errors.length > 0 ? (
                        <ul className="mt-2 space-y-1 border-t border-[#111111]/20 pt-2">
                          {activeRow.result.verification.errors.map((err, idx) => (
                            <li
                              key={`${activeRow.key}-err-${idx}`}
                              className="font-mono text-[10px] leading-snug text-[#E11D48]"
                            >
                              • {err}
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </div>

                    {/* Exact patch / blocker breakdown */}
                    <div className="space-y-2">
                      <h4 className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#111111]/75">
                        SOLVER PATCHES &amp; BLOCKERS (
                        {activeRow.result.patches.length})
                      </h4>

                      {activeRow.result.patches.length === 0 ? (
                        <div className="border-2 border-dashed border-[#111111]/40 bg-[#FFFDF8] p-3 font-mono text-[11px] text-[#111111]/80">
                          No active scheduled classes depend on{" "}
                          <span className="font-bold">{activeRow.entityName}</span>{" "}
                          in the {baseMode === "baseline" ? "baseline" : "current"}{" "}
                          timetable.
                          {activeRow.periodCells.some((c) => c.inFreePool) ? (
                            <p className="mt-1.5 text-[10px] text-[#111111]/65">
                              Note: {activeRow.entityName} is part of the backup
                              free pool — losing it reduces spare capacity for
                              subsequent disruptions.
                            </p>
                          ) : null}
                          {activeRow.periodCells.some(
                            (c) => c.hasPreexistingUnsolvable
                          ) ? (
                            <p className="mt-1.5 text-[10px] font-bold text-[#E11D48]">
                              Warning: An existing slot referencing{" "}
                              {activeRow.entityName} is already marked unsolvable
                              in the current state.
                            </p>
                          ) : null}
                        </div>
                      ) : (
                        activeRow.result.patches.map((patch) => {
                          const badge = getPatchTypeBadge(patch.patchType);
                          const isFocused =
                            selectedPeriod === null ||
                            patch.previousPeriod === selectedPeriod;
                          return (
                            <div
                              key={`${activeRow.key}-${patch.slotId}`}
                              className={[
                                "border-2 border-[#111111] bg-[#FFFDF8] p-3 shadow-[2px_2px_0px_#111111] transition-opacity",
                                isFocused ? "opacity-100" : "opacity-55",
                              ].join(" ")}
                            >
                              {patch.patchType === "unsolvable" ? (
                                <div className="hazard-stripe -mx-3 -mt-3 mb-2.5 h-2 border-b-2 border-[#111111]" />
                              ) : null}
                              <div className="flex flex-wrap items-center justify-between gap-1.5">
                                <span className="font-sans text-sm font-bold text-[#111111]">
                                  {patch.className} · {patch.subject}
                                </span>
                                <span
                                  className={`border border-[#111111] px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase ${badge.classes}`}
                                >
                                  {badge.label}
                                </span>
                              </div>

                              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 font-mono text-[10px] font-semibold text-[#111111]">
                                <span className="border border-[#111111]/30 bg-[#F4F1EA] px-1.5 py-0.5">
                                  {patch.previousPeriod} · {patch.previousFaculty} ·{" "}
                                  {patch.previousRoom}
                                </span>
                                {patch.patchType !== "unsolvable" ? (
                                  <>
                                    <ArrowRight
                                      className="h-3 w-3 shrink-0"
                                      aria-hidden="true"
                                    />
                                    <span className="border border-[#111111] bg-[#B8F229] px-1.5 py-0.5 font-bold">
                                      {patch.newPeriod} · {patch.newFaculty} ·{" "}
                                      {patch.newRoom}
                                    </span>
                                  </>
                                ) : null}
                              </div>

                              <p className="mt-2 font-mono text-[10px] leading-relaxed text-[#111111]/85">
                                {patch.reason}
                              </p>
                            </div>
                          );
                        })
                      )}
                    </div>

                    {/* Action: Load into Board */}
                    <div className="mt-auto border-t-2 border-[#111111] pt-3">
                      <button
                        type="button"
                        onClick={() =>
                          onLoadScenario(activeRow.disruption, baseMode)
                        }
                        className="brutal-btn flex w-full items-center justify-center gap-2 bg-[#FF4F00] px-4 py-2.5 font-mono text-xs font-bold uppercase tracking-wider text-[#FFFDF8] hover:bg-[#111111]"
                      >
                        <Play className="h-4 w-4" aria-hidden="true" />
                        <span>Load into Board</span>
                      </button>
                      <p className="mt-1.5 text-center font-mono text-[10px] text-[#111111]/70">
                        {baseMode === "baseline"
                          ? `Resets to Baseline, then applies ${activeRow.entityName} full-day failure.`
                          : `Applies ${activeRow.entityName} full-day failure on top of Current Timetable.`}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center font-mono text-xs text-[#111111]/70">
                    <FlaskConical className="h-6 w-6" aria-hidden="true" />
                    <p>No entities available for backup check.</p>
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
