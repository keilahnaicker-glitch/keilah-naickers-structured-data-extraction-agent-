import { useState } from "react";
import type { AccuracyBreakdown, TestScenarioResult } from "../shared/h9loopSchema";
import { D0_D10_CHECKLIST, SCENARIO_DEFINITIONS } from "../shared/lab06Samples";
import { Play, CheckCircle2, XCircle, HelpCircle } from "lucide-react";

interface TestingAccuracyPageProps {
  testResults: TestScenarioResult[];
  accuracyReport: AccuracyBreakdown | null;
  googleConnected: boolean;
  spreadsheetId: string;
  onTestsCompleted: () => Promise<void>;
}

export function TestingAccuracyPage({
  testResults,
  accuracyReport,
  googleConnected,
  spreadsheetId,
  onTestsCompleted,
}: TestingAccuracyPageProps) {
  const [isRunning, setIsRunning] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleRunTests = async () => {
    setIsRunning(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/tests/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          spreadsheetConnected: Boolean(googleConnected && spreadsheetId),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Test run failed.");
      await onTestsCompleted();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Test execution error.");
    } finally {
      setIsRunning(false);
    }
  };

  const rowsToDisplay: TestScenarioResult[] =
    testResults.length > 0
      ? testResults
      : SCENARIO_DEFINITIONS.map((s) => ({
          id: s.id,
          title: s.title,
          category: s.category,
          expected: s.expected,
          actual: "Click Run Tests to execute verification.",
          status: "UNVERIFIED",
          verified_at: null,
        }));

  const passCount = rowsToDisplay.filter((r) => r.status === "PASS").length;
  const failCount = rowsToDisplay.filter((r) => r.status === "FAIL").length;
  const unverifiedCount = rowsToDisplay.filter((r) => r.status === "UNVERIFIED").length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Testing and Accuracy
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Real execution of the 14 H9loop test scenarios, per-document-type &amp; per-field accuracy metrics, and D0–D10 completion checklist. Unconnected remote checks honestly report UNVERIFIED.
          </p>
        </div>

        <button
          type="button"
          disabled={isRunning}
          onClick={handleRunTests}
          className="inline-flex items-center gap-2 rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          <Play className="h-4 w-4" />
          {isRunning ? "Running Tests..." : "Run Tests"}
        </button>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {errorMsg}
        </div>
      )}

      {/* Test Summary Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Total Scenarios</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900">
            {rowsToDisplay.length}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Verified PASS</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-teal-700">
            {passCount}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">FAIL</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-rose-700">
            {failCount}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">UNVERIFIED</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-amber-700">
            {unverifiedCount}
          </div>
        </div>
      </div>

      {/* 14 Test Scenarios Table */}
      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-slate-900">
            14 Assignment Test Scenarios (S1–S14)
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-3">ID</th>
                <th className="px-4 py-3">Scenario</th>
                <th className="px-4 py-3">Expected Behaviour</th>
                <th className="px-4 py-3">Observed Output</th>
                <th className="px-4 py-3">Result</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rowsToDisplay.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 font-mono font-semibold text-slate-900">{row.id}</td>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900">{row.title}</div>
                    <div className="text-slate-500">{row.category}</div>
                  </td>
                  <td className="px-4 py-3 text-slate-600 max-w-xs">{row.expected}</td>
                  <td className="px-4 py-3 font-mono text-slate-700 max-w-xs">{row.actual}</td>
                  <td className="px-4 py-3 font-semibold whitespace-nowrap">
                    {row.status === "PASS" && (
                      <span className="inline-flex items-center gap-1 text-teal-700">
                        <CheckCircle2 className="h-3.5 w-3.5" /> PASS
                      </span>
                    )}
                    {row.status === "FAIL" && (
                      <span className="inline-flex items-center gap-1 text-rose-700">
                        <XCircle className="h-3.5 w-3.5" /> FAIL
                      </span>
                    )}
                    {row.status === "UNVERIFIED" && (
                      <span className="inline-flex items-center gap-1 text-amber-700">
                        <HelpCircle className="h-3.5 w-3.5" /> UNVERIFIED
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Accuracy per Document Type & per Field */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-slate-900">
            Accuracy by Document Type (G15 Production Gate)
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Production auto_approve requires &ge;98% field accuracy across &ge;20 labeled invoices per document type.
          </p>
          {!accuracyReport || accuracyReport.evaluated_samples === 0 ? (
            <div className="mt-4 rounded-lg bg-slate-50 p-4 text-xs text-slate-600">
              0 Lab 06 labeled samples extracted yet. Run extraction on the 7 Lab 06 samples in Invoice Extraction to compute actual per-type accuracy.
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-2 pr-3">Document Type</th>
                    <th className="py-2 pr-3 text-right">Samples</th>
                    <th className="py-2 pr-3 text-right">Field Accuracy</th>
                    <th className="py-2">Prod Gate (&ge;98%, n&ge;20)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {accuracyReport.by_document_type.map((dt) => (
                    <tr key={dt.document_type}>
                      <td className="py-2 pr-3 font-mono font-medium text-slate-900">{dt.document_type}</td>
                      <td className="py-2 pr-3 text-right font-mono tabular-nums">{dt.sample_count}</td>
                      <td className="py-2 pr-3 text-right font-mono tabular-nums font-semibold">{dt.field_accuracy.toFixed(1)}%</td>
                      <td className="py-2 text-amber-700">
                        {dt.auto_approve_eligible ? "Eligible" : "Needs >=20 labeled samples"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-slate-900">
            Accuracy by Field
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Evaluated against ground truth across extracted Lab 06 sample invoices.
          </p>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2 pr-3">Field</th>
                  <th className="py-2 pr-3 text-right">Matched / Total</th>
                  <th className="py-2 text-right">Accuracy</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(accuracyReport?.by_field ?? []).map((f) => (
                  <tr key={f.field}>
                    <td className="py-2 pr-3 font-mono text-slate-800">{f.field}</td>
                    <td className="py-2 pr-3 text-right font-mono tabular-nums text-slate-600">
                      {f.matched} / {f.total}
                    </td>
                    <td className="py-2 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {f.total > 0 ? `${f.accuracy.toFixed(1)}%` : "Unverified"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* D0-D10 Completion Checklist */}
      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-slate-900">
            D0–D10 Completion Checklist
          </h2>
        </div>
        <div className="divide-y divide-slate-100">
          {D0_D10_CHECKLIST.map((item) => (
            <div key={item.id} className="flex flex-col gap-1 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="text-xs font-semibold text-slate-900">
                  <span className="font-mono text-teal-700 mr-2">{item.id}</span>
                  {item.title}
                </div>
                <div className="mt-0.5 text-xs text-slate-600">{item.detail}</div>
              </div>
              <span className="text-xs font-semibold text-teal-700 shrink-0">{item.status}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
