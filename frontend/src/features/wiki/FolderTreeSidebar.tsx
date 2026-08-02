import React, { useState, useMemo } from 'react';
import {
  Folder,
  FolderOpen,
  FileText,
  ChevronRight,
  ChevronDown,
  Plus,
  FolderPlus,
  Search,
  BookOpen,
} from 'lucide-react';
import type { WikiDocument, WikiVaultData } from './hooks';
import { Input, Button, Modal } from '../../ui';

interface FolderTreeSidebarProps {
  data?: WikiVaultData;
  selectedDocId: string | null;
  onSelectDocument: (doc: WikiDocument) => void;
  onCreateArticle: (folder?: string) => void;
  onCreateFolder?: (folderName: string) => void;
}

export const FolderTreeSidebar: React.FC<FolderTreeSidebarProps> = ({
  data,
  selectedDocId,
  onSelectDocument,
  onCreateArticle,
  onCreateFolder,
}) => {
  const [filter, setFilter] = useState('');
  const [collapsedFolders, setCollapsedFolders] = useState<Record<string, boolean>>({});
  const [showFolderModal, setShowFolderModal] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');

  // Collect and deduplicate folders
  const foldersList = useMemo(() => {
    const set = new Set<string>(['/']);
    if (data?.folders) {
      data.folders.forEach((f) => set.add(f || '/'));
    }
    if (data?.documents) {
      data.documents.forEach((d) => set.add(d.folder || '/'));
    }
    return Array.from(set).sort();
  }, [data]);

  // Group documents by folder
  const docsByFolder = useMemo(() => {
    const map: Record<string, WikiDocument[]> = {};
    foldersList.forEach((f) => {
      map[f] = [];
    });

    if (data?.documents) {
      data.documents.forEach((doc) => {
        const f = doc.folder || '/';
        if (!map[f]) map[f] = [];
        // Apply filter if typing
        if (
          !filter ||
          doc.title.toLowerCase().includes(filter.toLowerCase()) ||
          doc.folder.toLowerCase().includes(filter.toLowerCase()) ||
          doc.body.toLowerCase().includes(filter.toLowerCase())
        ) {
          map[f].push(doc);
        }
      });
    }

    return map;
  }, [data, foldersList, filter]);

  const toggleFolder = (folder: string) => {
    setCollapsedFolders((prev) => ({
      ...prev,
      [folder]: !prev[folder],
    }));
  };

  const handleCreateFolderSubmit = () => {
    if (newFolderName.trim() && onCreateFolder) {
      onCreateFolder(newFolderName.trim());
      setNewFolderName('');
      setShowFolderModal(false);
    }
  };

  return (
    <div className="glass-panel p-4 rounded-xl border border-white/10 flex flex-col h-full bg-black/40">
      {/* Top Header & Action Buttons */}
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-semibold text-gray-200 text-sm flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-blue-400" />
          Vault Hierarchy
        </h3>
        <div className="flex items-center gap-1">
          <button
            title="New Folder"
            onClick={() => setShowFolderModal(true)}
            className="p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            <FolderPlus className="w-4 h-4" />
          </button>
          <button
            title="New Article"
            onClick={() => onCreateArticle('/')}
            className="p-1.5 rounded-lg text-blue-400 hover:text-blue-300 hover:bg-blue-500/20 transition-colors"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Filter Input */}
      <div className="relative mb-4">
        <Search className="w-4 h-4 absolute left-3 top-2.5 text-gray-400" />
        <Input
          className="w-full pl-9 pr-3 py-1.5 text-xs bg-black/50 border-white/10"
          placeholder="Filter notes & folders..."
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
      </div>

      {/* Tree Content */}
      <div className="flex-1 overflow-y-auto space-y-2 pr-1 custom-scrollbar">
        {foldersList.map((folder) => {
          const docs = docsByFolder[folder] || [];
          const isCollapsed = collapsedFolders[folder];
          const isRoot = folder === '/';
          const displayFolderName = isRoot ? 'Root (/)' : folder;

          // Hide empty non-root folders when filtering
          if (filter && docs.length === 0) return null;

          return (
            <div key={folder} className="space-y-1">
              {/* Folder Header */}
              <div className="flex items-center justify-between group px-2 py-1.5 rounded-lg hover:bg-white/5 cursor-pointer text-gray-300 select-none transition-colors">
                <div
                  className="flex items-center gap-2 flex-1 min-w-0"
                  onClick={() => toggleFolder(folder)}
                >
                  {isCollapsed ? (
                    <ChevronRight className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                  )}
                  {isCollapsed ? (
                    <Folder className="w-4 h-4 text-indigo-400 shrink-0" />
                  ) : (
                    <FolderOpen className="w-4 h-4 text-indigo-300 shrink-0" />
                  )}
                  <span className="text-xs font-medium truncate">{displayFolderName}</span>
                  <span className="text-[10px] text-gray-500 bg-white/5 px-1.5 py-0.5 rounded-full ml-auto mr-1">
                    {docs.length}
                  </span>
                </div>
                <button
                  title={`Add note to ${displayFolderName}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onCreateArticle(folder);
                  }}
                  className="opacity-0 group-hover:opacity-100 p-1 text-gray-400 hover:text-blue-400 transition-opacity"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Folder Documents List */}
              {!isCollapsed && (
                <div className="pl-6 space-y-0.5 border-l border-white/5 ml-3">
                  {docs.length === 0 ? (
                    <div className="text-[11px] text-gray-500 italic py-1 px-2">No notes here</div>
                  ) : (
                    docs.map((doc) => {
                      const isSelected = selectedDocId === doc.id;
                      return (
                        <div
                          key={doc.id}
                          onClick={() => onSelectDocument(doc)}
                          className={`flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs cursor-pointer transition-all ${
                            isSelected
                              ? 'bg-blue-500/20 text-blue-300 font-medium border-l-2 border-blue-400 shadow-sm'
                              : 'text-gray-400 hover:bg-white/5 hover:text-gray-200'
                          }`}
                        >
                          <FileText className={`w-3.5 h-3.5 shrink-0 ${isSelected ? 'text-blue-400' : 'text-gray-500'}`} />
                          <span className="truncate">{doc.title}</span>
                          {doc.wikilinks && doc.wikilinks.length > 0 && (
                            <span className="text-[9px] text-indigo-400/80 bg-indigo-500/10 px-1 rounded ml-auto">
                              [[{doc.wikilinks.length}]]
                            </span>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* New Folder Modal */}
      {showFolderModal && (
        <Modal isOpen={showFolderModal} onClose={() => setShowFolderModal(false)} title="Create New Folder">
          <div className="space-y-4">
            <p className="text-xs text-gray-400">
              Enter relative folder path (e.g. <code className="text-indigo-300">Research/Security</code> or <code className="text-indigo-300">Architecture</code>).
            </p>
            <Input
              className="w-full"
              placeholder="Folder path..."
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleCreateFolderSubmit()}
              autoFocus
            />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setShowFolderModal(false)}>
                Cancel
              </Button>
              <Button variant="primary" onClick={handleCreateFolderSubmit} disabled={!newFolderName.trim()}>
                Create Folder
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};

export default FolderTreeSidebar;
