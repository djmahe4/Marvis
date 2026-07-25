import React, { useState } from 'react';
import { Boxes, Plus, X, Trash2 } from 'lucide-react';
import type { ResearchCluster } from '../App';
import { apiBase } from '../lib/api';

// Custom MIME type for the dragged payload -- NOT text/plain. Using a
// custom type means an arbitrary text/link dragged in from elsewhere on the
// page (or the desktop) never matches dataTransfer.getData() here, so it
// can't accidentally register as a cluster membership drop.
const DRAG_MIME_TYPE = 'application/x-marvis-item';

interface DragPayload {
  value: string;
  kind: string;
  fromClusterId: string | null;
}

interface AvailableItem {
  value: string;
  kind: string;
}

interface ClusterBoardProps {
  sessionId: string | null;
  clusters: ResearchCluster[];
  onClustersChange: (clusters: ResearchCluster[]) => void;
  availableItems: AvailableItem[];
}

const CLUSTER_COLORS = ['teal', 'purple', 'amber', 'cyan', 'indigo', 'red'];

const colorClasses = (color: string | null): string => {
  const palette: Record<string, string> = {
    teal: 'border-teal-500/40 text-teal-300',
    purple: 'border-purple-500/40 text-purple-300',
    amber: 'border-amber-500/40 text-amber-300',
    cyan: 'border-cyan-500/40 text-cyan-300',
    indigo: 'border-indigo-500/40 text-indigo-300',
    red: 'border-red-500/40 text-red-300',
  };
  return palette[color ?? ''] ?? 'border-gray-500/40 text-gray-300';
};

