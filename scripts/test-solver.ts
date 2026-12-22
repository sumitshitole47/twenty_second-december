import assert from "node:assert/strict";
import { createInitialState, PERIODS, TimetableSlot } from "../src/lib/data";
import { resolveDisruption, verifyZeroClashes } from "../src/lib/solver";

function getSlot(timetable: TimetableSlot[], id: string): TimetableSlot {
  const slot = timetable.find((s) => s.id === id);
  assert.ok(slot, `Expected slot ${id} to exist`);
  return slot;
}

function runTests() {
  console.log("=== ClassRescue Phase 1 Solver Verification ===\n");

  const initialState = createInitialState();
  const initialCheck = verifyZeroClashes(initialState.timetable, initialState.unavailable);
  assert.equal(initialCheck.valid, true, "Initial timetable must be valid");
  assert.deepEqual(initialCheck.unresolvedSlotIds, []);
  console.log("[PASS] Initial state valid (0 clashes, 0 unresolved)");

  // Test 1: "Patil unavailable after 11"
  const result1 = resolveDisruption(initialState, {
    entityType: "teacher",
    entityName: "Patil",
    affectedPeriods: ["11-12", "12-1"],
    rawMessage: "Patil unavailable after 11",
  });

  const t1Slot1 = getSlot(result1.state.timetable, "slot-1");
  const t1Slot2 = getSlot(result1.state.timetable, "slot-2");
  const t1Slot3 = getSlot(result1.state.timetable, "slot-3");
  const t1Slot4 = getSlot(result1.state.timetable, "slot-4");

  assert.equal(t1Slot1.period, "10-11", "slot-1 period must remain 10-11");
  assert.equal(t1Slot1.faculty, "Patil", "slot-1 faculty must remain Patil");
  assert.equal(t1Slot1.room, "301", "slot-1 room must remain 301");
  assert.equal(t1Slot1.status, "scheduled", "slot-1 must remain untouched");

  assert.equal(t1Slot2.status, "scheduled", "slot-2 must remain untouched");
  assert.equal(t1Slot4.status, "scheduled", "slot-4 must remain untouched");

  assert.equal(t1Slot3.period, "11-12", "slot-3 must stay at 11-12");
  assert.equal(t1Slot3.room, "302", "slot-3 room must stay 302");
  assert.ok(
    t1Slot3.faculty === "Joshi" || t1Slot3.faculty === "Deshmukh",
    `slot-3 faculty must be Joshi or Deshmukh, got ${t1Slot3.faculty}`
  );
  assert.equal(t1Slot3.status, "swapped");
  assert.equal(t1Slot3.patchType, "swapped");
  assert.equal(t1Slot3.previousFaculty, "Patil");
  assert.equal(t1Slot3.previousPeriod, "11-12");
  assert.equal(t1Slot3.previousRoom, "302");
  assert.ok(t1Slot3.changeReason && t1Slot3.changeReason.length > 0);

  assert.equal(result1.verification.valid, true, `Test 1 must pass verifier: ${result1.verification.errors.join("; ")}`);
  assert.equal(result1.verification.checks.teacherClash, true);
  assert.equal(result1.verification.checks.classClash, true);
  assert.equal(result1.verification.checks.roomClash, true);
  assert.equal(result1.verification.checks.labConstraint, true);
  assert.equal(result1.verification.checks.availabilityConstraint, true);
  assert.deepEqual(result1.verification.unresolvedSlotIds, []);
  assert.deepEqual(result1.changedSlotIds, ["slot-3"]);

  console.log("\n[PASS] Test 1: Patil unavailable after 11");
  console.log(`  slot-1: ${t1Slot1.period} | ${t1Slot1.className} ${t1Slot1.subject} | ${t1Slot1.faculty} | ${t1Slot1.room} (${t1Slot1.status})`);
  console.log(`  slot-3: ${t1Slot3.previousFaculty} -> ${t1Slot3.faculty} at ${t1Slot3.period} in ${t1Slot3.room} (${t1Slot3.patchType})`);
  console.log(`  verification.valid: ${result1.verification.valid} | checks: ${JSON.stringify(result1.verification.checks)}`);
  console.log("  notice:\n" + result1.notice.split("\n").map((l) => `    ${l}`).join("\n"));

  // Test 2 (chained on Test 1 state): "Lab 2 unavailable all day"
  const result2 = resolveDisruption(result1.state, {
    entityType: "lab",
    entityName: "Lab 2",
    affectedPeriods: [...PERIODS],
    rawMessage: "Lab 2 unavailable all day",
  });

  const t2Slot1 = getSlot(result2.state.timetable, "slot-1");
  const t2Slot2 = getSlot(result2.state.timetable, "slot-2");
  const t2Slot3 = getSlot(result2.state.timetable, "slot-3");
  const t2Slot4 = getSlot(result2.state.timetable, "slot-4");

  assert.equal(t2Slot1.faculty, "Patil", "Test 1 untouched slot-1 must stay intact");
  assert.equal(t2Slot3.faculty, t1Slot3.faculty, "Test 1 fix on slot-3 must persist");
  assert.equal(t2Slot3.status, "swapped");
  assert.equal(t2Slot4.status, "scheduled");

  assert.equal(t2Slot2.status, "rescheduled");
  assert.equal(t2Slot2.patchType, "rescheduled");
  assert.equal(t2Slot2.period, "12-1", "slot-2 must reschedule to later period 12-1");
  assert.equal(t2Slot2.room, "Lab 1", "slot-2 must move to Lab 1");
  assert.equal(t2Slot2.faculty, "Kulkarni", "slot-2 must keep Kulkarni");
  assert.equal(t2Slot2.previousPeriod, "11-12");
  assert.equal(t2Slot2.previousRoom, "Lab 2");
  assert.equal(t2Slot2.previousFaculty, "Kulkarni");
  assert.ok(
    PERIODS.indexOf(t2Slot2.period) > PERIODS.indexOf(t2Slot2.previousPeriod!),
    "Rescheduled period must be strictly later"
  );

  // Ensure Test 1 unavailability persisted
  assert.ok(result2.state.unavailable.teachers["11-12"]?.includes("Patil"));
  assert.ok(result2.state.unavailable.rooms["11-12"]?.includes("Lab 2"));

  assert.equal(result2.verification.valid, true, `Test 2 must pass verifier: ${result2.verification.errors.join("; ")}`);
  assert.deepEqual(result2.verification.unresolvedSlotIds, []);
  assert.deepEqual(result2.changedSlotIds, ["slot-2"]);

  console.log("\n[PASS] Test 2 (chained): Lab 2 unavailable all day");
  console.log(`  slot-3 (Test 1 persisted): ${t2Slot3.period} | ${t2Slot3.className} ${t2Slot3.subject} | ${t2Slot3.faculty} | ${t2Slot3.room} (${t2Slot3.status})`);
  console.log(`  slot-2: ${t2Slot2.previousPeriod}/${t2Slot2.previousRoom} -> ${t2Slot2.period}/${t2Slot2.room} with ${t2Slot2.faculty} (${t2Slot2.patchType})`);
  console.log(`  verification.valid: ${result2.verification.valid} | checks: ${JSON.stringify(result2.verification.checks)}`);
  console.log("  notice:\n" + result2.notice.split("\n").map((l) => `    ${l}`).join("\n"));

  // Test 3 (chained on Test 2 state): "Lab 1 unavailable all day"
  const result3 = resolveDisruption(result2.state, {
    entityType: "lab",
    entityName: "Lab 1",
    affectedPeriods: [...PERIODS],
    rawMessage: "Lab 1 unavailable all day",
  });

  const t3Slot1 = getSlot(result3.state.timetable, "slot-1");
  const t3Slot2 = getSlot(result3.state.timetable, "slot-2");
  const t3Slot3 = getSlot(result3.state.timetable, "slot-3");
  const t3Slot4 = getSlot(result3.state.timetable, "slot-4");

  assert.equal(t3Slot1.faculty, "Patil");
  assert.equal(t3Slot3.faculty, t1Slot3.faculty);
  assert.equal(t3Slot4.faculty, "Joshi");

  assert.equal(t3Slot2.status, "unsolvable", "slot-2 must be marked unsolvable");
  assert.equal(t3Slot2.patchType, "unsolvable");
  assert.equal(t3Slot2.room, "Lab 1", "must NOT invent a new room");
  assert.equal(t3Slot2.faculty, "Kulkarni", "must NOT invent a new teacher");
  assert.ok(t3Slot2.changeReason?.includes("SY-A"), "reason must name affected class");
  assert.ok(t3Slot2.changeReason?.includes("12-1"), "reason must name affected period");

  // Verifier must NOT treat unsolvable slot as fixed/valid
  assert.equal(result3.verification.valid, false, "Test 3 must NOT report valid while slot-2 is unsolvable");
  assert.deepEqual(result3.verification.unresolvedSlotIds, ["slot-2"]);
  assert.equal(result3.verification.checks.teacherClash, true);
  assert.equal(result3.verification.checks.classClash, true);
  assert.equal(result3.verification.checks.roomClash, true);
  assert.equal(result3.verification.checks.labConstraint, true);
  assert.equal(result3.verification.checks.availabilityConstraint, true);
  assert.deepEqual(result3.changedSlotIds, ["slot-2"]);

  console.log("\n[PASS] Test 3 (chained): Lab 1 unavailable all day");
  console.log(`  slot-2: status=${t3Slot2.status} | room=${t3Slot2.room} (unchanged, nothing invented) | faculty=${t3Slot2.faculty}`);
  console.log(`  reason: ${t3Slot2.changeReason}`);
  console.log(`  verification.valid: ${result3.verification.valid} | unresolvedSlotIds: ${JSON.stringify(result3.verification.unresolvedSlotIds)} | checks: ${JSON.stringify(result3.verification.checks)}`);
  console.log("  notice:\n" + result3.notice.split("\n").map((l) => `    ${l}`).join("\n"));

  // Additional assertion: verifyZeroClashes must fail if a solved slot uses an unavailable teacher or room
  const badSolvedTimetable: TimetableSlot[] = [
    { ...t1Slot3, faculty: "Patil", status: "swapped" }, // Patil is unavailable at 11-12
  ];
  const badTeacherCheck = verifyZeroClashes(badSolvedTimetable, result1.state.unavailable);
  assert.equal(badTeacherCheck.valid, false, "Verifier must fail when solved slot uses unavailable teacher");
  assert.equal(badTeacherCheck.checks.availabilityConstraint, false);

  const badRoomTimetable: TimetableSlot[] = [
    { ...t2Slot2, room: "Lab 2", status: "rescheduled" }, // Lab 2 is unavailable at 12-1
  ];
  const badRoomCheck = verifyZeroClashes(badRoomTimetable, result2.state.unavailable);
  assert.equal(badRoomCheck.valid, false, "Verifier must fail when solved slot uses unavailable room");
  assert.equal(badRoomCheck.checks.availabilityConstraint, false);

  console.log("\n[PASS] Verifier availability constraint checks (teacher & room)");

  // Additional assertion: never reschedule to an earlier period
  const earlyState = createInitialState();
  // Make Lab 1 free only? Actually just test that a slot at 12-1 never moves back to 10-11 or 11-12
  const lateSlotResult = resolveDisruption(earlyState, {
    entityType: "teacher",
    entityName: "Joshi",
    affectedPeriods: ["12-1"],
    rawMessage: "Joshi unavailable at 12-1",
  });
  // slot-4 at 12-1 gets Deshmukh same-period (12-1). Now make Deshmukh also unavailable at 12-1.
  const noEarlierResult = resolveDisruption(lateSlotResult.state, {
    entityType: "teacher",
    entityName: "Deshmukh",
    affectedPeriods: ["12-1"],
    rawMessage: "Deshmukh unavailable at 12-1",
  });
  // Also Kulkarni is free at 12-1, so make Kulkarni unavailable at 12-1 too.
  const forcedUnsolvableLate = resolveDisruption(noEarlierResult.state, {
    entityType: "teacher",
    entityName: "Kulkarni",
    affectedPeriods: ["12-1"],
    rawMessage: "Kulkarni unavailable at 12-1",
  });
  const lateSlot4 = getSlot(forcedUnsolvableLate.state.timetable, "slot-4");
  assert.equal(lateSlot4.status, "unsolvable", "12-1 slot must NEVER move to an earlier period");
  assert.equal(lateSlot4.period, "12-1");
  console.log("[PASS] Never-reschedule-earlier constraint verified");

  // Additional assertion: input state immutability
  assert.equal(initialState.history.length, 0, "Initial state must not be mutated");
  assert.equal(getSlot(initialState.timetable, "slot-3").faculty, "Patil");
  assert.equal(result1.state.history.length, 1);
  assert.equal(result2.state.history.length, 2);
  assert.equal(result3.state.history.length, 3);
  console.log("[PASS] Pure immutability & chained history verified");

  console.log("\nALL ASSERTIONS PASSED.");
}

runTests();
