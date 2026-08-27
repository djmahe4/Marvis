"""DFIR Scenario Simulator for dynamic forensic analysis and containment operations."""

import json
import logging
from typing import Any, Dict, List, Optional

logger = logging.getLogger(__name__)


class DFIRScenarioSimulator:
    """Simulator supporting on-demand dynamic LLM-driven DFIR scenarios and containment."""

    def __init__(self, client: Optional[Any] = None) -> None:
        self.client = client
        self._scenarios: Dict[str, Dict[str, Any]] = {
            "apt29_lateral_movement": {
                "id": "apt29_lateral_movement",
                "name": "APT29 Lateral Movement & Credential Dumping",
                "severity": "critical",
                "nodes": [
                    {"id": "wkst-101", "type": "workstation", "ip": "10.0.1.15", "status": "compromised", "os": "Windows 11"},
                    {"id": "workstation-03", "type": "workstation", "ip": "10.0.1.18", "status": "compromised", "os": "Windows 11"},
                    {"id": "srv-dc01", "type": "domain_controller", "ip": "10.0.0.5", "status": "targeted", "os": "Windows Server 2022"},
                    {"id": "fw-edge01", "type": "firewall", "ip": "10.0.0.1", "status": "active", "os": "PAN-OS"}
                ],
                "attack_tree": {
                    "root": "Initial Compromise (Phishing)",
                    "steps": [
                        {"step": 1, "technique": "T1566.001 Spearphishing Attachment", "target": "wkst-101"},
                        {"step": 2, "technique": "T1003.001 LSASS Memory Dump", "target": "wkst-101"},
                        {"step": 3, "technique": "T1021.002 SMB/Windows Admin Shares", "target": "srv-dc01"}
                    ]
                },
                "pcap_events": [
                    {"timestamp": "2026-08-27T10:14:02Z", "src": "10.0.1.15", "dst": "10.0.0.5", "proto": "SMB", "port": 445, "event": "PsExec execution"},
                    {"timestamp": "2026-08-27T10:15:30Z", "src": "10.0.1.15", "dst": "198.51.100.23", "proto": "HTTPS", "port": 443, "event": "C2 Beacon"}
                ],
                "iocs": [
                    {"type": "ip", "value": "198.51.100.23", "threat": "CozyBear C2"},
                    {"type": "sha256", "value": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855", "threat": "Mimikatz"}
                ]
            }
        }

    def generate_dynamic_scenario(self, prompt_or_theme: str, client: Optional[Any] = None) -> Dict[str, Any]:
        """Dynamically generate network nodes, attack trees, pcap events, and IOCs via LLM."""
        active_client = client or self.client
        if not active_client:
            scenario_id = prompt_or_theme.lower().replace(" ", "_")
            generated = {
                "id": scenario_id,
                "name": f"Dynamic Simulation: {prompt_or_theme}",
                "severity": "high",
                "nodes": [
                    {"id": "node-target", "type": "server", "ip": "10.10.4.50", "status": "compromised", "os": "Linux/Ubuntu"},
                    {"id": "node-db", "type": "database", "ip": "10.10.4.55", "status": "targeted", "os": "PostgreSQL"},
                ],
                "attack_tree": {
                    "root": prompt_or_theme,
                    "steps": [{"step": 1, "technique": "T1190 Exploit Public Facing App", "target": "node-target"}]
                },
                "pcap_events": [
                    {"timestamp": "2026-08-27T12:00:00Z", "src": "203.0.113.5", "dst": "10.10.4.50", "proto": "HTTP", "port": 80, "event": "Web Exploit Attempt"}
                ],
                "iocs": [{"type": "ip", "value": "203.0.113.5", "threat": "Dynamic Adversary"}]
            }
            self._scenarios[scenario_id] = generated
            return generated

        system_instruction = (
            "You are a DFIR simulation architect. Generate a realistic cybersecurity incident response scenario "
            "as valid JSON with keys: id, name, severity, nodes (list of {id, type, ip, status, os}), "
            "attack_tree ({root, steps: [{step, technique, target}]}), "
            "pcap_events (list of {timestamp, src, dst, proto, port, event}), "
            "and iocs (list of {type, value, threat})."
        )
        try:
            resp = active_client.generate_content(
                contents=f"Generate DFIR scenario for theme: {prompt_or_theme}",
                system_instruction=system_instruction,
                response_mime_type="application/json"
            )
            raw = resp.text if hasattr(resp, "text") else str(resp)
            data = json.loads(raw)
            scenario_id = data.get("id", prompt_or_theme.lower().replace(" ", "_"))
            data["id"] = scenario_id
            self._scenarios[scenario_id] = data
            return data
        except Exception as e:
            logger.warning("LLM dynamic generation failed, falling back to local heuristic: %s", e)
            return self.generate_dynamic_scenario(prompt_or_theme, client=None)

    def load_scenario(self, scenario_id: str, auto_generate: bool = True) -> Dict[str, Any]:
        if scenario_id not in self._scenarios:
            if auto_generate:
                return self.generate_dynamic_scenario(scenario_id)
            raise KeyError(f"Scenario '{scenario_id}' not found.")
        return self._scenarios[scenario_id]

    def isolate_compromised_node(self, scenario_id: str, node_id: str) -> Dict[str, Any]:
        scenario = self.load_scenario(scenario_id, auto_generate=True)
        for node in scenario.get("nodes", []):
            if node["id"] == node_id:
                node["status"] = "isolated"
                return {"scenario_id": scenario_id, "node_id": node_id, "status": "isolated"}
        raise KeyError(f"Node '{node_id}' not found in scenario '{scenario_id}'.")
