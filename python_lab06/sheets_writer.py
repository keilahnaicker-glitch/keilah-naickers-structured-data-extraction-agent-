"""Google Sheets persistence layer using gspread, RAW/typed literal cells, and strict error rules."""

from __future__ import annotations

import csv
import json
import math
import time
from pathlib import Path
from typing import Any, Callable

import gspread
from gspread.exceptions import APIError, SpreadsheetNotFound, WorksheetNotFound

from sheet_schema import (
    INVOICES_TAB,
    LINE_ITEMS_TAB,
    REQUIRED_TABS,
    REVIEW_QUEUE_TAB,
    RUN_LOG_HEADERS,
    RUN_LOG_TAB,
    TAB_HEADERS,
)

RATE_LIMIT_BACKOFF_SECONDS = [1, 2, 4, 8, 16]
TRANSIENT_BACKOFF_SECONDS = [1, 2, 4]


class SheetError(Exception):
    def __init__(self, category: str, retryable: bool, message: str, retry_after_s: float | None = None, field: str | None = None, status_code: int | None = None) -> None:
        super().__init__(message)
        self.category = category
        self.retryable = retryable
        self.retry_after_s = retry_after_s
        self.field = field
        self.message = message
        self.status_code = status_code

    def to_error_dict(self) -> dict[str, Any]:
        return {
            "is_error": True,
            "category": self.category,
            "retryable": self.retryable,
            "retry_after_s": self.retry_after_s,
            "field": self.field,
            "message": self.message,
        }


def read_service_account_email(key_file_path: str | None) -> str:
    if not key_file_path:
        return "<service_account_client_email>"
    try:
        data = json.loads(Path(key_file_path).read_text(encoding="utf-8"))
        email = data.get("client_email")
        if isinstance(email, str) and email.strip():
            return email.strip()
    except Exception:
        pass
    return "<service_account_client_email>"


def normalize_google_error(exc: Exception, key_file_path: str | None = None) -> SheetError:
    if isinstance(exc, SheetError):
        return exc
    if isinstance(exc, SpreadsheetNotFound):
        return SheetError("not_found", False, "Check GOOGLE_SHEET_ID (the long id in the Sheet's address).", status_code=404)
    if isinstance(exc, WorksheetNotFound):
        return SheetError("not_found", False, f"Required Sheet tab is missing: {exc}", status_code=404)
    status_code = getattr(exc, "status_code", None)
    retry_after = None
    resp = getattr(exc, "response", None)
    if resp is not None:
        status_code = status_code or getattr(resp, "status_code", None)
        headers = getattr(resp, "headers", None) or {}
        raw_ra = headers.get("Retry-After") or headers.get("retry-after")
        if raw_ra is not None:
            try:
                retry_after = float(raw_ra)
            except (TypeError, ValueError):
                retry_after = None
    msg_lower = str(exc).lower()
    if status_code == 403 or "403" in msg_lower or "permission" in msg_lower:
        return SheetError("permission", False, f"Share the Sheet with {read_service_account_email(key_file_path)} as Editor.", status_code=403)
    if status_code == 404 or "404" in msg_lower or "not found" in msg_lower:
        return SheetError("not_found", False, "Check GOOGLE_SHEET_ID (the long id in the Sheet's address).", status_code=404)
    if status_code == 429 or "429" in msg_lower or "rate limit" in msg_lower:
        return SheetError("rate_limit", True, "Google Sheets rate limit (429) exceeded.", retry_after_s=retry_after, status_code=429)
    if status_code is not None and 500 <= status_code < 600:
        return SheetError("unavailable", True, f"Google Sheets unavailable (HTTP {status_code}).", status_code=status_code)
    if isinstance(exc, (TimeoutError, ConnectionError)) or "timeout" in msg_lower:
        return SheetError("timeout", True, "Google Sheets network timeout.")
    return SheetError("unavailable", False, f"Google Sheets error: {type(exc).__name__}", status_code=status_code)


def _execute_with_retry(operation: Callable[[], Any], key_file_path: str | None = None, sleep_fn: Callable[[float], None] = time.sleep) -> Any:
    rate_attempts = 0
    transient_attempts = 0
    while True:
        try:
            return operation()
        except Exception as exc:
            err = normalize_google_error(exc, key_file_path=key_file_path)
            if not err.retryable:
                raise err
            if err.category == "rate_limit":
                rate_attempts += 1
                if rate_attempts >= len(RATE_LIMIT_BACKOFF_SECONDS):
                    raise err
                sleep_fn(err.retry_after_s if err.retry_after_s and err.retry_after_s > 0 else RATE_LIMIT_BACKOFF_SECONDS[rate_attempts - 1])
            elif err.category in ("unavailable", "timeout"):
                transient_attempts += 1
                if transient_attempts >= len(TRANSIENT_BACKOFF_SECONDS):
                    raise err
                sleep_fn(TRANSIENT_BACKOFF_SECONDS[transient_attempts - 1])
            else:
                raise err


def _to_raw_cell(val: Any) -> Any:
    if val is None:
        return ""
    if isinstance(val, bool):
        return val
    if isinstance(val, (int, float)):
        return "" if isinstance(val, float) and (math.isnan(val) or math.isinf(val)) else val
    return str(val)


