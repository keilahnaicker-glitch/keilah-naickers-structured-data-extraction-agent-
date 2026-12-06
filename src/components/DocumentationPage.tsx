import { useEffect, useState } from "react";
import { COMMON_MISTAKES_TABLE, CONCEPT_QUESTIONS } from "../shared/lab06Samples";

export function DocumentationPage() {
  const [section, setSection] = useState<"ex1" | "ex2" | "ex3" | "qa" | "python">("ex1");
  const [pythonFiles, setPythonFiles] = useState<Array<{ path: string; content: string }>>([]);
  const [selectedPyPath, setSelectedPyPath] = useState<string>("schema.py");

  useEffect(() => {
    fetch("/api/python-deliverables")
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data.files)) {
          setPythonFiles(data.files);
          if (data.files[0]?.path) setSelectedPyPath(data.files[0].path);
        }
      })
      .catch(() => {});
  }, []);

  const activePyFile = pythonFiles.find((f) => f.path === selectedPyPath);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Agent Documentation &amp; Assignment Evidence
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Completed Exercises 1–3, ten assignment concept Q&amp;As, and preserved Claude-based Lab 06 Python deliverables.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1 w-fit">
        {[
          ["ex1", "Exercise 1: Architecture & V1"],
          ["ex2", "Exercise 2: Mistakes & V2"],
          ["ex3", "Exercise 3: Implementation & Evidence"],
          ["qa", "10 Concept Q&As"],
          ["python", "Preserved Python Lab 06"],
        ].map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSection(id as typeof section)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              section === id
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {section === "ex1" && (
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
            <h2 className="text-base font-bold text-slate-900">
              Exercise 1: Completed Agent Architecture Template
            </h2>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 text-xs">
              {[
                ["Agent Name", "H9loop Invoice Data Extraction Agent (www.h9loop.com)"],
                ["Primary Users & Reviewer", "Bookkeepers / AP Clerks at South African SMBs; Finance Manager (Reviewer)"],
                ["Single Forced Model Tool", "extract_invoice (forced tool_choice; extended thinking disabled in Claude Lab 06)"],
                ["Deterministic Guardrails (Code)", "validate_extraction(0.01 tolerance, real calendar dates, ISO currency), classify_review_need(G7 overrides), existing_keys(12-hex SHA-256)"],
                ["State & Idempotency", "Invoices column A stores 12-hex SHA-256 invoice_key; output/run.lock prevents concurrent runs; local CSV mirrors under output/"],
                ["Risky Action Gates", "--dry-run inspection before writes; human typing 'yes' required for --init-sheet and live Sheet writes; agent never deletes rows"],
              ].map(([k, v]) => (
                <div key={k} className="rounded-lg border border-slate-100 bg-slate-50 p-3.5">
                  <div className="font-semibold text-slate-900">{k}</div>
                  <div className="mt-1 text-slate-600">{v}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <h3 className="text-sm font-bold text-slate-900">
              Version 1 System Prompt (Baseline Before Hardening)
            </h3>
            <pre className="mt-3 whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50 p-4 font-mono text-xs text-slate-800">
{`Extract supplier invoice fields into the extract_invoice tool schema.
Return vendor name, invoice number, dates in YYYY-MM-DD format, currency, line items, tax amount, and totals.
Flag any uncertainties or mismatched totals.`}
            </pre>
          </div>
        </div>
      )}

      {section === "ex2" && (
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white">
            <div className="border-b border-slate-200 px-5 py-4">
              <h2 className="text-base font-bold text-slate-900">
                Exercise 2: Seven Common Mistakes &amp; Mitigations
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Common Mistake</th>
                    <th className="px-4 py-3">Failure Impact</th>
                    <th className="px-4 py-3">Verified Mitigation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {COMMON_MISTAKES_TABLE.map((row) => (
                    <tr key={row.mistake}>
                      <td className="px-4 py-3 font-semibold text-slate-900">{row.mistake}</td>
                      <td className="px-4 py-3 text-slate-600">{row.impact}</td>
                      <td className="px-4 py-3 text-slate-800">{row.mitigation}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <h3 className="text-sm font-bold text-slate-900">
              Version 2 Hardened Prompt (Untrusted Input + Escape Hatches + 4 Few-Shot Examples)
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Enforces &lt;invoice&gt; boundary isolation, JSON null for missing data, European comma-decimal normalisation, ambiguous date flagging, and 4 few-shot examples (clean, sparse, European mismatch, non-invoice).
            </p>
            <pre className="mt-3 max-h-96 overflow-auto whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50 p-4 font-mono text-xs text-slate-800">
              {pythonFiles.find((f) => f.path === "prompts/extraction_prompt.txt")?.content ??
                "See python_lab06/prompts/extraction_prompt.txt."}
            </pre>
          </div>
        </div>
      )}

      {section === "ex3" && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <h2 className="text-base font-bold text-slate-900">
            Exercise 3: Implementation, Testing &amp; Evidence
          </h2>
          <ul className="space-y-2.5 text-sm text-slate-700 list-disc pl-5">
            <li>
              <strong>Dual Runtime Integrity:</strong> Preserves the formal Claude-based Python Lab 06 CLI deliverables (<code>schema.py</code>, <code>sheets_writer.py</code>, <code>agent.py</code>) while delivering an interactive browser preview powered server-side by Gemini (<code>gemini-4-hydrogen</code>) and Google Sheets API v4.
            </li>
            <li>
              <strong>Bounded Retry Discipline:</strong> Code validation separates retryable arithmetic/formatting errors (<code>TOTAL_MISMATCH</code>, <code>LINE_SUM_MISMATCH</code>, <code>INVALID_DATE</code>, <code>INVALID_CURRENCY</code>) from non-retryable missing fields (<code>MISSING_INVOICE_NUMBER</code>, <code>MISSING_VENDOR_NAME</code>).
            </li>
            <li>
              <strong>Atomic &amp; Formula-Safe Writes:</strong> Uses <code>spreadsheets:batchUpdate</code> with <code>appendCells</code> typed literal <code>CellData</code> (<code>numberValue</code>, <code>boolValue</code>, <code>stringValue</code>, empty cell for <code>null</code>) and <code>RAW</code> mode fallback.
            </li>
            <li>
              <strong>POPIA &amp; Auditability:</strong> Console summaries and <code>Run_Log</code> store counts and SHA-256 <code>invoice_key</code> hashes only, paired with local CSV mirrors and run records.
            </li>
          </ul>
        </div>
      )}

      {section === "qa" && (
        <div className="space-y-3">
          {CONCEPT_QUESTIONS.map((item) => (
            <div key={item.q} className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="text-sm font-semibold text-slate-900">{item.q}</div>
              <p className="mt-1.5 text-sm text-slate-600">{item.a}</p>
            </div>
          ))}
        </div>
      )}

      {section === "python" && (
        <div className="rounded-xl border border-slate-200 bg-white">
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-4 py-3">
            {pythonFiles.map((file) => (
              <button
                key={file.path}
                type="button"
                onClick={() => setSelectedPyPath(file.path)}
                className={`rounded-md px-3 py-1.5 font-mono text-xs font-medium transition-colors ${
                  selectedPyPath === file.path
                    ? "bg-[#0A192F] text-white"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                {file.path}
              </button>
            ))}
          </div>
          <pre className="max-h-[34rem] overflow-auto p-4 font-mono text-xs text-slate-800">
            {activePyFile?.content ?? "Loading preserved Python deliverables..."}
          </pre>
        </div>
      )}
    </div>
  );
}
