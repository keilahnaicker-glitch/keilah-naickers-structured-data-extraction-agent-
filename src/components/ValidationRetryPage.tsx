import { useState } from "react";
import { recomputeTotals, TOTAL_TOLERANCE, MAX_RETRIES, type ProcessedInvoiceRecord } from "../shared/h9loopSchema";
import { CheckCircle2, AlertTriangle, RefreshCw, Ban } from "lucide-react";

interface ValidationRetryPageProps {
  records: ProcessedInvoiceRecord[];
  selectedInvoiceKey: string | null;
  onSelectInvoiceKey: (key: string) => void;
}

export function ValidationRetryPage({
  records,
  selectedInvoiceKey,
  onSelectInvoiceKey,
}: ValidationRetryPageProps) {
  const [fallbackIndex] = useState(0);
  const selected =
    records.find((r) => r.invoice_key === selectedInvoiceKey) ??
    records[fallbackIndex] ??
    null;

  if (!selected) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Validation and Retry
        </h1>
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Extract an invoice first to inspect deterministic total checks, tolerance rules (0.01), non-retryable missing-field guards, and retry history.
        </div>
      </div>
    );
  }

  const totals = recomputeTotals(selected.extraction);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Validation and Retry
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Deterministic code verification (tolerance {TOTAL_TOLERANCE}) with max {MAX_RETRIES} retries for retryable errors only. Missing document fields are never retried.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="val-select" className="text-xs font-medium text-slate-600">
            Document:
          </label>
          <select
            id="val-select"
            value={selected.invoice_key}
            onChange={(e) => onSelectInvoiceKey(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900"
          >
            {records.map((r) => (
              <option key={r.invoice_key} value={r.invoice_key}>
                {r.source_file} ({r.invoice_key})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Deterministic Arithmetic Check */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h2 className="text-sm font-semibold text-slate-900">
            Deterministic Total Recalculation (Code-Verified)
          </h2>
          <span
            className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
              totals.withinTolerance ? "text-teal-700" : "text-rose-700"
            }`}
          >
            {totals.withinTolerance ? (
              <>
                <CheckCircle2 className="h-4 w-4" />
                Within {TOTAL_TOLERANCE} tolerance
              </>
            ) : (
              <>
                <AlertTriangle className="h-4 w-4" />
                Mismatch exceeds {TOTAL_TOLERANCE}
              </>
            )}
          </span>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          <div>
            <div className="text-xs text-slate-500">Line Items Sum</div>
            <div className="mt-1 font-mono text-base font-semibold tabular-nums text-slate-900">
              {totals.lineSum.toFixed(2)}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Tax Amount</div>
            <div className="mt-1 font-mono text-base font-semibold tabular-nums text-slate-900">
              {totals.taxAmount.toFixed(2)}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Code Recomputed</div>
            <div className="mt-1 font-mono text-base font-semibold tabular-nums text-teal-700">
              {totals.recomputedTotal.toFixed(2)}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Model Calculated</div>
            <div className="mt-1 font-mono text-base font-semibold tabular-nums text-slate-900">
              {totals.calculatedTotal !== null ? totals.calculatedTotal.toFixed(2) : "null"}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Stated Total</div>
            <div className="mt-1 font-mono text-base font-semibold tabular-nums text-slate-900">
              {totals.statedTotal !== null ? totals.statedTotal.toFixed(2) : "null"}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">|Calculated - Stated|</div>
            <div
              className={`mt-1 font-mono text-base font-semibold tabular-nums ${
                totals.totalDiff !== null && totals.totalDiff > TOTAL_TOLERANCE
                  ? "text-rose-700"
                  : "text-slate-900"
              }`}
            >
              {totals.totalDiff !== null ? totals.totalDiff.toFixed(2) : "N/A"}
            </div>
          </div>
        </div>
      </div>

      {/* Validation Errors */}
      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-slate-900">
            Final Validation Errors ({selected.errors.length})
          </h2>
          <p className="text-xs text-slate-500">
            Unresolved errors after bounded retries route directly to Review_Queue.
          </p>
        </div>

        {selected.errors.length === 0 ? (
          <div className="flex items-center gap-2 px-5 py-6 text-sm text-teal-700">
            <CheckCircle2 className="h-4 w-4" />
            <span>Zero validation errors remain on this record.</span>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {selected.errors.map((err, idx) => (
              <div key={idx} className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="font-mono text-xs font-semibold text-slate-900">
                    {err.code} · field: {err.field}
                  </div>
                  <div className="mt-1 text-sm text-slate-700">{err.message}</div>
                </div>
                <div className="flex items-center gap-1.5 text-xs font-semibold shrink-0">
                  {err.retryable ? (
                    <span className="inline-flex items-center gap-1 text-amber-700">
                      <RefreshCw className="h-3.5 w-3.5" />
                      retryable=true
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-rose-700">
                      <Ban className="h-3.5 w-3.5" />
                      retryable=false (Never Retried)
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Retry History */}
      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-slate-900">
            Retry History ({selected.retries_used} / {MAX_RETRIES} retries used)
          </h2>
        </div>
        <div className="divide-y divide-slate-100">
          {selected.retry_history.map((att) => (
            <div key={att.attempt} className="px-5 py-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-slate-900">
                  Attempt {att.attempt} ({att.kind === "initial" ? "Initial Extraction" : "Feedback Retry"})
                </span>
                <span className="font-mono text-slate-500">{att.timestamp}</span>
              </div>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                <div>
                  <span className="text-slate-500">Errors Detected: </span>
                  <span className="font-mono text-slate-900">{att.errorsFound.length}</span>
                </div>
                <div>
                  <span className="text-slate-500">Fields Retried: </span>
                  <span className="font-mono text-slate-900">
                    {att.retriedFields.length > 0 ? att.retriedFields.join(", ") : "none"}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">Skipped (Non-Retryable): </span>
                  <span className="font-mono text-rose-700">
                    {att.skippedNonRetryable.length > 0 ? att.skippedNonRetryable.join(", ") : "none"}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
