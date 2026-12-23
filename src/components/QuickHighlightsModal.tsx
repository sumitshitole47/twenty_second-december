"use client";

import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  Eye,
  Lightbulb,
  Mic,
  ShieldCheck,
  X,
} from "lucide-react";

const STORAGE_KEY = "classrescue_seen_highlights_v1";

const HIGHLIGHTS = [
  {
    id: "languages",
    icon: Mic,
    iconBg: "bg-[#B8F229] text-[#111111]",
    title: "English, Hinglish & Minglish",
    description: (
      <>
        Type or speak naturally, like <em>&ldquo;Patil sir 11 nantar nahit&rdquo;</em>{" "}
        or <em>&ldquo;Lab 2 ke PCs kharab hai&rdquo;</em>.
      </>
    ),
  },
  {
    id: "preview",
    icon: Eye,
    iconBg: "bg-[#DBEAFE] text-[#1D4ED8]",
    title: "Preview Before Applying",
    description: (
      <>
        Switch to <em>Preview First</em> to see exact class changes before
        confirming.
      </>
    ),
  },
  {
    id: "transparent",
    icon: Lightbulb,
    iconBg: "bg-[#FEF3C7] text-[#92400E]",
    title: "Transparent Decisions",
    description: (
      <>
        Click <em>&ldquo;Why not others?&rdquo;</em> on any fix to see why each
        teacher or room was picked.
      </>
    ),
  },
  {
    id: "backup-notices",
    icon: ShieldCheck,
    iconBg: "bg-[#FFE4E6] text-[#E11D48]",
    title: "Instant Backup Check & Notices",
    description:
      "Test backup readiness for the whole day and share ready-made WhatsApp/print notices.",
  },
] as const;

export function QuickHighlightsModal() {
  const [open, setOpen] = useState(false);

  const handleDismiss = useCallback(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, "1");
    } catch {
      // Ignore storage errors in restricted browsing contexts.
    }
    setOpen(false);
  }, []);

  useEffect(() => {
    let seen = false;
    try {
      seen = Boolean(window.localStorage.getItem(STORAGE_KEY));
    } catch {
      seen = false;
    }

    if (seen) return;

    const timer = window.setTimeout(() => {
      setOpen(true);
    }, 0);

    return () => {
      window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    if (!open) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        handleDismiss();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, handleDismiss]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="quick-highlights-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18, ease: "easeOut" }}
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-[#111111]/65 p-3 sm:p-4"
          onClick={handleDismiss}
          role="dialog"
          aria-modal="true"
          aria-labelledby="quick-highlights-title"
        >
          <motion.div
            key="quick-highlights-dialog"
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ type: "spring", stiffness: 360, damping: 28 }}
            className="relative w-full max-w-[520px] border-2 border-[#111111] bg-[#FFFDF8] p-4 shadow-[4px_4px_0px_#111111] sm:p-5"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-3 flex items-start justify-between gap-3 border-b-2 border-[#111111] pb-2.5">
              <div className="min-w-0">
                <h2
                  id="quick-highlights-title"
                  className="font-sans text-lg font-bold leading-tight tracking-tight text-[#111111] sm:text-xl"
                >
                  Welcome to ClassRescue
                </h2>
                <p className="mt-0.5 font-sans text-xs text-[#111111]/80 sm:text-[13px]">
                  Fix sudden teacher leave or lab issues in seconds—with zero
                  clashes.
                </p>
              </div>
              <button
                type="button"
                onClick={handleDismiss}
                aria-label="Close welcome guide"
                className="brutal-btn-sm inline-flex h-8 w-8 shrink-0 items-center justify-center bg-[#FFFDF8] text-[#111111] hover:bg-[#FF4F00] hover:text-[#FFFDF8]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <ul className="space-y-2">
              {HIGHLIGHTS.map((item) => {
                const Icon = item.icon;
                return (
                  <li
                    key={item.id}
                    className="flex items-start gap-2.5 border-2 border-[#111111] bg-[#F4F1EA] px-2.5 py-2"
                  >
                    <span
                      aria-hidden="true"
                      className={`mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center border-2 border-[#111111] ${item.iconBg}`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    <div className="min-w-0">
                      <p className="font-sans text-xs font-bold leading-snug text-[#111111] sm:text-[13px]">
                        {item.title}
                      </p>
                      <p className="font-sans text-[11px] leading-snug text-[#111111]/80 sm:text-xs">
                        {item.description}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>

            <div className="mt-3.5 flex justify-end border-t-2 border-[#111111] pt-3">
              <button
                type="button"
                onClick={handleDismiss}
                className="brutal-btn-sm inline-flex w-full items-center justify-center gap-1.5 bg-[#FF4F00] px-4 py-2 font-mono text-xs font-bold tracking-wide text-[#FFFDF8] hover:bg-[#111111] sm:w-auto"
              >
                <span>Start Using</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
