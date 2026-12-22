"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  FREE_ROOMS,
  FREE_TEACHERS,
  INITIAL_TIMETABLE,
  PERIODS,
  ROOM_METADATA,
  type Period,
  type TimetableSlot,
  type TimetableState,
} from "@/lib/data";

interface ResourceMatrixProps {
  state: TimetableState;
}

type CellStatus = "OUT" | "BUSY" | "FREE" | "UNLISTED";

interface CellInfo {
  status: CellStatus;
  label: string;
  title: string;
}

function normalizeName(value: string): string {
  return value.trim().toLowerCase();
}

const ALL_TEACHERS: readonly string[] = (() => {
  const ordered = ["Patil", "Joshi", "Deshmukh", "Kulkarni"];
  const seen = new Set(ordered.map(normalizeName));
  const sources = [
    ...INITIAL_TIMETABLE.map((slot) => slot.faculty),
    ...Object.keys(FREE_TEACHERS),
  ];

  for (const name of sources) {
    const trimmed = name.trim();
    if (trimmed && !seen.has(normalizeName(trimmed))) {
      seen.add(normalizeName(trimmed));
      ordered.push(trimmed);
    }
  }

  return ordered;
})();

const ALL_ROOMS: ReadonlyArray<{ name: string; isLab: boolean }> = Object.keys(
  ROOM_METADATA
).map((name) => ({
  name,
  isLab: ROOM_METADATA[name]?.isLab ?? FREE_ROOMS[name]?.isLab ?? false,
}));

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

function formatSlotTooltip(
  kind: "teacher" | "room",
  slots: TimetableSlot[]
): string {
  return slots
    .map((slot) =>
      kind === "teacher"
        ? `${slot.className} ${slot.subject} (${slot.room})`
        : `${slot.className} ${slot.subject} (${slot.faculty})`
    )
    .join(", ");
}

function resolveCellStatus(
  kind: "teacher" | "room",
  resourceName: string,
  period: Period,
  state: TimetableState
): CellInfo {
  const target = normalizeName(resourceName);

  // 1. Unavailable overrides everything -> OUT
  const unavailableList =
    kind === "teacher"
      ? state.unavailable.teachers[period]
      : state.unavailable.rooms[period];

  if (unavailableList?.some((entry) => normalizeName(entry) === target)) {
    return {
      status: "OUT",
      label: "OUT",
      title: `${resourceName} unavailable (${period})`,
    };
  }

  // 2. Active non-unsolvable timetable assignment -> BUSY
  const assignedSlots = state.timetable.filter(
    (slot) =>
      slot.status !== "unsolvable" &&
      slot.period === period &&
      normalizeName(kind === "teacher" ? slot.faculty : slot.room) === target
  );

  if (assignedSlots.length > 0) {
    return {
      status: "BUSY",
      label: "BUSY",
      title: formatSlotTooltip(kind, assignedSlots),
    };
  }

  // 3. Explicitly listed in FREE_TEACHERS / FREE_ROOMS -> FREE
  const freePeriods =
    kind === "teacher"
      ? FREE_TEACHERS_BY_KEY.get(target)
      : FREE_ROOMS_BY_KEY.get(target);

  if (freePeriods?.includes(period)) {
    return {
      status: "FREE",
      label: "FREE",
      title: `${resourceName} free (${period})`,
    };
  }

  // 4. Otherwise unlisted -> em-dash (never assume FREE)
  return {
    status: "UNLISTED",
    label: "—",
    title: `${resourceName} unlisted (${period}) — not marked free or occupied`,
  };
}

function getCellClassName(status: CellStatus): string {
  switch (status) {
    case "OUT":
      return "border border-[#111111] bg-[#E11D48] text-[#FFFDF8] shadow-[1px_1px_0px_#111111]";
    case "BUSY":
      return "border border-[#111111] bg-[#111111] text-[#FFFDF8]";
    case "FREE":
      return "border border-[#111111] bg-[#B8F229] text-[#111111]";
    case "UNLISTED":
      return "border border-dashed border-[#111111]/30 bg-[#F4F1EA] text-[#111111]/50";
  }
}

function StatusCell({ info }: { info: CellInfo }) {
  return (
    <td className="px-1.5 py-1.5 text-center align-middle">
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={info.status}
          initial={{ opacity: 0.65, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0.65, scale: 0.9 }}
          transition={{ duration: 0.14 }}
          title={info.title}
          aria-label={info.title}
          style={
            info.status === "OUT"
              ? {
                  backgroundImage:
                    "repeating-linear-gradient(-45deg, rgba(17,17,17,0.18) 0px, rgba(17,17,17,0.18) 4px, transparent 4px, transparent 8px)",
                }
              : undefined
          }
          className={[
            "inline-flex h-6 w-full min-w-[44px] items-center justify-center font-mono text-[10px] font-bold uppercase tracking-wider transition-colors duration-150",
            getCellClassName(info.status),
          ].join(" ")}
        >
          {info.label}
        </motion.span>
      </AnimatePresence>
    </td>
  );
}

