import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  createInitialState,
  PERIODS,
  type TimetableSlot,
  type TimetableState,
} from "../src/lib/data";
import {
  deriveKnownResources,
  OTHER_DAY_CLARIFICATION,
  parseDisruptionFallback,
  type ParsedDisruption,
  type ParseResult,
} from "../src/lib/fallbackParser";
import { createJiti } from "jiti";
import { resolveDisruption, type SolveResult } from "../src/lib/solver";

function loadQuickScenarioPrompts(): string[] {
  const typesPath = path.resolve(__dirname, "../src/components/types.ts");
  const content = fs.readFileSync(typesPath, "utf8");
  const blockMatch = /export const QUICK_SCENARIOS[\s\S]*?\];/.exec(content);
  assert.ok(blockMatch, "Could not locate QUICK_SCENARIOS in src/components/types.ts");
  const prompts: string[] = [];
  const promptRegex = /prompt:\s*"([^"]+)"/g;
  let match: RegExpExecArray | null;
  while ((match = promptRegex.exec(blockMatch[0])) !== null) {
    prompts.push(match[1]);
  }
  assert.equal(prompts.length, 5, `Expected 5 QUICK_SCENARIOS prompts, found ${prompts.length}`);
  return prompts;
}

const QUICK_PROMPTS = loadQuickScenarioPrompts();

const BASE_URL = (
  process.env.E2E_BASE_URL ||
  process.argv[2] ||
  "http://127.0.0.1:3199"
).replace(/\/+$/, "");

let passed = 0;
let failed = 0;

function getSlot(timetable: TimetableSlot[], id: string): TimetableSlot {
  const slot = timetable.find((s) => s.id === id);
  assert.ok(slot, `Expected slot ${id} to exist`);
  return slot;
}

function applyDisruptions(
  initialState: TimetableState,
  disruptions: ParsedDisruption[]
): { finalState: TimetableState; lastResult: SolveResult; results: SolveResult[] } {
  let state = initialState;
  const results: SolveResult[] = [];
  for (const d of disruptions) {
    const res = resolveDisruption(state, d);
    results.push(res);
    state = res.state;
  }
  assert.ok(results.length > 0, "Expected at least one disruption to apply");
  return {
    finalState: state,
    lastResult: results[results.length - 1],
    results,
  };
}

function formatMode(res: ParseResult): string {
  return res.fallbackReason
    ? `parserMode=${res.parserMode}, fallbackReason=${res.fallbackReason}`
    : `parserMode=${res.parserMode}`;
}

async function postDisrupt(message: string): Promise<ParseResult> {
  const response = await fetch(`${BASE_URL}/api/disrupt`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message }),
  });
  assert.equal(
    response.status,
    200,
    `POST /api/disrupt returned HTTP ${response.status} for "${message}"`
  );
  const json = (await response.json()) as ParseResult;
  assert.ok(
    json && (json.status === "parsed" || json.status === "ambiguous"),
    `Invalid response shape for "${message}": ${JSON.stringify(json)}`
  );
  return json;
}

