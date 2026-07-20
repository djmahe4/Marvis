def grover_amplify(items: list[dict], iterations: int = 1) -> list[dict]:
    """
    Simulates Grover's amplitude amplification.
    We compute the average score, invert weights about the mean, and boost matches.
    """
    if not items:
        return []
    results = [dict(item) for item in items]
    for _ in range(iterations):
        mean_score = sum(item["score"] for item in results) / len(results)
        for item in results:
            # Reflection about the mean
            item["score"] = float(mean_score + (item["score"] - mean_score) * 2.0)
    return results