export function ResourceMatrix({ state }: ResourceMatrixProps) {
  const teacherRows = ALL_TEACHERS.map((name) => ({
    name,
    cells: PERIODS.map((period) => ({
      period,
      info: resolveCellStatus("teacher", name, period, state),
    })),
  }));

  const roomRows = ALL_ROOMS.map(({ name, isLab }) => ({
    name,
    isLab,
    cells: PERIODS.map((period) => ({
      period,
      info: resolveCellStatus("room", name, period, state),
    })),
  }));

  const outCellCount =
    teacherRows.reduce(
      (sum, row) => sum + row.cells.filter((c) => c.info.status === "OUT").length,
      0
    ) +
    roomRows.reduce(
      (sum, row) => sum + row.cells.filter((c) => c.info.status === "OUT").length,
      0
    );

  return (
    <section
      aria-label="Resource availability matrix"
      className="brutal-card overflow-hidden"
    >
      {/* Header */}
      <div className="border-b-2 border-[#111111] bg-[#FFFDF8] px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-[#111111]">
              RESOURCE MATRIX
            </h2>
            <p className="mt-0.5 font-mono text-[10px] uppercase text-[#111111]/60">
              LIVE FACULTY &amp; ROOM STATUS
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {outCellCount > 0 ? (
              <span className="border border-[#111111] bg-[#E11D48] px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-[#FFFDF8]">
                {outCellCount} OUT
              </span>
            ) : null}
            <span className="border border-[#111111] bg-[#F4F1EA] px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-[#111111]">
              {ALL_TEACHERS.length}F · {ALL_ROOMS.length}R
            </span>
          </div>
        </div>

        {/* Legend */}
        <div
          aria-label="Status legend"
          className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 font-mono text-[9px] font-bold uppercase tracking-wider text-[#111111]/80"
        >
          <span className="inline-flex items-center gap-1">
            <span className="inline-block h-2.5 w-2.5 border border-[#111111] bg-[#B8F229]" />
            FREE
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="inline-block h-2.5 w-2.5 border border-[#111111] bg-[#111111]" />
            BUSY
          </span>
          <span className="inline-flex items-center gap-1">
            <span
              className="inline-block h-2.5 w-2.5 border border-[#111111] bg-[#E11D48]"
              style={{
                backgroundImage:
                  "repeating-linear-gradient(-45deg, rgba(17,17,17,0.22) 0px, rgba(17,17,17,0.22) 2px, transparent 2px, transparent 4px)",
              }}
            />
            OUT
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="inline-block h-2.5 w-2.5 border border-dashed border-[#111111]/45 bg-[#F4F1EA]" />
            — UNLISTED
          </span>
        </div>
      </div>

      {/* Matrix table */}
      <div className="overflow-x-auto bg-[#FFFDF8]">
        <table className="w-full min-w-[260px] border-collapse">
          <thead>
            <tr className="border-b-2 border-[#111111] bg-[#F4F1EA]">
              <th
                scope="col"
                className="px-3 py-2 text-left font-mono text-[10px] font-bold uppercase tracking-wider text-[#111111]"
              >
                RESOURCE
              </th>
              {PERIODS.map((period) => (
                <th
                  key={period}
                  scope="col"
                  className="px-1.5 py-2 text-center font-mono text-[10px] font-bold uppercase tracking-wider text-[#111111]"
                >
                  {period}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {/* Faculty subheader */}
            <tr className="border-b border-[#111111] bg-[#F4F1EA]/70">
              <th
                scope="colgroup"
                colSpan={PERIODS.length + 1}
                className="px-3 py-1 text-left font-mono text-[9px] font-bold uppercase tracking-widest text-[#111111]/70"
              >
                FACULTY
              </th>
            </tr>
            {teacherRows.map((row) => (
              <tr
                key={`teacher-${row.name}`}
                className="border-b border-[#111111]/15 last:border-b-0"
              >
                <th
                  scope="row"
                  className="whitespace-nowrap px-3 py-1.5 text-left font-mono text-[11px] font-semibold text-[#111111]"
                >
                  {row.name}
                </th>
                {row.cells.map((cell) => (
                  <StatusCell
                    key={`teacher-${row.name}-${cell.period}`}
                    info={cell.info}
                  />
                ))}
              </tr>
            ))}

            {/* Rooms & Labs subheader */}
            <tr className="border-y border-[#111111] bg-[#F4F1EA]/70">
              <th
                scope="colgroup"
                colSpan={PERIODS.length + 1}
                className="px-3 py-1 text-left font-mono text-[9px] font-bold uppercase tracking-widest text-[#111111]/70"
              >
                ROOMS &amp; LABS
              </th>
            </tr>
            {roomRows.map((row) => (
              <tr
                key={`room-${row.name}`}
                className="border-b border-[#111111]/15 last:border-b-0"
              >
                <th
                  scope="row"
                  className="whitespace-nowrap px-3 py-1.5 text-left font-mono text-[11px] font-semibold text-[#111111]"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <span>{row.name}</span>
                    {row.isLab ? (
                      <span className="border border-[#111111] bg-[#DBEAFE] px-1 py-0 font-mono text-[8px] font-bold uppercase leading-[1.3] text-[#1D4ED8]">
                        LAB
                      </span>
                    ) : null}
                  </span>
                </th>
                {row.cells.map((cell) => (
                  <StatusCell
                    key={`room-${row.name}-${cell.period}`}
                    info={cell.info}
                  />
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
