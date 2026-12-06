import type { AccuracyBreakdown, ProcessedInvoiceRecord, RunLogEntry } from "../shared/h9loopSchema";
import { ArrowRight, CheckCircle2, AlertTriangle, ShieldAlert, FileText } from "lucide-react";

interface DashboardPageProps {
  records: ProcessedInvoiceRecord[];
  runLogs: RunLogEntry[];
  duplicatesPrevented: number;
  accuracyReport: AccuracyBreakdown | null;
  health: {
    geminiConfigured: boolean;
    labFilesPresent: boolean;
    googleServiceAccountConfigured: boolean;
    model: string;
  } | null;
  googleConnected: boolean;
  spreadsheetId: string;
  onNavigate: (page: "extraction" | "validation" | "review" | "sheets" | "testing") => void;
}

export function DashboardPage({
  records,
  runLogs,
  duplicatesPrevented,
  accuracyReport,
  health,
  googleConnected,
  spreadsheetId,
  onNavigate,
}: DashboardPageProps) {
  const totalProcessed = records.length;
  const approvedCount = records.filter((r) => r.status === "approved").length;
  const pendingReviewCount = records.filter((r) => r.status === "pending_review").length;
  const validationFailureCount = records.filter((r) => r.errors.length > 0).length;
  const accuracyDisplay =
    accuracyReport && accuracyReport.evaluated_samples > 0 && accuracyReport.overall_field_accuracy !== null
      ? `${accuracyReport.overall_field_accuracy.toFixed(1)}%`
      : "Unverified";

  const kpis = [
    {
      label: "Total Invoices Processed",
      value: String(totalProcessed),
      sub: `${records.filter((r) => r.document_type === "invoice").length} invoices · ${records.filter((r) => r.document_type !== "invoice").length} other docs`,
      tone: "text-slate-900",
    },
    {
      label: "Approved Invoices",
      value: String(approvedCount),
      sub: `${records.filter((r) => r.review_route === "auto_approve").length} auto-approved · ${records.filter((r) => r.human_decided_at && r.status === "approved").length} manager-approved`,
      tone: "text-teal-700",
    },
    {
      label: "Pending Human Reviews",
      value: String(pendingReviewCount),
      sub: `${records.filter((r) => r.review_route === "human_review" && r.status === "pending_review").length} human review · ${records.filter((r) => r.review_route === "spot_check" && r.status === "pending_review").length} spot check`,
      tone: "text-amber-700",
    },
    {
      label: "Validation Failures",
      value: String(validationFailureCount),
      sub: `${records.reduce((acc, r) => acc + r.retries_used, 0)} retry attempts executed`,
      tone: validationFailureCount > 0 ? "text-rose-700" : "text-slate-900",
    },
    {
      label: "Extraction Accuracy",
      value: accuracyDisplay,
      sub:
        accuracyReport && accuracyReport.evaluated_samples > 0
          ? `${accuracyReport.evaluated_samples} of 7 Lab 06 samples evaluated`
          : "Extract Lab 06 samples to measure field accuracy",
      tone: "text-slate-900",
    },
    {
      label: "Duplicates Prevented",
      value: String(duplicatesPrevented),
      sub: "12-hex SHA-256 invoice_key idempotency guard",
      tone: "text-slate-900",
    },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Operations Overview
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Supplier invoice extraction, deterministic validation, and finance-manager review pipeline for H9loop.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate("extraction")}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0A192F] px-4 py-2 text-sm font-medium text-white hover:bg-[#132B4D] transition-colors whitespace-nowrap shrink-0"
          >
            Extract Invoices
            <ArrowRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onNavigate("review")}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            Review Queue ({pendingReviewCount})
          </button>
        </div>
      </div>

      {/* Environment & Integration Honesty Banner */}
      <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-white p-5 md:grid-cols-3">
        <div>
          <div className="text-xs font-medium text-slate-500">AI Extraction Runtime</div>
          <div className="mt-1 flex items-center gap-2 text-sm font-semibold text-slate-900">
            {health?.geminiConfigured ? (
              <CheckCircle2 className="h-4 w-4 text-teal-600 shrink-0" />
            ) : (
              <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
            )}
            <span>
              {health?.geminiConfigured
                ? `Server Gemini (${health.model}) ready`
                : "GEMINI_API_KEY not configured on server"}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Claude Python Lab 06 deliverables preserved in python_lab06/
          </p>
        </div>

        <div>
          <div className="text-xs font-medium text-slate-500">Sample Invoice Source</div>
          <div className="mt-1 flex items-center gap-2 text-sm font-semibold text-slate-900">
            <FileText className="h-4 w-4 text-teal-600 shrink-0" />
            <span>
              {health?.labFilesPresent
                ? "Local invoices/ directory loaded"
                : "Built-in Lab 06 representative samples (7)"}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {health?.labFilesPresent
              ? "Reading TXT files from disk."
              : "Original lab disk folder absent; using 7 embedded Lab 06 scenarios."}
          </p>
        </div>

        <div>
          <div className="text-xs font-medium text-slate-500">Persistence Mode</div>
          <div className="mt-1 flex items-center gap-2 text-sm font-semibold text-slate-900">
            {googleConnected && spreadsheetId ? (
              <CheckCircle2 className="h-4 w-4 text-teal-600 shrink-0" />
            ) : (
              <ShieldAlert className="h-4 w-4 text-amber-600 shrink-0" />
            )}
            <span>
              {googleConnected && spreadsheetId
                ? "Google Sheets OAuth Connected"
                : "Local Demonstration Store Active"}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {googleConnected && spreadsheetId
              ? `Target Sheet ID: ${spreadsheetId.slice(0, 14)}...`
              : "Sign in on Google Sheets Integration page to write live Sheets rows."}
          </p>
        </div>
      </div>

      {/* 6 KPI Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {kpis.map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-xl border border-slate-200 bg-white p-5"
          >
            <div className="text-xs font-medium text-slate-500">{kpi.label}</div>
            <div className={`mt-2 font-mono text-3xl font-semibold tabular-nums ${kpi.tone}`}>
              {kpi.value}
            </div>
            <div className="mt-2 text-xs text-slate-500">{kpi.sub}</div>
          </div>
        ))}
      </div>

      {/* Recent Processed Invoices Table */}
      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Processed Documents Ledger
            </h2>
            <p className="text-xs text-slate-500">
              Latest extractions persisted locally · Every row keyed by 12-hex SHA-256 hash
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("sheets")}
            className="text-xs font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap"
          >
            Inspect 4-Tab Sheet View
          </button>
        </div>

        {records.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-700">
              No invoices processed yet in this demonstration workspace.
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Open Invoice Extraction to load the 7 Lab 06 sample invoices or upload your own TXT, PDF, or image invoice.
            </p>
            <button
              type="button"
              onClick={() => onNavigate("extraction")}
              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700 transition-colors"
            >
              Go to Invoice Extraction
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Invoice Key</th>
                  <th className="px-4 py-3">Source File</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Vendor</th>
                  <th className="px-4 py-3 text-right">Stated Total</th>
                  <th className="px-4 py-3">Route</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Errors</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {records.slice(0, 12).map((rec) => (
                  <tr key={rec.invoice_key} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono text-xs text-slate-700 tabular-nums">
                      {rec.invoice_key}
                    </td>
                    <td className="px-4 py-3 text-slate-900 font-medium">
                      {rec.source_file}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {rec.document_type}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {rec.extraction.vendor_name ?? <span className="font-mono text-xs text-slate-400">null</span>}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-900">
                      {rec.extraction.stated_total !== null
                        ? `${rec.extraction.currency ?? ""} ${rec.extraction.stated_total.toFixed(2)}`
                        : "null"}
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-slate-700">
                      {rec.review_route}
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold">
                      {rec.status === "approved" && (
                        <span className="text-teal-700">Approved</span>
                      )}
                      {rec.status === "pending_review" && (
                        <span className="text-amber-700">Pending Review</span>
                      )}
                      {rec.status === "rejected" && (
                        <span className="text-rose-700">Rejected</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-700">
                      {rec.errors.length}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Recent Run Log */}
      {runLogs.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-5 py-3">
            <h2 className="text-sm font-semibold text-slate-900">
              Recent Run Logs (POPIA-Safe Counts & Keys Only)
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-4 py-2.5">Run ID</th>
                  <th className="px-4 py-2.5">Target</th>
                  <th className="px-4 py-2.5 text-right">Seen</th>
                  <th className="px-4 py-2.5 text-right">Written</th>
                  <th className="px-4 py-2.5 text-right">Skipped Dup</th>
                  <th className="px-4 py-2.5 text-right">Retried</th>
                  <th className="px-4 py-2.5">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {runLogs.slice(0, 6).map((log) => (
                  <tr key={log.run_id}>
                    <td className="px-4 py-2.5 font-mono text-slate-700">{log.run_id}</td>
                    <td className="px-4 py-2.5 text-slate-600">{log.target}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{log.files_seen}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{log.written}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{log.skipped_duplicates}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{log.retried_count}</td>
                    <td className="px-4 py-2.5 font-mono text-slate-500">{log.notes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
