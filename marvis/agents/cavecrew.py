"""Cavecrew agent definitions and output formatters."""

from enum import Enum
from typing import Any, Dict, List


class CavecrewRole(str, Enum):
    INVESTIGATOR = "cavecrew-investigator"
    BUILDER = "cavecrew-builder"
    REVIEWER = "cavecrew-reviewer"


class CavecrewDelegator:
    def __init__(self) -> None:
        self.roles = list(CavecrewRole)

    def route_task(self, task_type: str) -> CavecrewRole:
        if task_type in ("investigate", "search", "query"):
            return CavecrewRole.INVESTIGATOR
        elif task_type in ("review", "audit", "verify"):
            return CavecrewRole.REVIEWER
        return CavecrewRole.BUILDER

    def format_investigator_output(self, header: str, matches: List[Dict[str, Any]], totals: str) -> str:
        return format_investigator_output(header, matches, totals)

    def format_builder_output(self, path_range: str, change: str, verified: bool) -> str:
        return format_builder_output(path_range, change, verified)

    def format_reviewer_output(self, findings: List[Dict[str, Any]], totals: str) -> str:
        return format_reviewer_output(findings, totals)


def format_investigator_output(header: str, matches: List[Dict[str, Any]], totals: str) -> str:
    lines = [f"{header}:"]
    for m in matches:
        path = m.get("path", "")
        line = m.get("line", "")
        symbol = m.get("symbol", "")
        note = m.get("note", "")
        loc = f"{path}:{line}" if line else path
        lines.append(f"- {loc} — `{symbol}` — {note}")
    lines.append(f"totals: {totals}.")
    return "\n".join(lines)


def format_builder_output(path_range: str, change: str, verified: bool) -> str:
    ver_str = "re-read OK" if verified else "mismatch"
    return f"{path_range} — {change}.\nverified: {ver_str}."


def format_reviewer_output(findings: List[Dict[str, Any]], totals: str) -> str:
    lines = []
    for f in findings:
        path = f.get("path", "")
        line = f.get("line", "")
        loc = f"{path}:{line}" if line else path
        sev = f.get("severity", "🟡")
        prob = f.get("problem", "")
        fix = f.get("fix", "")
        lines.append(f"{loc}: {sev}: {prob}. {fix}.")
    lines.append(f"totals: {totals}")
    return "\n".join(lines)

