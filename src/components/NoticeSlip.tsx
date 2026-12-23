"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Copy, Download, FileText, Printer, Send } from "lucide-react";
import type { TimetableState } from "@/lib/data";
import type { ClashVerificationResult } from "@/lib/solver";
import type { CommandLogEntry, SlotChangeRecord } from "./types";

type NoticeTab = "whatsapp" | "circular" | "audit";

interface NoticeSlipProps {
  notice: string;
  verification?: ClashVerificationResult;
  state?: TimetableState;
  latestChanges?: SlotChangeRecord[];
  latestCommand?: CommandLogEntry | null;
}

function formatIsoDisplay(iso: string | undefined): string {
  if (!iso) return "Not yet issued";
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}:\d{2})/.exec(iso);
  if (!match) return iso;
  return `${match[1]} ${match[2]} UTC`;
}

export function NoticeSlip({
  notice,
  verification,
  state,
  latestChanges = [],
  latestCommand = null,
}: NoticeSlipProps) {
  const [activeTab, setActiveTab] = useState<NoticeTab>("whatsapp");
  const [copiedKey, setCopiedKey] = useState<"whatsapp" | "audit" | null>(null);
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

  const auditPayload = useMemo(
    () => ({
      generator: "ClassRescue Schedule Record",
      generatedAt: latestCommand?.timestamp ?? null,
      activeDisruptions: state?.history.length ?? 0,
      command: latestCommand
        ? {
            id: latestCommand.id,
            rawMessage: latestCommand.rawMessage,
            parserMode: latestCommand.parserMode,
          }
        : null,
      verification: verification ?? null,
      latestChanges,
      unavailable: state?.unavailable ?? { teachers: {}, rooms: {} },
      timetable: state?.timetable ?? [],
    }),
    [latestChanges, latestCommand, state, verification]
  );

  const auditJsonText = useMemo(
    () => JSON.stringify(auditPayload, null, 2),
    [auditPayload]
  );

  function markCopied(key: "whatsapp" | "audit") {
    setCopiedKey(key);
    if (copyTimerRef.current !== null) {
      clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = setTimeout(() => {
      setCopiedKey(null);
      copyTimerRef.current = null;
    }, 2000);
  }

  async function copyText(text: string, key: "whatsapp" | "audit") {
    if (!text.trim()) return;
    try {
      await navigator.clipboard.writeText(text);
      markCopied(key);
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.setAttribute("readonly", "");
      textarea.style.position = "absolute";
      textarea.style.left = "-9999px";
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand("copy");
        markCopied(key);
      } finally {
        document.body.removeChild(textarea);
      }
    }
  }

  function handlePrintCircular() {
    if (typeof window !== "undefined") {
      window.print();
    }
  }

  function handleDownloadAuditJson() {
    if (typeof window === "undefined") return;
    const blob = new Blob([auditJsonText], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "classrescue-audit.json";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  const refNumber = `CR/DISPATCH/${String(state?.history.length ?? 0).padStart(3, "0")}`;
  const unresolvedCount = verification?.unresolvedSlotIds.length ?? 0;

  return (
    <aside aria-label="Student dispatch notice" className="relative">
      {/* Sawtooth perforated thermal receipt top edge */}
      <div
        aria-hidden="true"
        className="no-print receipt-edge-top relative z-10 -mb-[1px] h-[10px] w-full border-x-2 border-[#111111] bg-[#FFFDF8]"
      />

      <div className="border-2 border-t-0 border-[#111111] bg-[#FFFDF8] shadow-[5px_5px_0px_#111111]">
        {/* Header & Tabs */}
        <div className="no-print border-b-2 border-dashed border-[#111111] px-3.5 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-[#111111]">
                Notice for Students
              </h2>
              <p className="mt-0.5 font-mono text-[10px] text-[#111111]/65">
                Ready to share with students
              </p>
            </div>
            <span
              className={[
                "border border-[#111111] px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase",
                hasNotice
                  ? "bg-[#B8F229] text-[#111111]"
                  : "bg-[#F4F1EA] text-[#111111]",
              ].join(" ")}
            >
              {hasNotice ? "READY" : "STANDBY"}
            </span>
          </div>

          <div
            role="tablist"
            aria-label="Notice export format"
            className="mt-2 grid grid-cols-3 border-2 border-[#111111] bg-[#F4F1EA]"
          >
            {(
              [
                { id: "whatsapp", label: "WhatsApp" },
                { id: "circular", label: "Print Notice" },
                { id: "audit", label: "Save Record" },
              ] as const
            ).map((tab, index) => {
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  id={`notice-tab-${tab.id}`}
                  role="tab"
                  type="button"
                  aria-selected={selected}
                  aria-controls={`notice-panel-${tab.id}`}
                  onClick={() => setActiveTab(tab.id)}
                  className={[
                    "px-2 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider transition-colors",
                    index > 0 ? "border-l-2 border-[#111111]" : "",
                    selected
                      ? "bg-[#111111] text-[#B8F229]"
                      : "bg-[#F4F1EA] text-[#111111] hover:bg-[#FEF3C7]",
                  ].join(" ")}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Tab Content */}
        <div className="px-3.5 py-3.5">
          {/* Tab 1: WHATSAPP */}
          {activeTab === "whatsapp" && (
            <div
              id="notice-panel-whatsapp"
              role="tabpanel"
              aria-labelledby="notice-tab-whatsapp"
            >
              {hasNotice ? (
                <pre className="max-h-56 overflow-y-auto whitespace-pre-wrap break-words border-2 border-dashed border-[#111111]/35 bg-[#F4F1EA] p-3 font-mono text-[11px] leading-relaxed text-[#111111]">
                  {notice}
                </pre>
              ) : (
                <div className="border-2 border-dashed border-[#111111]/30 bg-[#F4F1EA] p-4 text-center font-mono text-[11px] leading-relaxed text-[#111111]/60">
                  No changes yet. Once you fix a class above, the student notice
                  will appear here.
                </div>
              )}

              <div className="mt-3 flex flex-col gap-2 sm:flex-row lg:flex-col xl:flex-row">
                <button
                  type="button"
                  onClick={() => void copyText(notice, "whatsapp")}
                  disabled={!hasNotice}
                  className={[
                    "brutal-btn-sm inline-flex flex-1 items-center justify-center gap-1.5 px-3 py-2 font-mono text-[11px] font-bold uppercase",
                    copiedKey === "whatsapp"
                      ? "bg-[#B8F229] text-[#111111]"
                      : "bg-[#FFFDF8] text-[#111111] hover:bg-[#F4F1EA]",
                  ].join(" ")}
                >
                  {copiedKey === "whatsapp" ? (
                    <>
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>COPIED ✓</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copy Message</span>
                    </>
                  )}
                </button>

                {hasNotice && whatsappUrl ? (
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="brutal-btn-sm inline-flex flex-1 items-center justify-center gap-1.5 bg-[#B8F229] px-3 py-2 font-mono text-[11px] font-bold uppercase text-[#111111] hover:bg-[#A3E635]"
                  >
                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Share on WhatsApp</span>
                  </a>
                ) : (
                  <span
                    aria-disabled="true"
                    className="inline-flex flex-1 cursor-not-allowed items-center justify-center gap-1.5 border-2 border-[#111111] bg-[#B8F229]/45 px-3 py-2 font-mono text-[11px] font-bold uppercase text-[#111111]/55 shadow-[1px_1px_0px_#111111]"
                  >
                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Share on WhatsApp</span>
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Tab 2: CIRCULAR (Printable Institutional Notice) */}
          {activeTab === "circular" && (
            <div
              id="notice-panel-circular"
              role="tabpanel"
              aria-labelledby="notice-tab-circular"
            >
              <div className="print-circular-root border-2 border-[#111111] bg-[#FFFDF8] p-3 text-[#111111]">
                <div className="border-b-2 border-[#111111] pb-2 text-center">
                  <p className="font-mono text-[9px] font-bold uppercase tracking-[0.2em] text-[#111111]/70">
                    OFFICIAL ACADEMIC DISPATCH
                  </p>
                  <h3 className="mt-0.5 font-sans text-sm font-bold uppercase tracking-tight">
                    Timetable Revision Circular
                  </h3>
                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1 font-mono text-[9px] font-semibold uppercase text-[#111111]/75">
                    <span>REF: {refNumber}</span>
                    <span>{formatIsoDisplay(latestCommand?.timestamp)}</span>
                  </div>
                </div>

                {latestCommand && (
                  <p className="mt-2 font-mono text-[10px] leading-snug text-[#111111]">
                    <span className="font-bold uppercase">TRIGGER: </span>
                    {latestCommand.rawMessage}
                  </p>
                )}

                {latestChanges.length > 0 ? (
                  <div className="mt-2.5 overflow-x-auto">
                    <table className="w-full border-collapse border border-[#111111] font-mono text-[9px]">
                      <thead>
                        <tr className="bg-[#F4F1EA]">
                          <th className="border border-[#111111] px-1.5 py-1 text-left font-bold uppercase">
                            Class / Subject
                          </th>
                          <th className="border border-[#111111] px-1.5 py-1 text-left font-bold uppercase">
                            Time
                          </th>
                          <th className="border border-[#111111] px-1.5 py-1 text-left font-bold uppercase">
                            Faculty
                          </th>
                          <th className="border border-[#111111] px-1.5 py-1 text-left font-bold uppercase">
                            Room
                          </th>
                          <th className="border border-[#111111] px-1.5 py-1 text-left font-bold uppercase">
                            Status
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {latestChanges.map((change) => (
                          <tr key={change.slotId}>
                            <td className="border border-[#111111] px-1.5 py-1 font-bold">
                              {change.className} {change.subject}
                            </td>
                            <td className="border border-[#111111] px-1.5 py-1">
                              {change.previousPeriod === change.newPeriod
                                ? change.newPeriod
                                : `${change.previousPeriod} → ${change.newPeriod}`}
                            </td>
                            <td className="border border-[#111111] px-1.5 py-1">
                              {change.previousFaculty === change.newFaculty
                                ? change.newFaculty
                                : `${change.previousFaculty} → ${change.newFaculty}`}
                            </td>
                            <td className="border border-[#111111] px-1.5 py-1">
                              {change.previousRoom === change.newRoom
                                ? change.newRoom
                                : `${change.previousRoom} → ${change.newRoom}`}
                            </td>
                            <td className="border border-[#111111] px-1.5 py-1 font-bold uppercase">
                              {change.patchType}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="mt-2.5 flex flex-col items-center gap-1 border border-dashed border-[#111111]/40 bg-[#F4F1EA] p-3 text-center font-mono text-[10px] text-[#111111]/65">
                    <FileText className="h-4 w-4 text-[#111111]/50" aria-hidden="true" />
                    <span>
                      No timetable revisions issued yet. Baseline schedule
                      remains in effect.
                    </span>
                  </div>
                )}

                <div className="mt-2.5 border-t border-[#111111] pt-2 font-mono text-[9px] text-[#111111]">
                  <p>
                    <span className="font-bold uppercase">AUDIT CHECK: </span>
                    {verification?.valid
                      ? "PASS — 0 teacher, class, or room clashes; all lab rules satisfied."
                      : unresolvedCount > 0
                        ? `ACTION REQUIRED — ${unresolvedCount} unresolved slot(s) require manual intervention.`
                        : "VERIFICATION PENDING."}
                  </p>
                  <div className="mt-3 flex items-end justify-between border-t border-dashed border-[#111111]/40 pt-2 text-[8px] uppercase tracking-wider text-[#111111]/70">
                    <span>ClassRescue Dispatch Engine</span>
                    <span>Timetable Coordinator</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={handlePrintCircular}
                className="no-print brutal-btn-sm mt-3 inline-flex w-full items-center justify-center gap-1.5 bg-[#111111] px-3 py-2 font-mono text-[11px] font-bold uppercase text-[#FFFDF8] hover:bg-[#FF4F00]"
              >
                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Print Notice</span>
              </button>
            </div>
          )}

          {/* Tab 3: AUDIT JSON */}
          {activeTab === "audit" && (
            <div
              id="notice-panel-audit"
              role="tabpanel"
              aria-labelledby="notice-tab-audit"
            >
              <pre className="max-h-56 overflow-auto border-2 border-[#111111] bg-[#111111] p-3 font-mono text-[10px] leading-relaxed text-[#B8F229]">
                {auditJsonText}
              </pre>

              <div className="mt-3 flex flex-col gap-2 sm:flex-row lg:flex-col xl:flex-row">
                <button
                  type="button"
                  onClick={() => void copyText(auditJsonText, "audit")}
                  className={[
                    "brutal-btn-sm inline-flex flex-1 items-center justify-center gap-1.5 px-3 py-2 font-mono text-[11px] font-bold uppercase",
                    copiedKey === "audit"
                      ? "bg-[#B8F229] text-[#111111]"
                      : "bg-[#FFFDF8] text-[#111111] hover:bg-[#F4F1EA]",
                  ].join(" ")}
                >
                  {copiedKey === "audit" ? (
                    <>
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>COPIED ✓</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copy JSON</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleDownloadAuditJson}
                  className="brutal-btn-sm inline-flex flex-1 items-center justify-center gap-1.5 bg-[#1D4ED8] px-3 py-2 font-mono text-[11px] font-bold uppercase text-[#FFFDF8] hover:bg-[#1E40AF]"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Download Record</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer perforation */}
        <div className="no-print border-t-2 border-dashed border-[#111111]/40 px-4 py-1.5 text-center font-mono text-[9px] uppercase tracking-widest text-[#111111]/45">
          --- END OF DISPATCH ---
        </div>
      </div>
    </aside>
  );
}
