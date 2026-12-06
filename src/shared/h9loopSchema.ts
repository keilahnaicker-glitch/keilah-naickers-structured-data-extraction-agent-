export type DocumentType = "invoice" | "credit_note" | "not_an_invoice";

export type PaymentTerms =
  | "due_on_receipt"
  | "net_7"
  | "net_14"
  | "net_15"
  | "net_30"
  | "net_45"
  | "net_60"
  | "cod"
  | "prepaid"
  | "unclear";

export type SpendCategory =
  | "software"
  | "cloud_services"
  | "consulting"
  | "office_supplies"
  | "hardware"
  | "utilities"
  | "marketing"
  | "travel"
  | "logistics"
  | "maintenance"
  | "professional_services"
  | "other";

export type ConfidenceLevel = "high" | "medium" | "low";
export type ReviewRoute = "auto_approve" | "spot_check" | "human_review";
export type InvoiceStatus = "approved" | "pending_review" | "rejected";

export interface LineItem {
  description: string;
  quantity: number | null;
  unit_price: number | null;
  amount: number | null;
}

export interface InvoiceExtraction {
  document_type: DocumentType;
  invoice_number: string | null;
  vendor_name: string | null;
  vendor_address: string | null;
  vendor_phone: string | null;
  customer_name: string | null;
  invoice_date: string | null;
  due_date: string | null;
  purchase_order: string | null;
  currency: string | null;
  subtotal: number | null;
  tax_rate: number | null;
  tax_amount: number | null;
  stated_total: number | null;
  calculated_total: number | null;
  line_items: LineItem[];
  payment_terms: PaymentTerms;
  category: SpendCategory;
  category_detail: string | null;
  conflict_detected: boolean;
  confidence: ConfidenceLevel;
  flags: string[];
}

export interface ValidationErrorItem {
  code: string;
  field: string;
  retryable: boolean;
  message: string;
}

export interface RetryAttemptRecord {
  attempt: number;
  kind: "initial" | "retry";
  errorsFound: ValidationErrorItem[];
  retriedFields: string[];
  skippedNonRetryable: string[];
  extractionSnapshot: InvoiceExtraction | null;
  timestamp: string;
}

export interface ProcessedInvoiceRecord {
  run_id: string;
  source_file: string;
  mime_type: string;
  original_text_preview: string;
  invoice_key: string;
  document_type: DocumentType;
  extraction: InvoiceExtraction;
  errors: ValidationErrorItem[];
  retries_used: number;
  retry_history: RetryAttemptRecord[];
  review_route: ReviewRoute;
  status: InvoiceStatus;
  human_decision_note?: string;
  human_decided_at?: string;
  write_result: "local_demo" | "written" | "skipped_duplicate" | "dry_run" | "failed";
  timestamps: {
    started_at: string;
    completed_at: string;
  };
}

export interface RunLogEntry {
  run_id: string;
  started_at: string;
  completed_at: string;
  mode: "sync" | "batch" | "web_interactive";
  dry_run: boolean;
  target: "local_demo" | "google_sheets";
  files_seen: number;
  written: number;
  skipped_duplicates: number;
  auto_approve_count: number;
  spot_check_count: number;
  human_review_count: number;
  retried_count: number;
  failed_count: number;
  failed_keys: string[];
  notes: string;
}

export interface TestScenarioResult {
  id: string;
  title: string;
  category: string;
  expected: string;
  actual: string;
  status: "PASS" | "FAIL" | "UNVERIFIED";
  verified_at: string | null;
}

export interface AccuracyBreakdown {
  evaluated_samples: number;
  overall_field_accuracy: number | null;
  by_document_type: Array<{
    document_type: string;
    sample_count: number;
    field_accuracy: number;
    auto_approve_eligible: boolean;
  }>;
  by_field: Array<{
    field: string;
    matched: number;
    total: number;
    accuracy: number;
  }>;
}