def _to_cell_data(val: Any) -> dict[str, Any]:
    if val is None:
        return {}
    if isinstance(val, bool):
        return {"userEnteredValue": {"boolValue": val}}
    if isinstance(val, (int, float)):
        return {} if isinstance(val, float) and (math.isnan(val) or math.isinf(val)) else {"userEnteredValue": {"numberValue": val}}
    return {"userEnteredValue": {"stringValue": str(val)}}


def existing_keys(sheet: Any, key_file_path: str | None = None, sleep_fn: Callable[[float], None] = time.sleep) -> set[str]:
    ws = _execute_with_retry(lambda: sheet.worksheet(INVOICES_TAB), key_file_path=key_file_path, sleep_fn=sleep_fn)
    col_values = _execute_with_retry(lambda: ws.col_values(1), key_file_path=key_file_path, sleep_fn=sleep_fn)
    return {str(val).strip() for idx, val in enumerate(col_values) if idx > 0 and str(val).strip()}


def write_invoice(sheet: Any, record: dict[str, Any], dry_run: bool, key_file_path: str | None = None, sleep_fn: Callable[[float], None] = time.sleep) -> str:
    if dry_run:
        return "dry_run"
    ext = record.get("extraction") or {}
    key, run_id, source_file = record["invoice_key"], record["run_id"], record["source_file"]
    doc_type = record.get("document_type") or ext.get("document_type")
    created_at = (record.get("timestamps") or {}).get("completed_at") or ""
    flags_str = "; ".join(str(f) for f in (ext.get("flags") or [])) or None
    errors_str = json.dumps(record.get("errors") or [], ensure_ascii=False) if record.get("errors") else None

    line_rows = [[key, run_id, i, it.get("description"), it.get("quantity"), it.get("unit_price"), it.get("amount")] for i, it in enumerate(ext.get("line_items") or [], start=1)]
    review_rows = [[key, run_id, source_file, doc_type, record.get("review_route"), record.get("status"), ext.get("confidence"), bool(ext.get("conflict_detected", False)), flags_str, errors_str, ext.get("stated_total"), ext.get("currency"), created_at]] if (record.get("review_route") != "auto_approve" or record.get("errors")) else []
    inv_row = [[key, run_id, source_file, doc_type, ext.get("invoice_number"), ext.get("vendor_name"), ext.get("vendor_address"), ext.get("vendor_phone"), ext.get("customer_name"), ext.get("invoice_date"), ext.get("due_date"), ext.get("purchase_order"), ext.get("currency"), ext.get("subtotal"), ext.get("tax_rate"), ext.get("tax_amount"), ext.get("stated_total"), ext.get("calculated_total"), ext.get("payment_terms"), ext.get("category"), ext.get("category_detail"), bool(ext.get("conflict_detected", False)), ext.get("confidence"), flags_str, record.get("review_route"), record.get("status"), int(record.get("retries_used", 0)), len(record.get("errors") or []), created_at]]

    ws_li = _execute_with_retry(lambda: sheet.worksheet(LINE_ITEMS_TAB), key_file_path=key_file_path, sleep_fn=sleep_fn)
    ws_rq = _execute_with_retry(lambda: sheet.worksheet(REVIEW_QUEUE_TAB), key_file_path=key_file_path, sleep_fn=sleep_fn)
    ws_inv = _execute_with_retry(lambda: sheet.worksheet(INVOICES_TAB), key_file_path=key_file_path, sleep_fn=sleep_fn)

    if hasattr(sheet, "batch_update"):
        reqs = []
        if line_rows:
            reqs.append({"appendCells": {"sheetId": ws_li.id, "rows": [{"values": [_to_cell_data(c) for c in r]} for r in line_rows], "fields": "userEnteredValue"}})
        if review_rows:
            reqs.append({"appendCells": {"sheetId": ws_rq.id, "rows": [{"values": [_to_cell_data(c) for c in r]} for r in review_rows], "fields": "userEnteredValue"}})
        reqs.append({"appendCells": {"sheetId": ws_inv.id, "rows": [{"values": [_to_cell_data(c) for c in r]} for r in inv_row], "fields": "userEnteredValue"}})
        _execute_with_retry(lambda: sheet.batch_update({"requests": reqs}), key_file_path=key_file_path, sleep_fn=sleep_fn)
        return "written"

    if line_rows:
        _execute_with_retry(lambda: ws_li.append_rows([[_to_raw_cell(c) for c in r] for r in line_rows], value_input_option="RAW"), key_file_path=key_file_path, sleep_fn=sleep_fn)
    if review_rows:
        _execute_with_retry(lambda: ws_rq.append_rows([[_to_raw_cell(c) for c in r] for r in review_rows], value_input_option="RAW"), key_file_path=key_file_path, sleep_fn=sleep_fn)
    _execute_with_retry(lambda: ws_inv.append_rows([[_to_raw_cell(c) for c in r] for r in inv_row], value_input_option="RAW"), key_file_path=key_file_path, sleep_fn=sleep_fn)
    return "written"
