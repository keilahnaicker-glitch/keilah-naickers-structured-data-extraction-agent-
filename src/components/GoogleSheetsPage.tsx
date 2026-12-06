import { useState } from "react";
import type { User } from "firebase/auth";
import {
  INVOICES_TAB,
  LINE_ITEMS_TAB,
  REQUIRED_TABS,
  REVIEW_QUEUE_TAB,
  RUN_LOG_TAB,
  TAB_HEADERS,
  type SheetCellValue,
} from "../shared/h9loopSchema";
import { signInWithGoogleSheets, signOutGoogleSheets } from "../lib/googleAuth";
import { Download, Play, Save, PlusCircle, RefreshCw, CheckCircle2, AlertTriangle, ShieldCheck } from "lucide-react";

interface GoogleSheetsPageProps {
  localRows: {
    Invoices: SheetCellValue[][];
    Line_Items: SheetCellValue[][];
    Review_Queue: SheetCellValue[][];
    Run_Log: SheetCellValue[][];
  };
  googleUser: User | null;
  accessToken: string | null;
  spreadsheetId: string;
  onSpreadsheetIdChange: (id: string) => void;
  onAuthUpdated: (user: User | null, token: string | null) => void;
  onStateChanged: () => Promise<void>;
}

interface DryRunPreview {
  targetSource: "google_sheets" | "local_demo";
  schemaOk: boolean;
  schemaNote: string;
  totalCandidates: number;
  wouldWriteInvoices: number;
  wouldSkipDuplicates: number;
  skippedKeys: string[];
  tabCounts: {
    Line_Items: number;
    Review_Queue: number;
    Invoices: number;
    Run_Log: number;
  };
  sampleKeys: Array<{ invoice_key: string; review_route: string; status: string }>;
}

