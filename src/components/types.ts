import {
  INITIAL_TIMETABLE,
  type Disruption,
  type PatchType,
  type Period,
  type SlotPatch,
  type TimetableSlot,
  type TimetableState,
  type UnavailableConstraints,
} from "@/lib/data";
import type { ClashVerificationResult } from "@/lib/solver";
import type {
  ParsedDisruption,
  ParseResult,
  ParserMode,
} from "@/lib/fallbackParser";

export type DispatchMode = "live" | "preview";

export interface TimeMachineStep {
  stepIndex: number;
  label: string;
  detail: string;
  disruptionCount: number;
  isLive: boolean;
}

export interface PreviewPlan {
  rawMessage: string;
  parsed: ParseResult;
  proposedState: TimetableState;
  changes: SlotChangeRecord[];
  repairedSlotIds: string[];
  preservedSlotIds: string[];
  verification: ClashVerificationResult;
  notice: string;
  entry: CommandLogEntry;
}

export type RepairStatus = "new" | "repaired" | "preserved";

export interface SlotChangeRecord {
  slotId: string;
  className: string;
  subject: string;
  isLab: boolean;
  patchType: PatchType;
  previousPeriod: Period;
  previousFaculty: string;
  previousRoom: string;
  newPeriod: Period;
  newFaculty: string;
  newRoom: string;
  reason: string;
  repairStatus: RepairStatus;
  patch?: SlotPatch;
  prePatchTimetable?: TimetableSlot[];
  prePatchUnavailable?: UnavailableConstraints;
}

export interface CommandLogEntry {
  id: string;
  rawMessage: string;
  parserMode: ParserMode;
  fallbackReason?: string;
  disruptions: ParsedDisruption[];
  changes: SlotChangeRecord[];
  preservedSlotIds: string[];
  repairedSlotIds: string[];
  timestamp: string;
  notice: string;
}

export interface UndoSnapshot {
  state: TimetableState;
  commandLog: CommandLogEntry[];
  latestNotice: string;
  parserMode: ParserMode | null;
  fallbackReason: string | undefined;
  latestChanges: SlotChangeRecord[];
  latestDisruptionCount: number;
}

export interface BaselineDiffEntry {
  slotId: string;
  changed: boolean;
  patchType?: PatchType;
  previousPeriod?: Period;
  previousFaculty?: string;
  previousRoom?: string;
  periodChanged: boolean;
  facultyChanged: boolean;
  roomChanged: boolean;
}

export interface QuickScenario {
  id: string;
  badge: string;
  label: string;
  prompt: string;
  intent: "swap" | "reschedule" | "repair" | "unsolvable" | "ambiguous";
}

export const QUICK_SCENARIOS: ReadonlyArray<QuickScenario> = [
  {
    id: "patil-after-11",
    badge: "①",
    label: "Patil on leave after 11",
    prompt: "Patil sir is on leave after 11",
    intent: "swap",
  },
  {
    id: "lab2-down",
    badge: "②",
    label: "Lab 2 PCs down today",
    prompt: "Lab 2 PCs are down today",
    intent: "reschedule",
  },
  {
    id: "repair-joshi",
    badge: "③",
    label: "Repair earlier fix (Joshi out)",
    prompt: "Joshi is on leave at 11-12",
    intent: "repair",
  },
  {
    id: "all-labs-down",
    badge: "④",
    label: "Unsolvable (All Labs down)",
    prompt: "Both Lab 1 and Lab 2 are down today",
    intent: "unsolvable",
  },
  {
    id: "ambiguous-someone",
    badge: "⑤",
    label: "Ambiguous input",
    prompt: "Someone is absent",
    intent: "ambiguous",
  },
];

export interface RubricAuditItem {
  number: string;
  requirement: string;
  howToTest: string;
  expectedOutcome: string;
}

export const RUBRIC_ITEMS: ReadonlyArray<RubricAuditItem> = [
  {
    number: "01",
    requirement: "Teacher Absence Auto-Swap",
    howToTest: 'Click scenario ① "Patil on leave after 11"',
    expectedOutcome:
      "SY-B DSA swaps Patil → Joshi at 11-12 in place; Acid Lime SWAPPED card + WHY strip + 0 clashes.",
  },
  {
    number: "02",
    requirement: "Lab / Room Failure Reschedule",
    howToTest: 'Click scenario ② "Lab 2 PCs down today"',
    expectedOutcome:
      "SY-A DBMS Lab moves from 11-12 / Lab 2 → 12-1 / Lab 1 (never earlier, never non-lab room).",
  },
  {
    number: "03",
    requirement: "Chained Repair of Earlier Patch",
    howToTest: 'After ①, click scenario ③ "Repair earlier fix (Joshi out)"',
    expectedOutcome:
      "Previously patched SY-B DSA repairs Joshi → Deshmukh while preserving earlier constraints.",
  },
  {
    number: "04",
    requirement: "Honest Unsolvable Detection",
    howToTest: 'Click scenario ④ "Unsolvable (All Labs down)"',
    expectedOutcome:
      "DBMS Lab gets hazard UNSOLVABLE stamp with exact blocker reason; audit strip flags pulsing Crimson.",
  },
  {
    number: "05",
    requirement: "Ambiguity Guard & Clarification Loop",
    howToTest: 'Click scenario ⑤ "Ambiguous input", then reply "Patil sir after 11"',
    expectedOutcome:
      "Timetable stays untouched while asking a clarifying question; follow-up resolves cleanly.",
  },
  {
    number: "06",
    requirement: "Live Verification, Undo & Student Notice",
    howToTest: 'Audit the 5 live pills below the header, click "Undo Last", or copy the notice slip.',
    expectedOutcome:
      "Every pill computes directly from verifyZeroClashes(); Undo reverts an entire command; Notice covers all changed classes.",
  },
];

