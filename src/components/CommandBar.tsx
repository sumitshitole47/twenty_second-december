"use client";

import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowRight,
  Eye,
  Loader2,
  MessageSquareWarning,
  Mic,
  MicOff,
  X,
  Zap,
} from "lucide-react";

interface SpeechRecognitionAlternativeLike {
  readonly transcript: string;
}

interface SpeechRecognitionResultLike {
  readonly length: number;
  readonly isFinal: boolean;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionResultListLike {
  readonly length: number;
  [index: number]: SpeechRecognitionResultLike;
}

interface SpeechRecognitionEventLike {
  readonly results: SpeechRecognitionResultListLike;
}

interface SpeechRecognitionErrorEventLike {
  readonly error: string;
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

type SpeechWindow = Window & {
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
};

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === "undefined") return null;
  const speechWin = window as SpeechWindow;
  return speechWin.SpeechRecognition ?? speechWin.webkitSpeechRecognition ?? null;
}

const noopSubscribe = () => () => {};
const getSpeechSupportClient = () => getSpeechRecognitionCtor() !== null;
const getSpeechSupportServer = () => false;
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

const FRIENDLY_SCENARIO_LABELS: Record<string, string> = {
  "patil-after-11": "Patil sir out after 11",
  "lab2-down": "Lab 2 PCs down",
  "repair-joshi": "Joshi sir also out",
  "all-labs-down": "All labs down",
  "ambiguous-someone": "Unclear request",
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
  const hasSpeechApi = useSyncExternalStore(
    noopSubscribe,
    getSpeechSupportClient,
    getSpeechSupportServer
  );
  const [speechUnavailable, setSpeechUnavailable] = useState(false);
  const speechSupported = hasSpeechApi && !speechUnavailable;
  const [isListening, setIsListening] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.abort();
        recognitionRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (controlsDisabled && recognitionRef.current) {
      recognitionRef.current.stop();
    }
  }, [controlsDisabled]);

  function handleToggleVoice() {
    if (controlsDisabled) return;
    setVoiceError(null);

    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      return;
    }

    const RecognitionCtor = getSpeechRecognitionCtor();
    if (!RecognitionCtor) {
      setSpeechUnavailable(true);
      return;
    }

    const recognition = new RecognitionCtor();
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.lang = "en-IN";

    recognition.onstart = () => {
      setIsListening(true);
    };

    recognition.onresult = (event: SpeechRecognitionEventLike) => {
      const parts: string[] = [];
      for (let i = 0; i < event.results.length; i += 1) {
        const result = event.results[i];
        if (result && result.length > 0 && result[0]) {
          parts.push(result[0].transcript);
        }
      }
      const transcript = parts.join(" ").trim();
      if (transcript.length > 0) {
        onInputChange(transcript);
      }
    };

    recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
      setIsListening(false);
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        setVoiceError("Microphone permission denied.");
      } else if (event.error !== "aborted" && event.error !== "no-speech") {
        setVoiceError(`Voice error: ${event.error}`);
      }
    };

    recognition.onend = () => {
      setIsListening(false);
      recognitionRef.current = null;
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      setIsListening(false);
      recognitionRef.current = null;
      setVoiceError("Could not start voice recognition.");
    }
  }

  function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (controlsDisabled || inputValue.trim().length === 0) return;
    if (recognitionRef.current) {
      recognitionRef.current.stop();
    }
    onSubmit();
  }

  return (
    <section
      aria-label="Schedule change input"
      className="brutal-card p-4 sm:p-5"
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <label
          htmlFor="dispatch-input"
          className="font-mono text-[11px] font-bold tracking-wider text-[#111111]"
        >
          What changed today?
        </label>
        {clarificationQuestion && (
          <span className="inline-flex items-center border border-[#111111] bg-[#FEF3C7] px-2 py-0.5 font-mono text-[10px] font-bold text-[#92400E]">
            Need a quick detail
          </span>
        )}
      </div>

      <form
        onSubmit={handleFormSubmit}
        className="flex flex-col gap-3 sm:flex-row sm:items-stretch"
      >
        <div className="flex min-w-0 flex-1 items-stretch gap-2">
          <input
            id="dispatch-input"
            type="text"
            value={inputValue}
            onChange={(event) => onInputChange(event.target.value)}
            disabled={controlsDisabled}
            maxLength={500}
            placeholder={
              disabled
                ? "Viewing history (read-only) — click Back to Today to make changes"
                : isListening
                  ? "Listening... say what changed today"
                  : 'Type in English, Hinglish, or Minglish — e.g., "Patil sir 11 nantar nahit" or "Lab 2 PCs kharab hai"'
            }
            className="min-w-0 flex-1 border-2 border-[#111111] bg-[#FFFDF8] px-3.5 py-3 font-mono text-sm text-[#111111] placeholder:text-[#111111]/45 focus:bg-[#FFFDF8] focus:outline-none focus:ring-2 focus:ring-[#FF4F00] focus:ring-offset-0 disabled:opacity-60"
          />

          {speechSupported && (
            <button
              type="button"
              disabled={controlsDisabled}
              aria-pressed={isListening}
              aria-label={isListening ? "Stop voice input" : "Start voice input"}
              title={
                isListening
                  ? "Click to stop listening"
                  : "Speak what changed today"
              }
              onClick={handleToggleVoice}
              className={[
                "brutal-btn inline-flex shrink-0 items-center justify-center gap-1.5 px-3 py-3 font-mono text-[11px] font-bold tracking-wider disabled:opacity-60",
                isListening
                  ? "animate-pulse bg-[#E11D48] text-[#FFFDF8]"
                  : "bg-[#FFFDF8] text-[#111111] hover:bg-[#FEF3C7]",
              ].join(" ")}
            >
              {isListening ? (
                <>
                  <MicOff className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="hidden sm:inline">Listening...</span>
                </>
              ) : (
                <Mic className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
            </button>
          )}
        </div>

        <div className="flex shrink-0 items-stretch gap-2">
          {onDispatchModeChange && (
            <div
              role="group"
              aria-label="Choose Apply Now or Preview First"
              className="inline-flex shrink-0 border-2 border-[#111111] bg-[#F4F1EA] shadow-[3px_3px_0px_#111111]"
            >
              <button
                type="button"
                disabled={controlsDisabled}
                aria-pressed={!isPreviewMode}
                onClick={() => onDispatchModeChange("live")}
                className={[
                  "inline-flex items-center gap-1 px-2.5 py-2 font-mono text-[11px] font-bold tracking-wide transition-colors disabled:opacity-60",
                  !isPreviewMode
                    ? "bg-[#111111] text-[#FFFDF8]"
                    : "bg-[#FFFDF8] text-[#111111] hover:bg-[#F4F1EA]",
                ].join(" ")}
              >
                <Zap className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>Apply Now</span>
              </button>
              <button
                type="button"
                disabled={controlsDisabled}
                aria-pressed={isPreviewMode}
                onClick={() => onDispatchModeChange("preview")}
                className={[
                  "inline-flex items-center gap-1 border-l-2 border-[#111111] px-2.5 py-2 font-mono text-[11px] font-bold tracking-wide transition-colors disabled:opacity-60",
                  isPreviewMode
                    ? "bg-[#0047AB] text-[#FFFDF8]"
                    : "bg-[#FFFDF8] text-[#111111] hover:bg-[#DBEAFE]",
                ].join(" ")}
              >
                <Eye className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>Preview First</span>
              </button>
            </div>
          )}

          <button
            type="submit"
            disabled={controlsDisabled || inputValue.trim().length === 0}
            className={[
              "brutal-btn inline-flex flex-1 shrink-0 items-center justify-center gap-2 px-5 py-3 font-mono text-xs font-bold tracking-wide text-[#FFFDF8] sm:flex-initial sm:text-sm",
              isPreviewMode ? "bg-[#0047AB]" : "bg-[#FF4F00]",
            ].join(" ")}
          >
            {isLoading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>{isPreviewMode ? "Checking..." : "Finding a fix..."}</span>
              </>
            ) : isPreviewMode ? (
              <>
                <Eye className="h-4 w-4" aria-hidden="true" />
                <span>Preview Fix</span>
              </>
            ) : (
              <>
                <span>Find a Fix</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </>
            )}
          </button>
        </div>
      </form>

      {/* Voice Error Notice */}
      {voiceError && (
        <p
          role="alert"
          className="mt-2 font-mono text-[11px] font-bold text-[#E11D48]"
        >
          {voiceError}
        </p>
      )}

      {/* Quick-Example Scenario Pills */}
      <div className="mt-3.5 flex flex-wrap items-center gap-2">
        <span className="font-mono text-[10px] font-bold tracking-wider text-[#111111]/65">
          Try Examples:
        </span>
        {QUICK_SCENARIOS.map((scenario) => (
          <button
            key={scenario.id}
            type="button"
            disabled={controlsDisabled}
            onClick={() => onScenarioClick(scenario)}
            title={`Try: "${scenario.prompt}"`}
            className="brutal-btn-sm inline-flex items-center gap-1.5 bg-[#FFFDF8] px-2.5 py-1 font-mono text-[11px] font-bold text-[#111111] hover:bg-[#F4F1EA]"
          >
            <span
              aria-hidden="true"
              className={`inline-block h-2 w-2 border border-[#111111] ${INTENT_DOT_CLASS[scenario.intent]}`}
            />
            <span>
              {scenario.badge}{" "}
              {FRIENDLY_SCENARIO_LABELS[scenario.id] ?? scenario.label}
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
                <p className="font-mono text-[11px] font-bold tracking-wide text-[#92400E]">
                  Need one quick detail — Timetable unchanged
                </p>
                <p className="mt-1 font-sans text-sm font-medium text-[#111111]">
                  {clarificationQuestion}
                </p>
                <p className="mt-1 font-mono text-[11px] text-[#111111]/75">
                  Reply in the box above (for example: &ldquo;Patil sir after 11&rdquo; or &ldquo;Patil sir 11 nantar nahit&rdquo;).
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
                <p className="font-mono text-[11px] font-bold tracking-wide text-[#92400E]">
                  No change needed — Timetable unchanged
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
                <p className="font-mono text-[11px] font-bold tracking-wide">
                  Something went wrong — Timetable unchanged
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
