import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Clock,
  Layers,
  ExternalLink,
  Loader2,
  Sparkles,
  Send,
  Plus,
  ChevronDown,
  ChevronUp,
  FileText,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react';
import { Badge, ExpandableText } from '../../../ui';
import { apiBase, request } from '../../../lib/api';

export interface ReaderJob {
  job_id: string;
  title: string;
  url?: string;
  job_type?: string;
  status: 'pending' | 'processing' | 'completed' | 'failed' | 'robots_disallowed' | string;
  progress: number; // 0 - 100
  summary?: string;
  flashcards?: Array<{ front: string; back: string; ease_factor?: number }>;
  wiki_path?: string;
  created_at?: string;
  error?: string | null;
}

interface ReaderJobStatusWidgetProps {
  jobId?: string;
  initialUrl?: string;
  onOpenWiki?: (wikiPath: string) => void;
  className?: string;
}

export const ReaderJobStatusWidget: React.FC<ReaderJobStatusWidgetProps> = ({
  jobId: initialJobId,
  initialUrl = '',
  onOpenWiki,
  className = '',
}) => {
  const [activeJobId, setActiveJobId] = useState<string | null>(initialJobId ?? null);
  const [activeJob, setActiveJob] = useState<ReaderJob | null>(null);
  const [jobList, setJobList] = useState<ReaderJob[]>([]);
  const [loadingList, setLoadingList] = useState(false);

  // Form state for on-demand deployment
  const [inputUrl, setInputText] = useState(initialUrl);
  const [jobType, setJobType] = useState('paper');
  const [manualText, setManualText] = useState('');
  const [showManual, setShowManual] = useState(false);
  const [deploying, setDeploying] = useState(false);
  const [revealedCardIdx, setRevealedCardIdx] = useState<number | null>(null);
  const [activeTab, setActiveTab] = useState<'deploy' | 'active' | 'history'>('deploy');

  // Fetch all indexed jobs
  const fetchJobs = async () => {
    try {
      setLoadingList(true);
      const data = await request<ReaderJob[]>('/api/v1/reader/jobs');
      if (Array.isArray(data)) {
        setJobList(data);
        if (!activeJobId && data.length > 0) {
          setActiveJob(data[0]);
          setActiveJobId(data[0].job_id);
        }
      }
    } catch {
      // Fallback in case endpoint is starting
    } finally {
      setLoadingList(false);
    }
  };

  useEffect(() => {
    fetchJobs();
  }, []);

  // Poll active job status until completion
  useEffect(() => {
    if (!activeJobId) return;

    let isSubscribed = true;
    const checkStatus = async () => {
      try {
        const res = await request<ReaderJob>(`/api/v1/reader/jobs/${activeJobId}`);
        if (!isSubscribed) return;
        setActiveJob(res);

        if (res.status === 'completed' || res.status === 'failed' || res.status === 'robots_disallowed') {
          fetchJobs();
        }
      } catch {
        // Retry next interval
      }
    };

    checkStatus();
    const interval = setInterval(() => {
      if (activeJob?.status === 'completed' || activeJob?.status === 'failed' || activeJob?.status === 'robots_disallowed') {
        return;
      }
      checkStatus();
    }, 2000);

    return () => {
      isSubscribed = false;
      clearInterval(interval);
    };
  }, [activeJobId, activeJob?.status]);

  const handleDeploy = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!inputUrl && !manualText) return;

    try {
      setDeploying(true);
      const res = await request<{ job_id: string; status: string }>('/api/v1/reader/deploy', {
        method: 'POST',
        body: {
          url: inputUrl.trim(),
          job_type: jobType,
          raw_text: manualText.trim() || undefined,
        },
      });

      if (res.job_id) {
        setActiveJobId(res.job_id);
        setActiveTab('active');
        setActiveJob({
          job_id: res.job_id,
          title: inputUrl ? `Article: ${inputUrl.split('/').pop()}` : 'Manual Context Ingest',
          url: inputUrl,
          job_type: jobType,
          status: 'processing',
          progress: 10,
          summary: '',
          flashcards: [],
          created_at: new Date().toISOString(),
        });
      }
    } catch (err) {
      console.error('Failed to deploy reader job:', err);
    } finally {
      setDeploying(false);
    }
  };

  const getStatusBadge = (status?: string) => {
    switch (status) {
      case 'completed':
        return <Badge color="green">Completed</Badge>;
      case 'failed':
        return <Badge color="red">Failed</Badge>;
      case 'robots_disallowed':
        return <Badge color="amber">Robots Disallowed</Badge>;
      case 'processing':
        return <Badge color="purple">Parsing & Extracting</Badge>;
      case 'pending':
      default:
        return <Badge color="blue">Queued</Badge>;
    }
  };

  const isRunning = activeJob?.status === 'processing' || activeJob?.status === 'pending';

  return (
    <div className={`glass-panel rounded-xl border border-indigo-500/20 p-4 bg-gray-900/80 space-y-4 ${className}`}>
      {/* Header & Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
        <div className="flex items-center gap-2">
          <BookOpen className="w-5 h-5 text-indigo-400 shrink-0" />
          <div>
            <h4 className="text-sm font-semibold text-gray-100">Automated Reader & Paper Ingest</h4>
            <p className="text-[11px] text-gray-400">On-demand scraping, arXiv HTML parsing, and Ebbinghaus extraction</p>
          </div>
        </div>

        {/* Tab switcher */}
        <div className="flex items-center bg-black/40 p-0.5 rounded-lg border border-white/10 text-xs">
          <button
            type="button"
            onClick={() => setActiveTab('deploy')}
            className={`px-3 py-1 rounded-md transition-colors ${
              activeTab === 'deploy' ? 'bg-indigo-600 text-white font-medium shadow-sm' : 'text-gray-400 hover:text-gray-200'
            }`}
          >
            Deploy New
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('active')}
            className={`px-3 py-1 rounded-md transition-colors flex items-center gap-1.5 ${
              activeTab === 'active' ? 'bg-indigo-600 text-white font-medium shadow-sm' : 'text-gray-400 hover:text-gray-200'
            }`}
          >
            <span>Live Job</span>
            {isRunning && <Loader2 className="w-2.5 h-2.5 animate-spin text-indigo-200" />}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`px-3 py-1 rounded-md transition-colors flex items-center gap-1 ${
              activeTab === 'history' ? 'bg-indigo-600 text-white font-medium shadow-sm' : 'text-gray-400 hover:text-gray-200'
            }`}
          >
            <span>Indexed ({jobList.length})</span>
          </button>
        </div>
      </div>

      {/* Tab 1: Deploy Form */}
      {activeTab === 'deploy' && (
        <form onSubmit={handleDeploy} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-gray-300 mb-1">
              Document URL (arXiv HTML, Technical Blog, or Wiki Page)
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={inputUrl}
                onChange={(e) => setInputText(e.target.value)}
                placeholder="e.g. https://arxiv.org/html/2403.05530 or https://blog.cloudflare.com/..."
                className="input text-xs flex-1 bg-black/40 border-white/10 focus:border-indigo-500 rounded-lg px-3 py-2 text-gray-200"
              />
              <button
                type="button"
                onClick={() => setInputText('https://arxiv.org/html/2403.05530')}
                className="btn-glass text-[11px] px-2.5 py-2 text-indigo-300 hover:text-indigo-200 whitespace-nowrap"
                title="Load sample arXiv HTML5 paper"
              >
                Sample arXiv
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs">
            <div className="flex items-center gap-2">
              <label className="text-gray-400 font-medium">Ingest Profile:</label>
              <select
                value={jobType}
                onChange={(e) => setJobType(e.target.value)}
                className="bg-black/50 border border-white/10 rounded px-2.5 py-1 text-gray-200 text-xs focus:border-indigo-500"
              >
                <option value="paper">arXiv HTML5 Paper</option>
                <option value="blog">Technical Blog Post</option>
                <option value="wiki">Wiki Documentation</option>
                <option value="manual">Manual Notes</option>
              </select>
            </div>

            <button
              type="button"
              onClick={() => setShowManual((prev) => !prev)}
              className="text-indigo-400 hover:text-indigo-300 text-xs flex items-center gap-1 font-medium"
            >
              {showManual ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
              <span>{showManual ? 'Hide Manual Text Fallback' : 'Provide Manual Text (Robots.txt fallback)'}</span>
            </button>
          </div>

          {showManual && (
            <div className="animate-in fade-in duration-150">
              <textarea
                value={manualText}
                onChange={(e) => setManualText(e.target.value)}
                rows={3}
                placeholder="Paste raw markdown, article text, or notes here to bypass robots.txt restrictions or parse offline..."
                className="w-full bg-black/40 border border-white/10 rounded-lg p-2.5 text-xs text-gray-200 font-mono focus:border-indigo-500"
              />
            </div>
          )}

          <div className="flex items-center justify-between pt-2">
            <span className="text-[11px] text-gray-500">
              Complies with site robots.txt & generates hierarchical wiki chunks
            </span>
            <button
              type="submit"
              disabled={deploying || (!inputUrl && !manualText)}
              className="btn-glass bg-indigo-600/50 hover:bg-indigo-600 border-indigo-500 text-white text-xs px-4 py-2 flex items-center gap-2 rounded-lg font-medium shadow-md shadow-indigo-600/20 disabled:opacity-40"
            >
              {deploying ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              <span>Deploy Ingest Job</span>
            </button>
          </div>
        </form>
      )}

      {/* Tab 2: Active Job View */}
      {activeTab === 'active' && (
        <div className="space-y-3">
          {!activeJob ? (
            <div className="text-center py-6 text-xs text-gray-400">
              No active job running. Click &ldquo;Deploy New&rdquo; to launch an ingestion job.
            </div>
          ) : (
            <>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h4 className="text-sm font-semibold text-gray-200">{activeJob.title}</h4>
                  {activeJob.url && (
                    <a
                      href={activeJob.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-indigo-400 hover:underline flex items-center gap-1 mt-0.5"
                    >
                      <span>{activeJob.url}</span>
                      <ExternalLink className="w-3 h-3 shrink-0" />
                    </a>
                  )}
                </div>
                <div>{getStatusBadge(activeJob.status)}</div>
              </div>

              {/* Progress Bar */}
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs text-gray-400">
                  <span className="flex items-center gap-1.5">
                    {isRunning && <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-400" />}
                    {activeJob.status === 'completed' && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />}
                    {activeJob.status === 'robots_disallowed' && <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />}
                    <span>{activeJob.status === 'completed' ? 'Extraction Complete' : 'Extraction Pipeline'}</span>
                  </span>
                  <span className="font-mono font-medium text-gray-200">{activeJob.progress}%</span>
                </div>
                <div className="w-full bg-black/50 rounded-full h-2 overflow-hidden border border-white/10">
                  <div
                    className={`h-full transition-all duration-300 rounded-full ${
                      activeJob.status === 'failed'
                        ? 'bg-rose-500'
                        : activeJob.status === 'robots_disallowed'
                        ? 'bg-amber-500'
                        : activeJob.status === 'completed'
                        ? 'bg-emerald-500'
                        : 'bg-gradient-to-r from-indigo-500 to-purple-500'
                    }`}
                    style={{ width: `${Math.min(100, Math.max(5, activeJob.progress))}%` }}
                  />
                </div>
              </div>

              {activeJob.error && (
                <div className="bg-rose-500/10 border border-rose-500/30 rounded-lg p-2.5 text-xs text-rose-300 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <div>
                    <strong>Ingest notice:</strong> {activeJob.error}
                  </div>
                </div>
              )}

              {/* Extracted Summary */}
              {activeJob.summary && (
                <div className="bg-black/30 border border-white/5 rounded-lg p-3 space-y-1.5 text-xs text-gray-300">
                  <h5 className="font-semibold text-gray-200 flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-indigo-400" />
                    Key Findings Summary
                  </h5>
                  <div className="leading-relaxed text-gray-300">
                    <ExpandableText text={activeJob.summary} maxChars={300} />
                  </div>
                </div>
              )}

              {/* Extracted Flashcards */}
              {activeJob.flashcards && activeJob.flashcards.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs text-gray-300">
                    <span className="font-semibold flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-purple-400" />
                      Generated Ebbinghaus Flashcards ({activeJob.flashcards.length})
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {activeJob.flashcards.map((card, idx) => {
                      const isRevealed = revealedCardIdx === idx;
                      return (
                        <div
                          key={idx}
                          onClick={() => setRevealedCardIdx((prev) => (prev === idx ? null : idx))}
                          className="glass-panel p-2.5 rounded-lg border border-white/10 text-xs cursor-pointer hover:border-purple-500/30 transition-all bg-white/[0.02]"
                        >
                          <p className="font-medium text-gray-200 mb-1">
                            <span className="text-purple-400 font-mono mr-1">Q{idx + 1}:</span>
                            {card.front}
                          </p>
                          {isRevealed ? (
                            <p className="text-emerald-300 bg-emerald-950/40 p-1.5 rounded border border-emerald-500/20 mt-1">
                              <strong>A:</strong> {card.back}
                            </p>
                          ) : (
                            <p className="text-[11px] text-gray-500 italic mt-1">Click to reveal answer</p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {activeJob.wiki_path && (
                <div className="pt-2 border-t border-white/5 flex items-center justify-between text-xs">
                  <span className="text-gray-400">Vault destination: {activeJob.wiki_path}</span>
                  {onOpenWiki && (
                    <button
                      type="button"
                      onClick={() => onOpenWiki(activeJob.wiki_path!)}
                      className="btn-glass text-indigo-300 hover:text-indigo-200 text-xs px-3 py-1 flex items-center gap-1.5 rounded"
                    >
                      <Layers className="w-3.5 h-3.5" />
                      <span>Open in Wiki Vault</span>
                    </button>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Tab 3: Indexed Papers & Document History */}
      {activeTab === 'history' && (
        <div className="space-y-2 max-h-72 overflow-y-auto">
          <div className="flex items-center justify-between text-xs text-gray-400 pb-1 border-b border-white/5">
            <span>Session Papers & Ingest History</span>
            <button
              type="button"
              onClick={fetchJobs}
              className="hover:text-gray-200 flex items-center gap-1 text-[11px]"
            >
              <RefreshCw className={`w-3 h-3 ${loadingList ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>

          {jobList.length === 0 ? (
            <div className="text-center py-6 text-xs text-gray-500">
              No documents indexed yet. Deploy your first paper from the &ldquo;Deploy New&rdquo; tab.
            </div>
          ) : (
            jobList.map((job) => (
              <div
                key={job.job_id}
                onClick={() => {
                  setActiveJob(job);
                  setActiveJobId(job.job_id);
                  setActiveTab('active');
                }}
                className={`p-2.5 rounded-lg border text-xs cursor-pointer transition-all flex items-center justify-between gap-3 ${
                  activeJobId === job.job_id
                    ? 'bg-indigo-600/20 border-indigo-500 text-gray-100 shadow-sm'
                    : 'bg-white/[0.02] border-white/5 text-gray-300 hover:bg-white/[0.05]'
                }`}
              >
                <div className="min-w-0">
                  <h5 className="font-medium text-gray-200 truncate">{job.title}</h5>
                  <p className="text-[11px] text-gray-500 truncate mt-0.5">
                    {job.url || 'Manual Context'} {job.created_at ? `· ${new Date(job.created_at).toLocaleTimeString()}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {getStatusBadge(job.status)}
                  {job.flashcards && job.flashcards.length > 0 && (
                    <span className="text-[10px] text-purple-300 bg-purple-500/10 px-1.5 py-0.5 rounded border border-purple-500/20">
                      {job.flashcards.length} cards
                    </span>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};

export default ReaderJobStatusWidget;
