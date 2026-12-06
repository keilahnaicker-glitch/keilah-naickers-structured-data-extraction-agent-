"""Extraction schema and forced tool definition for H9loop Invoice Data Extraction Agent."""

DOCUMENT_TYPES = ["invoice", "credit_note", "not_an_invoice"]

PAYMENT_TERMS = [
    "due_on_receipt",
    "net_7",
    "net_14",
    "net_15",
    "net_30",
    "net_45",
    "net_60",
    "cod",
    "prepaid",
    "unclear",
]

CATEGORIES = [
    "software",
    "cloud_services",
    "consulting",
    "office_supplies",
    "hardware",
    "utilities",
    "marketing",
    "travel",
    "logistics",
    "maintenance",
    "professional_services",
    "other",
]

CONFIDENCE_LEVELS = ["high", "medium", "low"]

EXTRACTION_TOOL = {
    "name": "extract_invoice",
    "description": (
        "Extract structured supplier invoice data strictly from explicit text "
        "inside the <invoice> tags. Return JSON null for any absent field."
    ),
    "input_schema": {
        "type": "object",
        "additionalProperties": False,
        "properties": {
            "document_type": {"type": "string", "enum": DOCUMENT_TYPES},
            "invoice_number": {"type": ["string", "null"]},
            "vendor_name": {"type": ["string", "null"]},
            "vendor_address": {"type": ["string", "null"]},
            "vendor_phone": {"type": ["string", "null"]},
            "customer_name": {"type": ["string", "null"]},
            "invoice_date": {"type": ["string", "null"]},
            "due_date": {"type": ["string", "null"]},
            "purchase_order": {"type": ["string", "null"]},
            "currency": {"type": ["string", "null"]},
            "subtotal": {"type": ["number", "null"]},
            "tax_rate": {"type": ["number", "null"]},
            "tax_amount": {"type": ["number", "null"]},
            "stated_total": {"type": ["number", "null"]},
            "calculated_total": {"type": ["number", "null"]},
            "line_items": {
                "type": "array",
                "items": {
                    "type": "object",
                    "additionalProperties": False,
                    "properties": {
                        "description": {"type": "string"},
                        "quantity": {"type": ["number", "null"]},
                        "unit_price": {"type": ["number", "null"]},
                        "amount": {"type": ["number", "null"]},
                    },
                    "required": ["description", "quantity", "unit_price", "amount"],
                },
            },
            "payment_terms": {"type": "string", "enum": PAYMENT_TERMS},
            "category": {"type": "string", "enum": CATEGORIES},
            "category_detail": {"type": ["string", "null"]},
            "conflict_detected": {"type": "boolean"},
            "confidence": {"type": "string", "enum": CONFIDENCE_LEVELS},
            "flags": {"type": "array", "items": {"type": "string"}},
        },
        "required": [
            "document_type",
            "line_items",
            "payment_terms",
            "category",
            "conflict_detected",
            "confidence",
            "flags",
        ],
    },
}

TOOL_CHOICE_EXTRACT = {"type": "tool", "name": "extract_invoice"}
