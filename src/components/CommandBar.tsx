"use client";

import type { FormEvent } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowRight,
  Eye,
  Loader2,
  MessageSquareWarning,
  X,
  Zap,
} from "lucide-react";
import {
  QUICK_SCENARIOS,
  type DispatchMode,
  type QuickScenario,
} from "./types";

interface CommandBarProps {
  inputValue: string;
  onInputChange: (value: string) => void;
  onSubmit: () => void;
  onScenarioClick: (scenario: QuickScenario) => void;
  dispatchMode?: DispatchMode;
  onDispatchModeChange?: (mode: DispatchMode) => void;
  isLoading: boolean;
  disabled?: boolean;
  clarificationQuestion: string | null;
  clarificationAttempt?: number;
  onDismissClarification: () => void;
  errorMessage: string | null;
  onDismissError: () => void;
  infoMessage?: string | null;
  onDismissInfo?: () => void;
}

const INTENT_DOT_CLASS: Record<QuickScenario["intent"], string> = {
  swap: "bg-[#B8F229]",
  reschedule: "bg-[#1D4ED8]",
  repair: "bg-[#FF4F00]",
  unsolvable: "bg-[#E11D48]",
  ambiguous: "bg-[#FEF3C7]",
};

export function CommandBar({
  inputValue,
  onInputChange,
  onSubmit,
  onScenarioClick,
  dispatchMode = "live",
  onDispatchModeChange,
  isLoading,
  disabled = false,
  clarificationQuestion,
  clarificationAttempt = 0,
  onDismissClarification,
  errorMessage,
  onDismissError,
  infoMessage = null,
  onDismissInfo,
}: CommandBarProps) {
  const isPreviewMode = dispatchMode === "preview";
  const controlsDisabled = isLoading || disabled;

  function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (controlsDisabled || inputValue.trim().length === 0) return;
    onSubmit();
  }

  return (
    <section
      aria-label="Disruption command input"
      className="brutal-card p-4 sm:p-5"
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <label
          htmlFor="dispatch-input"
          className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#111111]"
        >
          DISPATCH COMMAND // NATURAL LANGUAGE INPUT
        </label>
        {clarificationQuestion && (
          <span className="inline-flex items-center border border-[#111111] bg-[#FEF3C7] px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-[#92400E]">
            AWAITING CLARIFICATION
          </span>
        )}
      </div>

      <form
        onSubmit={handleFormSubmit}
        className="flex flex-col gap-3 sm:flex-row sm:items-stretch"
      >
        <input
          id="dispatch-input"
          type="text"
          value={inputValue}
          onChange={(event) => onInputChange(event.target.value)}
          disabled={controlsDisabled}
          maxLength={500}
          placeholder={
            disabled
              ? "Time Machine active (read-only) — click Return to Live to dispatch"
              : "Describe what went wrong — e.g. Patil sir won't be there post 11"
          }
          className="min-w-0 flex-1 border-2 border-[#111111] bg-[#FFFDF8] px-3.5 py-3 font-mono text-sm text-[#111111] placeholder:text-[#111111]/45 focus:bg-[#FFFDF8] focus:outline-none focus:ring-2 focus:ring-[#FF4F00] focus:ring-offset-0 disabled:opacity-60"
        />

        <div className="flex shrink-0 items-stretch gap-2">
          {onDispatchModeChange && (
            <div
              role="group"
              aria-label="Dispatch mode"
              className="inline-flex shrink-0 border-2 border-[#111111] bg-[#F4F1EA] shadow-[3px_3px_0px_#111111]"
            >
              <button
                type="button"
                disabled={controlsDisabled}
                aria-pressed={!isPreviewMode}
                onClick={() => onDispatchModeChange("live")}
                className={[
                  "inline-flex items-center gap-1 px-2.5 py-2 font-mono text-[11px] font-bold uppercase tracking-wider transition-colors disabled:opacity-60",
                  !isPreviewMode
                    ? "bg-[#111111] text-[#FFFDF8]"
                    : "bg-[#FFFDF8] text-[#111111] hover:bg-[#F4F1EA]",
                ].join(" ")}
              >
                <Zap className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>LIVE</span>
              </button>
              <button
                type="button"
                disabled={controlsDisabled}
                aria-pressed={isPreviewMode}
                onClick={() => onDispatchModeChange("preview")}
                className={[
                  "inline-flex items-center gap-1 border-l-2 border-[#111111] px-2.5 py-2 font-mono text-[11px] font-bold uppercase tracking-wider transition-colors disabled:opacity-60",
                  isPreviewMode
                    ? "bg-[#0047AB] text-[#FFFDF8]"
                    : "bg-[#FFFDF8] text-[#111111] hover:bg-[#DBEAFE]",
                ].join(" ")}
              >
                <Eye className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>PREVIEW</span>
              </button>
            </div>
          )}

          <button
            type="submit"
            disabled={controlsDisabled || inputValue.trim().length === 0}
            className={[
              "brutal-btn inline-flex flex-1 shrink-0 items-center justify-center gap-2 px-5 py-3 font-mono text-xs font-bold uppercase tracking-wider text-[#FFFDF8] sm:flex-initial sm:text-sm",
              isPreviewMode ? "bg-[#0047AB]" : "bg-[#FF4F00]",
            ].join(" ")}
          >
            {isLoading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>{isPreviewMode ? "PREVIEWING..." : "DISPATCHING..."}</span>
              </>
            ) : isPreviewMode ? (
              <>
                <Eye className="h-4 w-4" aria-hidden="true" />
                <span>PREVIEW FIX</span>
              </>
            ) : (
              <>
                <span>DISPATCH FIX</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </>
            )}
          </button>
        </div>
      </form>

      {/* Judge Quick-Test Scenario Pills */}
      <div className="mt-3.5 flex flex-wrap items-center gap-2">
        <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#111111]/65">
          QUICK TEST:
        </span>
        {QUICK_SCENARIOS.map((scenario) => (
          <button
            key={scenario.id}
            type="button"
            disabled={controlsDisabled}
            onClick={() => onScenarioClick(scenario)}
            title={`Dispatch: "${scenario.prompt}"`}
            className="brutal-btn-sm inline-flex items-center gap-1.5 bg-[#FFFDF8] px-2.5 py-1 font-mono text-[11px] font-bold text-[#111111] hover:bg-[#F4F1EA]"
          >
            <span
              aria-hidden="true"
              className={`inline-block h-2 w-2 border border-[#111111] ${INTENT_DOT_CLASS[scenario.intent]}`}
            />
            <span>
              {scenario.badge} {scenario.label}
            </span>
          </button>
        ))}
      </div>

      {/* Clarification Banner */}
      <AnimatePresence mode="wait">
        {clarificationQuestion && (
          <motion.div
            key={`clarify-${clarificationAttempt}-${clarificationQuestion}`}
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: -6, x: 0 }}
            animate={{ opacity: 1, y: 0, x: [0, -6, 6, -4, 4, 0] }}
            exit={{ opacity: 0, y: -6 }}
            transition={{
              x: { duration: 0.42, ease: "easeInOut" },
              opacity: { duration: 0.18 },
              y: { duration: 0.18 },
            }}
            className="mt-4 flex items-start justify-between gap-3 border-2 border-[#111111] bg-[#FEF3C7] p-3 shadow-[3px_3px_0px_#111111]"
          >
            <div className="flex items-start gap-2.5">
              <MessageSquareWarning
                className="mt-0.5 h-5 w-5 shrink-0 text-[#92400E]"
                aria-hidden="true"
              />
              <div>
                <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#92400E]">
                  CLARIFICATION NEEDED — TIMETABLE UNCHANGED
                </p>
                <p className="mt-1 font-sans text-sm font-medium text-[#111111]">
                  {clarificationQuestion}
                </p>
                <p className="mt-1 font-mono text-[11px] text-[#111111]/75">
                  Reply in the box above (for example: &ldquo;Patil sir after 11&rdquo; or &ldquo;after 11&rdquo;).
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onDismissClarification}
              aria-label="Dismiss clarification banner"
              className="shrink-0 border-2 border-[#111111] bg-[#FFFDF8] p-1 text-[#111111] hover:bg-[#111111] hover:text-[#FFFDF8]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Info Banner */}
      <AnimatePresence mode="wait">
        {infoMessage && (
          <motion.div
            key={`info-${infoMessage}`}
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            className="mt-4 flex items-start justify-between gap-3 border-2 border-[#111111] bg-[#FEF3C7] p-3 shadow-[3px_3px_0px_#111111]"
          >
            <div className="flex items-start gap-2.5">
              <MessageSquareWarning
                className="mt-0.5 h-5 w-5 shrink-0 text-[#92400E]"
                aria-hidden="true"
              />
              <div>
                <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#92400E]">
                  TIMETABLE UNCHANGED
                </p>
                <p className="mt-1 font-sans text-sm font-medium text-[#111111]">
                  {infoMessage}
                </p>
              </div>
            </div>

            {onDismissInfo && (
              <button
                type="button"
                onClick={onDismissInfo}
                aria-label="Dismiss status banner"
                className="shrink-0 border-2 border-[#111111] bg-[#FFFDF8] p-1 text-[#111111] hover:bg-[#111111] hover:text-[#FFFDF8]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Error Banner */}
      <AnimatePresence mode="wait">
        {errorMessage && (
          <motion.div
            key={`error-${errorMessage}`}
            role="alert"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            className="mt-4 flex items-start justify-between gap-3 border-2 border-[#111111] bg-[#E11D48] p-3 text-[#FFFDF8] shadow-[3px_3px_0px_#111111]"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle
                className="mt-0.5 h-5 w-5 shrink-0"
                aria-hidden="true"
              />
              <div>
                <p className="font-mono text-[11px] font-bold uppercase tracking-wider">
                  DISPATCH ERROR — TIMETABLE UNCHANGED
                </p>
                <p className="mt-1 font-mono text-xs leading-relaxed">
                  {errorMessage}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onDismissError}
              aria-label="Dismiss error banner"
              className="shrink-0 border-2 border-[#111111] bg-[#FFFDF8] p-1 text-[#111111] hover:bg-[#111111] hover:text-[#FFFDF8]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
