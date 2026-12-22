import {
  Disruption,
  FREE_ROOMS,
  FREE_TEACHERS,
  PERIODS,
  Period,
  ROOM_METADATA,
  SlotPatch,
  TimetableSlot,
  TimetableState,
  UnavailableConstraints,
} from "./data";

export interface ClashVerificationChecks {
  /** True when no teacher teaches 2+ solved slots in the same period. */
  teacherClash: boolean;
  /** True when no class has 2+ solved slots in the same period. */
  classClash: boolean;
  /** True when no room hosts 2+ solved slots in the same period. */
  roomClash: boolean;
  /** True when every solved lab session is assigned to a lab room. */
  labConstraint: boolean;
  /** True when no solved slot uses an unavailable teacher or room in its period. */
  availabilityConstraint: boolean;
}

export interface ClashVerificationResult {
  /** True only when all 5 checks pass AND there are zero unresolved (unsolvable) slots. */
  valid: boolean;
  checks: ClashVerificationChecks;
  unresolvedSlotIds: string[];
  errors: string[];
}

export interface SolveResult {
  state: TimetableState;
  changedSlotIds: string[];
  patches: SlotPatch[];
  verification: ClashVerificationResult;
  notice: string;
}

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

function cloneUnavailable(unavailable: UnavailableConstraints): UnavailableConstraints {
  const teachers: Partial<Record<Period, string[]>> = {};
  const rooms: Partial<Record<Period, string[]>> = {};

  for (const period of PERIODS) {
    if (unavailable.teachers[period]?.length) {
      teachers[period] = [...unavailable.teachers[period]!];
    }
    if (unavailable.rooms[period]?.length) {
      rooms[period] = [...unavailable.rooms[period]!];
    }
  }

  return { teachers, rooms };
}

function cloneTimetable(timetable: TimetableSlot[]): TimetableSlot[] {
  return timetable.map((slot) => ({ ...slot }));
}

function isResourceUnavailable(
  list: string[] | undefined,
  entityName: string
): boolean {
  if (!list || list.length === 0) return false;
  const target = normalize(entityName);
  return list.some((entry) => normalize(entry) === target);
}

function addUnavailable(
  target: Partial<Record<Period, string[]>>,
  period: Period,
  entityName: string
): void {
  const existing = target[period] ?? [];
  if (!isResourceUnavailable(existing, entityName)) {
    target[period] = [...existing, entityName.trim()];
  }
}

function isRoomLab(roomName: string): boolean {
  const exact = ROOM_METADATA[roomName];
  if (exact) return exact.isLab;

  const target = normalize(roomName);
  for (const [name, meta] of Object.entries(ROOM_METADATA)) {
    if (normalize(name) === target) {
      return meta.isLab;
    }
  }
  return false;
}

function isTeacherFreePool(teacher: string, period: Period): boolean {
  const exact = FREE_TEACHERS[teacher];
  if (exact) return exact.includes(period);

  const target = normalize(teacher);
  for (const [name, freePeriods] of Object.entries(FREE_TEACHERS)) {
    if (normalize(name) === target) {
      return freePeriods.includes(period);
    }
  }
  return false;
}

function isTeacherOccupied(
  timetable: TimetableSlot[],
  teacher: string,
  period: Period,
  excludeSlotId: string
): boolean {
  const target = normalize(teacher);
  return timetable.some(
    (slot) =>
      slot.id !== excludeSlotId &&
      slot.status !== "unsolvable" &&
      slot.period === period &&
      normalize(slot.faculty) === target
  );
}

function isRoomOccupied(
  timetable: TimetableSlot[],
  room: string,
  period: Period,
  excludeSlotId: string
): boolean {
  const target = normalize(room);
  return timetable.some(
    (slot) =>
      slot.id !== excludeSlotId &&
      slot.status !== "unsolvable" &&
      slot.period === period &&
      normalize(slot.room) === target
  );
}

function isClassOccupied(
  timetable: TimetableSlot[],
  className: string,
  period: Period,
  excludeSlotId: string
): boolean {
  const target = normalize(className);
  return timetable.some(
    (slot) =>
      slot.id !== excludeSlotId &&
      slot.status !== "unsolvable" &&
      slot.period === period &&
      normalize(slot.className) === target
  );
}

