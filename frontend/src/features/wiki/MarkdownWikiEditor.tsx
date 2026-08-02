import React, { useState, useEffect } from 'react';
import {
  Edit3,
  Eye,
  Save,
  BookOpen,
  Tag,
  Link2,
  FileText,
  Sparkles,
  ArrowRight,
  Folder,
} from 'lucide-react';
import type { WikiDocument } from './hooks';
import { Panel, Button, Input, Textarea, Badge } from '../../ui';

interface MarkdownWikiEditorProps {
  document: WikiDocument | null;
  allDocuments: WikiDocument[];
  onSave: (folder: string, title: string, content: string) => Promise<void>;
  onNavigateWikilink: (target: string) => void;
  onSelectDocument: (doc: WikiDocument) => void;
  isSaving?: boolean;
}

export const MarkdownWikiEditor: React.FC<MarkdownWikiEditorProps> = ({
  document,
  allDocuments,
  onSave,
  onNavigateWikilink,
  onSelectDocument,
  isSaving = false,
}) => {
  const [mode, setMode] = useState<'view' | 'edit'>('view');
  const [folder, setFolder] = useState('/');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [saveSuccess, setSaveSuccess] = useState(false);

  // Sync state when active document changes
  useEffect(() => {
    if (document) {
      setFolder(document.folder || '/');
      setTitle(document.title || '');
      setContent(document.content || '');
      setMode('view');
    } else {
      setFolder('/');
      setTitle('');
      setContent('');
      setMode('edit');
    }
  }, [document]);

  const handleSave = async () => {
    if (!title.trim()) return;
    await onSave(folder, title, content);
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 2500);
  };

  // Quick frontmatter templates insertion helper
  const insertFrontmatterTemplate = () => {
    if (content.startsWith('---')) return;
    const template = `---\ntags: [security, research]\ncategory: Notes\nsummary: Overview of ${title || 'this article'}.\n---\n\n`;
    setContent(template + content);
  };

  const addTagToFrontmatter = (tag: string) => {
    if (!content.startsWith('---')) {
      const template = `---\ntags: [${tag}]\nsummary: Overview.\n---\n\n` + content;
      setContent(template);
      return;
    }
    // Simple insertion into existing tags
    if (content.includes('tags: [')) {
      setContent(content.replace('tags: [', `tags: [${tag}, `));
    } else if (content.includes('---')) {
      setContent(content.replace('---', `---\ntags: [${tag}]`));
    }
  };

  // Find backlinks (other documents referencing current doc)
  const backlinks = React.useMemo(() => {
    if (!document) return [];
    const docTitleLower = document.title.toLowerCase();
    const docIdLower = document.id.toLowerCase();

    return allDocuments.filter((d) => {
      if (d.id === document.id) return false;

      // Check extracted wikilinks list
      if (
        d.wikilinks?.some(
          (link) =>
            link.toLowerCase() === docTitleLower ||
            link.toLowerCase() === docIdLower ||
            docTitleLower.endsWith(link.toLowerCase())
        )
      ) {
        return true;
      }

      // Fallback: search body for [[title]]
      return d.body?.toLowerCase().includes(`[[${docTitleLower}]]`);
    });
  }, [document, allDocuments]);

  // [[wikilink]] interactive parser helper
  const renderLineWithWikilinks = (text: string) => {
    const parts = text.split(/(\[\[.*?\]\])/g);
    return parts.map((part, index) => {
      if (part.startsWith('[[') && part.endsWith(']]')) {
        const inner = part.slice(2, -2).trim();
        const [target, label] = inner.includes('|') ? inner.split('|') : [inner, inner];
        return (
          <button
            key={index}
            type="button"
            onClick={() => onNavigateWikilink(target.trim())}
            className="inline-flex items-center gap-1 px-2 py-0.5 my-0.5 mx-1 rounded text-xs font-semibold bg-indigo-500/20 text-indigo-300 border border-indigo-500/40 hover:bg-indigo-500/35 hover:border-indigo-300 transition-all cursor-pointer shadow-sm"
          >
            <BookOpen className="w-3 h-3 text-indigo-400 shrink-0" />
            <span>{label.trim()}</span>
          </button>
        );
      }
      return <span key={index}>{part}</span>;
    });
  };

  // Render markdown text lines
  const renderBodyMarkdown = (bodyText: string) => {
    if (!bodyText) return <p className="text-gray-500 italic text-sm">No content in this note yet.</p>;

    const lines = bodyText.split('\n');
    return lines.map((line, idx) => {
      const trimmed = line.trim();

      if (trimmed.startsWith('# ')) {
        return (
          <h1 key={idx} className="text-2xl font-bold text-white mt-4 mb-2 pb-1 border-b border-white/10">
            {renderLineWithWikilinks(trimmed.replace(/^#\s+/, ''))}
          </h1>
        );
      }
      if (trimmed.startsWith('## ')) {
        return (
          <h2 key={idx} className="text-xl font-semibold text-indigo-300 mt-3 mb-2">
            {renderLineWithWikilinks(trimmed.replace(/^##\s+/, ''))}
          </h2>
        );
      }
      if (trimmed.startsWith('### ')) {
        return (
          <h3 key={idx} className="text-lg font-medium text-purple-300 mt-2 mb-1">
            {renderLineWithWikilinks(trimmed.replace(/^###\s+/, ''))}
          </h3>
        );
      }
      if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
        return (
          <li key={idx} className="ml-4 list-disc text-sm text-gray-300 my-0.5">
            {renderLineWithWikilinks(trimmed.replace(/^[-*]\s+/, ''))}
          </li>
        );
      }
      if (trimmed.startsWith('> ')) {
        return (
          <blockquote key={idx} className="pl-3 border-l-2 border-indigo-500 text-sm italic text-gray-400 my-2">
            {renderLineWithWikilinks(trimmed.replace(/^>\s+/, ''))}
          </blockquote>
        );
      }
      if (!trimmed) {
        return <div key={idx} className="h-2" />;
      }
      return (
        <p key={idx} className="text-sm text-gray-300 leading-relaxed my-1">
          {renderLineWithWikilinks(line)}
        </p>
      );
    });
  };

  const frontmatter = document?.frontmatter || {};
  const tags: string[] = Array.isArray(frontmatter.tags) ? frontmatter.tags : [];
  const summary: string | undefined = typeof frontmatter.summary === 'string' ? frontmatter.summary : undefined;
  const category: string | undefined = typeof frontmatter.category === 'string' ? frontmatter.category : undefined;

  return (
    <div className="flex flex-col h-full space-y-4">
      {/* Editor Header Bar */}
      <Panel accent="blue" className="py-3 px-5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <FileText className="w-6 h-6 text-blue-400 shrink-0" />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-xs text-gray-400 flex items-center gap-1 font-mono">
                <Folder className="w-3 h-3 text-gray-500" />
                {document?.folder || folder || '/'}
              </span>
              {category && <Badge color="purple">{category}</Badge>}
            </div>
            <h2 className="text-xl font-bold text-white truncate">
              {document?.title || title || 'New Article'}
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* View / Edit Mode Segmented Buttons */}
          <div className="bg-black/50 p-1 rounded-lg border border-white/10 flex items-center gap-1">
            <button
              onClick={() => setMode('view')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium transition-all ${
                mode === 'view' ? 'bg-blue-500/20 text-blue-300 border border-blue-500/30' : 'text-gray-400 hover:text-gray-200'
              }`}
            >
              <Eye className="w-3.5 h-3.5" /> View
            </button>
            <button
              onClick={() => setMode('edit')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium transition-all ${
                mode === 'edit' ? 'bg-blue-500/20 text-blue-300 border border-blue-500/30' : 'text-gray-400 hover:text-gray-200'
              }`}
            >
              <Edit3 className="w-3.5 h-3.5" /> Edit
            </button>
          </div>

          <Button variant="primary" onClick={handleSave} disabled={isSaving || !title.trim()}>
            <Save className="w-4 h-4 inline mr-1" />
            {isSaving ? 'Saving...' : 'Save'}
          </Button>

          {saveSuccess && <span className="text-xs text-green-400 font-medium">Saved!</span>}
        </div>
      </Panel>

      {/* Main Container: View or Edit */}
      <div className="flex-1 overflow-y-auto space-y-6 pr-1 custom-scrollbar">
        {mode === 'edit' ? (
          <Panel accent="purple" className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="text-xs text-gray-400 font-medium mb-1 block">Folder Path</label>
                <Input
                  className="w-full text-xs font-mono"
                  placeholder="e.g. Research/Security"
                  value={folder}
                  onChange={(e) => setFolder(e.target.value)}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="text-xs text-gray-400 font-medium mb-1 block">Article Title</label>
                <Input
                  className="w-full text-sm font-semibold"
                  placeholder="Title of note..."
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </div>
            </div>

            {/* Frontmatter Helper Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 p-3 bg-black/40 rounded-lg border border-white/5">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-purple-400" />
                <span className="text-xs text-gray-300 font-medium">Frontmatter Helpers:</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={insertFrontmatterTemplate}
                  className="px-2 py-1 bg-white/5 hover:bg-white/10 text-xs text-gray-300 rounded border border-white/10 transition-colors"
                >
                  + YAML Template
                </button>
                <button
                  type="button"
                  onClick={() => addTagToFrontmatter('security')}
                  className="px-2 py-1 bg-blue-500/10 hover:bg-blue-500/20 text-xs text-blue-300 rounded border border-blue-500/30 transition-colors"
                >
                  + #security
                </button>
                <button
                  type="button"
                  onClick={() => addTagToFrontmatter('cve')}
                  className="px-2 py-1 bg-red-500/10 hover:bg-red-500/20 text-xs text-red-300 rounded border border-red-500/30 transition-colors"
                >
                  + #cve
                </button>
              </div>
            </div>

            {/* Editor Textarea */}
            <div>
              <label className="text-xs text-gray-400 font-medium mb-1 block">
                Markdown Body &amp; YAML Frontmatter (use <code className="text-indigo-300">[[Link]]</code> for wikilinks)
              </label>
              <Textarea
                className="w-full h-96 font-mono text-sm leading-relaxed p-4 bg-black/60 border-white/10 resize-y"
                placeholder="---&#10;tags: [tag1, tag2]&#10;summary: Overview&#10;---&#10;&#10;# Article Title&#10;&#10;Write content here with [[Wikilinks]]..."
                value={content}
                onChange={(e) => setContent(e.target.value)}
              />
            </div>
          </Panel>
        ) : (
          <Panel accent="blue" className="space-y-6 min-h-[400px]">
            {/* Frontmatter Pills Section */}
            {(tags.length > 0 || summary || category) && (
              <div className="p-4 bg-black/40 rounded-xl border border-white/10 space-y-3">
                {/* Tags */}
                {tags.length > 0 && (
                  <div className="flex items-center gap-2 flex-wrap">
                    <Tag className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                    <span className="text-xs text-gray-400 font-medium mr-1">Tags:</span>
                    {tags.map((t, idx) => (
                      <Badge key={idx} color="blue">
                        #{t}
                      </Badge>
                    ))}
                  </div>
                )}

                {/* Summary */}
                {summary && (
                  <div className="text-xs bg-indigo-500/10 border-l-2 border-indigo-400 p-2.5 rounded-r text-indigo-200">
                    <span className="font-semibold text-indigo-300 mr-1">Summary:</span>
                    {summary}
                  </div>
                )}
              </div>
            )}

            {/* Article Rendered Body */}
            <div className="prose prose-invert max-w-none">
              {renderBodyMarkdown(document?.body || (content.startsWith('---') ? content.split('---')[2] || content : content))}
            </div>
          </Panel>
        )}

        {/* Backlinks / Linked References Section */}
        <Panel accent="green" className="space-y-3">
          <h3 className="font-bold text-gray-200 text-sm flex items-center justify-between">
            <span className="flex items-center gap-2">
              <Link2 className="w-4 h-4 text-green-400" />
              Linked References (Backlinks)
            </span>
            <span className="text-xs text-green-400 bg-green-500/10 px-2 py-0.5 rounded-full border border-green-500/20">
              {backlinks.length} reference{backlinks.length === 1 ? '' : 's'}
            </span>
          </h3>

          {backlinks.length === 0 ? (
            <p className="text-xs text-gray-500 italic py-2">
              No other documents contain a <code className="text-indigo-300">[[{document?.title || title || 'Title'}]]</code> link yet.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
              {backlinks.map((bDoc) => (
                <div
                  key={bDoc.id}
                  onClick={() => onSelectDocument(bDoc)}
                  className="p-3 bg-black/40 hover:bg-white/5 rounded-xl border border-white/10 hover:border-green-500/40 cursor-pointer transition-all group"
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs text-gray-400 flex items-center gap-1 font-mono">
                      <Folder className="w-3 h-3 text-gray-500" />
                      {bDoc.folder}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-gray-500 group-hover:text-green-400 group-hover:translate-x-0.5 transition-all" />
                  </div>
                  <h4 className="font-semibold text-sm text-gray-100 group-hover:text-green-300 transition-colors">
                    {bDoc.title}
                  </h4>
                  {bDoc.frontmatter?.summary && (
                    <p className="text-xs text-gray-400 line-clamp-2 mt-1">{String(bDoc.frontmatter.summary)}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
};

export default MarkdownWikiEditor;
