import React from 'react';
import { BookOpen, CheckCircle2, Clock, Layers, ExternalLink, Loader2, Sparkles } from 'lucide-react';
import { Badge } from '../../../ui';

export interface ReaderJob {
  id: string;
  title: string;
  url?: string;
  status: 'queued' | 'parsing' | 'extracting' | 'completed' | 'failed';
  progress: number; // 0 - 100
  flashcardsCount?: number;
  wikiPageId?: string;
  wikiPageTitle?: string;
  etaSeconds?: number;
}

interface ReaderJobStatusWidgetProps {
  job?: ReaderJob;
  jobId?: string;
  onOpenWiki?: (wikiPageId: string) => void;
  className?: string;
}

export const ReaderJobStatusWidget: React.FC<ReaderJobStatusWidgetProps> = ({
  job: initialJob,
  jobId,
  onOpenWiki,
  className = '',
}) => {
  const job = initialJob || {
    id: jobId || 'job-reader-1',
    title: 'Automated Blog Ingest & Knowledge Extraction',
    url: 'https://arxiv.org/html/2403.05530',
    status: 'extracting' as const,
    progress: 75,
    flashcardsCount: 6,
    wikiPageId: 'vault-quantum-algorithms',
    wikiPageTitle: 'Quantum Algorithms & Circuits',
    etaSeconds: 8,
  };
  const getStatusBadge = (status: ReaderJob['status']) => {
    switch (status) {
      case 'completed':
        return <Badge color="green">Completed</Badge>;
      case 'failed':
        return <Badge color="red">Failed</Badge>;
      case 'extracting':
        return <Badge color="purple">Extracting QA & Cards</Badge>;
      case 'parsing':
        return <Badge color="blue">Parsing Content</Badge>;
      case 'queued':
      default:
        return <Badge color="amber">Queued</Badge>;
    }
  };

  const isRunning = job.status === 'parsing' || job.status === 'extracting';

  return (
    <div className={`glass-panel rounded-xl border border-indigo-500/20 p-4 bg-gray-900/70 ${className}`}>
      <div className="flex items-start justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-indigo-400 shrink-0" />
          <div>
            <h4 className="text-sm font-semibold text-gray-200 line-clamp-1">{job.title}</h4>
            {job.url && (
              <a
                href={job.url}
                target="_blank"
                rel="noreferrer"
                className="text-[11px] text-gray-400 hover:text-indigo-300 flex items-center gap-1 line-clamp-1"
              >
                <span>{job.url}</span>
                <ExternalLink className="w-2.5 h-2.5 shrink-0" />
              </a>
            )}
          </div>
        </div>
        <div>{getStatusBadge(job.status)}</div>
      </div>

      {/* Progress bar */}
      <div className="space-y-1.5 mb-3">
        <div className="flex justify-between text-xs text-gray-400">
          <span className="flex items-center gap-1.5">
            {isRunning && <Loader2 className="w-3 h-3 animate-spin text-indigo-400" />}
            {job.status === 'completed' && <CheckCircle2 className="w-3 h-3 text-emerald-400" />}
            <span>Progress</span>
          </span>
          <span className="font-mono text-gray-300">{job.progress}%</span>
        </div>
        <div className="w-full bg-black/40 rounded-full h-2 overflow-hidden border border-white/5">
          <div
            className={`h-full transition-all duration-300 rounded-full ${
              job.status === 'failed'
                ? 'bg-rose-500'
                : job.status === 'completed'
                ? 'bg-emerald-500'
                : 'bg-gradient-to-r from-indigo-500 to-purple-500'
            }`}
            style={{ width: `${Math.min(100, Math.max(0, job.progress))}%` }}
          />
        </div>
      </div>

      {/* Stats & Links */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/5 text-xs">
        <div className="flex items-center gap-3">
          {job.flashcardsCount !== undefined && (
            <div className="flex items-center gap-1 text-purple-300 bg-purple-500/10 px-2 py-0.5 rounded border border-purple-500/20">
              <Sparkles className="w-3 h-3 text-purple-400" />
              <span>{job.flashcardsCount} Flashcards</span>
            </div>
          )}
          {job.etaSeconds !== undefined && isRunning && (
            <div className="flex items-center gap-1 text-gray-400">
              <Clock className="w-3 h-3" />
              <span>ETA ~{job.etaSeconds}s</span>
            </div>
          )}
        </div>

        {job.wikiPageId && (
          <button
            type="button"
            onClick={() => onOpenWiki?.(job.wikiPageId!)}
            className="flex items-center gap-1 text-indigo-300 hover:text-indigo-200 bg-indigo-500/20 hover:bg-indigo-500/30 px-2.5 py-1 rounded transition-colors font-medium text-xs"
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Open Wiki Page</span>
          </button>
        )}
      </div>
    </div>
  );
};