async function runCase(name: string, fn: () => Promise<void> | void): Promise<void> {
  try {
    await fn();
    passed += 1;
    console.log(`[PASS] ${name}`);
  } catch (error) {
    failed += 1;
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[FAIL] ${name}`);
    console.error(`  ${message}`);
  }
}

function verifyScenarioResults(
  label: string,
  results: {
    pill1: ParseResult;
    pill2: ParseResult;
    pill3: ParseResult;
    pill4: ParseResult;
    pill5: ParseResult;
    para6: ParseResult;
    para7: ParseResult;
    para8a: ParseResult;
    para8b: ParseResult;
  }
): Promise<void> {
  return (async () => {
    let stateAfterPill1: TimetableState | null = null;

    await runCase(`${label} #1: "${QUICK_PROMPTS[0]}" -> swap SY-B DSA to Joshi`, () => {
      const res = results.pill1;
      console.log(`  (${formatMode(res)})`);
      assert.equal(res.status, "parsed", `Expected parsed, got ${res.status}: ${res.clarificationQuestion ?? ""}`);
      assert.ok(res.disruptions && res.disruptions.length === 1);
      assert.equal(res.disruptions[0].entityType, "teacher");
      assert.equal(res.disruptions[0].entityName, "Patil");
      assert.deepEqual(res.disruptions[0].affectedPeriods, ["11-12", "12-1"]);

      const { finalState, lastResult } = applyDisruptions(createInitialState(), res.disruptions);
      stateAfterPill1 = finalState;
      const s1 = getSlot(finalState.timetable, "slot-1");
      const s3 = getSlot(finalState.timetable, "slot-3");
      assert.equal(s1.status, "scheduled");
      assert.equal(s1.faculty, "Patil");
      assert.equal(s3.status, "swapped");
      assert.equal(s3.period, "11-12");
      assert.equal(s3.faculty, "Joshi");
      assert.equal(s3.room, "302");
      assert.equal(lastResult.verification.valid, true, lastResult.verification.errors.join("; "));
      assert.deepEqual(lastResult.verification.unresolvedSlotIds, []);
    });

    await runCase(`${label} #2 (chained on #1): "${QUICK_PROMPTS[1]}" -> reschedule DBMS Lab to 12-1/Lab 1`, () => {
      const res = results.pill2;
      console.log(`  (${formatMode(res)})`);
      assert.equal(res.status, "parsed", `Expected parsed, got ${res.status}: ${res.clarificationQuestion ?? ""}`);
      assert.ok(res.disruptions && res.disruptions.length === 1);
      assert.equal(res.disruptions[0].entityType, "lab");
      assert.equal(res.disruptions[0].entityName, "Lab 2");
      assert.deepEqual(res.disruptions[0].affectedPeriods, [...PERIODS]);

      assert.ok(stateAfterPill1, "Prerequisite pill #1 state missing");
      const { finalState, lastResult } = applyDisruptions(stateAfterPill1, res.disruptions);
      const s2 = getSlot(finalState.timetable, "slot-2");
      const s3 = getSlot(finalState.timetable, "slot-3");
      assert.equal(s2.status, "rescheduled");
      assert.equal(s2.period, "12-1");
      assert.equal(s2.room, "Lab 1");
      assert.equal(s2.faculty, "Kulkarni");
      // #1 intact
      assert.equal(s3.status, "swapped");
      assert.equal(s3.faculty, "Joshi");
      assert.equal(s3.period, "11-12");
      assert.equal(lastResult.verification.valid, true, lastResult.verification.errors.join("; "));
      assert.deepEqual(lastResult.verification.unresolvedSlotIds, []);
    });

    await runCase(`${label} #3 (chained on #1): "${QUICK_PROMPTS[2]}" -> repair SY-B DSA to Deshmukh`, () => {
      const res = results.pill3;
      console.log(`  (${formatMode(res)})`);
      assert.equal(res.status, "parsed", `Expected parsed, got ${res.status}: ${res.clarificationQuestion ?? ""}`);
      assert.ok(res.disruptions && res.disruptions.length === 1);
      assert.equal(res.disruptions[0].entityType, "teacher");
      assert.equal(res.disruptions[0].entityName, "Joshi");
      assert.deepEqual(res.disruptions[0].affectedPeriods, ["11-12"]);

      assert.ok(stateAfterPill1, "Prerequisite pill #1 state missing");
      const { finalState, lastResult } = applyDisruptions(stateAfterPill1, res.disruptions);
      const s3 = getSlot(finalState.timetable, "slot-3");
      const s4 = getSlot(finalState.timetable, "slot-4");
      assert.equal(s3.status, "swapped");
      assert.equal(s3.previousFaculty, "Joshi");
      assert.equal(s3.faculty, "Deshmukh");
      assert.equal(s3.period, "11-12");
      // SY-B Maths (12-1) untouched
      assert.equal(s4.status, "scheduled");
      assert.equal(s4.faculty, "Joshi");
      assert.equal(s4.period, "12-1");
      assert.equal(lastResult.verification.valid, true, lastResult.verification.errors.join("; "));
      assert.deepEqual(lastResult.verification.unresolvedSlotIds, []);
    });

    await runCase(`${label} #4 (standalone): "${QUICK_PROMPTS[3]}" -> 2 disruptions, DBMS Lab unsolvable`, () => {
      const res = results.pill4;
      console.log(`  (${formatMode(res)})`);
      assert.equal(res.status, "parsed", `Expected parsed, got ${res.status}: ${res.clarificationQuestion ?? ""}`);
      assert.ok(res.disruptions && res.disruptions.length === 2, `Expected 2 disruptions, got ${res.disruptions?.length ?? 0}`);
      const names = res.disruptions.map((d) => d.entityName).sort();
      assert.deepEqual(names, ["Lab 1", "Lab 2"]);
      for (const d of res.disruptions) {
        assert.equal(d.entityType, "lab");
        assert.deepEqual(d.affectedPeriods, [...PERIODS]);
      }

      const { finalState, lastResult } = applyDisruptions(createInitialState(), res.disruptions);
      const s2 = getSlot(finalState.timetable, "slot-2");
      assert.equal(s2.status, "unsolvable");
      assert.equal(s2.room, "Lab 2", "Must not invent a room");
      assert.equal(s2.faculty, "Kulkarni", "Must not invent a teacher");
      assert.equal(lastResult.verification.valid, false);
      assert.deepEqual(lastResult.verification.unresolvedSlotIds, ["slot-2"]);
    });

    await runCase(`${label} #5: "${QUICK_PROMPTS[4]}" -> ambiguous`, () => {
      const res = results.pill5;
      console.log(`  (${formatMode(res)})`);
      assert.equal(res.status, "ambiguous", `Expected ambiguous, got ${res.status}`);
      assert.ok(
        typeof res.clarificationQuestion === "string" &&
          res.clarificationQuestion.trim().length > 0,
        "Expected non-empty clarificationQuestion"
      );
      assert.ok(!res.disruptions || res.disruptions.length === 0);
    });

    await runCase(`${label} #6 (paraphrase): "Patil sir won't be there post 11"`, () => {
      const res = results.para6;
      console.log(`  (${formatMode(res)})`);
      assert.equal(res.status, "parsed", `Expected parsed, got ${res.status}: ${res.clarificationQuestion ?? ""}`);
      assert.ok(res.disruptions && res.disruptions.length === 1);
      assert.equal(res.disruptions[0].entityType, "teacher");
      assert.equal(res.disruptions[0].entityName, "Patil");
      assert.deepEqual(res.disruptions[0].affectedPeriods, ["11-12", "12-1"]);
    });

    await runCase(`${label} #7 (paraphrase): "Lab 2 computers stopped working"`, () => {
      const res = results.para7;
      console.log(`  (${formatMode(res)})`);
      assert.equal(res.status, "parsed", `Expected parsed, got ${res.status}: ${res.clarificationQuestion ?? ""}`);
      assert.ok(res.disruptions && res.disruptions.length === 1);
      assert.equal(res.disruptions[0].entityType, "lab");
      assert.equal(res.disruptions[0].entityName, "Lab 2");
      assert.deepEqual(res.disruptions[0].affectedPeriods, [...PERIODS]);
    });

    await runCase(`${label} #8 (paraphrase): "Patil sir absent" -> ambiguous, then "Patil sir absent after 11" -> parsed`, () => {
      const resA = results.para8a;
      const resB = results.para8b;
      console.log(`  (8a: ${formatMode(resA)} | 8b: ${formatMode(resB)})`);
      assert.equal(resA.status, "ambiguous", `Expected ambiguous for no-time teacher, got ${resA.status}`);
      assert.ok(
        typeof resA.clarificationQuestion === "string" &&
          resA.clarificationQuestion.trim().length > 0,
        "Expected non-empty clarificationQuestion"
      );
      assert.match(
        resA.clarificationQuestion,
        /when|period|time|from|which|10-11|11-12|12-1|all day/i,
        `Expected time question, got "${resA.clarificationQuestion}"`
      );
      assert.equal(resB.status, "parsed", `Expected parsed for follow-up, got ${resB.status}: ${resB.clarificationQuestion ?? ""}`);
      assert.ok(resB.disruptions && resB.disruptions.length === 1);
      assert.equal(resB.disruptions[0].entityType, "teacher");
      assert.equal(resB.disruptions[0].entityName, "Patil");
      assert.deepEqual(resB.disruptions[0].affectedPeriods, ["11-12", "12-1"]);
    });
  })();
}

