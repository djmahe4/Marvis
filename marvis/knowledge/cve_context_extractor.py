import httpx
import logging
from marvis.knowledge.cve import CVEFetcher
from marvis.knowledge.diff_analyzer import parse_git_diff

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(levelname)s - %(message)s")

class CVEContextExtractor:
    """
    Extracts high-level vulnerability details and parses commit diffs
    from references inside a CVE record.
    """
    def __init__(self, cve_fetcher: CVEFetcher = None):
        self.fetcher = cve_fetcher or CVEFetcher()

    def extract_context(self, cve_id: str) -> dict:
        logging.info(f"Extracting context for {cve_id}...")
        try:
            cve_data = self.fetcher.fetch_cve(cve_id)
        except Exception as e:
            logging.error(f"Failed to retrieve CVE record: {e}")
            raise e

        # Extract descriptions
        description = ""
        containers = cve_data.get("containers", {})
        cna = containers.get("cna", {})
        descriptions = cna.get("descriptions", [])
        if descriptions:
            description = descriptions[0].get("value", "")

        # Find Github commit reference links
        references = cna.get("references", [])
        commit_urls = []
        for ref in references:
            url = ref.get("url", "")
            if "github.com" in url and "/commit/" in url:
                commit_urls.append(url)

        logging.info(f"Found {len(commit_urls)} commit URLs for {cve_id}.")

        # Retrieve and parse diff patches for each commit
        diffs = []
        for commit_url in commit_urls:
            # Format url to retrieve raw diff
            diff_url = commit_url.split("?")[0]
            if not diff_url.endswith(".diff") and not diff_url.endswith(".patch"):
                diff_url += ".diff"

            logging.info(f"Fetching diff from: {diff_url}")
            try:
                resp = httpx.get(diff_url, follow_redirects=True, timeout=10.0)
                if resp.status_code == 200:
                    parsed_diff = parse_git_diff(resp.text)
                    diffs.append({
                        "commit_url": commit_url,
                        "diff_url": diff_url,
                        "files": parsed_diff
                    })
                else:
                    logging.warning(f"Could not retrieve diff (status: {resp.status_code})")
            except Exception as e:
                logging.error(f"Error fetching diff from {diff_url}: {e}")

        return {
            "cve_id": cve_id,
            "description": description,
            "commit_urls": commit_urls,
            "diffs": diffs
        }
