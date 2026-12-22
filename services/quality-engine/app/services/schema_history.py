"""Schema inference and diff helpers for pipeline schema history."""
from __future__ import annotations

from typing import Any, Dict, List


def infer_schema(records: List[Dict[str, Any]]) -> Dict[str, str]:
    """Build a field -> type map from the first non-null value of each field."""
    schema: Dict[str, str] = {}
    for record in records:
        for key, value in record.items():
            if key in schema or value is None:
                continue
            if isinstance(value, bool):
                schema[key] = "boolean"
            elif isinstance(value, int):
                schema[key] = "integer"
            elif isinstance(value, float):
                schema[key] = "number"
            elif isinstance(value, list):
                schema[key] = "array"
            elif isinstance(value, dict):
                schema[key] = "object"
            else:
                schema[key] = "string"
    return schema


def diff_schemas(
    previous: Dict[str, str],
    current: Dict[str, str],
) -> List[Dict[str, str]]:
    """Compare two schemas and list field changes.

    changeType is ADDED, REMOVED or TYPE_CHANGED. The list is sorted by field.
    """
    changes: List[Dict[str, str]] = []

    for field, new_type in current.items():
        if field not in previous:
            changes.append(
                {"field": field, "changeType": "ADDED", "newType": str(new_type)}
            )
        elif str(previous[field]).lower() != str(new_type).lower():
            changes.append(
                {
                    "field": field,
                    "changeType": "TYPE_CHANGED",
                    "oldType": str(previous[field]),
                    "newType": str(new_type),
                }
            )

    for field, old_type in previous.items():
        if field not in current:
            changes.append(
                {"field": field, "changeType": "REMOVED", "oldType": str(old_type)}
            )

    changes.sort(key=lambda change: change["field"])
    return changes