function getCandidateTeachersForPeriod(
  slot: TimetableSlot,
  period: Period,
  timetable: TimetableSlot[],
  unavailable: UnavailableConstraints,
  preferCurrent: boolean
): string[] {
  const candidates: string[] = [];

  if (
    preferCurrent &&
    !isResourceUnavailable(unavailable.teachers[period], slot.faculty) &&
    !isTeacherOccupied(timetable, slot.faculty, period, slot.id) &&
    (period === slot.period || isTeacherFreePool(slot.faculty, period))
  ) {
    candidates.push(slot.faculty);
  }

  for (const [teacher, freePeriods] of Object.entries(FREE_TEACHERS)) {
    if (candidates.some((c) => normalize(c) === normalize(teacher))) continue;
    if (!freePeriods.includes(period)) continue;
    if (isResourceUnavailable(unavailable.teachers[period], teacher)) continue;
    if (isTeacherOccupied(timetable, teacher, period, slot.id)) continue;
    candidates.push(teacher);
  }

  return candidates;
}

function getCandidateRoomsForPeriod(
  slot: TimetableSlot,
  period: Period,
  timetable: TimetableSlot[],
  unavailable: UnavailableConstraints,
  preferCurrent: boolean
): string[] {
  const candidates: string[] = [];

  if (
    preferCurrent &&
    isRoomLab(slot.room) === slot.isLab &&
    !isResourceUnavailable(unavailable.rooms[period], slot.room) &&
    !isRoomOccupied(timetable, slot.room, period, slot.id) &&
    (period === slot.period ||
      (FREE_ROOMS[slot.room]?.freePeriods.includes(period) ?? false))
  ) {
    candidates.push(slot.room);
  }

  for (const [room, info] of Object.entries(FREE_ROOMS)) {
    if (candidates.some((c) => normalize(c) === normalize(room))) continue;
    if (info.isLab !== slot.isLab) continue;
    if (!info.freePeriods.includes(period)) continue;
    if (isResourceUnavailable(unavailable.rooms[period], room)) continue;
    if (isRoomOccupied(timetable, room, period, slot.id)) continue;
    candidates.push(room);
  }

  return candidates;
}

function buildUnsolvableReason(
  slot: TimetableSlot,
  unavailable: UnavailableConstraints,
  teacherUnavailable: boolean,
  roomUnavailable: boolean,
  laterPeriods: Period[]
): string {
  const blockers: string[] = [];

  if (teacherUnavailable) {
    blockers.push(`faculty ${slot.faculty} unavailable at ${slot.period}`);
  }
  if (roomUnavailable) {
    const typeLabel = slot.isLab ? "lab room" : "room";
    const unavailableRooms = (unavailable.rooms[slot.period] ?? []).join(", ");
    blockers.push(
      `${typeLabel} ${slot.room} unavailable at ${slot.period}${
        unavailableRooms ? ` (unavailable: ${unavailableRooms})` : ""
      }`
    );
  }

  const laterNote =
    laterPeriods.length === 0
      ? `no later period exists after ${slot.period}`
      : `no compatible ${slot.isLab ? "lab room" : "room"} and free faculty fit any later period (${laterPeriods.join(", ")})`;

  return `Cannot fix ${slot.className} ${slot.subject} at ${slot.period}: ${blockers.join("; ")}; ${laterNote}.`;
}

