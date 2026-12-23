"use client";

import { useCallback, useMemo, useState } from "react";
import { MotionConfig } from "framer-motion";
import {
  createInitialState,
  PERIODS,
  type Disruption,
  type PatchType,
  type Period,
  type SlotPatch,
  type TimetableSlot,
  type TimetableState,
  type UnavailableConstraints,
} from "@/lib/data";
import { resolveDisruption, verifyZeroClashes } from "@/lib/solver";
import type { ParseResult, ParserMode } from "@/lib/fallbackParser";
import { HeaderBar } from "./HeaderBar";
import { CommandBar } from "./CommandBar";
import { DisruptionRail } from "./DisruptionRail";
import { TimetableGrid } from "./TimetableGrid";
import { ReasoningPanel } from "./ReasoningPanel";
import { NoticeSlip } from "./NoticeSlip";
import { ResourceMatrix, type ResourceHighlight } from "./ResourceMatrix";
import {
  StressTestPanel,
  type StressTestBaseMode,
} from "./StressTestPanel";
import { QuickHighlightsModal } from "./QuickHighlightsModal";
import {
  ALREADY_RECORDED_MESSAGE,
  areAllDisruptionsRecorded,
  formatCombinedNotice,
  type CommandLogEntry,
  type DispatchMode,
  type PreviewPlan,
  type QuickScenario,
  type SlotChangeRecord,
  type TimeMachineStep,
  type UndoSnapshot,
} from "./types";

function cloneUnavailableSnapshot(
  unavailable: UnavailableConstraints
): UnavailableConstraints {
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

function isParseResult(value: unknown): value is ParseResult {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const obj = value as Record<string, unknown>;
  if (obj.status !== "parsed" && obj.status !== "ambiguous") return false;
  if (obj.parserMode !== "gemini" && obj.parserMode !== "local-fallback") {
    return false;
  }
  if (obj.status === "parsed" && !Array.isArray(obj.disruptions)) return false;
  return true;
}

async function postDisrupt(
  message: string
): Promise<{ ok: true; data: ParseResult } | { ok: false; error: string }> {
  try {
    const response = await fetch("/api/disrupt", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message }),
    });

    if (!response.ok) {
      let detail = `Server returned HTTP ${response.status}.`;
      try {
        const errBody = (await response.json()) as { error?: unknown };
        if (typeof errBody.error === "string" && errBody.error.trim().length > 0) {
          detail = `${errBody.error} (HTTP ${response.status})`;
        }
      } catch {
        // Keep HTTP status message when response body is not JSON.
      }
      return { ok: false, error: detail };
    }

    const payload: unknown = await response.json();
    if (!isParseResult(payload)) {
      return {
        ok: false,
        error: "Server returned an unexpected response format.",
      };
    }

    return { ok: true, data: payload };
  } catch (error) {
    const reason =
      error instanceof Error && error.message
        ? error.message
        : "Network connection failed.";
    return {
      ok: false,
      error: `Unable to reach /api/disrupt: ${reason}`,
    };
  }
}