export const MAX_RETRIES = 2;
export const HIGH_VALUE_THRESHOLD = 50000;
export const TOTAL_TOLERANCE = 0.01;

export const INVOICES_TAB = "Invoices";
export const LINE_ITEMS_TAB = "Line_Items";
export const REVIEW_QUEUE_TAB = "Review_Queue";
export const RUN_LOG_TAB = "Run_Log";
export const REQUIRED_TABS = [INVOICES_TAB, LINE_ITEMS_TAB, REVIEW_QUEUE_TAB, RUN_LOG_TAB] as const;

export const INVOICES_HEADERS = [
  "invoice_key",
  "run_id",
  "source_file",
  "document_type",
  "invoice_number",
  "vendor_name",
  "vendor_address",
  "vendor_phone",
  "customer_name",
  "invoice_date",
  "due_date",
  "purchase_order",
  "currency",
  "subtotal",
  "tax_rate",
  "tax_amount",
  "stated_total",
  "calculated_total",
  "payment_terms",
  "category",
  "category_detail",
  "conflict_detected",
  "confidence",
  "flags",
  "review_route",
  "status",
  "retries_used",
  "error_count",
  "created_at",
];

export const LINE_ITEMS_HEADERS = [
  "invoice_key",
  "run_id",
  "line_number",
  "description",
  "quantity",
  "unit_price",
  "amount",
];

export const REVIEW_QUEUE_HEADERS = [
  "invoice_key",
  "run_id",
  "source_file",
  "document_type",
  "review_route",
  "status",
  "confidence",
  "conflict_detected",
  "flags",
  "errors",
  "stated_total",
  "currency",
  "created_at",
];

export const RUN_LOG_HEADERS = [
  "run_id",
  "started_at",
  "completed_at",
  "mode",
  "dry_run",
  "files_seen",
  "written",
  "skipped_duplicates",
  "auto_approve_count",
  "spot_check_count",
  "human_review_count",
  "retried_count",
  "failed_count",
  "failed_keys",
  "notes",
];

export const TAB_HEADERS: Record<string, string[]> = {
  [INVOICES_TAB]: INVOICES_HEADERS,
  [LINE_ITEMS_TAB]: LINE_ITEMS_HEADERS,
  [REVIEW_QUEUE_TAB]: REVIEW_QUEUE_HEADERS,
  [RUN_LOG_TAB]: RUN_LOG_HEADERS,
};

const PLACEHOLDER_STRINGS = new Set(["null", "n/a", "na", "none", "unknown", "nil", "-"]);

