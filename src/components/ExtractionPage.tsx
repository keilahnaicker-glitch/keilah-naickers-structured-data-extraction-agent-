import { useState, type DragEvent, type ChangeEvent } from "react";
import type { ProcessedInvoiceRecord } from "../shared/h9loopSchema";
import { LAB_06_SAMPLE_INVOICES, type LabSampleInvoice } from "../shared/lab06Samples";
import { Upload, Play, FileText, AlertCircle, CheckCircle2, Layers } from "lucide-react";

interface ExtractionPageProps {
  records: ProcessedInvoiceRecord[];
  onExtracted: () => Promise<void>;
  onSelectForValidation: (invoiceKey: string) => void;
}

interface PendingUpload {
  filename: string;
  mimeType: string;
  textContent?: string;
  base64Content?: string;
  previewUrl?: string;
  sizeBytes: number;
  scenarioTag?: string;
}

async function computeSha256Prefix12(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await crypto.subtle.digest("SHA-256", copy);
  const hex = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return hex.slice(0, 12);
}

export function ExtractionPage({
  records,
  onExtracted,
  onSelectForValidation,
}: ExtractionPageProps) {
  const [selectedSampleId, setSelectedSampleId] = useState<string>(LAB_06_SAMPLE_INVOICES[0].id);
  const [pendingDoc, setPendingDoc] = useState<PendingUpload>({
    filename: LAB_06_SAMPLE_INVOICES[0].filename,
    mimeType: "text/plain",
    textContent: LAB_06_SAMPLE_INVOICES[0].content,
    sizeBytes: new TextEncoder().encode(LAB_06_SAMPLE_INVOICES[0].content).length,
    scenarioTag: LAB_06_SAMPLE_INVOICES[0].scenarioTag,
  });
  const [computedHash, setComputedHash] = useState<string>("");
  const [viewMode, setViewMode] = useState<"table" | "json">("table");
  const [isExtracting, setIsExtracting] = useState(false);
  const [batchProgress, setBatchProgress] = useState<{ current: number; total: number } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [activeRecord, setActiveRecord] = useState<ProcessedInvoiceRecord | null>(records[0] ?? null);
  const [dragActive, setDragActive] = useState(false);

  const loadSample = async (sample: LabSampleInvoice) => {
    setSelectedSampleId(sample.id);
    setErrorMsg(null);
    setStatusMsg(null);
    const bytes = new TextEncoder().encode(sample.content);
    const hash = await computeSha256Prefix12(bytes);
    setComputedHash(hash);
    setPendingDoc({
      filename: sample.filename,
      mimeType: "text/plain",
      textContent: sample.content,
      sizeBytes: bytes.length,
      scenarioTag: sample.scenarioTag,
    });
    const existing = records.find((r) => r.invoice_key === hash);
    if (existing) {
      setActiveRecord(existing);
    }
  };

  const handleFileObject = async (file: File) => {
    setErrorMsg(null);
    setStatusMsg(null);
    const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
    let mimeType = file.type;
    if (!mimeType) {
      if (ext === "txt") mimeType = "text/plain";
      else if (ext === "pdf") mimeType = "application/pdf";
      else if (ext === "png") mimeType = "image/png";
      else if (ext === "jpg" || ext === "jpeg") mimeType = "image/jpeg";
      else if (ext === "webp") mimeType = "image/webp";
    }

    if (!["text/plain", "application/pdf", "image/png", "image/jpeg", "image/webp"].includes(mimeType)) {
      setErrorMsg(`Unsupported file format (${file.name}). Please upload TXT, PDF, PNG, JPEG, or WEBP.`);
      return;
    }

    const arrayBuf = await file.arrayBuffer();
    const bytes = new Uint8Array(arrayBuf);
    const hash = await computeSha256Prefix12(bytes);
    setComputedHash(hash);
    setSelectedSampleId("");

    if (mimeType === "text/plain") {
      const text = new TextDecoder().decode(bytes);
      setPendingDoc({
        filename: file.name,
        mimeType,
        textContent: text,
        sizeBytes: bytes.length,
      });
    } else {
      let binary = "";
      for (let i = 0; i < bytes.length; i++) {
        binary += String.fromCharCode(bytes[i]);
      }
      const base64 = btoa(binary);
      const previewUrl = mimeType.startsWith("image/") ? URL.createObjectURL(file) : undefined;
      setPendingDoc({
        filename: file.name,
        mimeType,
        base64Content: base64,
        previewUrl,
        sizeBytes: bytes.length,
      });
    }
  };

  const handleDrop = async (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) await handleFileObject(file);
  };

  const handleFileInput = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) await handleFileObject(file);
  };

  const runSingleExtraction = async (doc: PendingUpload): Promise<{ duplicate: boolean; record?: ProcessedInvoiceRecord }> => {
    const res = await fetch("/api/extract", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        filename: doc.filename,
        mimeType: doc.mimeType,
        textContent: doc.textContent,
        base64Content: doc.base64Content,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || "Extraction failed.");
    }
    return data;
  };

  const handleExtractClick = async () => {
    setIsExtracting(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const data = await runSingleExtraction(pendingDoc);
      await onExtracted();
      if (data.record) {
        setActiveRecord(data.record);
        onSelectForValidation(data.record.invoice_key);
      }
      if (data.duplicate) {
        setStatusMsg(`Duplicate prevented: invoice_key ${data.record?.invoice_key} already exists (idempotency guard).`);
      } else {
        setStatusMsg(
          `Extracted ${data.record?.source_file} (key=${data.record?.invoice_key}) -> route: ${data.record?.review_route} (${data.record?.retries_used ?? 0} retries).`
        );
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Extraction request failed.");
    } finally {
      setIsExtracting(false);
    }
  };

  const handleExtractAllSamples = async () => {
    setIsExtracting(true);
    setErrorMsg(null);
    setStatusMsg(null);
    let processedCount = 0;
    let dupCount = 0;

    try {
      for (let i = 0; i < LAB_06_SAMPLE_INVOICES.length; i++) {
        const sample = LAB_06_SAMPLE_INVOICES[i];
        setBatchProgress({ current: i + 1, total: LAB_06_SAMPLE_INVOICES.length });
        const bytes = new TextEncoder().encode(sample.content);
        const res = await runSingleExtraction({
          filename: sample.filename,
          mimeType: "text/plain",
          textContent: sample.content,
          sizeBytes: bytes.length,
        });
        if (res.duplicate) dupCount += 1;
        else processedCount += 1;
        if (res.record) setActiveRecord(res.record);
      }
      await onExtracted();
      setStatusMsg(
        `Completed Lab 06 batch: ${processedCount} extracted, ${dupCount} duplicates prevented.`
      );
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Batch extraction stopped on error.");
    } finally {
      setBatchProgress(null);
      setIsExtracting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Invoice Extraction
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Upload TXT, PDF, or image invoices or load the 7 Lab 06 sample documents. Contents inside &lt;invoice&gt; tags are treated strictly as untrusted data.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={isExtracting}
            onClick={handleExtractAllSamples}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Layers className="h-4 w-4 text-teal-700" />
            {batchProgress
              ? `Extracting ${batchProgress.current}/${batchProgress.total}...`
              : "Extract All 7 Lab Samples"}
          </button>
          <button
            type="button"
            disabled={isExtracting}
            onClick={handleExtractClick}
            className="inline-flex items-center gap-2 rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Play className="h-4 w-4" />
            {isExtracting && !batchProgress ? "Extracting..." : "Extract Invoice"}
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          <span>{errorMsg}</span>
        </div>
      )}

      {statusMsg && (
        <div className="flex items-start gap-3 rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-900">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* Upload + Sample Selector */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-5 space-y-4">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDrop}
            className={`rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
              dragActive
                ? "border-teal-500 bg-teal-50/50"
                : "border-slate-300 bg-white hover:border-slate-400"
            }`}
          >
            <Upload className="mx-auto h-7 w-7 text-slate-400" />
            <p className="mt-2 text-sm font-medium text-slate-800">
              Drag and drop supplier invoice here
            </p>
            <p className="mt-1 text-xs text-slate-500">
              TXT (Lab 06 standard) · PDF · PNG · JPEG · WEBP
            </p>
            <label className="mt-4 inline-block cursor-pointer rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50">
              Choose File
              <input
                type="file"
                accept=".txt,.pdf,.png,.jpg,.jpeg,.webp"
                onChange={handleFileInput}
                className="hidden"
              />
            </label>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white">
            <div className="border-b border-slate-200 px-4 py-3">
              <h2 className="text-sm font-semibold text-slate-900">
                Lab 06 Sample Invoices (7 Scenarios)
              </h2>
              <p className="text-xs text-slate-500">
                Built-in representative samples matching Lab 06 specifications
              </p>
            </div>
            <div className="divide-y divide-slate-100">
              {LAB_06_SAMPLE_INVOICES.map((sample) => {
                const isSelected = selectedSampleId === sample.id;
                return (
                  <button
                    key={sample.id}
                    type="button"
                    onClick={() => loadSample(sample)}
                    className={`flex w-full items-start justify-between gap-3 px-4 py-3 text-left transition-colors ${
                      isSelected ? "bg-slate-100" : "hover:bg-slate-50"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-slate-900">
                        {sample.title}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500">
                        {sample.filename} · {sample.scenarioTag}
                      </div>
                    </div>
                    <FileText className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Side-by-side Document & Extracted Structured Data */}
        <div className="lg:col-span-7 space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Original Document (Untrusted Input)
                </h2>
                <div className="text-xs text-slate-500 font-mono">
                  {pendingDoc.filename} · {pendingDoc.mimeType} · {pendingDoc.sizeBytes} bytes
                  {computedHash ? ` · key=${computedHash}` : ""}
                </div>
              </div>
            </div>
            <div className="max-h-72 overflow-auto p-4">
              {pendingDoc.mimeType === "text/plain" ? (
                <pre className="whitespace-pre-wrap font-mono text-xs leading-relaxed text-slate-800">
                  {`<invoice>\n${pendingDoc.textContent ?? ""}\n</invoice>`}
                </pre>
              ) : pendingDoc.previewUrl ? (
                <img
                  src={pendingDoc.previewUrl}
                  alt={pendingDoc.filename}
                  className="max-h-60 rounded border border-slate-200 object-contain"
                />
              ) : (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
                  Binary document ready for multimodal Gemini extraction ({pendingDoc.mimeType}, {pendingDoc.sizeBytes} bytes).
                </div>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Extracted Structured Output
                </h2>
                {activeRecord && (
                  <div className="text-xs text-slate-500">
                    key={activeRecord.invoice_key} · route={activeRecord.review_route} · retries={activeRecord.retries_used}
                  </div>
                )}
              </div>
              <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setViewMode("table")}
                  className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    viewMode === "table"
                      ? "bg-white text-slate-900 shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Readable Table
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("json")}
                  className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    viewMode === "json"
                      ? "bg-white text-slate-900 shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Extracted JSON
                </button>
              </div>
            </div>

            {!activeRecord ? (
              <div className="px-6 py-10 text-center text-sm text-slate-500">
                Click <strong className="text-slate-800">Extract Invoice</strong> to run Gemini extraction, deterministic validation, and review routing.
              </div>
            ) : viewMode === "json" ? (
              <pre className="max-h-96 overflow-auto p-4 font-mono text-xs text-slate-800">
                {JSON.stringify(activeRecord.extraction, null, 2)}
              </pre>
            ) : (
              <div className="divide-y divide-slate-200">
                <div className="grid grid-cols-2 gap-x-6 gap-y-3 p-4 text-xs sm:grid-cols-3">
                  {[
                    ["document_type", activeRecord.extraction.document_type],
                    ["invoice_number", activeRecord.extraction.invoice_number],
                    ["vendor_name", activeRecord.extraction.vendor_name],
                    ["invoice_date", activeRecord.extraction.invoice_date],
                    ["due_date", activeRecord.extraction.due_date],
                    ["purchase_order", activeRecord.extraction.purchase_order],
                    ["currency", activeRecord.extraction.currency],
                    ["subtotal", activeRecord.extraction.subtotal],
                    ["tax_rate", activeRecord.extraction.tax_rate !== null ? `${activeRecord.extraction.tax_rate}%` : null],
                    ["tax_amount", activeRecord.extraction.tax_amount],
                    ["stated_total", activeRecord.extraction.stated_total],
                    ["calculated_total", activeRecord.extraction.calculated_total],
                    ["payment_terms", activeRecord.extraction.payment_terms],
                    ["category", activeRecord.extraction.category],
                    ["confidence", activeRecord.extraction.confidence],
                    ["conflict_detected", String(activeRecord.extraction.conflict_detected)],
                  ].map(([k, v]) => (
                    <div key={String(k)}>
                      <div className="text-slate-500">{k}</div>
                      <div className="mt-0.5 font-mono font-medium text-slate-900 break-words">
                        {v === null || v === undefined ? (
                          <span className="text-slate-400">null</span>
                        ) : (
                          String(v)
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="p-4">
                  <div className="mb-2 text-xs font-semibold text-slate-700">
                    Line Items ({activeRecord.extraction.line_items.length})
                  </div>
                  {activeRecord.extraction.line_items.length === 0 ? (
                    <div className="text-xs text-slate-500">No line items (empty array).</div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-slate-200 text-slate-500">
                          <tr>
                            <th className="py-2 pr-3">#</th>
                            <th className="py-2 pr-3">Description</th>
                            <th className="py-2 pr-3 text-right">Qty</th>
                            <th className="py-2 pr-3 text-right">Unit Price</th>
                            <th className="py-2 text-right">Amount</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {activeRecord.extraction.line_items.map((item, idx) => (
                            <tr key={idx}>
                              <td className="py-2 pr-3 font-mono text-slate-500">{idx + 1}</td>
                              <td className="py-2 pr-3 text-slate-900">{item.description}</td>
                              <td className="py-2 pr-3 text-right font-mono tabular-nums">
                                {item.quantity ?? "null"}
                              </td>
                              <td className="py-2 pr-3 text-right font-mono tabular-nums">
                                {item.unit_price !== null ? item.unit_price.toFixed(2) : "null"}
                              </td>
                              <td className="py-2 text-right font-mono tabular-nums font-medium">
                                {item.amount !== null ? item.amount.toFixed(2) : "null"}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
