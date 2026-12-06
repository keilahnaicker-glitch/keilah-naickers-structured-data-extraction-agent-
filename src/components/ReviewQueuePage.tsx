import { useState } from "react";
import { HIGH_VALUE_THRESHOLD, type ProcessedInvoiceRecord } from "../shared/h9loopSchema";
import { Check, X, ShieldAlert, AlertTriangle, CheckCircle2 } from "lucide-react";

interface ReviewQueuePageProps {
  records: ProcessedInvoiceRecord[];
  onReviewed: () => Promise<void>;
}

export function ReviewQueuePage({ records, onReviewed }: ReviewQueuePageProps) {
  const [filter, setFilter] = useState<"all" | "pending_review" | "human_review" | "spot_check" | "auto_approve">("all");
  const [notesByKey, setNotesByKey] = useState<Record<string, string>>({});
  const [submittingKey, setSubmittingKey] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const filtered = records.filter((r) => {
    if (filter === "all") return true;
    if (filter === "pending_review") return r.status === "pending_review";
    return r.review_route === filter;
  });

  const handleDecision = async (key: string, decision: "approve" | "reject") => {
    setSubmittingKey(key);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          invoice_key: key,
          decision,
          reviewerNote: notesByKey[key] ?? "",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Review update failed.");
      await onReviewed();
      setStatusMsg(`Invoice ${key} marked as ${decision === "approve" ? "approved" : "rejected"} by finance manager.`);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to save review decision.");
    } finally {
      setSubmittingKey(null);
    }
  };

  const getOverrideReasons = (rec: ProcessedInvoiceRecord): string[] => {
    const reasons: string[] = [];
    if (rec.extraction.conflict_detected) reasons.push("conflict_detected=true");
    if (rec.errors.length > 0) reasons.push(`${rec.errors.length} unresolved validation error(s)`);
    if (rec.document_type !== "invoice") reasons.push(`document_type=${rec.document_type}`);
    if (
      typeof rec.extraction.stated_total === "number" &&
      rec.extraction.stated_total >= HIGH_VALUE_THRESHOLD
    ) {
      reasons.push(`stated_total >= ${HIGH_VALUE_THRESHOLD}`);
    }
    return reasons;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Human Review Queue
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Uncertain, flagged, conflicted, non-invoice, and high-value (&ge; {HIGH_VALUE_THRESHOLD.toLocaleString()}) documents are blocked from auto-approval.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1">
          {[
            ["all", "All"],
            ["pending_review", "Pending"],
            ["human_review", "Human Review"],
            ["spot_check", "Spot Check"],
            ["auto_approve", "Auto Approve"],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id as typeof filter)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                filter === id
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Routing Rules Summary */}
      <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-white p-4 md:grid-cols-3 text-xs">
        <div>
          <div className="font-semibold text-teal-800">auto_approve &rarr; approved</div>
          <p className="mt-1 text-slate-600">
            High confidence + 0 flags + 0 errors + invoice + total &lt; {HIGH_VALUE_THRESHOLD.toLocaleString()}.
          </p>
        </div>
        <div>
          <div className="font-semibold text-amber-800">spot_check &rarr; pending_review</div>
          <p className="mt-1 text-slate-600">
            Medium confidence or 1–2 flags, or high-value / credit-note override.
          </p>
        </div>
        <div>
          <div className="font-semibold text-rose-800">human_review &rarr; pending_review</div>
          <p className="mt-1 text-slate-600">
            Low confidence, &ge;3 flags, conflict_detected, unresolved errors, or not_an_invoice.
          </p>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {errorMsg}
        </div>
      )}
      {statusMsg && (
        <div className="rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-900">
          {statusMsg}
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          No documents match this filter. Extract invoices first to populate the review queue.
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((rec) => {
            const overrides = getOverrideReasons(rec);
            return (
              <div key={rec.invoice_key} className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-3 text-xs">
                      <span className="font-mono font-semibold text-slate-900">{rec.invoice_key}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-slate-800">{rec.source_file}</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-slate-600">{rec.document_type}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-slate-700 tabular-nums">
                        {rec.extraction.stated_total !== null
                          ? `${rec.extraction.currency ?? ""} ${rec.extraction.stated_total.toFixed(2)}`
                          : "total: null"}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 text-xs">
                      <span className="font-semibold text-slate-800">
                        Route: <span className="font-mono">{rec.review_route}</span>
                      </span>
                      <span className="font-semibold">
                        Confidence:{" "}
                        <span
                          className={
                            rec.extraction.confidence === "high"
                              ? "text-teal-700"
                              : rec.extraction.confidence === "medium"
                              ? "text-amber-700"
                              : "text-rose-700"
                          }
                        >
                          {rec.extraction.confidence}
                        </span>
                      </span>
                      <span className="font-semibold">
                        Status:{" "}
                        {rec.status === "approved" ? (
                          <span className="inline-flex items-center gap-1 text-teal-700">
                            <CheckCircle2 className="h-3.5 w-3.5" /> Approved
                          </span>
                        ) : rec.status === "rejected" ? (
                          <span className="inline-flex items-center gap-1 text-rose-700">
                            <X className="h-3.5 w-3.5" /> Rejected
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-amber-700">
                            <AlertTriangle className="h-3.5 w-3.5" /> Pending Review
                          </span>
                        )}
                      </span>
                    </div>

                    {overrides.length > 0 && (
                      <div className="flex items-start gap-2 text-xs text-amber-800">
                        <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span>
                          Auto-approve blocked by override: {overrides.join(" · ")}
                        </span>
                      </div>
                    )}

                    <div className="text-xs text-slate-600">
                      <span className="font-semibold text-slate-700">Flags: </span>
                      {rec.extraction.flags.length > 0
                        ? rec.extraction.flags.join(" · ")
                        : "none"}
                    </div>

                    {rec.errors.length > 0 && (
                      <div className="text-xs text-rose-700">
                        <span className="font-semibold">Validation Errors: </span>
                        {rec.errors.map((e) => `${e.code} (${e.field})`).join(" · ")}
                      </div>
                    )}

                    {rec.human_decided_at && (
                      <div className="text-xs text-slate-500">
                        Manager decision logged at {rec.human_decided_at}
                        {rec.human_decision_note ? ` — "${rec.human_decision_note}"` : ""}
                      </div>
                    )}
                  </div>

                  {/* Human Approve / Reject Controls */}
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center shrink-0">
                    <input
                      type="text"
                      placeholder="Reviewer note (optional)"
                      value={notesByKey[rec.invoice_key] ?? ""}
                      onChange={(e) =>
                        setNotesByKey((prev) => ({ ...prev, [rec.invoice_key]: e.target.value }))
                      }
                      className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-800 w-52"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={submittingKey === rec.invoice_key}
                        onClick={() => handleDecision(rec.invoice_key, "approve")}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50 whitespace-nowrap"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Approve
                      </button>
                      <button
                        type="button"
                        disabled={submittingKey === rec.invoice_key}
                        onClick={() => handleDecision(rec.invoice_key, "reject")}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50 whitespace-nowrap"
                      >
                        <X className="h-3.5 w-3.5" />
                        Reject
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