export function GoogleSheetsPage({
  localRows,
  googleUser,
  accessToken,
  spreadsheetId,
  onSpreadsheetIdChange,
  onAuthUpdated,
  onStateChanged,
}: GoogleSheetsPageProps) {
  const [activeTab, setActiveTab] = useState<(typeof REQUIRED_TABS)[number]>(INVOICES_TAB);
  const [dataSourceView, setDataSourceView] = useState<"local_demo" | "live_sheets">("local_demo");
  const [liveTabsData, setLiveTabsData] = useState<Record<string, string[][]> | null>(null);
  const [liveSheetTitle, setLiveSheetTitle] = useState<string>("");
  const [dryRunResult, setDryRunResult] = useState<DryRunPreview | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Human confirmation modal state for risky live actions
  const [pendingConfirmAction, setPendingConfirmAction] = useState<
    null | { type: "save" | "init" | "create"; title: string; summary: string }
  >(null);
  const [confirmText, setConfirmText] = useState("");

  const isConnected = Boolean(accessToken && googleUser);

  const handleGoogleSignIn = async () => {
    setBusyAction("signin");
    setErrorMsg(null);
    try {
      const res = await signInWithGoogleSheets();
      onAuthUpdated(res.user, res.accessToken);
      setStatusMsg(`Signed in as ${res.user.email ?? "Google user"} with Google Sheets access.`);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Google Sign-In failed.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleGoogleSignOut = async () => {
    await signOutGoogleSheets();
    onAuthUpdated(null, null);
    setLiveTabsData(null);
    setDataSourceView("local_demo");
    setStatusMsg("Signed out of Google Sheets. Switched view to Local Demonstration Store.");
  };

  const handleDryRun = async () => {
    setBusyAction("dry_run");
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
      const res = await fetch("/api/sheets/dry-run", {
        method: "POST",
        headers,
        body: JSON.stringify({ spreadsheetId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Dry run failed.");
      setDryRunResult(data);
      setStatusMsg(
        `Dry Run complete (${data.targetSource}): ${data.wouldWriteInvoices} new invoice(s), ${data.wouldSkipDuplicates} duplicate(s) skipped.`
      );
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Dry run error.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleReadLiveSheet = async (sidOverride?: string) => {
    const sid = sidOverride ?? spreadsheetId;
    if (!accessToken || !sid) return;
    setBusyAction("read");
    setErrorMsg(null);
    try {
      const res = await fetch("/api/sheets/read", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ spreadsheetId: sid }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to read Google Sheet.");
      setLiveTabsData(data.tabs);
      setLiveSheetTitle(data.title || "Google Spreadsheet");
      setDataSourceView("live_sheets");
      if (data.missingTabs?.length > 0) {
        setStatusMsg(`Connected to "${data.title}", but missing tabs: ${data.missingTabs.join(", ")}. Click Initialize Tabs.`);
      } else {
        setStatusMsg(`Loaded live Google Sheet "${data.title}".`);
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Failed reading live Google Sheet.");
    } finally {
      setBusyAction(null);
    }
  };

  const executeConfirmedAction = async () => {
    if (!pendingConfirmAction || confirmText.trim().toLowerCase() !== "yes") return;
    const actionType = pendingConfirmAction.type;
    setPendingConfirmAction(null);
    setConfirmText("");
    setBusyAction(actionType);
    setErrorMsg(null);
    setStatusMsg(null);

    try {
      if (!accessToken) throw new Error("Sign in with Google first.");
      if (actionType === "create") {
        const res = await fetch("/api/sheets/create", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify({ confirmed: true }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed creating Google Sheet.");
        onSpreadsheetIdChange(data.spreadsheetId);
        setStatusMsg(`Created Google Sheet "${data.title}" (${data.spreadsheetId}) with all 4 H9loop tabs.`);
        await handleReadLiveSheet(data.spreadsheetId);
      } else if (actionType === "init") {
        const res = await fetch("/api/sheets/init", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify({ spreadsheetId, confirmed: true }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed initialising tabs.");
        setStatusMsg(`Initialised 4 required tabs & exact RAW headers on "${data.title}".`);
        await handleReadLiveSheet();
      } else if (actionType === "save") {
        const res = await fetch("/api/sheets/save", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify({ spreadsheetId, confirmed: true }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed saving to Google Sheets.");
        await onStateChanged();
        await handleReadLiveSheet();
        setStatusMsg(
          `Saved to Google Sheets via atomic batchUpdate (appendCells): ${data.written} invoice(s), ${data.lineItemsWritten} line item(s), ${data.reviewQueueWritten} review row(s), 1 Run_Log row (${data.skippedDuplicates} duplicates skipped).`
        );
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Sheet action failed.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleExportCsv = async (tab: string) => {
    try {
      const res = await fetch("/api/csv-export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tab }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "CSV export failed.");
      const blob = new Blob([data.csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = data.filename;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "CSV export error.");
    }
  };

  const activeHeaders = TAB_HEADERS[activeTab];
  const displayedRows: Array<Array<SheetCellValue | string>> =
    dataSourceView === "live_sheets" && liveTabsData
      ? liveTabsData[activeTab] ?? []
      : localRows[activeTab] ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Google Sheets Integration
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Four-tab ledger (Invoices, Line_Items, Review_Queue, Run_Log) using typed RAW cells, SHA-256 duplicate prevention, and mandatory human approval before live writes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={handleDryRun}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Play className="h-4 w-4 text-teal-700" />
            {busyAction === "dry_run" ? "Running Dry Run..." : "Dry Run"}
          </button>
          <button
            type="button"
            disabled={busyAction !== null || !isConnected || !spreadsheetId}
            onClick={() => {
              setConfirmText("");
              setPendingConfirmAction({
                type: "save",
                title: "Confirm Live Write to Google Sheets",
                summary: `This will check existing invoice_keys and append new typed literal rows via atomic batchUpdate (Line_Items -> Review_Queue -> Invoices -> Run_Log) to Spreadsheet ${spreadsheetId}.`,
              });
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0A192F] px-4 py-2 text-sm font-semibold text-white hover:bg-[#132B4D] disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Save className="h-4 w-4" />
            Save to Google Sheets
          </button>
        </div>
      </div>

      {/* Explicit Connection & Source Distinction Card */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              {isConnected ? (
                <>
                  <CheckCircle2 className="h-4 w-4 text-teal-600" />
                  <span>Google Sheets Authenticated ({googleUser?.email})</span>
                </>
              ) : (
                <>
                  <AlertTriangle className="h-4 w-4 text-amber-600" />
                  <span>Local Demonstration Mode — Google Sheets Not Connected</span>
                </>
              )}
            </div>
            <p className="mt-1 text-xs text-slate-500">
              {isConnected
                ? "Sign-in token is cached strictly in browser memory. Enter an existing Sheet ID or create a new H9loop Spreadsheet."
                : "Without Google Sign-In, extracted rows are stored in the local demonstration ledger and exportable as CSV."}
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {!isConnected ? (
              <button
                type="button"
                disabled={busyAction === "signin"}
                onClick={handleGoogleSignIn}
                className="inline-flex items-center gap-2.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 shadow-xs hover:bg-slate-50 whitespace-nowrap"
              >
                <svg className="h-4 w-4" viewBox="0 0 48 48" aria-hidden="true">
                  <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                  <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                  <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                  <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                </svg>
                <span>{busyAction === "signin" ? "Signing in..." : "Sign in with Google"}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleGoogleSignOut}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Sign out
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-3 border-t border-slate-100 pt-4 md:flex-row md:items-center">
          <div className="flex-1">
            <label htmlFor="sheet-id-input" className="block text-xs font-medium text-slate-600">
              Google Spreadsheet ID (from docs.google.com/spreadsheets/d/<strong>&lt;ID&gt;</strong>/edit)
            </label>
            <input
              id="sheet-id-input"
              type="text"
              value={spreadsheetId}
              onChange={(e) => onSpreadsheetIdChange(e.target.value)}
              placeholder="Enter target Google Spreadsheet ID or click Create New Sheet"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2 md:pt-5">
            <button
              type="button"
              disabled={!isConnected || busyAction !== null}
              onClick={() => {
                setConfirmText("");
                setPendingConfirmAction({
                  type: "create",
                  title: "Create New H9loop Google Spreadsheet",
                  summary: "Creates a new Google Sheet in your Google account with Invoices, Line_Items, Review_Queue, and Run_Log tabs and exact headers.",
                });
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
            >
              <PlusCircle className="h-3.5 w-3.5 text-teal-700" />
              Create New Sheet
            </button>
            <button
              type="button"
              disabled={!isConnected || !spreadsheetId || busyAction !== null}
              onClick={() => {
                setConfirmText("");
                setPendingConfirmAction({
                  type: "init",
                  title: "Initialize 4 Tabs & Exact Headers (--init-sheet)",
                  summary: `Creates missing tabs and populates row 1 headers on Spreadsheet ${spreadsheetId} without altering existing data.`,
                });
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
            >
              Initialize Tabs
            </button>
            <button
              type="button"
              disabled={!isConnected || !spreadsheetId || busyAction !== null}
              onClick={() => handleReadLiveSheet()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Read Live Sheet
            </button>
          </div>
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

      {/* Dry Run Result Preview */}
      {dryRunResult && (
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <h2 className="text-sm font-semibold text-slate-900">
              Dry Run Inspection ({dryRunResult.targetSource === "google_sheets" ? "Checked Against Live Google Sheet" : "Checked Against Local Demo Store"})
            </h2>
            <span className={`text-xs font-semibold ${dryRunResult.schemaOk ? "text-teal-700" : "text-amber-700"}`}>
              {dryRunResult.schemaNote}
            </span>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-5 text-xs">
            <div>
              <div className="text-slate-500">New Invoices</div>
              <div className="mt-1 font-mono text-lg font-semibold tabular-nums">{dryRunResult.wouldWriteInvoices}</div>
            </div>
            <div>
              <div className="text-slate-500">Skipped Duplicates</div>
              <div className="mt-1 font-mono text-lg font-semibold tabular-nums">{dryRunResult.wouldSkipDuplicates}</div>
            </div>
            <div>
              <div className="text-slate-500">Line_Items Rows</div>
              <div className="mt-1 font-mono text-lg font-semibold tabular-nums">{dryRunResult.tabCounts.Line_Items}</div>
            </div>
            <div>
              <div className="text-slate-500">Review_Queue Rows</div>
              <div className="mt-1 font-mono text-lg font-semibold tabular-nums">{dryRunResult.tabCounts.Review_Queue}</div>
            </div>
            <div>
              <div className="text-slate-500">Run_Log Rows</div>
              <div className="mt-1 font-mono text-lg font-semibold tabular-nums">{dryRunResult.tabCounts.Run_Log}</div>
            </div>
          </div>
        </div>
      )}

      {/* 4-Tab Sheet Viewer + Source Switch */}
      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-4 py-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
            {REQUIRED_TABS.map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  activeTab === tab
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setDataSourceView("local_demo")}
                className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                  dataSourceView === "local_demo"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600"
                }`}
              >
                Local Demo Data
              </button>
              <button
                type="button"
                disabled={!liveTabsData}
                onClick={() => setDataSourceView("live_sheets")}
                className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap disabled:opacity-40 ${
                  dataSourceView === "live_sheets"
                    ? "bg-white text-teal-800 shadow-sm"
                    : "text-slate-600"
                }`}
              >
                Actual Google Sheet {liveSheetTitle ? `(${liveSheetTitle})` : ""}
              </button>
            </div>

            <button
              type="button"
              onClick={() => handleExportCsv(activeTab)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              Export {activeTab} CSV
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 font-mono text-slate-700">
              <tr>
                {activeHeaders.map((h) => (
                  <th key={h} className="px-3 py-2.5 whitespace-nowrap">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono">
              {displayedRows.length === 0 ? (
                <tr>
                  <td colSpan={activeHeaders.length} className="px-4 py-10 text-center font-sans text-sm text-slate-500">
                    {dataSourceView === "live_sheets"
                      ? `No rows in live Google Sheet tab '${activeTab}'.`
                      : `No rows in local demonstration tab '${activeTab}'. Extract invoices to populate.`}
                  </td>
                </tr>
              ) : (
                displayedRows.map((row, rIdx) => (
                  <tr key={rIdx} className="hover:bg-slate-50/70">
                    {activeHeaders.map((_, cIdx) => {
                      const val = row[cIdx];
                      const isEmpty = val === null || val === undefined || val === "";
                      return (
                        <td key={cIdx} className="px-3 py-2 whitespace-nowrap text-slate-800 tabular-nums">
                          {isEmpty ? (
                            <span className="text-slate-300">∅</span>
                          ) : typeof val === "boolean" ? (
                            String(val)
                          ) : (
                            String(val)
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mandatory Human Approval Confirmation Modal */}
      {pendingConfirmAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center gap-2 text-base font-bold text-slate-900">
              <ShieldCheck className="h-5 w-5 text-teal-600" />
              <span>{pendingConfirmAction.title}</span>
            </div>
            <p className="mt-2 text-sm text-slate-600">{pendingConfirmAction.summary}</p>
            <div className="mt-4">
              <label htmlFor="confirm-yes" className="block text-xs font-semibold text-slate-700">
                Type <span className="font-mono text-slate-900">yes</span> to authorize this Google Sheets action:
              </label>
              <input
                id="confirm-yes"
                type="text"
                autoFocus
                value={confirmText}
                onChange={(e) => setConfirmText(e.target.value)}
                placeholder="yes"
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900"
              />
            </div>
            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setPendingConfirmAction(null)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={confirmText.trim().toLowerCase() !== "yes"}
                onClick={executeConfirmedAction}
                className="rounded-lg bg-[#0A192F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#132B4D] disabled:opacity-40"
              >
                Confirm Live Action
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