const ClusterBoard: React.FC<ClusterBoardProps> = ({ sessionId, clusters, onClustersChange, availableItems }) => {
  const [newClusterName, setNewClusterName] = useState('');
  const [dragOverTarget, setDragOverTarget] = useState<string | null>(null);
  // Per-column enter/leave counter, not a boolean: dragleave fires when the
  // pointer crosses onto a child element within the same drop target, so a
  // plain boolean flag flickers on/off as the pointer moves within the zone.
  const dragCounters = React.useRef<Record<string, number>>({});
  const [error, setError] = useState('');

  const assignedValues = new Set(clusters.flatMap((c) => c.members.map((m) => m.item_value)));
  const unassigned = availableItems.filter((item) => !assignedValues.has(item.value));

  const handleCreateCluster = async () => {
    if (!sessionId || !newClusterName.trim()) return;
    const response = await fetch(`${apiBase()}/api/v1/research/sessions/${sessionId}/clusters`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: newClusterName.trim(),
        color: CLUSTER_COLORS[clusters.length % CLUSTER_COLORS.length],
        position: clusters.length,
      }),
    });
    if (response.ok) {
      const cluster: ResearchCluster = await response.json();
      onClustersChange([...clusters, cluster]);
      setNewClusterName('');
    }
  };

  const handleDeleteCluster = async (clusterId: string) => {
    await fetch(`${apiBase()}/api/v1/research/clusters/${clusterId}`, { method: 'DELETE' });
    onClustersChange(clusters.filter((c) => c.cluster_id !== clusterId));
  };

  const handleDragStart = (e: React.DragEvent, value: string, kind: string, fromClusterId: string | null) => {
    const payload: DragPayload = { value, kind, fromClusterId };
    e.dataTransfer.setData(DRAG_MIME_TYPE, JSON.stringify(payload));
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e: React.DragEvent) => {
    // Mandatory: without preventDefault() here, the browser never fires
    // "drop" on this element -- this is the single most common native-DnD
    // failure mode.
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  };

  const handleDragEnter = (targetId: string) => {
    dragCounters.current[targetId] = (dragCounters.current[targetId] || 0) + 1;
    setDragOverTarget(targetId);
  };

  const handleDragLeave = (targetId: string) => {
    dragCounters.current[targetId] = Math.max(0, (dragCounters.current[targetId] || 0) - 1);
    if (dragCounters.current[targetId] === 0 && dragOverTarget === targetId) {
      setDragOverTarget(null);
    }
  };

  const handleDrop = async (e: React.DragEvent, targetClusterId: string | null) => {
    e.preventDefault();
    dragCounters.current = {};
    setDragOverTarget(null);

    let payload: DragPayload;
    try {
      const raw = e.dataTransfer.getData(DRAG_MIME_TYPE);
      if (!raw) return; // foreign drag (e.g. selected page text) -- not ours, ignore
      payload = JSON.parse(raw);
    } catch {
      return; // malformed/foreign payload
    }

    if (payload.fromClusterId === targetClusterId) return; // no-op: dropped back where it came from

    await moveItem(payload.value, payload.kind, payload.fromClusterId, targetClusterId);
  };

  const moveItem = async (value: string, kind: string, fromClusterId: string | null, toClusterId: string | null) => {
    const previousClusters = clusters;

    // Optimistic update
    const withoutItem = clusters.map((c) => ({
      ...c,
      members: c.members.filter((m) => m.item_value !== value),
    }));
    if (toClusterId) {
      onClustersChange(
        withoutItem.map((c) =>
          c.cluster_id === toClusterId
            ? { ...c, members: [...c.members, { item_value: value, item_kind: kind, note: null }] }
            : c
        )
      );
    } else {
      onClustersChange(withoutItem);
    }

    try {
      if (toClusterId === null) {
        if (fromClusterId) {
          const response = await fetch(
            `${apiBase()}/api/v1/research/clusters/${fromClusterId}/members?item_value=${encodeURIComponent(value)}`,
            { method: 'DELETE' }
          );
          if (!response.ok) throw new Error('remove failed');
        }
        return;
      }
      const response = await fetch(`${apiBase()}/api/v1/research/clusters/${toClusterId}/members`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          item_value: value,
          item_kind: kind,
          from_cluster_id: fromClusterId,
        }),
      });
      if (!response.ok) throw new Error('move failed');
    } catch (err) {
      console.error(err);
      setError('Move failed -- reverted.');
      onClustersChange(previousClusters);
    }
  };

  if (!sessionId) {
    return (
      <div className="glass-panel p-6 rounded-xl border border-gray-700/50 text-sm text-gray-500">
        Create or load a session to use the cluster board.
      </div>
    );
  }

  return (
    <div className="glass-panel p-6 rounded-xl border border-teal-500/30">
      <h2 className="text-2xl font-bold mb-2 flex items-center gap-2">
        <Boxes className="w-6 h-6 text-teal-400" />
        Cluster Board
      </h2>
      <p className="text-sm text-gray-400 mb-4">
        Drag a source into a cluster to manually group it -- independent of the automatic
        cross-list correlation above. Each chip also has a "Move to..." select for keyboard use.
      </p>
      {error && <p className="text-sm text-red-400 mb-3">{error}</p>}

      <div className="flex gap-2 mb-4">
        <input
          type="text"
          className="input-glass flex-1"
          placeholder="New cluster name (e.g. Red Team)"
          value={newClusterName}
          onChange={(e) => setNewClusterName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleCreateCluster()}
        />
        <button className="btn-glass px-4 py-2 flex items-center gap-1" onClick={handleCreateCluster}>
          <Plus className="w-4 h-4" /> Add Cluster
        </button>
      </div>

      <div className="flex gap-4 overflow-x-auto pb-2">
        <div
          onDragOver={handleDragOver}
          onDragEnter={() => handleDragEnter('unassigned')}
          onDragLeave={() => handleDragLeave('unassigned')}
          onDrop={(e) => handleDrop(e, null)}
          className={`min-w-[220px] rounded-lg p-3 border-2 border-dashed transition-colors ${
            dragOverTarget === 'unassigned' ? 'border-teal-400 bg-teal-500/10' : 'border-gray-700 bg-black/20'
          }`}
        >
          <div className="text-sm font-medium text-gray-300 mb-2">Unassigned ({unassigned.length})</div>
          <div className="space-y-2 max-h-72 overflow-y-auto">
            {unassigned.map((item) => (
              <div
                key={item.value}
                draggable
                onDragStart={(e) => handleDragStart(e, item.value, item.kind, null)}
                className="bg-black/40 rounded px-2 py-1 text-xs font-mono text-gray-300 truncate cursor-move flex items-center justify-between gap-2"
                title={item.value}
              >
                <span className="truncate">{item.value}</span>
                {clusters.length > 0 && (
                  <select
                    className="bg-transparent text-teal-400 text-[10px] shrink-0"
                    value=""
                    onChange={(e) => e.target.value && moveItem(item.value, item.kind, null, e.target.value)}
                  >
                    <option value="">Move to...</option>
                    {clusters.map((c) => (
                      <option key={c.cluster_id} value={c.cluster_id}>{c.name}</option>
                    ))}
                  </select>
                )}
              </div>
            ))}
          </div>
        </div>

        {clusters.map((cluster) => (
          <div
            key={cluster.cluster_id}
            onDragOver={handleDragOver}
            onDragEnter={() => handleDragEnter(cluster.cluster_id)}
            onDragLeave={() => handleDragLeave(cluster.cluster_id)}
            onDrop={(e) => handleDrop(e, cluster.cluster_id)}
            className={`min-w-[220px] rounded-lg p-3 border-2 transition-colors ${
              dragOverTarget === cluster.cluster_id ? 'border-teal-400 bg-teal-500/10' : `${colorClasses(cluster.color)} bg-black/20`
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className={`text-sm font-medium ${colorClasses(cluster.color).split(' ')[1]}`}>
                {cluster.name} ({cluster.members.length})
              </span>
              <button onClick={() => handleDeleteCluster(cluster.cluster_id)} title="Delete cluster">
                <Trash2 className="w-3.5 h-3.5 text-gray-500 hover:text-red-400" />
              </button>
            </div>
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {cluster.members.map((member) => (
                <div
                  key={member.item_value}
                  draggable
                  onDragStart={(e) => handleDragStart(e, member.item_value, member.item_kind, cluster.cluster_id)}
                  className="bg-black/40 rounded px-2 py-1 text-xs font-mono text-gray-300 truncate cursor-move flex items-center justify-between gap-2"
                  title={member.item_value}
                >
                  <span className="truncate">{member.item_value}</span>
                  <button onClick={() => moveItem(member.item_value, member.item_kind, cluster.cluster_id, null)} title="Unassign">
                    <X className="w-3 h-3 text-gray-500 hover:text-red-400 shrink-0" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default ClusterBoard;
