// frontend/src/features/knowledge/WikiWorkspace.tsx
// Phase 10 cleanup: replaces the WikiSearch stub (search/CVE-lookup buttons
// had no handler, timeline slider was decorative) with real panels wired to
// GET /api/v1/wiki?query=, GET /api/v1/cve/{id}, GET /api/v1/timeline, and
// POST /api/v1/timeline/rewind -- routes that already existed and worked on
// the backend but had no working frontend consumer.
import React, { useState } from 'react';
import { Search, Plus, Shield, Clock, BookOpen } from 'lucide-react';
import { Panel, Button, Input, Textarea, EmptyState, ErrorState, Spinner, Badge } from '../../ui';
import { useWikiSearch, useCreateWikiArticle, useTimeline, useRewindTimeline, useLookupCve } from './hooks';

const WikiWorkspace: React.FC = () => {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchEnabled, setSearchEnabled] = useState(false);
  const { data: articles, isLoading: searchLoading, isError: searchError } = useWikiSearch(searchQuery, searchEnabled);

  const [cveId, setCveId] = useState('');
  const cveLookup = useLookupCve(cveId);

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const createArticle = useCreateWikiArticle();

  const { data: timeline, isLoading: timelineLoading } = useTimeline();
  const rewind = useRewindTimeline();

  const runSearch = () => {
    setSearchEnabled(true);
  };

  const runCveLookup = () => {
    if (cveId.trim()) cveLookup.refetch();
  };

  const submitArticle = () => {
    if (!title || !content) return;
    createArticle.mutate(
      { title, content, links: [] },
      { onSuccess: () => { setTitle(''); setContent(''); } },
    );
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Panel accent="blue">
          <h2 className="text-2xl font-bold mb-4 flex items-center gap-2">
            <Search className="w-6 h-6 text-indigo-400" />
            Wiki Article Search
          </h2>
          <div className="flex gap-2 mb-4">
            <Input
              className="flex-1"
              placeholder="Search wiki..."
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); setSearchEnabled(false); }}
              onKeyDown={(e) => e.key === 'Enter' && runSearch()}
            />
            <Button variant="primary" onClick={runSearch} disabled={!searchQuery.trim()}>Search</Button>
          </div>
          {searchLoading && <Spinner label="Searching..." />}
          {searchError && <ErrorState message="Search failed." />}
          {searchEnabled && !searchLoading && !searchError && (!articles || articles.length === 0) && (
            <EmptyState icon={<BookOpen className="w-6 h-6 opacity-50" />} message="No matching articles." />
          )}
          {articles && articles.length > 0 && (
            <ul className="space-y-2 max-h-64 overflow-y-auto">
              {articles.map((a) => (
                <li key={a.title} className="bg-black/30 rounded-lg p-3">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-gray-100">{a.title}</span>
                    {typeof a.score === 'number' && <Badge color="blue">score {a.score.toFixed(2)}</Badge>}
                  </div>
                  <p className="text-sm text-gray-400 mt-1 line-clamp-2">{a.content}</p>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel accent="red">
          <h2 className="text-2xl font-bold mb-4 flex items-center gap-2">
            <Shield className="w-6 h-6 text-red-400" />
            CVE Lookup
          </h2>
          <div className="flex gap-2">
            <Input
              className="flex-1"
              placeholder="Enter CVE ID (e.g. CVE-2024-...)"
              value={cveId}
              onChange={(e) => setCveId(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && runCveLookup()}
            />
            <Button
              className="border-red-500/50 text-red-400 hover:bg-red-500/10"
              onClick={runCveLookup}
              disabled={!cveId.trim() || cveLookup.isFetching}
            >
              {cveLookup.isFetching ? 'Looking up...' : 'Lookup'}
            </Button>
          </div>
          {cveLookup.isError && <ErrorState className="mt-3" message={`Could not fetch ${cveId}.`} />}
          {cveLookup.data && (
            <pre className="mt-3 bg-black/30 rounded-lg p-3 text-xs text-gray-300 max-h-48 overflow-auto">
              {JSON.stringify(cveLookup.data, null, 2)}
            </pre>
          )}
        </Panel>
      </div>

      <Panel accent="green">
        <h2 className="text-2xl font-bold mb-4 flex items-center gap-2">
          <Plus className="w-6 h-6 text-green-400" />
          Submit New Article
        </h2>
        <div className="space-y-4">
          <Input className="w-full" placeholder="Article Title" value={title} onChange={(e) => setTitle(e.target.value)} />
          <Textarea
            className="w-full h-32 resize-none"
            placeholder="Article Content..."
            value={content}
            onChange={(e) => setContent(e.target.value)}
          />
          <div className="flex items-center justify-between">
            <Button
              variant="primary"
              className="w-full md:w-auto"
              onClick={submitArticle}
              disabled={createArticle.isPending || !title || !content}
            >
              {createArticle.isPending ? 'Submitting...' : 'Submit Article'}
            </Button>
            {createArticle.isSuccess && <span className="text-sm text-green-400">Article submitted.</span>}
            {createArticle.isError && <span className="text-sm text-red-400">Failed to submit article.</span>}
          </div>
        </div>
      </Panel>

      <Panel accent="blue" className="border border-blue-500/30">
        <h2 className="text-2xl font-bold mb-4 flex items-center gap-2">
          <Clock className="w-6 h-6 text-blue-400" />
          Temporal Snapshot Timeline
        </h2>
        {timelineLoading && <Spinner label="Loading timeline..." />}
        {!timelineLoading && (!timeline || timeline.length === 0) && (
          <EmptyState message="No snapshots yet -- submitting an article creates one." />
        )}
        {timeline && timeline.length > 0 && (
          <div className="space-y-2">
            <p className="text-sm text-gray-400">
              {timeline.length} snapshot{timeline.length === 1 ? '' : 's'}. Rewinding restores the wiki to that point in time.
            </p>
            <ul className="max-h-56 overflow-y-auto space-y-1">
              {timeline.map((snap, idx) => (
                <li key={snap.state_id} className="flex items-center justify-between bg-black/30 rounded-lg px-3 py-2">
                  <span className="font-mono text-xs text-blue-300">
                    #{idx + 1} · {snap.state_id.slice(0, 8)}
                  </span>
                  <Button
                    className="text-xs px-3 py-1"
                    onClick={() => rewind.mutate(snap.state_id)}
                    disabled={rewind.isPending}
                  >
                    Rewind here
                  </Button>
                </li>
              ))}
            </ul>
            {rewind.isError && <ErrorState message="Rewind failed." />}
          </div>
        )}
      </Panel>
    </div>
  );
};

export default WikiWorkspace;
