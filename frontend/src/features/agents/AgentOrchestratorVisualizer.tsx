import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Activity, Terminal, RefreshCw } from 'lucide-react';
import { apiBase, wsBase } from '../../lib/api';
import { useWebSocket } from '../../lib/useWebSocket';

interface Task {
  id: string;
  status: 'queued' | 'running' | 'completed' | 'interrupted';
  payload: string;
  result: string | null;
}

interface WsEvent {
  type: string;
  task_id?: string;
  session_id?: string;
  column?: number;
  payload?: string;
  result?: unknown;
}

function summarizeResult(result: unknown): string | null {
  if (result == null) return null;
  if (typeof result === 'object') {
    const r = result as Record<string, unknown>;
    if (typeof r.error === 'string') return `Error: ${r.error}`;
    if (typeof r.response === 'string') return r.response;
  }
  try {
    return JSON.stringify(result);
  } catch {
    return String(result);
  }
}

const AgentOrchestratorVisualizer: React.FC = () => {
  const navigate = useNavigate();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [logs, setLogs] = useState<string[]>(['Agent system initialized...']);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [latestSessionId, setLatestSessionId] = useState<string | null>(null);
  const logContainerRef = useRef<HTMLDivElement>(null);

  // Auto-scroll logs to bottom whenever logs update
  useEffect(() => {
    if (logContainerRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
    }
  }, [logs]);

  // Autonomous task fetch function
  const fetchTasks = async () => {
    setIsRefreshing(true);
    try {
      const res = await fetch(`${apiBase()}/api/v1/tasks`);
      if (res.ok) {
        const data: Array<{
          task_id: string;
          status: Task['status'];
          payload?: { prompt?: string };
          result?: unknown;
        }> = await res.json();
        const updated: Task[] = data.slice(0, 10).map((t) => ({
          id: t.task_id,
          status: t.status,
          payload: t.payload?.prompt || 'No payload',
          result: summarizeResult(t.result),
        }));
        setTasks(updated);
      }
    } catch (err) {
      /* network catch */
    } finally {
      setIsRefreshing(false);
    }
  };

  // Initial fetch on mount (without setInterval polling)
  useEffect(() => {
    fetchTasks();
  }, []);

  // Fetch persistent logs on mount
  useEffect(() => {
    fetch(`${apiBase()}/api/v1/logs?limit=30`)
      .then((res) => res.json())
      .then((historicalLogs: string[]) => {
        if (Array.isArray(historicalLogs) && historicalLogs.length > 0) {
          setLogs(historicalLogs);
        }
      })
      .catch((err) => console.error('Failed to load persistent logs:', err));
  }, []);

  const handleWsMessage = useCallback((raw: unknown) => {
    const ev = raw as WsEvent;
    const ts = new Date().toLocaleTimeString();

    if (ev.type === 'task_submitted') {
      const taskId = ev.task_id || 'unknown';
      setLogs((prev) => [`${ts} — task_submitted: ${taskId}`, ...prev].slice(0, 50));
      setTasks((prev) => {
        const exists = prev.some((t) => t.id === taskId);
        if (exists) {
          return prev.map((t) => (t.id === taskId ? { ...t, status: 'queued' as const } : t));
        }
        return [
          {
            id: taskId,
            status: 'queued' as const,
            payload: ev.payload || 'Task submitted',
            result: null,
          },
          ...prev.slice(0, 9),
        ];
      });
    } else if (ev.type === 'task_completed') {
      const taskId = ev.task_id || 'unknown';
      setLogs((prev) => [`${ts} — task_completed: ${taskId}`, ...prev].slice(0, 50));
      setTasks((prev) =>
        prev.map((t) =>
          t.id === taskId
            ? {
                ...t,
                status: 'completed' as const,
                result: summarizeResult(ev.result ?? t.result),
              }
            : t
        )
      );
    } else if (
      ev.type === 'circuit_superposition' ||
      ev.type === 'circuit_entanglement' ||
      ev.type === 'circuit_barrier'
    ) {
      const colStr = ev.column !== undefined ? ` col=${ev.column}` : '';
      const sessStr = ev.session_id ? ` session=${ev.session_id.slice(0, 8)}…` : '';
      setLogs((prev) => [`${ts} — ${ev.type}${sessStr}${colStr}`, ...prev].slice(0, 50));
      if (ev.session_id) {
        setLatestSessionId(ev.session_id);
      }
    }
  }, []);

  const { connected } = useWebSocket(`${wsBase()}/ws/agents`, handleWsMessage);

  return (
    <div className="glass-panel p-6 rounded-xl h-full flex flex-col">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-2xl font-bold flex items-center gap-2">
          <Activity className="w-6 h-6 text-green-400" />
          Agent Orchestrator
        </h2>
        <div className="flex items-center gap-3">
          <div
            className={`flex items-center gap-1.5 text-xs font-mono ${
              connected ? 'text-green-400' : 'text-red-400'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                connected ? 'bg-green-400 animate-pulse' : 'bg-red-400'
              }`}
            />
            {connected ? 'Live' : 'Disconnected'}
          </div>
          {latestSessionId && (
            <button
              onClick={() => navigate(`/run/${latestSessionId}`)}
              className="btn-glass px-3 py-1.5 text-xs border-purple-500/40 text-purple-300 hover:text-white transition flex items-center gap-1"
            >
              → View Live Run
            </button>
          )}
          <button
            onClick={fetchTasks}
            className="p-2 rounded-lg bg-gray-800 hover:bg-gray-700 transition text-gray-400 hover:text-white flex items-center gap-1 text-xs"
            title="Manual Refresh"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            Sync Tasks
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 flex-1">
        <div>
          <h3 className="text-lg font-semibold mb-3">Active Tasks</h3>
          <div className="space-y-3">
            {tasks.map((task) => (
              <div key={task.id} className="p-3 bg-gray-800/50 border border-gray-700 rounded-lg space-y-2">
                <div className="flex justify-between items-center">
                  <div>
                    <div className="font-medium text-gray-200">{task.payload}</div>
                    <div className="text-xs text-gray-400 font-mono">{task.id}</div>
                  </div>
                  <span
                    className={`px-2 py-1 text-xs rounded-full shrink-0 ${
                      task.status === 'running'
                        ? 'bg-green-500/20 text-green-400'
                        : task.status === 'completed'
                        ? 'bg-blue-500/20 text-blue-400'
                        : task.status === 'interrupted'
                        ? 'bg-red-500/20 text-red-400'
                        : 'bg-yellow-500/20 text-yellow-400'
                    }`}
                  >
                    {task.status.toUpperCase()}
                  </span>
                </div>
                {task.result != null && (
                  <div className="text-xs text-gray-300 font-mono bg-black/30 rounded p-2 max-h-32 overflow-y-auto whitespace-pre-wrap">
                    {task.result}
                  </div>
                )}
                {task.status === 'running' && task.result == null && (
                  <div className="text-xs text-gray-500 italic">Waiting on model response...</div>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-col">
          <h3 className="text-lg font-semibold mb-3 flex items-center gap-2">
            <Terminal className="w-4 h-4" /> Live Logs
          </h3>
          <div
            ref={logContainerRef}
            className="flex-1 bg-black/80 rounded-lg p-4 font-mono text-sm overflow-y-auto border border-gray-700 max-h-80"
          >
            {logs.map((log, i) => (
              <div key={i} className="text-green-400 mb-1 leading-snug">
                {log}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default AgentOrchestratorVisualizer;
