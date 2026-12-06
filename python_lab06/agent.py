"""H9loop Invoice Data Extraction Agent CLI and pipeline (Claude Lab 06 deliverable)."""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import sys
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import anthropic
from dotenv import load_dotenv

from schema import EXTRACTION_TOOL, TOOL_CHOICE_EXTRACT

load_dotenv()

MODEL = os.getenv("MODEL", "claude-sonnet-4-5")
MAX_RETRIES = 2
HIGH_VALUE_THRESHOLD = 50000.0
PLACEHOLDER_STRINGS = {"null", "n/a", "na", "none", "unknown", "nil", "-"}


def invoice_key(path: str | Path) -> str:
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()[:12]


def extract_invoice(text: str, client: Any | None = None) -> dict[str, Any] | None:
    c = client or anthropic.Anthropic(api_key=os.getenv("ANTHROPIC_API_KEY", ""))
    prompt = Path("prompts/extraction_prompt.txt").read_text(encoding="utf-8")
    resp = c.messages.create(
        model=MODEL,
        max_tokens=2048,
        system=prompt,
        tools=[EXTRACTION_TOOL],
        tool_choice=TOOL_CHOICE_EXTRACT,
        messages=[{"role": "user", "content": f"<invoice>\n{text}\n</invoice>"}],
    )
    for block in resp.content:
        if getattr(block, "type", None) == "tool_use" and getattr(block, "name", None) == "extract_invoice":
            return dict(block.input)
    return None


def validate_extraction(extraction: dict[str, Any] | None) -> list[dict[str, Any]]:
    if not extraction or not isinstance(extraction, dict):
        return [{"code": "EMPTY_EXTRACTION", "field": "extraction", "retryable": False, "message": "No extraction returned."}]
    errors: list[dict[str, Any]] = []
    doc_type = extraction.get("document_type")
    if doc_type == "not_an_invoice":
        return errors
    if doc_type == "invoice":
        for req_field in ("invoice_number", "invoice_date", "vendor_name", "stated_total"):
            val = extraction.get(req_field)
            if val is None or (isinstance(val, str) and not val.strip()):
                errors.append({"code": f"MISSING_{req_field.upper()}", "field": req_field, "retryable": False, "message": f"{req_field} is absent from the document"})
        items = extraction.get("line_items") or []
        if not items:
            errors.append({"code": "MISSING_LINE_ITEMS", "field": "line_items", "retryable": False, "message": "line_items are absent from the document"})
    for df in ("invoice_date", "due_date"):
        val = extraction.get(df)
        if val is not None:
            try:
                datetime.strptime(str(val), "%Y-%m-%d")
            except ValueError:
                errors.append({"code": "INVALID_DATE", "field": df, "retryable": True, "message": f"{df} is not a real YYYY-MM-DD calendar date"})
    cur = extraction.get("currency")
    if doc_type == "invoice" and not (isinstance(cur, str) and len(cur) == 3 and cur.isalpha() and cur.isupper()):
        errors.append({"code": "INVALID_CURRENCY", "field": "currency", "retryable": True, "message": "currency must be 3 uppercase letters"})
    st, ct, ta = extraction.get("stated_total"), extraction.get("calculated_total"), extraction.get("tax_amount")
    items = extraction.get("line_items") or []
    if doc_type == "invoice" and isinstance(ct, (int, float)) and items:
        line_sum = sum(float(it.get("amount") or 0) for it in items)
        recomputed = line_sum + (float(ta) if isinstance(ta, (int, float)) else 0.0)
        if abs(recomputed - float(ct)) > 0.01:
            errors.append({"code": "LINE_SUM_MISMATCH", "field": "calculated_total", "retryable": True, "message": "Line items + tax_amount differs from calculated_total"})
    if isinstance(st, (int, float)) and isinstance(ct, (int, float)) and abs(float(ct) - float(st)) > 0.01:
        errors.append({"code": "TOTAL_MISMATCH", "field": "stated_total", "retryable": True, "message": "Total mismatch: |calculated_total - stated_total| > 0.01"})
    return errors


def classify_review_need(extraction: dict[str, Any] | None, errors: list[dict[str, Any]]) -> str:
    if not extraction or extraction.get("document_type") == "not_an_invoice":
        return "human_review"
    conf = extraction.get("confidence", "low")
    flags = extraction.get("flags") or []
    route = "auto_approve" if conf == "high" and not flags else ("human_review" if conf == "low" or len(flags) >= 3 else "spot_check")
    if extraction.get("conflict_detected") or errors:
        return "human_review"
    if extraction.get("document_type") != "invoice" and route == "auto_approve":
        return "spot_check"
    st = extraction.get("stated_total")
    if isinstance(st, (int, float)) and st >= HIGH_VALUE_THRESHOLD and route == "auto_approve":
        return "spot_check"
    return route
