# marvis/knowledge/cve.py
import httpx

class CVEFetcher:
    def fetch_cve(self, cve_id: str) -> dict:
        # Standard cvelistV5 directory structure is:
        # cvelistV5/cves/year/number_range/CVE-year-number.json
        parts = cve_id.split("-")
        if len(parts) != 3 or parts[0].upper() != "CVE"  or not parts[1].isdigit() or not parts[2].isdigit():
            raise ValueError("Invalid CVE format")
        year = parts[1]
        num = parts[2]
        # Calculate range folder (e.g. 1xxx for CVE-2026-1234)
        thousand_range = f"{int(num) // 1000}xxx"
        
        url = f"https://raw.githubusercontent.com/CVEProject/cvelistV5/main/cves/{year}/{thousand_range}/{cve_id}.json"
        
        response = httpx.get(url, timeout=10.0)
        if response.status_code == 200:
            return response.json()
        raise RuntimeError(f"Failed to fetch CVE {cve_id} (Status {response.status_code})")