export function ClassRescueApp() {
  const [timetableState, setTimetableState] = useState<TimetableState>(() =>
    createInitialState()
  );
  const [undoStack, setUndoStack] = useState<UndoSnapshot[]>([]);
  const [commandLog, setCommandLog] = useState<CommandLogEntry[]>([]);
  const [latestNotice, setLatestNotice] = useState("");
  const [latestChanges, setLatestChanges] = useState<SlotChangeRecord[]>([]);
  const [latestDisruptionCount, setLatestDisruptionCount] = useState(0);
  const [parserMode, setParserMode] = useState<ParserMode | null>(null);
  const [fallbackReason, setFallbackReason] = useState<string | undefined>(
    undefined
  );

  const [inputValue, setInputValue] = useState("");
  const [dispatchMode, setDispatchMode] = useState<DispatchMode>("live");
  const [previewPlan, setPreviewPlan] = useState<PreviewPlan | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [clarificationQuestion, setClarificationQuestion] = useState<
    string | null
  >(null);
  const [clarificationAttempt, setClarificationAttempt] = useState(0);
  const [ambiguousOriginalMessage, setAmbiguousOriginalMessage] = useState<
    string | null
  >(null);
  const [lastWasAmbiguous, setLastWasAmbiguous] = useState(false);
  const [viewBaseline, setViewBaseline] = useState(false);
  const [timeMachineIndex, setTimeMachineIndex] = useState<number | null>(null);
  const [highlightedResource, setHighlightedResource] =
    useState<ResourceHighlight | null>(null);
  const [stressTestOpen, setStressTestOpen] = useState(false);

  const isTimeMachineReadOnly =
    timeMachineIndex !== null &&
    timeMachineIndex >= 0 &&
    timeMachineIndex < undoStack.length;

  const inspectedSnapshot = isTimeMachineReadOnly
    ? undoStack[timeMachineIndex]
    : null;

  const timeMachineSteps = useMemo<TimeMachineStep[]>(() => {
    if (timetableState.history.length === 0 && undoStack.length === 0) {
      return [];
    }
    const steps: TimeMachineStep[] = undoStack.map((snap, idx) => {
      const padded = String(idx).padStart(2, "0");
      const lastEntry =
        snap.commandLog.length > 0
          ? snap.commandLog[snap.commandLog.length - 1]
          : null;
      return {
        stepIndex: idx,
        label: idx === 0 ? "Start of Day" : `Step ${padded}`,
        detail:
          idx === 0
            ? "Original clash-free timetable"
            : lastEntry?.rawMessage ??
              `${snap.state.history.length} ${snap.state.history.length === 1 ? "change" : "changes"}`,
        disruptionCount: snap.state.history.length,
        isLive: false,
      };
    });
    const liveIdx = undoStack.length;
    const livePadded = String(liveIdx).padStart(2, "0");
    const liveEntry =
      commandLog.length > 0 ? commandLog[commandLog.length - 1] : null;
    steps.push({
      stepIndex: liveIdx,
      label: `Step ${livePadded}: Today`,
      detail: liveEntry?.rawMessage ?? "Current schedule",
      disruptionCount: timetableState.history.length,
      isLive: true,
    });
    return steps;
  }, [commandLog, timetableState.history.length, undoStack]);

  const activeStepIndex = isTimeMachineReadOnly
    ? timeMachineIndex
    : undoStack.length;

  const displayState = inspectedSnapshot?.state ?? timetableState;
  const displayCommandLog = inspectedSnapshot?.commandLog ?? commandLog;
  const displayLatestNotice = inspectedSnapshot?.latestNotice ?? latestNotice;
  const displayLatestChanges = inspectedSnapshot?.latestChanges ?? latestChanges;
  const displayParserMode = inspectedSnapshot
    ? inspectedSnapshot.parserMode
    : parserMode;
  const displayFallbackReason = inspectedSnapshot
    ? inspectedSnapshot.fallbackReason
    : fallbackReason;

  const verification = useMemo(
    () => verifyZeroClashes(displayState.timetable, displayState.unavailable),
    [displayState.timetable, displayState.unavailable]
  );

  const latestCommand =
    displayCommandLog.length > 0
      ? displayCommandLog[displayCommandLog.length - 1]
      : null;

  const computePlan = useCallback(
    (
      rawMessage: string,
      parsed: ParseResult,
      baseOverride?: { state: TimetableState; commandCount: number }
    ): PreviewPlan | null => {
      const disruptions = parsed.disruptions ?? [];
      if (disruptions.length === 0) return null;

      const baseState = baseOverride?.state ?? timetableState;
      const baseCommandCount = baseOverride?.commandCount ?? commandLog.length;

      const beforeById = new Map(
        baseState.timetable.map((slot) => [slot.id, slot])
      );
      const previouslyChangedIds = new Set(
        baseState.timetable
          .filter((slot) => slot.status !== "scheduled")
          .map((slot) => slot.id)
      );

      let runningState = baseState;
      const touchedIds = new Set<string>();
      const touchedMeta = new Map<
        string,
        {
          patchType: PatchType;
          reason: string;
          patch: SlotPatch;
          prePatchTimetable: TimetableSlot[];
          prePatchUnavailable: UnavailableConstraints;
        }
      >();

      for (const disruption of disruptions) {
        const stepTimetable = runningState.timetable.map((slot) => ({ ...slot }));
        const result = resolveDisruption(runningState, disruption);
        const stepUnavailable = cloneUnavailableSnapshot(result.state.unavailable);

        for (const patch of result.patches) {
          const prePatchTimetable = stepTimetable.map((slot) => ({ ...slot }));
          touchedIds.add(patch.slotId);
          touchedMeta.set(patch.slotId, {
            patchType: patch.patchType,
            reason: patch.reason,
            patch,
            prePatchTimetable,
            prePatchUnavailable: stepUnavailable,
          });

          const idx = stepTimetable.findIndex((s) => s.id === patch.slotId);
          if (idx >= 0) {
            stepTimetable[idx] = {
              ...stepTimetable[idx],
              period: patch.newPeriod,
              faculty: patch.newFaculty,
              room: patch.newRoom,
              status: patch.patchType,
            };
          }
        }

        runningState = result.state;
      }

      const nextVerification = verifyZeroClashes(
        runningState.timetable,
        runningState.unavailable
      );

      const changes: SlotChangeRecord[] = [];
      for (const afterSlot of runningState.timetable) {
        if (!touchedIds.has(afterSlot.id)) continue;
        const beforeSlot = beforeById.get(afterSlot.id);
        const meta = touchedMeta.get(afterSlot.id);
        if (!beforeSlot || !meta) continue;

        changes.push({
          slotId: afterSlot.id,
          className: afterSlot.className,
          subject: afterSlot.subject,
          isLab: afterSlot.isLab,
          patchType: afterSlot.patchType ?? meta.patchType,
          previousPeriod: beforeSlot.period,
          previousFaculty: beforeSlot.faculty,
          previousRoom: beforeSlot.room,
          newPeriod: afterSlot.period,
          newFaculty: afterSlot.faculty,
          newRoom: afterSlot.room,
          reason: meta.reason,
          repairStatus: previouslyChangedIds.has(afterSlot.id)
            ? "repaired"
            : "new",
          patch: meta.patch,
          prePatchTimetable: meta.prePatchTimetable,
          prePatchUnavailable: meta.prePatchUnavailable,
        });
      }

      const repairedSlotIds = [...previouslyChangedIds].filter((id) =>
        touchedIds.has(id)
      );
      const preservedSlotIds = [...previouslyChangedIds].filter(
        (id) => !touchedIds.has(id)
      );

      const combinedNotice = formatCombinedNotice(changes, nextVerification);
      const entry: CommandLogEntry = {
        id: `cmd-${baseCommandCount + 1}-${disruptions.length}`,
        rawMessage,
        parserMode: parsed.parserMode,
        fallbackReason: parsed.fallbackReason,
        disruptions,
        changes,
        preservedSlotIds,
        repairedSlotIds,
        timestamp: new Date().toISOString(),
        notice: combinedNotice,
      };

      return {
        rawMessage,
        parsed,
        proposedState: runningState,
        changes,
        repairedSlotIds,
        preservedSlotIds,
        verification: nextVerification,
        notice: combinedNotice,
        entry,
      };
    },
    [commandLog.length, timetableState]
  );

  const commitPlan = useCallback(
    (plan: PreviewPlan) => {
      const snapshot: UndoSnapshot = {
        state: timetableState,
        commandLog,
        latestNotice,
        parserMode,
        fallbackReason,
        latestChanges,
        latestDisruptionCount,
      };

      setUndoStack((prev) => [...prev, snapshot]);
      setTimetableState(plan.proposedState);
      setCommandLog((prev) => [...prev, plan.entry]);
      setLatestNotice(plan.notice);
      setLatestChanges(plan.changes);
      setLatestDisruptionCount(plan.entry.disruptions.length);
      setParserMode(plan.parsed.parserMode);
      setFallbackReason(plan.parsed.fallbackReason);
      setPreviewPlan(null);
      setClarificationQuestion(null);
      setClarificationAttempt(0);
      setAmbiguousOriginalMessage(null);
      setLastWasAmbiguous(false);
      setErrorMessage(null);
      setInfoMessage(null);
      setViewBaseline(false);
      setTimeMachineIndex(null);
      setInputValue("");
    },
    [
      commandLog,
      fallbackReason,
      latestChanges,
      latestDisruptionCount,
      latestNotice,
      parserMode,
      timetableState,
    ]
  );

  const applyParsedDisruptions = useCallback(
    (rawMessage: string, parsed: ParseResult, mode: DispatchMode) => {
      const disruptions = parsed.disruptions ?? [];
      if (disruptions.length === 0) return;

      if (areAllDisruptionsRecorded(timetableState.unavailable, disruptions)) {
        setParserMode(parsed.parserMode);
        setFallbackReason(parsed.fallbackReason);
        setPreviewPlan(null);
        setClarificationQuestion(null);
        setClarificationAttempt(0);
        setAmbiguousOriginalMessage(null);
        setLastWasAmbiguous(false);
        setErrorMessage(null);
        setInfoMessage(ALREADY_RECORDED_MESSAGE);
        setInputValue("");
        return;
      }

      const plan = computePlan(rawMessage, parsed);
      if (!plan) return;

      if (mode === "preview") {
        setPreviewPlan(plan);
        setParserMode(parsed.parserMode);
        setFallbackReason(parsed.fallbackReason);
        setClarificationQuestion(null);
        setClarificationAttempt(0);
        setAmbiguousOriginalMessage(null);
        setLastWasAmbiguous(false);
        setErrorMessage(null);
        setInfoMessage(null);
        setViewBaseline(false);
        return;
      }

      commitPlan(plan);
    },
    [commitPlan, computePlan, timetableState.unavailable]
  );

  const dispatchMessage = useCallback(
    async (rawText: string, options?: { fresh?: boolean }) => {
      const trimmed = rawText.trim();
      if (!trimmed || isLoading || isTimeMachineReadOnly) return;

      const isFresh = options?.fresh ?? false;
      const shouldTryClarificationFollowUp =
        !isFresh && lastWasAmbiguous && ambiguousOriginalMessage !== null;

      setIsLoading(true);
      setErrorMessage(null);
      setInfoMessage(null);

      try {
        // Always send { message } alone first.
        const firstRes = await postDisrupt(trimmed);
        if (!firstRes.ok) {
          setErrorMessage(firstRes.error);
          return;
        }

        const firstResult = firstRes.data;
        setParserMode(firstResult.parserMode);
        setFallbackReason(firstResult.fallbackReason);

        if (firstResult.status === "parsed") {
          applyParsedDisruptions(trimmed, firstResult, dispatchMode);
          return;
        }

        // First attempt was ambiguous.
        if (shouldTryClarificationFollowUp && ambiguousOriginalMessage) {
          const combined = `${ambiguousOriginalMessage} ${trimmed}`;
          const retryRes = await postDisrupt(combined);
          if (!retryRes.ok) {
            setErrorMessage(retryRes.error);
            return;
          }

          const retryResult = retryRes.data;
          setParserMode(retryResult.parserMode);
          setFallbackReason(retryResult.fallbackReason);

          if (retryResult.status === "parsed") {
            applyParsedDisruptions(combined, retryResult, dispatchMode);
            return;
          }

          setClarificationQuestion(
            retryResult.clarificationQuestion ??
              "Could you clarify which teacher, room, or lab and which period(s)?"
          );
          setClarificationAttempt((prev) => prev + 1);
          setLastWasAmbiguous(true);
          return;
        }

        setClarificationQuestion(
          firstResult.clarificationQuestion ??
            "Could you clarify which teacher, room, or lab and which period(s)?"
        );
        setClarificationAttempt((prev) => prev + 1);
        setAmbiguousOriginalMessage(trimmed);
        setLastWasAmbiguous(true);
      } finally {
        setIsLoading(false);
      }
    },
    [
      ambiguousOriginalMessage,
      applyParsedDisruptions,
      dispatchMode,
      isLoading,
      isTimeMachineReadOnly,
      lastWasAmbiguous,
    ]
  );

  const handleSubmit = useCallback(() => {
    void dispatchMessage(inputValue, { fresh: false });
  }, [dispatchMessage, inputValue]);

  const handleScenarioClick = useCallback(
    (scenario: QuickScenario) => {
      setInputValue(scenario.prompt);
      void dispatchMessage(scenario.prompt, { fresh: true });
    },
    [dispatchMessage]
  );

  const handleApprovePreview = useCallback(() => {
    if (!previewPlan || isTimeMachineReadOnly) return;
    commitPlan(previewPlan);
  }, [commitPlan, isTimeMachineReadOnly, previewPlan]);

  const handleCancelPreview = useCallback(() => {
    setPreviewPlan(null);
  }, []);

  const handleUndo = useCallback(() => {
    if (undoStack.length === 0 || isTimeMachineReadOnly) return;
    const previous = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    setTimetableState(previous.state);
    setCommandLog(previous.commandLog);
    setLatestNotice(previous.latestNotice);
    setParserMode(previous.parserMode);
    setFallbackReason(previous.fallbackReason);
    setLatestChanges(previous.latestChanges);
    setLatestDisruptionCount(previous.latestDisruptionCount);
    setPreviewPlan(null);
    setErrorMessage(null);
    setInfoMessage(null);
    setClarificationQuestion(null);
    setClarificationAttempt(0);
    setAmbiguousOriginalMessage(null);
    setLastWasAmbiguous(false);
    setViewBaseline(false);
    setTimeMachineIndex(null);
  }, [isTimeMachineReadOnly, undoStack]);

  const handleLoadStressScenario = useCallback(
    (disruption: Disruption, baseMode: StressTestBaseMode) => {
      if (isTimeMachineReadOnly) return;
      const summary = `${disruption.entityName} unavailable (${disruption.affectedPeriods.join(", ")})`;
      const parsed: ParseResult = {
        status: "parsed",
        parserMode: "local-fallback",
        fallbackReason: "Loaded from Backup Readiness Check",
        disruptions: [
          {
            ...disruption,
            affectedPeriods: [...disruption.affectedPeriods],
            summary,
          },
        ],
      };

      setStressTestOpen(false);
      setPreviewPlan(null);
      setClarificationQuestion(null);
      setClarificationAttempt(0);
      setAmbiguousOriginalMessage(null);
      setLastWasAmbiguous(false);
      setErrorMessage(null);
      setViewBaseline(false);
      setHighlightedResource(null);
      setInputValue("");

      if (baseMode === "baseline") {
        const freshBaseline = createInitialState();
        const plan = computePlan(disruption.rawMessage, parsed, {
          state: freshBaseline,
          commandCount: 0,
        });
        if (!plan) return;

        const baselineSnapshot: UndoSnapshot = {
          state: freshBaseline,
          commandLog: [],
          latestNotice: "",
          parserMode: null,
          fallbackReason: undefined,
          latestChanges: [],
          latestDisruptionCount: 0,
        };

        setUndoStack([baselineSnapshot]);
        setTimetableState(plan.proposedState);
        setCommandLog([plan.entry]);
        setLatestNotice(plan.notice);
        setLatestChanges(plan.changes);
        setLatestDisruptionCount(plan.entry.disruptions.length);
        setParserMode(plan.parsed.parserMode);
        setFallbackReason(plan.parsed.fallbackReason);
        setTimeMachineIndex(null);
        setInfoMessage(
          `Loaded backup check from original timetable: ${disruption.entityName} unavailable all day.`
        );
        return;
      }

      if (
        areAllDisruptionsRecorded(
          timetableState.unavailable,
          parsed.disruptions ?? []
        )
      ) {
        setInfoMessage(ALREADY_RECORDED_MESSAGE);
        return;
      }

      const plan = computePlan(disruption.rawMessage, parsed);
      if (!plan) return;
      commitPlan(plan);
      setInfoMessage(
        `Loaded backup check on current timetable: ${disruption.entityName} unavailable all day.`
      );
    },
    [commitPlan, computePlan, isTimeMachineReadOnly, timetableState.unavailable]
  );

  const handleReset = useCallback(() => {
    setTimetableState(createInitialState());
    setUndoStack([]);
    setCommandLog([]);
    setLatestNotice("");
    setLatestChanges([]);
    setLatestDisruptionCount(0);
    setParserMode(null);
    setFallbackReason(undefined);
    setPreviewPlan(null);
    setErrorMessage(null);
    setInfoMessage(null);
    setClarificationQuestion(null);
    setClarificationAttempt(0);
    setAmbiguousOriginalMessage(null);
    setLastWasAmbiguous(false);
    setViewBaseline(false);
    setTimeMachineIndex(null);
    setHighlightedResource(null);
    setInputValue("");
  }, []);

  const handleTimeMachineChange = useCallback(
    (stepIndex: number) => {
      if (stepIndex >= undoStack.length) {
        setTimeMachineIndex(null);
      } else {
        setTimeMachineIndex(Math.max(0, stepIndex));
        setViewBaseline(false);
        setStressTestOpen(false);
      }
    },
    [undoStack.length]
  );

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex min-h-screen flex-col">
        <HeaderBar
          activeDisruptionCount={displayState.history.length}
          parserMode={displayParserMode}
          fallbackReason={displayFallbackReason}
          verification={verification}
          canUndo={undoStack.length > 0 && !isTimeMachineReadOnly}
          onOpenStressTest={() => {
            if (!isTimeMachineReadOnly) setStressTestOpen(true);
          }}
          onUndo={handleUndo}
          onReset={handleReset}
        />

        <main className="mx-auto w-full max-w-7xl flex-1 space-y-5 px-4 py-5 sm:px-6 sm:py-6">
          <CommandBar
            inputValue={inputValue}
            onInputChange={setInputValue}
            onSubmit={handleSubmit}
            onScenarioClick={handleScenarioClick}
            dispatchMode={dispatchMode}
            onDispatchModeChange={setDispatchMode}
            isLoading={isLoading}
            disabled={isTimeMachineReadOnly}
            clarificationQuestion={clarificationQuestion}
            clarificationAttempt={clarificationAttempt}
            onDismissClarification={() => {
              setClarificationQuestion(null);
              setClarificationAttempt(0);
              setAmbiguousOriginalMessage(null);
              setLastWasAmbiguous(false);
            }}
            errorMessage={errorMessage}
            onDismissError={() => setErrorMessage(null)}
            infoMessage={infoMessage}
            onDismissInfo={() => setInfoMessage(null)}
          />

          <DisruptionRail history={displayState.history} />

          {/* Responsive 12-col Desktop Dispatch Layout */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
            <div className="lg:col-span-8">
              <TimetableGrid
                timetable={displayState.timetable}
                viewBaseline={viewBaseline}
                onToggleBaseline={() => setViewBaseline((prev) => !prev)}
                highlightedResource={highlightedResource}
                previewPlan={previewPlan}
                onApprovePreview={handleApprovePreview}
                onCancelPreview={handleCancelPreview}
                timeMachineSteps={timeMachineSteps}
                timeMachineIndex={activeStepIndex}
                isTimeMachineReadOnly={isTimeMachineReadOnly}
                onTimeMachineChange={handleTimeMachineChange}
                onReturnToLive={() => setTimeMachineIndex(null)}
              />
            </div>

            <div className="space-y-4 lg:col-span-4">
              <ResourceMatrix
                state={displayState}
                highlightedResource={highlightedResource}
                onHighlightChange={setHighlightedResource}
              />
              <ReasoningPanel
                latestCommand={latestCommand}
                commandLog={displayCommandLog}
                timetable={displayState.timetable}
              />
              <NoticeSlip
                notice={displayLatestNotice}
                verification={verification}
                state={displayState}
                latestChanges={displayLatestChanges}
                latestCommand={latestCommand}
              />
            </div>
          </div>
        </main>

        <StressTestPanel
          isOpen={stressTestOpen}
          currentState={timetableState}
          onClose={() => setStressTestOpen(false)}
          onLoadScenario={handleLoadStressScenario}
        />

        <QuickHighlightsModal />
      </div>
    </MotionConfig>
  );
}