export const DISPLAY_CLASSES = ["SY-A", "SY-B"] as const;

export function getBaselineTimetableSlots(): TimetableSlot[] {
  return INITIAL_TIMETABLE.map((slot) => ({
    ...slot,
    status: "scheduled",
  }));
}

export function getBaselineSlotMap(): Map<string, TimetableSlot> {
  const map = new Map<string, TimetableSlot>();
  for (const slot of getBaselineTimetableSlots()) {
    map.set(slot.id, slot);
  }
  return map;
}

export function computeBaselineDiffMap(
  currentTimetable: TimetableSlot[]
): Map<string, BaselineDiffEntry> {
  const baselineMap = getBaselineSlotMap();
  const diffMap = new Map<string, BaselineDiffEntry>();

  for (const slot of currentTimetable) {
    const base = baselineMap.get(slot.id);
    if (!base) {
      diffMap.set(slot.id, {
        slotId: slot.id,
        changed: slot.status !== "scheduled",
        patchType: slot.patchType,
        previousPeriod: slot.previousPeriod,
        previousFaculty: slot.previousFaculty,
        previousRoom: slot.previousRoom,
        periodChanged: false,
        facultyChanged: false,
        roomChanged: false,
      });
      continue;
    }

    const periodChanged = base.period !== slot.period;
    const facultyChanged = base.faculty !== slot.faculty;
    const roomChanged = base.room !== slot.room;
    const changed =
      periodChanged || facultyChanged || roomChanged || slot.status !== "scheduled";

    diffMap.set(slot.id, {
      slotId: slot.id,
      changed,
      patchType: slot.patchType,
      previousPeriod: base.period,
      previousFaculty: base.faculty,
      previousRoom: base.room,
      periodChanged,
      facultyChanged,
      roomChanged,
    });
  }

  return diffMap;
}

export const ALREADY_RECORDED_MESSAGE = "Already recorded, no change.";

export function areAllDisruptionsRecorded(
  unavailable: UnavailableConstraints,
  disruptions: ReadonlyArray<
    Pick<Disruption, "entityType" | "entityName" | "affectedPeriods">
  >
): boolean {
  if (disruptions.length === 0) return false;
  return disruptions.every((disruption) => {
    if (disruption.affectedPeriods.length === 0) return true;
    const bucket =
      disruption.entityType === "teacher"
        ? unavailable.teachers
        : unavailable.rooms;
    const target = disruption.entityName.trim().toLowerCase();
    return disruption.affectedPeriods.every((period) => {
      const list = bucket[period];
      if (!list || list.length === 0) return false;
      return list.some((entry) => entry.trim().toLowerCase() === target);
    });
  });
}

export function formatCombinedNotice(
  changes: SlotChangeRecord[],
  verification: ClashVerificationResult
): string {
  if (changes.length === 0) {
    return [
      "📢 *ClassRescue Schedule Update*",
      "No classes were affected. Existing timetable remains unchanged.",
      verification.valid
        ? "✅ Verified: 0 clashes."
        : `⚠️ Action required: ${verification.unresolvedSlotIds.length} unresolved class(es).`,
    ].join("\n");
  }

  const lines = ["📢 *ClassRescue Schedule Update*"];

  for (const change of changes) {
    const repairPrefix = change.repairStatus === "repaired" ? "[REPAIRED] " : "";

    if (change.patchType === "swapped") {
      const diffs: string[] = [];
      if (change.previousFaculty !== change.newFaculty) {
        diffs.push(`Teacher: ${change.previousFaculty} → ${change.newFaculty}`);
      }
      if (change.previousRoom !== change.newRoom) {
        diffs.push(`Room: ${change.previousRoom} → ${change.newRoom}`);
      }
      if (diffs.length === 0) {
        diffs.push(`Teacher: ${change.newFaculty}, Room: ${change.newRoom}`);
      }
      lines.push(
        `• ${repairPrefix}${change.className} | ${change.subject} | ${change.newPeriod} | ${diffs.join(", ")}`
      );
    } else if (change.patchType === "rescheduled") {
      const teacherText =
        change.previousFaculty !== change.newFaculty
          ? `${change.previousFaculty} → ${change.newFaculty}`
          : change.newFaculty;
      lines.push(
        `• ${repairPrefix}${change.className} | ${change.subject} | Time: ${change.previousPeriod} → ${change.newPeriod} | Room: ${change.previousRoom} → ${change.newRoom} | Teacher: ${teacherText}`
      );
    } else {
      lines.push(
        `• [UNRESOLVED] ${change.className} | ${change.subject} | ${change.previousPeriod} — ${change.reason}`
      );
    }
  }

  const unresolvedCount = changes.filter(
    (change) => change.patchType === "unsolvable"
  ).length;
  const totalUnresolved = verification.unresolvedSlotIds.length;

  if (unresolvedCount > 0 || totalUnresolved > 0) {
    lines.push(
      `⚠️ Action required: ${Math.max(unresolvedCount, totalUnresolved)} class(es) could not be resolved automatically.`
    );
  } else if (verification.valid) {
    lines.push("✅ Verified: 0 clashes.");
  } else {
    lines.push(
      `⚠️ Verification warnings: ${verification.errors.length} issue(s) detected.`
    );
  }

  return lines.join("\n");
}
