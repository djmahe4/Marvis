"""Wiki, temporal timeline, generic search, git-tree and diff routes."""

from __future__ import annotations

import copy
from typing import Any
from uuid import uuid4

from fastapi import APIRouter, HTTPException

from marvis.api import deps
from marvis.api.schemas import (
    DiffParseRequest,
    GitTraverseRequest,
    RewindRequest,
    WikiArticleRequest,
    WikiVaultSaveRequest,
)
from marvis.knowledge.diff_analyzer import parse_git_diff
from marvis.knowledge.git_tree import GitHubTreeTraverser
from marvis.knowledge.grover import grover_amplify

router = APIRouter(prefix="/api/v1", tags=["knowledge"])


@router.get("/wiki")
def get_wiki(query: str = None) -> list[dict[str, Any]]:
    wiki = deps.get_wiki()
    if not query:
        return list(wiki.articles.values())

    matches = []
    for article in wiki.articles.values():
        score = 0.0
        if query.lower() in article["title"].lower():
            score = 1.0
        elif query.lower() in article["content"].lower():
            score = 0.5

        if score > 0.0:
            item = dict(article)
            item["score"] = score
            matches.append(item)

    if not matches:
        return []

    amplified = grover_amplify(matches, iterations=1)
    return sorted(amplified, key=lambda x: x["score"], reverse=True)


@router.post("/wiki")
def create_wiki(request: WikiArticleRequest) -> dict[str, Any]:
    wiki = deps.get_wiki()
    article = wiki.create_article(request.title, request.content, request.links)
    deps.get_temporal_system().save_snapshot(str(uuid4()), copy.deepcopy(wiki.articles))
    return article


@router.get("/wiki/vault")
def get_wiki_vault() -> dict[str, Any]:
    vault = deps.get_wiki_vault()
    return vault.list_tree()


@router.post("/wiki/vault/save")
def save_wiki_vault_doc(request: WikiVaultSaveRequest) -> dict[str, Any]:
    vault = deps.get_wiki_vault()
    content = vault.compose_content(
        request.content,
        {
            "tags": request.tags,
            "sources": request.sources,
            "session_id": request.session_id,
            "chaos": request.chaos,
        },
    )
    doc = vault.save_document(request.folder, request.title, content)
    return doc.__dict__


@router.get("/wiki/vault/tags")
def get_wiki_vault_tags() -> list[str]:
    vault = deps.get_wiki_vault()
    return vault.list_tags()


@router.get("/wiki/vault/search")
def search_wiki_vault(query: str = "", tags: str = "", since: str | None = None) -> list[dict[str, Any]]:
    vault = deps.get_wiki_vault()
    tag_list = [t for t in tags.split(",") if t] if tags else None
    return vault.search(query, tags=tag_list, since=since)


@router.delete("/wiki/vault/{doc_id:path}")
def delete_wiki_vault_doc(doc_id: str) -> dict[str, Any]:
    vault = deps.get_wiki_vault()
    deleted = vault.delete_document(doc_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="document not found")
    return {"deleted": doc_id}


@router.get("/wiki/mentions")
def get_wiki_mentions(q: str = "") -> list[dict[str, str]]:
    vault = deps.get_wiki_vault()
    return vault.get_mentions(q)


@router.get("/timeline")
def get_timeline() -> list[dict[str, Any]]:
    return deps.get_temporal_system().get_history()


@router.post("/timeline/rewind")
def rewind_timeline(request: RewindRequest) -> dict[str, Any]:
    wiki = deps.get_wiki()
    try:
        wiki.articles = deps.get_temporal_system().rewind_to(request.state_id)
        # wiki.articles is replaced wholesale here rather than going through
        # create_article, so the disk-backed wiki store needs an explicit
        # sync or it would retain articles this rewind just removed.
        wiki_store = deps.get_wiki_store()
        if wiki_store is not None:
            wiki_store.replace_all(wiki.articles)
        return wiki.articles
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))


@router.get("/search")
def search(query: str = None) -> dict[str, Any]:
    if not query:
        raise HTTPException(status_code=400, detail="Query is required")
    try:
        response = deps.get_orchestrator().genai_client.generate_content(
            "gemini-3.1-flash-lite",
            query
        )
        return {"query": query, "result": response.text if hasattr(response, 'text') else str(response)}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/git/traverse")
def traverse_git(request: GitTraverseRequest) -> list[dict[str, Any]]:
    traverser = GitHubTreeTraverser(request.owner, request.repo)
    if request.year:
        results = traverser.traverse_cves(request.year, request.sha)
    else:
        results = traverser.traverse(request.sha)
    cve_memory = deps.get_cve_memory()
    for res in results:
        cve_memory.save_challenge(res['id'], res['keywords'], res['path'])
    return results


@router.get("/git/search")
def search_git(query: str) -> list[dict[str, Any]]:
    return deps.get_cve_memory().search_challenges(query)


@router.post("/diff/parse")
def parse_diff(request: DiffParseRequest) -> list[dict[str, Any]]:
    return parse_git_diff(request.raw_diff)