export function isValidCalendarDate(value: unknown): boolean {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [y, m, d] = value.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function recomputeTotals(extraction: InvoiceExtraction | null): {
  lineSum: number;
  taxAmount: number;
  recomputedTotal: number;
  statedTotal: number | null;
  calculatedTotal: number | null;
  lineDiff: number | null;
  totalDiff: number | null;
  withinTolerance: boolean;
} {
  if (!extraction) {
    return {
      lineSum: 0,
      taxAmount: 0,
      recomputedTotal: 0,
      statedTotal: null,
      calculatedTotal: null,
      lineDiff: null,
      totalDiff: null,
      withinTolerance: false,
    };
  }
  const items = Array.isArray(extraction.line_items) ? extraction.line_items : [];
  const lineSum = items.reduce(
    (acc, item) => acc + (typeof item.amount === "number" && Number.isFinite(item.amount) ? item.amount : 0),
    0
  );
  const taxAmount =
    typeof extraction.tax_amount === "number" && Number.isFinite(extraction.tax_amount)
      ? extraction.tax_amount
      : 0;
  const recomputedTotal = Math.round((lineSum + taxAmount) * 1000000) / 1000000;
  const statedTotal =
    typeof extraction.stated_total === "number" && Number.isFinite(extraction.stated_total)
      ? extraction.stated_total
      : null;
  const calculatedTotal =
    typeof extraction.calculated_total === "number" && Number.isFinite(extraction.calculated_total)
      ? extraction.calculated_total
      : null;

  const lineDiff = calculatedTotal !== null ? Math.abs(recomputedTotal - calculatedTotal) : null;
  const totalDiff =
    statedTotal !== null && calculatedTotal !== null
      ? Math.abs(calculatedTotal - statedTotal)
      : null;

  const withinTolerance =
    (lineDiff === null || lineDiff <= TOTAL_TOLERANCE) &&
    (totalDiff === null || totalDiff <= TOTAL_TOLERANCE);

  return {
    lineSum,
    taxAmount,
    recomputedTotal,
    statedTotal,
    calculatedTotal,
    lineDiff,
    totalDiff,
    withinTolerance,
  };
}

export function validateExtraction(extraction: InvoiceExtraction | null): ValidationErrorItem[] {
  if (!extraction || typeof extraction !== "object") {
    return [
      {
        code: "EMPTY_EXTRACTION",
        field: "extraction",
        retryable: false,
        message: "No extraction payload was returned by the model.",
      },
    ];
  }

  const errors: ValidationErrorItem[] = [];
  const nullableStringFields: Array<keyof InvoiceExtraction> = [
    "invoice_number",
    "vendor_name",
    "vendor_address",
    "vendor_phone",
    "customer_name",
    "invoice_date",
    "due_date",
    "purchase_order",
    "currency",
    "category_detail",
  ];

  for (const field of nullableStringFields) {
    const val = extraction[field];
    if (typeof val === "string" && PLACEHOLDER_STRINGS.has(val.trim().toLowerCase())) {
      errors.push({
        code: "PLACEHOLDER_VALUE",
        field,
        retryable: true,
        message: `${field} contains placeholder text; return JSON null when absent.`,
      });
    }
  }

  const docType = extraction.document_type;
  if (docType !== "invoice" && docType !== "credit_note" && docType !== "not_an_invoice") {
    errors.push({
      code: "INVALID_DOCUMENT_TYPE",
      field: "document_type",
      retryable: true,
      message: "document_type must be invoice, credit_note, or not_an_invoice.",
    });
    return errors;
  }

  if (
    extraction.category === "other" &&
    (typeof extraction.category_detail !== "string" || !extraction.category_detail.trim())
  ) {
    errors.push({
      code: "MISSING_CATEGORY_DETAIL",
      field: "category_detail",
      retryable: true,
      message: "category_detail is required when category is 'other'.",
    });
  }

  if (docType === "not_an_invoice") {
    return errors;
  }

  if (docType === "invoice") {
    if (typeof extraction.invoice_number !== "string" || !extraction.invoice_number.trim()) {
      errors.push({
        code: "MISSING_INVOICE_NUMBER",
        field: "invoice_number",
        retryable: false,
        message: "invoice_number is absent from the document",
      });
    }
    if (typeof extraction.invoice_date !== "string" || !extraction.invoice_date.trim()) {
      errors.push({
        code: "MISSING_INVOICE_DATE",
        field: "invoice_date",
        retryable: false,
        message: "invoice_date is absent from the document",
      });
    }
    if (typeof extraction.vendor_name !== "string" || !extraction.vendor_name.trim()) {
      errors.push({
        code: "MISSING_VENDOR_NAME",
        field: "vendor_name",
        retryable: false,
        message: "vendor_name is absent from the document",
      });
    }
    if (typeof extraction.stated_total !== "number" || !Number.isFinite(extraction.stated_total)) {
      errors.push({
        code: "MISSING_STATED_TOTAL",
        field: "stated_total",
        retryable: false,
        message: "stated_total is absent from the document",
      });
    }
    if (!Array.isArray(extraction.line_items) || extraction.line_items.length === 0) {
      errors.push({
        code: "MISSING_LINE_ITEMS",
        field: "line_items",
        retryable: false,
        message: "line_items are absent from the document",
      });
    }
  }

  for (const dateField of ["invoice_date", "due_date"] as const) {
    const val = extraction[dateField];
    if (val !== null && val !== undefined && !isValidCalendarDate(val)) {
      errors.push({
        code: "INVALID_DATE",
        field: dateField,
        retryable: true,
        message: `${dateField} must be a valid calendar date in YYYY-MM-DD format.`,
      });
    }
  }

  const currency = extraction.currency;
  if (docType === "invoice" || currency !== null) {
    if (typeof currency !== "string" || !/^[A-Z]{3}$/.test(currency)) {
      errors.push({
        code: "INVALID_CURRENCY",
        field: "currency",
        retryable: true,
        message: "currency must be three uppercase ISO letters (e.g. ZAR, USD, EUR).",
      });
    }
  }

  const items = Array.isArray(extraction.line_items) ? extraction.line_items : [];
  if (docType === "invoice" && items.length > 0) {
    if (typeof extraction.calculated_total !== "number" || !Number.isFinite(extraction.calculated_total)) {
      errors.push({
        code: "MISSING_CALCULATED_TOTAL",
        field: "calculated_total",
        retryable: true,
        message: "calculated_total must equal the sum of line_items[*].amount plus tax_amount.",
      });
    } else {
      let missingAmt = false;
      items.forEach((item, idx) => {
        if (typeof item.amount !== "number" || !Number.isFinite(item.amount)) {
          missingAmt = true;
          errors.push({
            code: "MISSING_LINE_AMOUNT",
            field: `line_items[${idx}].amount`,
            retryable: true,
            message: `Line item ${idx + 1} amount is missing or non-numeric.`,
          });
        }
      });
      if (!missingAmt) {
        const totals = recomputeTotals(extraction);
        if (totals.lineDiff !== null && totals.lineDiff > TOTAL_TOLERANCE) {
          errors.push({
            code: "LINE_SUM_MISMATCH",
            field: "calculated_total",
            retryable: true,
            message: `Recomputed sum (${totals.lineSum.toFixed(2)}) + tax (${totals.taxAmount.toFixed(2)}) = ${totals.recomputedTotal.toFixed(2)} differs from calculated_total (${extraction.calculated_total.toFixed(2)}) by more than ${TOTAL_TOLERANCE}.`,
          });
        }
      }
    }
  }

  if (
    typeof extraction.stated_total === "number" &&
    Number.isFinite(extraction.stated_total) &&
    typeof extraction.calculated_total === "number" &&
    Number.isFinite(extraction.calculated_total) &&
    Math.abs(extraction.calculated_total - extraction.stated_total) > TOTAL_TOLERANCE
  ) {
    errors.push({
      code: "TOTAL_MISMATCH",
      field: "stated_total",
      retryable: true,
      message: `Total mismatch: |calculated_total (${extraction.calculated_total.toFixed(2)}) - stated_total (${extraction.stated_total.toFixed(2)})| > ${TOTAL_TOLERANCE}.`,
    });
  }

  return errors;
}

export function classifyReviewNeed(
  extraction: InvoiceExtraction | null,
  errors: ValidationErrorItem[],
  highValueThreshold: number = HIGH_VALUE_THRESHOLD
): ReviewRoute {
  if (!extraction || extraction.document_type === "not_an_invoice") {
    return "human_review";
  }

  const flags = Array.isArray(extraction.flags) ? extraction.flags : [];
  let route: ReviewRoute;

  if (extraction.confidence === "high" && flags.length === 0) {
    route = "auto_approve";
  } else if (extraction.confidence === "low" || flags.length >= 3) {
    route = "human_review";
  } else {
    route = "spot_check";
  }

  if (extraction.conflict_detected || errors.length > 0) {
    return "human_review";
  }

  if (extraction.document_type !== "invoice" && route === "auto_approve") {
    route = "spot_check";
  }

  if (
    typeof extraction.stated_total === "number" &&
    Number.isFinite(extraction.stated_total) &&
    extraction.stated_total >= highValueThreshold &&
    route === "auto_approve"
  ) {
    route = "spot_check";
  }

  return route;
}

export type SheetCellValue = string | number | boolean | null;

export function buildTabRowsForRecord(record: ProcessedInvoiceRecord): {
  Line_Items: SheetCellValue[][];
  Review_Queue: SheetCellValue[][];
  Invoices: SheetCellValue[][];
} {
  const ext = record.extraction;
  const key = record.invoice_key;
  const runId = record.run_id;
  const createdAt = record.timestamps.completed_at;
  const flagsStr = ext.flags && ext.flags.length > 0 ? ext.flags.join("; ") : null;
  const errorsStr = record.errors.length > 0 ? JSON.stringify(record.errors) : null;

  const lineItemRows: SheetCellValue[][] = (ext.line_items || []).map((item, idx) => [
    key,
    runId,
    idx + 1,
    item.description ?? null,
    item.quantity ?? null,
    item.unit_price ?? null,
    item.amount ?? null,
  ]);

  const reviewRows: SheetCellValue[][] =
    record.review_route !== "auto_approve" || record.errors.length > 0
      ? [
          [
            key,
            runId,
            record.source_file,
            record.document_type,
            record.review_route,
            record.status,
            ext.confidence,
            Boolean(ext.conflict_detected),
            flagsStr,
            errorsStr,
            ext.stated_total ?? null,
            ext.currency ?? null,
            createdAt,
          ],
        ]
      : [];

  const invoiceRow: SheetCellValue[] = [
    key,
    runId,
    record.source_file,
    record.document_type,
    ext.invoice_number ?? null,
    ext.vendor_name ?? null,
    ext.vendor_address ?? null,
    ext.vendor_phone ?? null,
    ext.customer_name ?? null,
    ext.invoice_date ?? null,
    ext.due_date ?? null,
    ext.purchase_order ?? null,
    ext.currency ?? null,
    ext.subtotal ?? null,
    ext.tax_rate ?? null,
    ext.tax_amount ?? null,
    ext.stated_total ?? null,
    ext.calculated_total ?? null,
    ext.payment_terms,
    ext.category,
    ext.category_detail ?? null,
    Boolean(ext.conflict_detected),
    ext.confidence,
    flagsStr,
    record.review_route,
    record.status,
    record.retries_used,
    record.errors.length,
    createdAt,
  ];

  return {
    Line_Items: lineItemRows,
    Review_Queue: reviewRows,
    Invoices: [invoiceRow],
  };
}

export function buildRunLogRow(entry: RunLogEntry): SheetCellValue[] {
  return [
    entry.run_id,
    entry.started_at,
    entry.completed_at,
    entry.mode,
    Boolean(entry.dry_run),
    entry.files_seen,
    entry.written,
    entry.skipped_duplicates,
    entry.auto_approve_count,
    entry.spot_check_count,
    entry.human_review_count,
    entry.retried_count,
    entry.failed_count,
    entry.failed_keys.join(", "),
    entry.notes,
  ];
}

export function toCellData(val: SheetCellValue): Record<string, unknown> {
  if (val === null || val === undefined) {
    return {};
  }
  if (typeof val === "boolean") {
    return { userEnteredValue: { boolValue: val } };
  }
  if (typeof val === "number") {
    if (!Number.isFinite(val)) return {};
    return { userEnteredValue: { numberValue: val } };
  }
  return { userEnteredValue: { stringValue: String(val) } };
}

export function toRawRow(row: SheetCellValue[]): Array<string | number | boolean> {
  return row.map((v) => (v === null || v === undefined ? "" : v));
}

export function toCsvString(headers: string[], rows: SheetCellValue[][]): string {
  const escapeCell = (val: SheetCellValue): string => {
    if (val === null || val === undefined) return "";
    const s = String(val);
    if (/[",\n\r]/.test(s)) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  return [headers.map(escapeCell).join(","), ...rows.map((r) => r.map(escapeCell).join(","))].join("\n");
}