function formatWhatsAppNotice(
  patches: SlotPatch[],
  verification: ClashVerificationResult
): string {
  if (patches.length === 0) {
    return [
      "📢 *ClassRescue Schedule Update*",
      "No classes were affected. Existing timetable remains unchanged.",
      verification.valid
        ? "✅ Verified: 0 clashes."
        : `⚠️ Action required: ${verification.unresolvedSlotIds.length} unresolved class(es).`,
    ].join("\n");
  }

  const lines = ["📢 *ClassRescue Schedule Update*"];

  for (const patch of patches) {
    if (patch.patchType === "swapped") {
      const changes: string[] = [];
      if (patch.previousFaculty !== patch.newFaculty) {
        changes.push(`Teacher: ${patch.previousFaculty} → ${patch.newFaculty}`);
      }
      if (patch.previousRoom !== patch.newRoom) {
        changes.push(`Room: ${patch.previousRoom} → ${patch.newRoom}`);
      }
      lines.push(
        `• ${patch.className} | ${patch.subject} | ${patch.newPeriod} | ${changes.join(", ")}`
      );
    } else if (patch.patchType === "rescheduled") {
      lines.push(
        `• ${patch.className} | ${patch.subject} | Time: ${patch.previousPeriod} → ${patch.newPeriod} | Room: ${patch.previousRoom} → ${patch.newRoom} | Teacher: ${patch.newFaculty}`
      );
    } else {
      lines.push(
        `• [UNRESOLVED] ${patch.className} | ${patch.subject} | ${patch.previousPeriod} — ${patch.reason}`
      );
    }
  }

  const unresolvedCount = patches.filter((p) => p.patchType === "unsolvable").length;
  if (unresolvedCount > 0) {
    lines.push(
      `⚠️ Action required: ${unresolvedCount} class(es) could not be resolved automatically.`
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

/**
 * Verifies that the timetable has zero clashes, satisfies lab constraints,
 * and ensures no solved slot uses an unavailable teacher or room.
 * Slots marked "unsolvable" are reported as unresolved, never as fixed.
 */
export function verifyZeroClashes(
  timetable: TimetableSlot[],
  unavailable: UnavailableConstraints = { teachers: {}, rooms: {} }
): ClashVerificationResult {
  const checks: ClashVerificationChecks = {
    teacherClash: true,
    classClash: true,
    roomClash: true,
    labConstraint: true,
    availabilityConstraint: true,
  };

  const errors: string[] = [];
  const unresolvedSlotIds: string[] = [];

  const teacherMap = new Map<string, TimetableSlot>();
  const classMap = new Map<string, TimetableSlot>();
  const roomMap = new Map<string, TimetableSlot>();

  for (const slot of timetable) {
    if (slot.status === "unsolvable") {
      unresolvedSlotIds.push(slot.id);
      errors.push(
        `Unresolved: ${slot.id} (${slot.className} ${slot.subject} at ${slot.period}) is marked unsolvable.`
      );
      continue;
    }

    // 1. Teacher clash
    const teacherKey = `${slot.period}::${normalize(slot.faculty)}`;
    const existingTeacher = teacherMap.get(teacherKey);
    if (existingTeacher) {
      checks.teacherClash = false;
      errors.push(
        `Teacher clash at ${slot.period}: ${slot.faculty} is assigned to both ${existingTeacher.id} (${existingTeacher.className}) and ${slot.id} (${slot.className}).`
      );
    } else {
      teacherMap.set(teacherKey, slot);
    }

    // 2. Class clash
    const classKey = `${slot.period}::${normalize(slot.className)}`;
    const existingClass = classMap.get(classKey);
    if (existingClass) {
      checks.classClash = false;
      errors.push(
        `Class clash at ${slot.period}: ${slot.className} has both ${existingClass.id} (${existingClass.subject}) and ${slot.id} (${slot.subject}).`
      );
    } else {
      classMap.set(classKey, slot);
    }

    // 3. Room clash
    const roomKey = `${slot.period}::${normalize(slot.room)}`;
    const existingRoom = roomMap.get(roomKey);
    if (existingRoom) {
      checks.roomClash = false;
      errors.push(
        `Room clash at ${slot.period}: ${slot.room} hosts both ${existingRoom.id} (${existingRoom.className}) and ${slot.id} (${slot.className}).`
      );
    } else {
      roomMap.set(roomKey, slot);
    }

    // 4. Lab constraint
    if (slot.isLab && !isRoomLab(slot.room)) {
      checks.labConstraint = false;
      errors.push(
        `Lab constraint violated: ${slot.id} (${slot.className} ${slot.subject} at ${slot.period}) requires a lab room but is in ${slot.room}.`
      );
    }

    // 5. Availability constraint (no solved slot uses an unavailable teacher or room)
    if (isResourceUnavailable(unavailable.teachers[slot.period], slot.faculty)) {
      checks.availabilityConstraint = false;
      errors.push(
        `Availability violated: solved slot ${slot.id} (${slot.className} ${slot.subject} at ${slot.period}) uses unavailable teacher ${slot.faculty}.`
      );
    }
    if (isResourceUnavailable(unavailable.rooms[slot.period], slot.room)) {
      checks.availabilityConstraint = false;
      errors.push(
        `Availability violated: solved slot ${slot.id} (${slot.className} ${slot.subject} at ${slot.period}) uses unavailable room ${slot.room}.`
      );
    }
  }

  const allChecksPassed =
    checks.teacherClash &&
    checks.classClash &&
    checks.roomClash &&
    checks.labConstraint &&
    checks.availabilityConstraint;

  return {
    valid: allChecksPassed && unresolvedSlotIds.length === 0,
    checks,
    unresolvedSlotIds,
    errors,
  };
}

/**
 * Pure deterministic solver for chained timetable disruptions.
 * Does not mutate the input state.
 */
export function resolveDisruption(
  currentState: TimetableState,
  disruption: Disruption
): SolveResult {
  // Step A: Record the new unavailability while preserving all previous disruptions.
  const unavailable = cloneUnavailable(currentState.unavailable);
  const validPeriods = disruption.affectedPeriods.filter((p): p is Period =>
    (PERIODS as readonly string[]).includes(p)
  );

  for (const period of validPeriods) {
    if (disruption.entityType === "teacher") {
      addUnavailable(unavailable.teachers, period, disruption.entityName);
    } else {
      addUnavailable(unavailable.rooms, period, disruption.entityName);
    }
  }

  const timetable = cloneTimetable(currentState.timetable);

  // Step B: Identify all slots violated by the new disruption or invalidated by constraints.
  const violatedIndices: number[] = [];
  for (let i = 0; i < timetable.length; i++) {
    const slot = timetable[i];
    if (slot.status === "unsolvable") continue;

    const teacherDown = isResourceUnavailable(
      unavailable.teachers[slot.period],
      slot.faculty
    );
    const roomDown = isResourceUnavailable(
      unavailable.rooms[slot.period],
      slot.room
    );

    if (teacherDown || roomDown) {
      violatedIndices.push(i);
    }
  }

  const changedSlotIds: string[] = [];
  const patches: SlotPatch[] = [];

  // Step C: Resolve each affected slot in priority order.
  for (const index of violatedIndices) {
    const slot = timetable[index];
    const previousFaculty = slot.faculty;
    const previousRoom = slot.room;
    const previousPeriod = slot.period;

    const teacherDown = isResourceUnavailable(
      unavailable.teachers[slot.period],
      slot.faculty
    );
    const roomDown = isResourceUnavailable(
      unavailable.rooms[slot.period],
      slot.room
    );

    // Strategy 1: Same-Period Replacement
    let resolved = false;
    const samePeriodTeachers = teacherDown
      ? getCandidateTeachersForPeriod(slot, slot.period, timetable, unavailable, false)
      : [slot.faculty];
    const samePeriodRooms = roomDown
      ? getCandidateRoomsForPeriod(slot, slot.period, timetable, unavailable, false)
      : [slot.room];

    if (samePeriodTeachers.length > 0 && samePeriodRooms.length > 0) {
      const nextFaculty = samePeriodTeachers[0];
      const nextRoom = samePeriodRooms[0];
      const reasons: string[] = [];
      if (teacherDown) {
        reasons.push(`${previousFaculty} unavailable at ${previousPeriod}; replaced with ${nextFaculty}`);
      }
      if (roomDown) {
        reasons.push(`${previousRoom} unavailable at ${previousPeriod}; moved to ${nextRoom}`);
      }
      const changeReason = reasons.join("; ") + ".";

      timetable[index] = {
        ...slot,
        faculty: nextFaculty,
        room: nextRoom,
        status: "swapped",
        previousFaculty,
        previousRoom,
        previousPeriod,
        changeReason,
        patchType: "swapped",
      };

      patches.push({
        slotId: slot.id,
        className: slot.className,
        subject: slot.subject,
        patchType: "swapped",
        previousPeriod,
        previousFaculty,
        previousRoom,
        newPeriod: previousPeriod,
        newFaculty: nextFaculty,
        newRoom: nextRoom,
        reason: changeReason,
      });
      changedSlotIds.push(slot.id);
      resolved = true;
    }

    if (resolved) continue;

    // Strategy 2: Time-Slot Reschedule (ONLY later periods, never earlier!)
    const currentPeriodIdx = PERIODS.indexOf(slot.period);
    const laterPeriods = PERIODS.slice(currentPeriodIdx + 1) as Period[];

    for (const targetPeriod of laterPeriods) {
      // (a) Class must be free in targetPeriod
      if (isClassOccupied(timetable, slot.className, targetPeriod, slot.id)) {
        continue;
      }

      // (b) Existing faculty (if free in pool and available) or a free replacement faculty
      const teacherCandidates = getCandidateTeachersForPeriod(
        slot,
        targetPeriod,
        timetable,
        unavailable,
        true
      );
      if (teacherCandidates.length === 0) continue;

      // (c) Compatible room/lab free and available
      const roomCandidates = getCandidateRoomsForPeriod(
        slot,
        targetPeriod,
        timetable,
        unavailable,
        true
      );
      if (roomCandidates.length === 0) continue;

      const nextFaculty = teacherCandidates[0];
      const nextRoom = roomCandidates[0];
      const blockerParts: string[] = [];
      if (teacherDown) blockerParts.push(`${previousFaculty} unavailable`);
      if (roomDown) blockerParts.push(`${previousRoom} unavailable`);

      const changeReason = `${blockerParts.join(" & ")} at ${previousPeriod}; rescheduled to later period ${targetPeriod} in ${nextRoom} with ${nextFaculty}.`;

      timetable[index] = {
        ...slot,
        period: targetPeriod,
        faculty: nextFaculty,
        room: nextRoom,
        status: "rescheduled",
        previousFaculty,
        previousRoom,
        previousPeriod,
        changeReason,
        patchType: "rescheduled",
      };

      patches.push({
        slotId: slot.id,
        className: slot.className,
        subject: slot.subject,
        patchType: "rescheduled",
        previousPeriod,
        previousFaculty,
        previousRoom,
        newPeriod: targetPeriod,
        newFaculty: nextFaculty,
        newRoom: nextRoom,
        reason: changeReason,
      });
      changedSlotIds.push(slot.id);
      resolved = true;
      break;
    }

    if (resolved) continue;

    // Strategy 3: Unsolvable — NEVER invent a teacher or room.
    const reason = buildUnsolvableReason(
      slot,
      unavailable,
      teacherDown,
      roomDown,
      laterPeriods
    );

    timetable[index] = {
      ...slot,
      status: "unsolvable",
      previousFaculty,
      previousRoom,
      previousPeriod,
      changeReason: reason,
      patchType: "unsolvable",
    };

    patches.push({
      slotId: slot.id,
      className: slot.className,
      subject: slot.subject,
      patchType: "unsolvable",
      previousPeriod,
      previousFaculty,
      previousRoom,
      newPeriod: previousPeriod,
      newFaculty: previousFaculty,
      newRoom: previousRoom,
      reason,
    });
    changedSlotIds.push(slot.id);
  }

  // Step D: Standalone clash + constraint + availability verifier.
  const verification = verifyZeroClashes(timetable, unavailable);

  // Step E: Generate concise WhatsApp-ready student notice.
  const notice = formatWhatsAppNotice(patches, verification);

  const nextState: TimetableState = {
    timetable,
    unavailable,
    history: [
      ...currentState.history,
      {
        step: currentState.history.length + 1,
        disruption: {
          ...disruption,
          affectedPeriods: [...validPeriods],
        },
        changedSlotIds,
        patches,
        notice,
        valid: verification.valid,
      },
    ],
  };

  return {
    state: nextState,
    changedSlotIds,
    patches,
    verification,
    notice,
  };
}
