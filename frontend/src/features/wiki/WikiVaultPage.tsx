import React, { useState, useEffect } from 'react';
import { useWikiVault, useSaveWikiDocument } from './hooks';
import type { WikiDocument } from './hooks';
import FolderTreeSidebar from './FolderTreeSidebar';
import MarkdownWikiEditor from './MarkdownWikiEditor';
import { Panel, Button, Spinner, ErrorState, EmptyState } from '../../ui';
import { BookOpen, Plus, Sparkles, Folder } from 'lucide-react';

export const WikiVaultPage: React.FC = () => {
  const { data: vault, isLoading, isError, refetch } = useWikiVault();
  const saveDocMutation = useSaveWikiDocument();

  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [draftFolder, setDraftFolder] = useState<string>('/');
  const [draftTitle, setDraftTitle] = useState<string>('');

  // Find currently selected document object
  const selectedDoc = React.useMemo(() => {
    if (!vault?.documents || !selectedDocId) return null;
    return vault.documents.find((d) => d.id === selectedDocId) || null;
  }, [vault, selectedDocId]);

  // Select first document automatically on load if available
  useEffect(() => {
    if (vault?.documents && vault.documents.length > 0 && !selectedDocId) {
      setSelectedDocId(vault.documents[0].id);
    }
  }, [vault, selectedDocId]);

  const handleSelectDocument = (doc: WikiDocument) => {
    setSelectedDocId(doc.id);
  };

  const handleCreateArticle = (folder: string = '/') => {
    setSelectedDocId(null);
    setDraftFolder(folder);
    setDraftTitle('Untitled Note');
  };

  const handleCreateFolder = (folderName: string) => {
    // When creating a folder, open a new article draft inside that folder
    setSelectedDocId(null);
    setDraftFolder(folderName);
    setDraftTitle('README');
  };

  const handleSaveDocument = async (folder: string, title: string, content: string) => {
    const saved = await saveDocMutation.mutateAsync({ folder, title, content });
    if (saved?.id) {
      setSelectedDocId(saved.id);
    }
  };

  const handleNavigateWikilink = (target: string) => {
    if (!vault?.documents) return;
    const targetLower = target.toLowerCase();

    // 1. Exact match on id or title
    let match = vault.documents.find(
      (d) => d.id.toLowerCase() === targetLower || d.title.toLowerCase() === targetLower
    );

    // 2. Partial match on title or end of path
    if (!match) {
      match = vault.documents.find(
        (d) =>
          d.title.toLowerCase().includes(targetLower) ||
          d.id.toLowerCase().endsWith(targetLower)
      );
    }

    if (match) {
      setSelectedDocId(match.id);
    } else {
      // Create new draft with target as title
      const folder = target.includes('/') ? target.substring(0, target.lastIndexOf('/')) : '/';
      const titleName = target.includes('/') ? target.substring(target.lastIndexOf('/') + 1) : target;
      setSelectedDocId(null);
      setDraftFolder(folder);
      setDraftTitle(titleName);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-96">
        <Spinner label="Loading Wiki Knowledge Vault..." />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="p-6 max-w-xl mx-auto">
        <ErrorState message="Failed to load Wiki Vault. Please verify backend service." />
        <Button className="mt-4" onClick={() => refetch()}>
          Retry
        </Button>
      </div>
    );
  }

  const allDocuments = vault?.documents || [];

  return (
    <div className="h-[calc(100vh-8rem)] flex flex-col space-y-4">
      {/* Workspace Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-blue-500/20 text-blue-400 rounded-xl border border-blue-500/30">
            <BookOpen className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-blue-400 to-indigo-300">
              Knowledge Vault
            </h1>
            <p className="text-xs text-gray-400">
              Multi-folder notes, YAML frontmatter indexing, and interactive [[wikilinks]]
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-gray-400 bg-black/40 px-3 py-1.5 rounded-lg border border-white/10">
            {allDocuments.length} Note{allDocuments.length === 1 ? '' : 's'} · {vault?.folders?.length || 1} Folder
            {(vault?.folders?.length || 1) === 1 ? '' : 's'}
          </span>
          <Button variant="primary" onClick={() => handleCreateArticle('/')}>
            <Plus className="w-4 h-4 inline mr-1" /> New Note
          </Button>
        </div>
      </div>

      {/* Main Split Layout: Left Sidebar + Right Editor */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-6 min-h-0">
        {/* Folder Tree Sidebar (3/12 cols) */}
        <div className="lg:col-span-3 h-full min-h-0">
          <FolderTreeSidebar
            data={vault}
            selectedDocId={selectedDocId}
            onSelectDocument={handleSelectDocument}
            onCreateArticle={handleCreateArticle}
            onCreateFolder={handleCreateFolder}
          />
        </div>

        {/* Markdown Wiki Editor Workspace (9/12 cols) */}
        <div className="lg:col-span-9 h-full min-h-0 flex flex-col">
          {selectedDoc || !selectedDocId ? (
            <MarkdownWikiEditor
              document={
                selectedDoc ||
                ({
                  id: '',
                  folder: draftFolder,
                  title: draftTitle,
                  content: '',
                  body: '',
                  frontmatter: {},
                  headings: [],
                  wikilinks: [],
                } as WikiDocument)
              }
              allDocuments={allDocuments}
              onSave={handleSaveDocument}
              onNavigateWikilink={handleNavigateWikilink}
              onSelectDocument={handleSelectDocument}
              isSaving={saveDocMutation.isPending}
            />
          ) : (
            <Panel accent="blue" className="flex-1 flex flex-col items-center justify-center p-8 text-center">
              <EmptyState
                icon={<BookOpen className="w-12 h-12 text-blue-400 opacity-60" />}
                message="Select an article from the sidebar or create a new note."
              />
              <Button className="mt-4" variant="primary" onClick={() => handleCreateArticle('/')}>
                Create New Note
              </Button>
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
};

export default WikiVaultPage;
