import {
  FREE_ROOMS,
  FREE_TEACHERS,
  PERIODS,
  ROOM_METADATA,
  type Period,
  type PatchType,
  type SlotPatch,
  type TimetableSlot,
  type UnavailableConstraints,
} from "@/lib/data";

export type CandidateKind = "teacher" | "room";

export type CandidateStatus = "chosen" | "kept" | "eligible" | "rejected";

export interface CandidateExplanation {
  name: string;
  kind: CandidateKind;
  period: Period;
  status: CandidateStatus;
  chosen: boolean;
  isLab?: boolean;
  reason: string;
}

export interface PeriodCandidateEvaluation {
  period: Period;
  role: "origin" | "target" | "later";
  classBlockedBy: string | null;
  teachers: CandidateExplanation[];
  rooms: CandidateExplanation[];
  summary: string;
}

export interface PatchCandidateExplanation {
  slotId: string;
  className: string;
  subject: string;
  isLab: boolean;
  patchType: PatchType;
  primaryPeriod: Period;
  teachers: CandidateExplanation[];
  rooms: CandidateExplanation[];
  originNote: string | null;
  evaluations: PeriodCandidateEvaluation[];
}

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

function isResourceUnavailable(
  list: string[] | undefined,
  entityName: string
): boolean {
  if (!list || list.length === 0) return false;
  const target = normalize(entityName);
  return list.some((entry) => normalize(entry) === target);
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

function getTeacherFreePeriods(teacher: string): readonly Period[] | null {
  const exact = FREE_TEACHERS[teacher];
  if (exact) return exact;

  const target = normalize(teacher);
  for (const [name, freePeriods] of Object.entries(FREE_TEACHERS)) {
    if (normalize(name) === target) {
      return freePeriods;
    }
  }
  return null;
}

function getRoomFreePeriods(room: string): readonly Period[] | null {
  const exact = FREE_ROOMS[room];
  if (exact) return exact.freePeriods;

  const target = normalize(room);
  for (const [name, info] of Object.entries(FREE_ROOMS)) {
    if (normalize(name) === target) {
      return info.freePeriods;
    }
  }
  return null;
}

function findTeacherOccupiedSlot(
  timetable: readonly TimetableSlot[],
  teacher: string,
  period: Period,
  excludeSlotId: string
): TimetableSlot | null {
  const target = normalize(teacher);
  return (
    timetable.find(
      (slot) =>
        slot.id !== excludeSlotId &&
        slot.status !== "unsolvable" &&
        slot.period === period &&
        normalize(slot.faculty) === target
    ) ?? null
  );
}

function findRoomOccupiedSlot(
  timetable: readonly TimetableSlot[],
  room: string,
  period: Period,
  excludeSlotId: string
): TimetableSlot | null {
  const target = normalize(room);
  return (
    timetable.find(
      (slot) =>
        slot.id !== excludeSlotId &&
        slot.status !== "unsolvable" &&
        slot.period === period &&
        normalize(slot.room) === target
    ) ?? null
  );
}

function findClassOccupiedSlot(
  timetable: readonly TimetableSlot[],
  className: string,
  period: Period,
  excludeSlotId: string
): TimetableSlot | null {
  const target = normalize(className);
  return (
    timetable.find(
      (slot) =>
        slot.id !== excludeSlotId &&
        slot.status !== "unsolvable" &&
        slot.period === period &&
        normalize(slot.className) === target
    ) ?? null
  );
}

function addUniqueEntity(list: string[], name: string): void {
  const trimmed = name.trim();
  if (!trimmed) return;
  const target = normalize(trimmed);
  if (!list.some((item) => normalize(item) === target)) {
    list.push(trimmed);
  }
}

function collectAllTeachers(
  patch: SlotPatch,
  timetable: readonly TimetableSlot[]
): string[] {
  const teachers: string[] = [];
  addUniqueEntity(teachers, patch.previousFaculty);
  addUniqueEntity(teachers, patch.newFaculty);
  for (const teacher of Object.keys(FREE_TEACHERS)) {
    addUniqueEntity(teachers, teacher);
  }
  for (const slot of timetable) {
    addUniqueEntity(teachers, slot.faculty);
  }
  return teachers;
}

function collectAllRooms(
  patch: SlotPatch,
  timetable: readonly TimetableSlot[]
): string[] {
  const rooms: string[] = [];
  addUniqueEntity(rooms, patch.previousRoom);
  addUniqueEntity(rooms, patch.newRoom);
  for (const room of Object.keys(ROOM_METADATA)) {
    addUniqueEntity(rooms, room);
  }
  for (const room of Object.keys(FREE_ROOMS)) {
    addUniqueEntity(rooms, room);
  }
  for (const slot of timetable) {
    addUniqueEntity(rooms, slot.room);
  }
  return rooms;
}

function statusSortRank(status: CandidateStatus): number {
  switch (status) {
    case "chosen":
      return 0;
    case "kept":
      return 1;
    case "eligible":
      return 2;
    case "rejected":
      return 3;
  }
}

function reasonSortRank(reason: string): number {
  if (reason === "unavailable") return 0;
  if (reason.startsWith("busy ")) return 1;
  if (reason.startsWith("not a lab room") || reason.startsWith("lab room")) {
    return 2;
  }
  return 3;
}

function sortCandidates(items: CandidateExplanation[]): CandidateExplanation[] {
  return [...items].sort((a, b) => {
    const statusDiff = statusSortRank(a.status) - statusSortRank(b.status);
    if (statusDiff !== 0) return statusDiff;
    if (a.status === "rejected" && b.status === "rejected") {
      return reasonSortRank(a.reason) - reasonSortRank(b.reason);
    }
    return 0;
  });
}

function evaluateTeachersForPeriod(
  patch: SlotPatch,
  period: Period,
  timetable: readonly TimetableSlot[],
  unavailable: UnavailableConstraints,
  allTeachers: string[],
  isChosenPeriod: boolean
): CandidateExplanation[] {
  const isOriginPeriod = period === patch.previousPeriod;
  const targetTeacher = isChosenPeriod ? patch.newFaculty : null;
  const prevTeacher = patch.previousFaculty;
  const results: CandidateExplanation[] = [];

  for (const teacher of allTeachers) {
    const isPrevTeacher = normalize(teacher) === normalize(prevTeacher);
    const isChosenTeacher =
      targetTeacher !== null && normalize(teacher) === normalize(targetTeacher);

    if (isChosenTeacher && patch.patchType !== "unsolvable") {
      const kept = isPrevTeacher && isOriginPeriod;
      results.push({
        name: teacher,
        kind: "teacher",
        period,
        status: kept ? "kept" : "chosen",
        chosen: true,
        reason: kept
          ? "kept (still valid in this period)"
          : isPrevTeacher
            ? "kept (free in rescheduled period)"
            : "chosen (first valid free teacher)",
      });
      continue;
    }

    const teacherUnavailable = isResourceUnavailable(
      unavailable.teachers[period],
      teacher
    );
    if (teacherUnavailable) {
      results.push({
        name: teacher,
        kind: "teacher",
        period,
        status: "rejected",
        chosen: false,
        reason: "unavailable",
      });
      continue;
    }

    const occupiedBy = findTeacherOccupiedSlot(
      timetable,
      teacher,
      period,
      patch.slotId
    );
    if (occupiedBy) {
      results.push({
        name: teacher,
        kind: "teacher",
        period,
        status: "rejected",
        chosen: false,
        reason: `busy (teaching ${occupiedBy.className})`,
      });
      continue;
    }

    const freePeriods = getTeacherFreePeriods(teacher);
    const inFreePool = freePeriods ? freePeriods.includes(period) : false;

    if (!inFreePool) {
      if (isPrevTeacher && isOriginPeriod && patch.patchType === "rescheduled") {
        // Original teacher is actually free at origin period, so room was the blocker
        results.push({
          name: teacher,
          kind: "teacher",
          period,
          status: "eligible",
          chosen: false,
          reason: `valid at ${period} (blocked by room shortage)`,
        });
      } else if (
        isPrevTeacher &&
        isOriginPeriod &&
        patch.patchType === "unsolvable"
      ) {
        results.push({
          name: teacher,
          kind: "teacher",
          period,
          status: "eligible",
          chosen: false,
          reason: `valid at ${period} (blocked by room shortage)`,
        });
      } else {
        results.push({
          name: teacher,
          kind: "teacher",
          period,
          status: "rejected",
          chosen: false,
          reason: `not in free pool for ${period}`,
        });
      }
      continue;
    }

    results.push({
      name: teacher,
      kind: "teacher",
      period,
      status: "eligible",
      chosen: false,
      reason:
        targetTeacher !== null && patch.patchType !== "unsolvable"
          ? `eligible — lower priority than ${targetTeacher}`
          : "available in free pool",
    });
  }

  return sortCandidates(results);
}

function evaluateRoomsForPeriod(
  patch: SlotPatch,
  slotIsLab: boolean,
  period: Period,
  timetable: readonly TimetableSlot[],
  unavailable: UnavailableConstraints,
  allRooms: string[],
  isChosenPeriod: boolean
): CandidateExplanation[] {
  const isOriginPeriod = period === patch.previousPeriod;
  const targetRoom = isChosenPeriod ? patch.newRoom : null;
  const prevRoom = patch.previousRoom;
  const results: CandidateExplanation[] = [];

  for (const room of allRooms) {
    const roomIsLab = isRoomLab(room);
    const isPrevRoom = normalize(room) === normalize(prevRoom);
    const isChosenRoom =
      targetRoom !== null && normalize(room) === normalize(targetRoom);

    if (isChosenRoom && patch.patchType !== "unsolvable") {
      const kept = isPrevRoom && isOriginPeriod;
      results.push({
        name: room,
        kind: "room",
        period,
        status: kept ? "kept" : "chosen",
        chosen: true,
        isLab: roomIsLab,
        reason: kept
          ? "kept (still valid in this period)"
          : isPrevRoom
            ? "kept (free in rescheduled period)"
            : slotIsLab
              ? "chosen (first valid free lab room)"
              : "chosen (first valid free room)",
      });
      continue;
    }

    if (slotIsLab && !roomIsLab) {
      results.push({
        name: room,
        kind: "room",
        period,
        status: "rejected",
        chosen: false,
        isLab: roomIsLab,
        reason: "not a lab room",
      });
      continue;
    }

    if (!slotIsLab && roomIsLab) {
      results.push({
        name: room,
        kind: "room",
        period,
        status: "rejected",
        chosen: false,
        isLab: roomIsLab,
        reason: "lab room (lecture needs classroom)",
      });
      continue;
    }

    const roomUnavailable = isResourceUnavailable(
      unavailable.rooms[period],
      room
    );
    if (roomUnavailable) {
      results.push({
        name: room,
        kind: "room",
        period,
        status: "rejected",
        chosen: false,
        isLab: roomIsLab,
        reason: "unavailable",
      });
      continue;
    }

    const occupiedBy = findRoomOccupiedSlot(
      timetable,
      room,
      period,
      patch.slotId
    );
    if (occupiedBy) {
      results.push({
        name: room,
        kind: "room",
        period,
        status: "rejected",
        chosen: false,
        isLab: roomIsLab,
        reason: `busy (hosting ${occupiedBy.className})`,
      });
      continue;
    }

    const freePeriods = getRoomFreePeriods(room);
    const inFreePool = freePeriods ? freePeriods.includes(period) : false;

    if (!inFreePool) {
      if (
        isPrevRoom &&
        isOriginPeriod &&
        (patch.patchType === "rescheduled" || patch.patchType === "unsolvable")
      ) {
        results.push({
          name: room,
          kind: "room",
          period,
          status: "eligible",
          chosen: false,
          isLab: roomIsLab,
          reason: `valid at ${period} (blocked by faculty shortage)`,
        });
      } else {
        results.push({
          name: room,
          kind: "room",
          period,
          status: "rejected",
          chosen: false,
          isLab: roomIsLab,
          reason: `not in free pool for ${period}`,
        });
      }
      continue;
    }

    results.push({
      name: room,
      kind: "room",
      period,
      status: "eligible",
      chosen: false,
      isLab: roomIsLab,
      reason:
        targetRoom !== null && patch.patchType !== "unsolvable"
          ? `eligible — lower priority than ${targetRoom}`
          : "available in free pool",
    });
  }

  return sortCandidates(results);
}

function summarizeOriginFailure(
  period: Period,
  slotIsLab: boolean,
  teachers: CandidateExplanation[],
  rooms: CandidateExplanation[]
): string {
  const hasTeacher = teachers.some((t) => t.status !== "rejected");
  const hasRoom = rooms.some((r) => r.status !== "rejected");
  const roomWord = slotIsLab ? "lab room" : "room";

  if (!hasTeacher && !hasRoom) {
    return `At ${period}: no compatible free faculty and no compatible free ${roomWord}.`;
  }
  if (!hasTeacher) {
    return `At ${period}: no compatible free faculty available.`;
  }
  if (!hasRoom) {
    return `At ${period}: no compatible free ${roomWord} available.`;
  }
  return `At ${period}: could not satisfy all constraints simultaneously.`;
}

/**
 * Pure frontend explainer that mirrors `resolveDisruption()` constraints against
 * the pre-patch timetable and active unavailability constraints for a single patch.
 */
export function explainPatchCandidates(
  patch: SlotPatch,
  prePatchTimetable: readonly TimetableSlot[],
  prePatchUnavailable: UnavailableConstraints
): PatchCandidateExplanation {
  const slot = prePatchTimetable.find((s) => s.id === patch.slotId);
  const slotIsLab = slot ? slot.isLab : isRoomLab(patch.previousRoom);
  const allTeachers = collectAllTeachers(patch, prePatchTimetable);
  const allRooms = collectAllRooms(patch, prePatchTimetable);

  const evaluations: PeriodCandidateEvaluation[] = [];

  if (patch.patchType === "swapped") {
    const teachers = evaluateTeachersForPeriod(
      patch,
      patch.newPeriod,
      prePatchTimetable,
      prePatchUnavailable,
      allTeachers,
      true
    );
    const rooms = evaluateRoomsForPeriod(
      patch,
      slotIsLab,
      patch.newPeriod,
      prePatchTimetable,
      prePatchUnavailable,
      allRooms,
      true
    );

    evaluations.push({
      period: patch.newPeriod,
      role: "target",
      classBlockedBy: null,
      teachers,
      rooms,
      summary: `Same-period replacement at ${patch.newPeriod}: ${patch.newFaculty} in ${patch.newRoom}.`,
    });

    return {
      slotId: patch.slotId,
      className: patch.className,
      subject: patch.subject,
      isLab: slotIsLab,
      patchType: patch.patchType,
      primaryPeriod: patch.newPeriod,
      teachers,
      rooms,
      originNote: null,
      evaluations,
    };
  }

  const originIdx = PERIODS.indexOf(patch.previousPeriod);
  const laterPeriods =
    originIdx >= 0 ? (PERIODS.slice(originIdx + 1) as Period[]) : [];

  const originTeachers = evaluateTeachersForPeriod(
    patch,
    patch.previousPeriod,
    prePatchTimetable,
    prePatchUnavailable,
    allTeachers,
    false
  );
  const originRooms = evaluateRoomsForPeriod(
    patch,
    slotIsLab,
    patch.previousPeriod,
    prePatchTimetable,
    prePatchUnavailable,
    allRooms,
    false
  );

  const originSummary = summarizeOriginFailure(
    patch.previousPeriod,
    slotIsLab,
    originTeachers,
    originRooms
  );

  if (patch.patchType === "rescheduled") {
    const targetIdx = PERIODS.indexOf(patch.newPeriod);
    const checkedLaterPeriods =
      targetIdx > originIdx
        ? (PERIODS.slice(originIdx + 1, targetIdx + 1) as Period[])
        : [patch.newPeriod];

    let primaryTeachers: CandidateExplanation[] = [];
    let primaryRooms: CandidateExplanation[] = [];

    for (const period of checkedLaterPeriods) {
      const isTarget = period === patch.newPeriod;
      const classConflict = isTarget
        ? null
        : findClassOccupiedSlot(
            prePatchTimetable,
            patch.className,
            period,
            patch.slotId
          );

      const teachers = evaluateTeachersForPeriod(
        patch,
        period,
        prePatchTimetable,
        prePatchUnavailable,
        allTeachers,
        isTarget
      );
      const rooms = evaluateRoomsForPeriod(
        patch,
        slotIsLab,
        period,
        prePatchTimetable,
        prePatchUnavailable,
        allRooms,
        isTarget
      );

      if (isTarget) {
        primaryTeachers = teachers;
        primaryRooms = rooms;
      }

      evaluations.push({
        period,
        role: isTarget ? "target" : "later",
        classBlockedBy: classConflict
          ? `${classConflict.className} ${classConflict.subject}`
          : null,
        teachers,
        rooms,
        summary: isTarget
          ? `Rescheduled target ${period}: ${patch.newFaculty} in ${patch.newRoom}.`
          : classConflict
            ? `Skipped ${period}: ${patch.className} already has ${classConflict.subject}.`
            : summarizeOriginFailure(period, slotIsLab, teachers, rooms),
      });
    }

    evaluations.push({
      period: patch.previousPeriod,
      role: "origin",
      classBlockedBy: null,
      teachers: originTeachers,
      rooms: originRooms,
      summary: originSummary,
    });

    return {
      slotId: patch.slotId,
      className: patch.className,
      subject: patch.subject,
      isLab: slotIsLab,
      patchType: patch.patchType,
      primaryPeriod: patch.newPeriod,
      teachers: primaryTeachers,
      rooms: primaryRooms,
      originNote: originSummary,
      evaluations,
    };
  }

  // Unsolvable: include origin period and every later period proof
  evaluations.push({
    period: patch.previousPeriod,
    role: "origin",
    classBlockedBy: null,
    teachers: originTeachers,
    rooms: originRooms,
    summary: originSummary,
  });

  for (const period of laterPeriods) {
    const classConflict = findClassOccupiedSlot(
      prePatchTimetable,
      patch.className,
      period,
      patch.slotId
    );
    const teachers = evaluateTeachersForPeriod(
      patch,
      period,
      prePatchTimetable,
      prePatchUnavailable,
      allTeachers,
      false
    );
    const rooms = evaluateRoomsForPeriod(
      patch,
      slotIsLab,
      period,
      prePatchTimetable,
      prePatchUnavailable,
      allRooms,
      false
    );

    evaluations.push({
      period,
      role: "later",
      classBlockedBy: classConflict
        ? `${classConflict.className} ${classConflict.subject}`
        : null,
      teachers,
      rooms,
      summary: classConflict
        ? `Blocked at ${period}: ${patch.className} already has ${classConflict.subject}.`
        : summarizeOriginFailure(period, slotIsLab, teachers, rooms),
    });
  }

  const originNote =
    laterPeriods.length === 0
      ? `${originSummary} No later period exists after ${patch.previousPeriod}.`
      : `${originSummary} Checked later period${laterPeriods.length === 1 ? "" : "s"}: ${laterPeriods.join(", ")}.`;

  return {
    slotId: patch.slotId,
    className: patch.className,
    subject: patch.subject,
    isLab: slotIsLab,
    patchType: patch.patchType,
    primaryPeriod: patch.previousPeriod,
    teachers: originTeachers,
    rooms: originRooms,
    originNote,
    evaluations,
  };
}
