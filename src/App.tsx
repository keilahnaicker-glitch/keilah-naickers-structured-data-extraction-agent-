import { useCallback, useEffect, useState } from "react";
import type { User } from "firebase/auth";
import {
  LayoutDashboard,
  FileUp,
  ShieldCheck,
  UserCheck,
  Table2,
  FlaskConical,
  BookOpen,
  Menu,
  X,
  RotateCcw,
} from "lucide-react";
import type {
  AccuracyBreakdown,
  ProcessedInvoiceRecord,
  RunLogEntry,
  SheetCellValue,
  TestScenarioResult,
} from "./shared/h9loopSchema";
import { initGoogleAuth } from "./lib/googleAuth";
import { DashboardPage } from "./components/DashboardPage";
import { ExtractionPage } from "./components/ExtractionPage";
import { ValidationRetryPage } from "./components/ValidationRetryPage";
import { ReviewQueuePage } from "./components/ReviewQueuePage";
import { GoogleSheetsPage } from "./components/GoogleSheetsPage";
import { TestingAccuracyPage } from "./components/TestingAccuracyPage";
import { DocumentationPage } from "./components/DocumentationPage";

type PageId =
  | "dashboard"
  | "extraction"
  | "validation"
  | "review"
  | "sheets"
  | "testing"
  | "docs";

const NAV_ITEMS: Array<{ id: PageId; label: string; icon: typeof LayoutDashboard }> = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "extraction", label: "Invoice Extraction", icon: FileUp },
  { id: "validation", label: "Validation & Retry", icon: ShieldCheck },
  { id: "review", label: "Human Review Queue", icon: UserCheck },
  { id: "sheets", label: "Google Sheets", icon: Table2 },
  { id: "testing", label: "Testing & Accuracy", icon: FlaskConical },
  { id: "docs", label: "Agent Documentation", icon: BookOpen },
];

