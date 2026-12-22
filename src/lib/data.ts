export const PERIODS = ["10-11", "11-12", "12-1"] as const;

export type Period = (typeof PERIODS)[number];

export type DisruptionEntityType = "teacher" | "room" | "lab";

export type PatchType = "swapped" | "rescheduled" | "unsolvable";

export type SlotStatus = "scheduled" | PatchType;

export interface TimetableSlot {
  id: string;
  period: Period;
  className: string;
  subject: string;
  faculty: string;
  room: string;
  isLab: boolean;
  status: SlotStatus;
  previousFaculty?: string;
  previousRoom?: string;
  previousPeriod?: Period;
  changeReason?: string;
  patchType?: PatchType;
}

export interface FreeRoomInfo {
  isLab: boolean;
  freePeriods: readonly Period[];
}

export interface Disruption {
  entityType: DisruptionEntityType;
  entityName: string;
  affectedPeriods: Period[];
  rawMessage: string;
}

export interface UnavailableConstraints {
  teachers: Partial<Record<Period, string[]>>;
  rooms: Partial<Record<Period, string[]>>;
}

export interface SlotPatch {
  slotId: string;
  className: string;
  subject: string;
  patchType: PatchType;
  previousPeriod: Period;
  previousFaculty: string;
  previousRoom: string;
  newPeriod: Period;
  newFaculty: string;
  newRoom: string;
  reason: string;
}

export interface DisruptionHistoryEntry {
  step: number;
  disruption: Disruption;
  changedSlotIds: string[];
  patches: SlotPatch[];
  notice: string;
  valid: boolean;
}

export interface TimetableState {
  timetable: TimetableSlot[];
  unavailable: UnavailableConstraints;
  history: DisruptionHistoryEntry[];
}

export const INITIAL_TIMETABLE: ReadonlyArray<
  Omit<TimetableSlot, "status">
> = [
  {
    id: "slot-1",
    period: "10-11",
    className: "SY-A",
    subject: "DSA",
    faculty: "Patil",
    room: "301",
    isLab: false,
  },
  {
    id: "slot-2",
    period: "11-12",
    className: "SY-A",
    subject: "DBMS Lab",
    faculty: "Kulkarni",
    room: "Lab 2",
    isLab: true,
  },
  {
    id: "slot-3",
    period: "11-12",
    className: "SY-B",
    subject: "DSA",
    faculty: "Patil",
    room: "302",
    isLab: false,
  },
  {
    id: "slot-4",
    period: "12-1",
    className: "SY-B",
    subject: "Maths",
    faculty: "Joshi",
    room: "302",
    isLab: false,
  },
];

export const FREE_TEACHERS: Readonly<Record<string, readonly Period[]>> = {
  Joshi: ["10-11", "11-12"],
  Deshmukh: ["11-12", "12-1"],
  Kulkarni: ["12-1"],
};

export const FREE_ROOMS: Readonly<Record<string, FreeRoomInfo>> = {
  "303": { isLab: false, freePeriods: ["10-11", "11-12", "12-1"] },
  "Lab 1": { isLab: true, freePeriods: ["12-1"] },
};

export const ROOM_METADATA: Readonly<Record<string, { isLab: boolean }>> = {
  "301": { isLab: false },
  "302": { isLab: false },
  "303": { isLab: false },
  "Lab 1": { isLab: true },
  "Lab 2": { isLab: true },
};

export function createInitialState(): TimetableState {
  return {
    timetable: INITIAL_TIMETABLE.map((slot) => ({
      ...slot,
      status: "scheduled",
    })),
    unavailable: {
      teachers: {},
      rooms: {},
    },
    history: [],
  };
}
