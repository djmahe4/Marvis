from __future__ import annotations

from fastapi.testclient import TestClient
from marvis.knowledge.wiki_vault import WikiVaultStore
from marvis.main import app


def test_wiki_vault_frontmatter_and_wikilinks():
    vault = WikiVaultStore()
    content = (
        "---\n"
        "tags: [security, cve]\n"
        "category: Security\n"
        "summary: Threat model overview\n"
        "---\n"
        "# Architecture\n"
        "See [[Research/Security]] and [[VulnerabilityAssessment]] for details.\n"
        "## SubHeading\n"
        "More text."
    )
    doc = vault.save_document("Security", "ThreatModel", content)

    assert doc.id == "Security/ThreatModel"
    assert doc.folder == "Security"
    assert doc.title == "ThreatModel"
    assert doc.frontmatter["tags"] == ["security", "cve"]
    assert doc.frontmatter["category"] == "Security"
    assert doc.frontmatter["summary"] == "Threat model overview"
    assert "Architecture" in doc.headings
    assert "SubHeading" in doc.headings
    assert "Research/Security" in doc.wikilinks
    assert "VulnerabilityAssessment" in doc.wikilinks
    assert "---" not in doc.body


def test_wiki_vault_list_tree():
    vault = WikiVaultStore()
    vault.save_document("Security", "ThreatModel", "# Architecture")
    vault.save_document("Research/AI", "GemmaNotes", "# Notes")

    tree = vault.list_tree()
    assert "Security" in tree["folders"]
    assert "Research/AI" in tree["folders"]
    assert len(tree["documents"]) == 2


def test_wiki_vault_mentions():
    vault = WikiVaultStore()
    vault.save_document("Security", "ThreatModel", "# Architecture\nContent")

    # Folder mention
    mentions_folder = vault.get_mentions("Security")
    assert any(m["type"] == "folder" and m["label"] == "@Security" for m in mentions_folder)

    # Document & Heading mention
    mentions_doc = vault.get_mentions("ThreatModel")
    assert any(m["type"] == "document" and m["label"] == "@Security/ThreatModel" for m in mentions_doc)
    assert any(m["type"] == "heading" and m["label"] == "@Security/ThreatModel#Architecture" for m in mentions_doc)

    # Heading search query
    mentions_heading = vault.get_mentions("Architecture")
    assert any(m["type"] == "heading" and m["label"] == "@Security/ThreatModel#Architecture" for m in mentions_heading)


def test_wiki_vault_api_endpoints():
    client = TestClient(app)

    # Save document endpoint
    save_resp = client.post(
        "/api/v1/wiki/vault/save",
        json={
            "folder": "Docs/Network",
            "title": "FirewallRules",
            "content": "---\ntags: [firewall]\n---\n# Overview\nCheck [[Docs/Network/Topology]]",
        },
    )
    assert save_resp.status_code == 200
    doc_data = save_resp.json()
    assert doc_data["id"] == "Docs/Network/FirewallRules"
    assert doc_data["frontmatter"]["tags"] == ["firewall"]

    # Get vault tree endpoint
    vault_resp = client.get("/api/v1/wiki/vault")
    assert vault_resp.status_code == 200
    tree_data = vault_resp.json()
    assert "Docs/Network" in tree_data["folders"]
    assert any(d["id"] == "Docs/Network/FirewallRules" for d in tree_data["documents"])

    # Get mentions endpoint
    mentions_resp = client.get("/api/v1/wiki/mentions?q=FirewallRules")
    assert mentions_resp.status_code == 200
    mentions = mentions_resp.json()
    assert any(m["label"] == "@Docs/Network/FirewallRules" for m in mentions)
