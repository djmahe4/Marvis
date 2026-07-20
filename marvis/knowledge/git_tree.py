# marvis/knowledge/git_tree.py
import httpx
import os

class GitHubTreeTraverser:
    def __init__(self, owner: str, repo: str):
        self.owner = owner
        self.repo = repo

    def traverse(self, sha: str = "main") -> list[dict]:
        url = f"https://api.github.com/repos/{self.owner}/{self.repo}/git/trees/{sha}?recursive=1"
        headers = {}
        token = os.environ.get("GITHUB_TOKEN")
        if token:
            headers["Authorization"] = f"token {token}"
            
        response = httpx.get(url, headers=headers)
        if response.status_code != 200:
            raise RuntimeError(f"Failed to fetch tree: {response.status_code}")
            
        tree_data = response.json().get("tree", [])
        challenges = []
        for node in tree_data:
            if node.get("type") == "blob":
                path = node.get("path", "")
                parts = path.split("/")
                if len(parts) >= 3: # e.g. challenges/category/id/file
                    category = parts[-3]
                    challenge_id = parts[-2]
                    keywords = {category, challenge_id}
                    # Add extensions or special markers
                    ext = os.path.splitext(path)[1].replace(".", "")
                    if ext:
                        keywords.add(ext)
                    
                    challenges.append({
                        "id": challenge_id,
                        "path": path,
                        "keywords": list(keywords)
                    })
        return challenges
