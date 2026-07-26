import React, { useState, useEffect } from 'react';
import { Activity, Terminal } from 'lucide-react';
import { apiBase, wsBase } from '../../lib/api';

interface Task {
  id: string;
  status: 'queued' | 'running' | 'completed' | 'interrupted';
  payload: string;
}

const AgentOrchestratorVisualizer: React.FC = () => {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [logs, setLogs] = useState<string[]>(['Agent system initialized...', 'Connecting to WebSocket...']);

  // Restored (including interrupted) tasks are only known to the backend
  // via disk persistence at boot -- they never fire a WebSocket event, so
  // this initial fetch is the only way they become visible here.
  useEffect(() => {
    let cancelled = false;
    fetch(`${apiBase()}/api/v1/tasks`)
      .then((res) => (res.ok ? res.json() : []))
      .then((data: Array<{ task_id: string; status: Task['status']; payload?: { prompt?: string } }>) => {
        if (cancelled) return;
        const initial: Task[] = data.slice(0, 10).map((t) => ({
          id: t.task_id,
          status: t.status,
          payload: t.payload?.prompt || 'No payload',
        }));
        setTasks(initial);
      })
      .catch(() => {
        /* backend may not be reachable yet; WebSocket connection below will still be attempted */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const wsUrl = `${wsBase()}/ws/agents`;

    const socket = new WebSocket(wsUrl);

    socket.onopen = () => {
      setLogs(prev => [...prev, `[${new Date().toLocaleTimeString()}] WebSocket connected to ${wsUrl}`].slice(-15));
    };

    socket.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data && data.task) {
          const taskData = data.task;
          const newTask: Task = {
            id: taskData.task_id,
            status: taskData.status,
            payload: taskData.payload?.prompt || 'No payload'
          };

          setTasks(prev => {
            const filtered = prev.filter(t => t.id !== newTask.id);
            return [newTask, ...filtered].slice(0, 10);
          });

          setLogs(prev => [...prev, `[${new Date().toLocaleTimeString()}] Event: ${data.type} (Task ID: ${newTask.id})`].slice(-15));
        }
      } catch (err) {
        console.error('Error parsing WS message:', err);
      }
    };

    socket.onerror = () => {
      setLogs(prev => [...prev, `[${new Date().toLocaleTimeString()}] WebSocket Error`].slice(-15));
    };

    socket.onclose = () => {
      setLogs(prev => [...prev, `[${new Date().toLocaleTimeString()}] WebSocket connection closed`].slice(-15));
    };

    return () => {
      socket.close();
    };
  }, []);

  return (
    <div className="glass-panel p-6 rounded-xl h-full flex flex-col">
      <h2 className="text-2xl font-bold mb-4 flex items-center gap-2">
        <Activity className="w-6 h-6 text-green-400" />
        Agent Orchestrator
      </h2>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 flex-1">
        <div>
          <h3 className="text-lg font-semibold mb-3">Active Tasks</h3>
          <div className="space-y-3">
            {tasks.map(task => (
              <div key={task.id} className="p-3 bg-gray-800/50 border border-gray-700 rounded-lg flex justify-between items-center">
                <div>
                  <div className="font-medium text-gray-200">{task.payload}</div>
                  <div className="text-xs text-gray-400 font-mono">{task.id}</div>
                </div>
                <span className={`px-2 py-1 text-xs rounded-full ${
                  task.status === 'running' ? 'bg-green-500/20 text-green-400' :
                  task.status === 'completed' ? 'bg-blue-500/20 text-blue-400' :
                  task.status === 'interrupted' ? 'bg-red-500/20 text-red-400' :
                  'bg-yellow-500/20 text-yellow-400'
                }`}>
                  {task.status.toUpperCase()}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-col">
          <h3 className="text-lg font-semibold mb-3 flex items-center gap-2">
            <Terminal className="w-4 h-4" /> Live Logs
          </h3>
          <div className="flex-1 bg-black/80 rounded-lg p-4 font-mono text-sm overflow-y-auto border border-gray-700">
            {logs.map((log, i) => (
              <div key={i} className="text-green-400 mb-1">{log}</div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default AgentOrchestratorVisualizer;
