"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy, Send } from "lucide-react";

interface NoticeSlipProps {
  notice: string;
}

export function NoticeSlip({ notice }: NoticeSlipProps) {
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const hasNotice = notice.trim().length > 0;
  const whatsappUrl = hasNotice
    ? `https://wa.me/?text=${encodeURIComponent(notice)}`
    : undefined;

  function markCopied() {
    setCopied(true);
    if (copyTimerRef.current !== null) {
      clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = setTimeout(() => {
      setCopied(false);
      copyTimerRef.current = null;
    }, 2000);
  }

  async function handleCopy() {
    if (!hasNotice) return;

    try {
      await navigator.clipboard.writeText(notice);
      markCopied();
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = notice;
      textarea.setAttribute("readonly", "");
      textarea.style.position = "absolute";
      textarea.style.left = "-9999px";
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand("copy");
        markCopied();
      } finally {
        document.body.removeChild(textarea);
      }
    }
  }

  return (
    <aside
      aria-label="Student dispatch notice"
      className="relative"
    >
      {/* Sawtooth perforated thermal receipt top edge */}
      <div
        aria-hidden="true"
        className="receipt-edge-top relative z-10 -mb-[1px] h-[10px] w-full bg-[#FFFDF8] border-x-2 border-[#111111]"
      />

      <div className="border-2 border-t-0 border-[#111111] bg-[#FFFDF8] shadow-[4px_4px_0px_#111111]">
        {/* Dashed perforation header */}
        <div className="border-b-2 border-dashed border-[#111111] px-4 py-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-[#111111]">
              STUDENT NOTICE SLIP
            </h2>
            <span className="border border-[#111111] bg-[#F4F1EA] px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-[#111111]">
              {hasNotice ? "READY" : "STANDBY"}
            </span>
          </div>
          <p className="mt-0.5 font-mono text-[10px] uppercase text-[#111111]/60">
            THERMAL DISPATCH // WHATSAPP FORMAT
          </p>
        </div>

        {/* Monospace notice body */}
        <div className="px-4 py-4">
          {hasNotice ? (
            <pre className="whitespace-pre-wrap break-words border-2 border-dashed border-[#111111]/35 bg-[#F4F1EA] p-3 font-mono text-xs leading-relaxed text-[#111111]">
              {notice}
            </pre>
          ) : (
            <div className="border-2 border-dashed border-[#111111]/30 bg-[#F4F1EA] p-4 text-center font-mono text-xs leading-relaxed text-[#111111]/55">
              No dispatches yet. Submit a disruption to generate a combined,
              student-ready notice for every affected class.
            </div>
          )}

          {/* Action buttons */}
          <div className="mt-4 flex flex-col gap-2 sm:flex-row lg:flex-col xl:flex-row">
            <button
              type="button"
              onClick={handleCopy}
              disabled={!hasNotice}
              className={[
                "brutal-btn-sm inline-flex flex-1 items-center justify-center gap-1.5 px-3 py-2 font-mono text-xs font-bold uppercase",
                copied
                  ? "bg-[#B8F229] text-[#111111]"
                  : "bg-[#FFFDF8] text-[#111111] hover:bg-[#F4F1EA]",
              ].join(" ")}
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>COPIED ✓</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copy Notice</span>
                </>
              )}
            </button>

            {hasNotice && whatsappUrl ? (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="brutal-btn-sm inline-flex flex-1 items-center justify-center gap-1.5 bg-[#B8F229] px-3 py-2 font-mono text-xs font-bold uppercase text-[#111111] hover:bg-[#A3E635]"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Send via WhatsApp</span>
              </a>
            ) : (
              <span
                aria-disabled="true"
                className="inline-flex flex-1 cursor-not-allowed items-center justify-center gap-1.5 border-2 border-[#111111] bg-[#B8F229]/45 px-3 py-2 font-mono text-xs font-bold uppercase text-[#111111]/55 shadow-[1px_1px_0px_#111111]"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Send via WhatsApp</span>
              </span>
            )}
          </div>
        </div>

        {/* Footer perforation */}
        <div className="border-t-2 border-dashed border-[#111111]/40 px-4 py-2 text-center font-mono text-[10px] uppercase tracking-widest text-[#111111]/45">
          --- END OF DISPATCH ---
        </div>
      </div>
    </aside>
  );
}
