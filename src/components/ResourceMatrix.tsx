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

export interface ResourceHighlight {
  kind: "teacher" | "room";
  name: string;
}

interface ResourceMatrixProps {
  state: TimetableState;
  highlightedResource?: ResourceHighlight | null;
  onHighlightChange?: (resource: ResourceHighlight | null) => void;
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

function isRowHighlighted(
  highlighted: ResourceHighlight | null | undefined,
  kind: "teacher" | "room",
  name: string
): boolean {
  if (!highlighted) return false;
  return (
    highlighted.kind === kind &&
    normalizeName(highlighted.name) === normalizeName(name)
  );
}

function StatusCell({ info }: { info: CellInfo }) {
  return (
    <td className="px-1 py-[3px] text-center align-middle">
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
            "inline-flex h-[19px] w-full min-w-[40px] items-center justify-center font-mono text-[9px] font-bold uppercase tracking-wider transition-colors duration-150",
            getCellClassName(info.status),
          ].join(" ")}
        >
          {info.label}
        </motion.span>
      </AnimatePresence>
    </td>
  );
}

export function ResourceMatrix({
  state,
  highlightedResource = null,
  onHighlightChange,
}: ResourceMatrixProps) {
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
      className="no-print brutal-card overflow-hidden"
    >
      {/* Compact Header */}
      <div className="border-b-2 border-[#111111] bg-[#FFFDF8] px-3 py-2">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex items-baseline gap-2">
            <h2 className="font-sans text-sm font-bold uppercase tracking-tight text-[#111111]">
              Teachers &amp; Rooms
            </h2>
            <span className="font-mono text-[9px] font-bold tracking-wider text-[#FF4F00]">
              Who is free today
            </span>
          </div>
          <div className="flex items-center gap-1">
            {outCellCount > 0 ? (
              <span className="border border-[#111111] bg-[#E11D48] px-1.5 py-0 font-mono text-[9px] font-bold uppercase leading-[1.5] text-[#FFFDF8]">
                {outCellCount} OUT
              </span>
            ) : null}
            <span className="border border-[#111111] bg-[#F4F1EA] px-1.5 py-0 font-mono text-[9px] font-bold uppercase leading-[1.5] text-[#111111]">
              {ALL_TEACHERS.length}F · {ALL_ROOMS.length}R
            </span>
          </div>
        </div>

        {/* Compact Legend */}
        <div
          aria-label="Status legend"
          className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[9px] font-bold uppercase tracking-wider text-[#111111]/80"
        >
          <span className="inline-flex items-center gap-1">
            <span className="inline-block h-2 w-2 border border-[#111111] bg-[#B8F229]" />
            Free
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="inline-block h-2 w-2 border border-[#111111] bg-[#111111]" />
            In Class
          </span>
          <span className="inline-flex items-center gap-1">
            <span
              className="inline-block h-2 w-2 border border-[#111111] bg-[#E11D48]"
              style={{
                backgroundImage:
                  "repeating-linear-gradient(-45deg, rgba(17,17,17,0.22) 0px, rgba(17,17,17,0.22) 2px, transparent 2px, transparent 4px)",
              }}
            />
            Unavailable
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="inline-block h-2 w-2 border border-dashed border-[#111111]/45 bg-[#F4F1EA]" />
            — Not Scheduled
          </span>
        </div>
      </div>

      {/* Compact Matrix Table */}
      <div className="overflow-x-auto bg-[#FFFDF8]">
        <table
          className="w-full min-w-[240px] border-collapse"
          onMouseLeave={() => onHighlightChange?.(null)}
        >
          <thead>
            <tr className="border-b-2 border-[#111111] bg-[#F4F1EA]">
              <th
                scope="col"
                className="px-2.5 py-1 text-left font-mono text-[9px] font-bold uppercase tracking-wider text-[#111111]"
              >
                RESOURCE
              </th>
              {PERIODS.map((period) => (
                <th
                  key={period}
                  scope="col"
                  className="px-1 py-1 text-center font-mono text-[9px] font-bold uppercase tracking-wider text-[#111111]"
                >
                  {period}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {/* Faculty subheader */}
            <tr className="border-b border-[#111111] bg-[#F4F1EA]/80">
              <th
                scope="colgroup"
                colSpan={PERIODS.length + 1}
                className="px-2.5 py-0.5 text-left font-mono text-[8px] font-bold uppercase tracking-widest text-[#111111]/70"
              >
                FACULTY ({teacherRows.length})
              </th>
            </tr>
            {teacherRows.map((row) => {
              const active = isRowHighlighted(
                highlightedResource,
                "teacher",
                row.name
              );
              return (
                <tr
                  key={`teacher-${row.name}`}
                  tabIndex={0}
                  onMouseEnter={() =>
                    onHighlightChange?.({ kind: "teacher", name: row.name })
                  }
                  onFocus={() =>
                    onHighlightChange?.({ kind: "teacher", name: row.name })
                  }
                  onBlur={() => onHighlightChange?.(null)}
                  className={[
                    "cursor-crosshair border-b border-[#111111]/15 transition-colors last:border-b-0 focus:outline-none",
                    active
                      ? "bg-[#FEF3C7] ring-1 ring-inset ring-[#FF4F00]"
                      : "hover:bg-[#FEF3C7]/70",
                  ].join(" ")}
                >
                  <th
                    scope="row"
                    className={[
                      "whitespace-nowrap border-l-[3px] px-2 py-[3px] text-left font-mono text-[10px] font-bold text-[#111111]",
                      active ? "border-l-[#FF4F00]" : "border-l-transparent",
                    ].join(" ")}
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
              );
            })}

            {/* Rooms & Labs subheader */}
            <tr className="border-y border-[#111111] bg-[#F4F1EA]/80">
              <th
                scope="colgroup"
                colSpan={PERIODS.length + 1}
                className="px-2.5 py-0.5 text-left font-mono text-[8px] font-bold uppercase tracking-widest text-[#111111]/70"
              >
                ROOMS &amp; LABS ({roomRows.length})
              </th>
            </tr>
            {roomRows.map((row) => {
              const active = isRowHighlighted(
                highlightedResource,
                "room",
                row.name
              );
              return (
                <tr
                  key={`room-${row.name}`}
                  tabIndex={0}
                  onMouseEnter={() =>
                    onHighlightChange?.({ kind: "room", name: row.name })
                  }
                  onFocus={() =>
                    onHighlightChange?.({ kind: "room", name: row.name })
                  }
                  onBlur={() => onHighlightChange?.(null)}
                  className={[
                    "cursor-crosshair border-b border-[#111111]/15 transition-colors last:border-b-0 focus:outline-none",
                    active
                      ? "bg-[#FEF3C7] ring-1 ring-inset ring-[#FF4F00]"
                      : "hover:bg-[#FEF3C7]/70",
                  ].join(" ")}
                >
                  <th
                    scope="row"
                    className={[
                      "whitespace-nowrap border-l-[3px] px-2 py-[3px] text-left font-mono text-[10px] font-bold text-[#111111]",
                      active ? "border-l-[#FF4F00]" : "border-l-transparent",
                    ].join(" ")}
                  >
                    <span className="inline-flex items-center gap-1">
                      <span>{row.name}</span>
                      {row.isLab ? (
                        <span className="border border-[#111111] bg-[#DBEAFE] px-1 py-0 font-mono text-[7px] font-bold uppercase leading-[1.35] text-[#1D4ED8]">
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
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
