"""Exact Google Sheet tab names and header rows for the four operational tabs."""

INVOICES_TAB = "Invoices"
LINE_ITEMS_TAB = "Line_Items"
REVIEW_QUEUE_TAB = "Review_Queue"
RUN_LOG_TAB = "Run_Log"

REQUIRED_TABS = [INVOICES_TAB, LINE_ITEMS_TAB, REVIEW_QUEUE_TAB, RUN_LOG_TAB]

INVOICES_HEADERS = [
    "invoice_key", "run_id", "source_file", "document_type", "invoice_number",
    "vendor_name", "vendor_address", "vendor_phone", "customer_name",
    "invoice_date", "due_date", "purchase_order", "currency", "subtotal",
    "tax_rate", "tax_amount", "stated_total", "calculated_total",
    "payment_terms", "category", "category_detail", "conflict_detected",
    "confidence", "flags", "review_route", "status", "retries_used",
    "error_count", "created_at",
]

LINE_ITEMS_HEADERS = [
    "invoice_key", "run_id", "line_number", "description", "quantity", "unit_price", "amount",
]

REVIEW_QUEUE_HEADERS = [
    "invoice_key", "run_id", "source_file", "document_type", "review_route",
    "status", "confidence", "conflict_detected", "flags", "errors",
    "stated_total", "currency", "created_at",
]

RUN_LOG_HEADERS = [
    "run_id", "started_at", "completed_at", "mode", "dry_run", "files_seen",
    "written", "skipped_duplicates", "auto_approve_count", "spot_check_count",
    "human_review_count", "retried_count", "failed_count", "failed_keys", "notes",
]

TAB_HEADERS = {
    INVOICES_TAB: INVOICES_HEADERS,
    LINE_ITEMS_TAB: LINE_ITEMS_HEADERS,
    REVIEW_QUEUE_TAB: REVIEW_QUEUE_HEADERS,
    RUN_LOG_TAB: RUN_LOG_HEADERS,
}
