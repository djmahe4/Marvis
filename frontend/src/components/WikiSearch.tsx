import React, { useState } from 'react';
import { Search, Plus, Shield, Clock } from 'lucide-react';

const WikiSearch: React.FC = () => {
  const [groverEnabled, setGroverEnabled] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');

  const handleSubmittingArticle = async () => {
    if (!title || !content) {
      setStatusMessage('Please enter both title and content.');
      return;
    }
    setSubmitting(true);
    setStatusMessage('Submitting...');
    try {
      const host = window.location.hostname ? `${window.location.hostname}:8000` : 'localhost:8000';
      const apiBase = `${window.location.protocol}//${host}`;
      const response = await fetch(`${apiBase}/api/v1/wiki`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, content, links: [] })
      });
      if (response.ok) {
        setStatusMessage('Article submitted successfully!');
        setTitle('');
        setContent('');
      } else {
        setStatusMessage('Failed to submit article.');
      }
    } catch (err) {
      console.error(err);
      setStatusMessage('Error submitting article.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="glass-panel p-6 rounded-xl">
          <h2 className="text-2xl font-bold mb-4 flex items-center gap-2">
            <Search className="w-6 h-6 text-indigo-400" />
            Wiki Article Search
          </h2>
          <div className="flex gap-2 mb-4">
            <input 
              type="text" 
              className="input-glass flex-1" 
              placeholder="Search wiki..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            <button className="btn-primary px-6 py-2">Search</button>
          </div>
          <div className="flex items-center gap-2 text-sm text-gray-300">
            <input 
              type="checkbox" 
              id="grover" 
              checked={groverEnabled}
              onChange={(e) => setGroverEnabled(e.target.checked)}
              className="rounded bg-gray-800 border-gray-600 text-indigo-500 focus:ring-indigo-500"
            />
            <label htmlFor="grover">Enable Grover Amplification Score</label>
          </div>
        </div>

        <div className="glass-panel p-6 rounded-xl">
          <h2 className="text-2xl font-bold mb-4 flex items-center gap-2">
            <Shield className="w-6 h-6 text-red-400" />
            CVE List Search
          </h2>
          <div className="flex gap-2">
            <input 
              type="text" 
              className="input-glass flex-1" 
              placeholder="Enter CVE ID (e.g. CVE-2024-...)"
            />
            <button className="btn-glass px-6 py-2 border-red-500/50 text-red-400 hover:bg-red-500/10">Lookup</button>
          </div>
        </div>
      </div>

      <div className="glass-panel p-6 rounded-xl">
        <h2 className="text-2xl font-bold mb-4 flex items-center gap-2">
          <Plus className="w-6 h-6 text-green-400" />
          Submit New Article
        </h2>
        <div className="space-y-4">
          <input 
            type="text" 
            className="input-glass w-full" 
            placeholder="Article Title" 
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <textarea 
            className="input-glass w-full h-32 resize-none" 
            placeholder="Article Content..." 
            value={content}
            onChange={(e) => setContent(e.target.value)}
          />
          <div className="flex items-center justify-between">
            <button 
              className="btn-primary px-6 py-2 w-full md:w-auto"
              onClick={handleSubmittingArticle}
              disabled={submitting}
            >
              {submitting ? 'Submitting...' : 'Submit Article'}
            </button>
            {statusMessage && <span className="text-sm text-gray-300">{statusMessage}</span>}
          </div>
        </div>
      </div>

      <div className="glass-panel p-6 rounded-xl border border-blue-500/30">
        <h2 className="text-2xl font-bold mb-4 flex items-center gap-2">
          <Clock className="w-6 h-6 text-blue-400" />
          Temporal Snapshot Timeline
        </h2>
        <div className="flex items-center gap-4">
          <input type="range" min="0" max="100" defaultValue="100" className="w-full accent-blue-500" />
          <span className="font-mono text-blue-400 whitespace-nowrap">Current State</span>
        </div>
        <p className="text-sm text-gray-400 mt-2">Drag the slider to rewind knowledge base to a previous snapshot.</p>
      </div>
    </div>
  );
};

export default WikiSearch;
