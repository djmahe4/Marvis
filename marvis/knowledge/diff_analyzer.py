def parse_git_diff(raw_diff: str) -> list[dict]:
    files = []
    current_file = None
    
    for line in raw_diff.split('\n'):
        if line.startswith('+++ b/'):
            current_file = line[6:].strip()
            files.append({
                "file": current_file,
                "removed_lines": [],
                "added_lines": []
            })
        elif line.startswith('-') and not line.startswith('---'):
            if files:
                files[-1]["removed_lines"].append(line[1:])
        elif line.startswith('+') and not line.startswith('+++'):
            if files:
                files[-1]["added_lines"].append(line[1:])
    return files