export default function App() {
  const [activePage, setActivePage] = useState<PageId>("dashboard");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [health, setHealth] = useState<{
    geminiConfigured: boolean;
    labFilesPresent: boolean;
    googleServiceAccountConfigured: boolean;
    model: string;
  } | null>(null);

  const [records, setRecords] = useState<ProcessedInvoiceRecord[]>([]);
  const [runLogs, setRunLogs] = useState<RunLogEntry[]>([]);
  const [duplicatesPrevented, setDuplicatesPrevented] = useState(0);
  const [testResults, setTestResults] = useState<TestScenarioResult[]>([]);
  const [accuracyReport, setAccuracyReport] = useState<AccuracyBreakdown | null>(null);
  const [localRows, setLocalRows] = useState<{
    Invoices: SheetCellValue[][];
    Line_Items: SheetCellValue[][];
    Review_Queue: SheetCellValue[][];
    Run_Log: SheetCellValue[][];
  }>({
    Invoices: [],
    Line_Items: [],
    Review_Queue: [],
    Run_Log: [],
  });

  const [selectedValidationKey, setSelectedValidationKey] = useState<string | null>(null);
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [spreadsheetId, setSpreadsheetId] = useState<string>("");
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [isLoadingState, setIsLoadingState] = useState(true);

  const refreshState = useCallback(async () => {
    try {
      const [healthRes, stateRes] = await Promise.all([
        fetch("/api/health"),
        fetch("/api/state"),
      ]);
      if (healthRes.ok) {
        setHealth(await healthRes.json());
      }
      if (stateRes.ok) {
        const data = await stateRes.json();
        setRecords(data.records || []);
        setRunLogs(data.runLogs || []);
        setDuplicatesPrevented(data.duplicatesPrevented || 0);
        setTestResults(data.testResults || []);
        setAccuracyReport(data.accuracyReport || null);
        if (data.localRows) setLocalRows(data.localRows);
      }
    } finally {
      setIsLoadingState(false);
    }
  }, []);

  useEffect(() => {
    refreshState();
    const unsub = initGoogleAuth((user, token) => {
      setGoogleUser(user);
      setAccessToken(token);
    });
    return () => unsub();
  }, [refreshState]);

  const handleResetDemo = async () => {
    await fetch("/api/reset-demo", { method: "POST" });
    setConfirmResetOpen(false);
    setSelectedValidationKey(null);
    await refreshState();
  };

  const pendingReviewCount = records.filter((r) => r.status === "pending_review").length;
  const currentNav = NAV_ITEMS.find((n) => n.id === activePage);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-[#0A192F] text-slate-100 border-r border-slate-800">
        <div className="px-6 py-5 border-b border-slate-800/80">
          <div className="text-base font-bold tracking-tight text-white">
            H9loop Agent
          </div>
          <div className="mt-1 text-xs text-slate-400">
            Invoice Extraction &amp; Review
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActivePage(item.id)}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? "bg-teal-600 text-white"
                    : "text-slate-300 hover:bg-slate-800/70 hover:text-white"
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {item.id === "review" && pendingReviewCount > 0 && (
                  <span className="font-mono text-xs tabular-nums opacity-90">
                    {pendingReviewCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-800/80 px-5 py-4 text-xs text-slate-400">
          <div>www.h9loop.com</div>
          <div className="mt-0.5 text-slate-500">POPIA-safe · Schema v2</div>
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-10 flex w-64 flex-col bg-[#0A192F] text-slate-100">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
              <span className="text-base font-bold text-white">H9loop Agent</span>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="p-1 text-slate-300 hover:text-white"
                aria-label="Close navigation"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activePage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActivePage(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium ${
                      active ? "bg-teal-600 text-white" : "text-slate-300 hover:bg-slate-800"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 py-3.5 sm:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-50 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2 text-xs text-slate-500 truncate">
              <span className="font-semibold text-slate-900 truncate">
                H9loop Structured Data Extraction AI Agent
              </span>
              <span aria-hidden="true">/</span>
              <span className="text-slate-700 font-medium truncate">
                {currentNav?.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {records.length > 0 && (
              <button
                type="button"
                onClick={() => setConfirmResetOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Demo Store
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-8 sm:py-8 max-w-7xl w-full mx-auto">
          {isLoadingState ? (
            <div className="space-y-4">
              <div className="h-8 w-64 rounded bg-slate-200 animate-pulse" />
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="h-28 rounded-xl bg-slate-200 animate-pulse" />
                <div className="h-28 rounded-xl bg-slate-200 animate-pulse" />
                <div className="h-28 rounded-xl bg-slate-200 animate-pulse" />
              </div>
            </div>
          ) : (
            <>
              {activePage === "dashboard" && (
                <DashboardPage
                  records={records}
                  runLogs={runLogs}
                  duplicatesPrevented={duplicatesPrevented}
                  accuracyReport={accuracyReport}
                  health={health}
                  googleConnected={Boolean(accessToken && googleUser)}
                  spreadsheetId={spreadsheetId}
                  onNavigate={(p) => setActivePage(p)}
                />
              )}
              {activePage === "extraction" && (
                <ExtractionPage
                  records={records}
                  onExtracted={refreshState}
                  onSelectForValidation={(k) => setSelectedValidationKey(k)}
                />
              )}
              {activePage === "validation" && (
                <ValidationRetryPage
                  records={records}
                  selectedInvoiceKey={selectedValidationKey}
                  onSelectInvoiceKey={(k) => setSelectedValidationKey(k)}
                />
              )}
              {activePage === "review" && (
                <ReviewQueuePage records={records} onReviewed={refreshState} />
              )}
              {activePage === "sheets" && (
                <GoogleSheetsPage
                  localRows={localRows}
                  googleUser={googleUser}
                  accessToken={accessToken}
                  spreadsheetId={spreadsheetId}
                  onSpreadsheetIdChange={setSpreadsheetId}
                  onAuthUpdated={(user, token) => {
                    setGoogleUser(user);
                    setAccessToken(token);
                  }}
                  onStateChanged={refreshState}
                />
              )}
              {activePage === "testing" && (
                <TestingAccuracyPage
                  testResults={testResults}
                  accuracyReport={accuracyReport}
                  googleConnected={Boolean(accessToken && googleUser)}
                  spreadsheetId={spreadsheetId}
                  onTestsCompleted={refreshState}
                />
              )}
              {activePage === "docs" && <DocumentationPage />}
            </>
          )}
        </main>
      </div>

      {/* Confirm Reset Modal */}
      {confirmResetOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 className="text-base font-bold text-slate-900">
              Reset Local Demonstration Store?
            </h3>
            <p className="mt-2 text-xs text-slate-600">
              This clears local demonstration extractions and run logs in output/web_state.json. It never modifies or deletes any Google Sheets rows or Python Lab 06 files.
            </p>
            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmResetOpen(false)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleResetDemo}
                className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700"
              >
                Reset Local Store
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