async function main(): Promise<void> {
  console.log(`=== ClassRescue E2E Verification (${BASE_URL}) ===\n`);

  // Verify QUICK_SCENARIOS prompts match expected order
  const expectedPrompts = [
    "Patil sir is on leave after 11",
    "Lab 2 PCs are down today",
    "Joshi is on leave at 11-12",
    "Both Lab 1 and Lab 2 are down today",
    "Someone is absent",
  ];
  assert.deepEqual(
    QUICK_PROMPTS,
    expectedPrompts,
    "QUICK_SCENARIOS prompts changed; update E2E expectations accordingly"
  );

  // 1. Live HTTP checks
  console.log("-- Live HTTP Endpoints --");

  await runCase("GET /api/health -> 200 { status: 'ok', app: 'classrescue' }", async () => {
    const res = await fetch(`${BASE_URL}/api/health`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as { status?: string; app?: string };
    assert.deepEqual(body, { status: "ok", app: "classrescue" });
  });

  await runCase("GET / -> 200 and contains CLASSRESCUE", async () => {
    const res = await fetch(`${BASE_URL}/`);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.ok(
      html.toUpperCase().includes("CLASSRESCUE"),
      "Home page HTML did not contain CLASSRESCUE"
    );
  });

  // 2. Live API mode (POST /api/disrupt)
  console.log("\n-- Live API Mode (POST /api/disrupt) --");
  const liveResults = {
    pill1: await postDisrupt(QUICK_PROMPTS[0]),
    pill2: await postDisrupt(QUICK_PROMPTS[1]),
    pill3: await postDisrupt(QUICK_PROMPTS[2]),
    pill4: await postDisrupt(QUICK_PROMPTS[3]),
    pill5: await postDisrupt(QUICK_PROMPTS[4]),
    para6: await postDisrupt("Patil sir won't be there post 11"),
    para7: await postDisrupt("Lab 2 computers stopped working"),
    para8a: await postDisrupt("Patil sir absent"),
    para8b: await postDisrupt("Patil sir absent after 11"),
  };
  await verifyScenarioResults("Live API", liveResults);

  // 3. Direct Fallback Parser Parity
  console.log("\n-- Direct Fallback Parity (parseDisruptionFallback) --");
  const { knownTeachers, knownRooms } = deriveKnownResources();
  const fallbackResults = {
    pill1: parseDisruptionFallback(QUICK_PROMPTS[0], knownTeachers, knownRooms),
    pill2: parseDisruptionFallback(QUICK_PROMPTS[1], knownTeachers, knownRooms),
    pill3: parseDisruptionFallback(QUICK_PROMPTS[2], knownTeachers, knownRooms),
    pill4: parseDisruptionFallback(QUICK_PROMPTS[3], knownTeachers, knownRooms),
    pill5: parseDisruptionFallback(QUICK_PROMPTS[4], knownTeachers, knownRooms),
    para6: parseDisruptionFallback("Patil sir won't be there post 11", knownTeachers, knownRooms),
    para7: parseDisruptionFallback("Lab 2 computers stopped working", knownTeachers, knownRooms),
    para8a: parseDisruptionFallback("Patil sir absent", knownTeachers, knownRooms),
    para8b: parseDisruptionFallback("Patil sir absent after 11", knownTeachers, knownRooms),
  };
  await verifyScenarioResults("Fallback", fallbackResults);

  // 4. Bug 1: /api/disrupt other-day short-circuit (before Gemini)
  console.log("\n-- Other-Day Guard (Live /api/disrupt before Gemini) --");
  const otherDayCases = [
    "Patil sir is on leave tomorrow after 11",
    "Lab 2 was down yesterday",
    "Patil sir is on leave on Monday",
    "Lab 2 is down next week",
    "Room 302 booked next month",
    "Patil sir absent on 25 Dec",
    "Lab 2 down on 2026-12-25",
    "Room 302 booked on 25/12/2026",
  ];
  for (const msg of otherDayCases) {
    await runCase(`POST /api/disrupt rejects other day "${msg}" before Gemini`, async () => {
      const res = await postDisrupt(msg);
      assert.equal(res.status, "ambiguous", `Expected ambiguous, got ${res.status}`);
      assert.equal(
        res.parserMode,
        "local-fallback",
        `Expected local-fallback (short-circuit before Gemini), got ${res.parserMode}`
      );
      assert.equal(res.clarificationQuestion, OTHER_DAY_CLARIFICATION);
      assert.equal(res.fallbackReason, undefined);
      assert.ok(!res.disruptions || res.disruptions.length === 0);
    });
  }

  // 5. Bug 2: Duplicate-disruption guard (areAllDisruptionsRecorded)
  console.log("\n-- Duplicate-Disruption Guard (areAllDisruptionsRecorded) --");
  const jiti = createJiti(__filename, {
    alias: { "@": path.resolve(__dirname, "../src") },
  });
  const typesMod = (await jiti.import("../src/components/types.ts")) as {
    ALREADY_RECORDED_MESSAGE: string;
    areAllDisruptionsRecorded: (
      unavailable: TimetableState["unavailable"],
      disruptions: ReadonlyArray<
        Pick<ParsedDisruption, "entityType" | "entityName" | "affectedPeriods">
      >
    ) => boolean;
  };
  const { areAllDisruptionsRecorded, ALREADY_RECORDED_MESSAGE } = typesMod;

  await runCase("Duplicate guard returns true only when every period is already recorded", () => {
    assert.equal(ALREADY_RECORDED_MESSAGE, "Already recorded, no change.");
    const state1 = resolveDisruption(createInitialState(), {
      entityType: "teacher",
      entityName: "Patil",
      affectedPeriods: ["11-12", "12-1"],
      rawMessage: "Patil sir is on leave after 11",
    }).state;

    // Exact repeat -> true
    assert.equal(
      areAllDisruptionsRecorded(state1.unavailable, [
        { entityType: "teacher", entityName: "Patil", affectedPeriods: ["11-12", "12-1"] },
      ]),
      true
    );
    // Strict subset -> true
    assert.equal(
      areAllDisruptionsRecorded(state1.unavailable, [
        { entityType: "teacher", entityName: " patil ", affectedPeriods: ["11-12"] },
      ]),
      true
    );
    // Adds one new period ("10-11") -> false (must still apply)
    assert.equal(
      areAllDisruptionsRecorded(state1.unavailable, [
        { entityType: "teacher", entityName: "Patil", affectedPeriods: ["10-11", "11-12", "12-1"] },
      ]),
      false
    );
    // Wrong entity bucket -> false
    assert.equal(
      areAllDisruptionsRecorded(state1.unavailable, [
        { entityType: "room", entityName: "Patil", affectedPeriods: ["11-12"] },
      ]),
      false
    );
    // Empty disruptions -> false
    assert.equal(areAllDisruptionsRecorded(state1.unavailable, []), false);

    // Multi-disruption: Lab 2 already recorded, Lab 1 new -> false
    const state2 = resolveDisruption(state1, {
      entityType: "lab",
      entityName: "Lab 2",
      affectedPeriods: [...PERIODS],
      rawMessage: "Lab 2 PCs are down today",
    }).state;
    assert.equal(
      areAllDisruptionsRecorded(state2.unavailable, [
        { entityType: "lab", entityName: "Lab 2", affectedPeriods: [...PERIODS] },
      ]),
      true
    );
    assert.equal(
      areAllDisruptionsRecorded(state2.unavailable, [
        { entityType: "lab", entityName: "Lab 1", affectedPeriods: [...PERIODS] },
        { entityType: "lab", entityName: "Lab 2", affectedPeriods: [...PERIODS] },
      ]),
      false
    );

    // Both Lab 1 and Lab 2 recorded -> true
    const state3 = resolveDisruption(state2, {
      entityType: "lab",
      entityName: "Lab 1",
      affectedPeriods: [...PERIODS],
      rawMessage: "Lab 1 is down today",
    }).state;
    assert.equal(
      areAllDisruptionsRecorded(state3.unavailable, [
        { entityType: "lab", entityName: "Lab 1", affectedPeriods: [...PERIODS] },
        { entityType: "lab", entityName: "Lab 2", affectedPeriods: [...PERIODS] },
      ]),
      true
    );
  });

  console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
  if (failed > 0) {
    process.exitCode = 1;
  } else {
    console.log("ALL E2E ASSERTIONS PASSED.");
  }
}

main().catch((error) => {
  console.error("E2E runner failed:", error instanceof Error ? error.message : String(error));
  process.exit(1);
});
