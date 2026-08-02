// frontend/src/features/circuits/RunPanel.tsx
// Runs a persisted circuit (POST /api/v1/circuits/{id}/run) and shows both
// the quantum-reasoning branch state (confidence/stance/evidence) AND the
// actual per-lane persona task output -- the run response only carries
// `task_ids`, not the generated text, since each bound lane's task executes
// asynchronously via the TaskOrchestrator. Before this, Circuit Studio never
// called useRunCircuit at all, so there was no way to see task output at any
// point in a circuit's reasoning.
import React, { useState } from 'react';
import { Play } from 'lucide-react';
import Panel from '../../ui/Panel';
import Button from '../../ui/Button';
import Input from '../../ui/Input';
import Badge from '../../ui/Badge';
import { useRunCircuit } from './hooks';
import { useTask } from '../agents/hooks';

interface RunPanelProps {
  circuitId: string;
}

const TaskOutput: React.FC<{ taskId: string }> = ({ taskId }) => {
  const { data: task, isLoading } = useTask(taskId);

  if (isLoading || !task) {
    return <div className="text-xs text-gray-500 italic">Loading task {taskId}...</div>;
  }

  const statusColor =
    task.status === 'completed'
      ? 'blue'
      : task.status === 'interrupted'
        ? 'red'
        : task.status === 'running'
          ? 'green'
          : 'amber';

  return (
    <div className="border border-white/10 rounded-lg p-3 space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-xs text-gray-400 font-mono">{taskId}</span>
        <Badge color={statusColor}>{task.status}</Badge>
      </div>
      {task.assigned_agent && (
        <div className="text-xs text-gray-500">agent: {task.assigned_agent}</div>
      )}
      {task.result?.response && (
        <pre className="text-xs text-gray-200 bg-gray-900/60 p-2 rounded border border-gray-800 whitespace-pre-wrap max-h-48 overflow-y-auto">
          {task.result.response}
        </pre>
      )}
      {task.result?.error && (
        <div className="text-xs text-red-400 bg-red-950/30 p-2 rounded border border-red-900/40">
          {task.result.error}
        </div>
      )}
      {!task.result && (task.status === 'queued' || task.status === 'running') && (
        <div className="text-xs text-gray-500 italic">Waiting on model response...</div>
      )}
    </div>
  );
};

export const RunPanel: React.FC<RunPanelProps> = ({ circuitId }) => {
  const [prompt, setPrompt] = useState('Analyze this topic');
  const runMutation = useRunCircuit();

  const handleRun = () => {
    runMutation.mutate({ circuitId, prompt, urls: [] });
  };

  return (
    <Panel accent="purple">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-semibold text-gray-300">Run circuit</h3>
        <div className="flex gap-2">
          <Input
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            className="w-64"
            placeholder="Prompt for this run"
          />
          <Button variant="primary" onClick={handleRun} disabled={runMutation.isPending}>
            <Play className="w-4 h-4 inline mr-1" /> Run
          </Button>
        </div>
      </div>

      {runMutation.isError && (
        <p className="text-xs text-red-400">
          Run failed: {runMutation.error instanceof Error ? runMutation.error.message : 'unknown error'}
        </p>
      )}

      {runMutation.data && (
        <div className="space-y-4">
          <div className="text-xs text-gray-500 flex gap-4 flex-wrap">
            <span>session={runMutation.data.session_id}</span>
            <span>requires_hitl={String(runMutation.data.requires_hitl)}</span>
            {runMutation.data.halted_at_column !== null && (
              <span>halted_at_column={runMutation.data.halted_at_column}</span>
            )}
          </div>

          <div>
            <h4 className="text-xs font-semibold text-gray-400 mb-2">Reasoning branches</h4>
            <div className="space-y-2">
              {runMutation.data.branches.map((branch) => (
                <div key={branch.branch_id} className="border border-white/5 rounded-lg p-2 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-gray-200 font-mono text-xs">{branch.branch_id}</span>
                    <span className="text-gray-500 text-xs">
                      stance={branch.stance} confidence={(branch.confidence * 100).toFixed(0)}%
                    </span>
                  </div>
                  <div className="text-gray-300 text-xs mt-1">{branch.hypothesis}</div>
                  {branch.evidence.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-1">
                      {branch.evidence.map((ev, i) => (
                        <span key={i} className="text-[10px] bg-gray-800 text-gray-400 px-1.5 py-0.5 rounded font-mono">
                          {ev}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {runMutation.data.task_ids.length > 0 && (
            <div>
              <h4 className="text-xs font-semibold text-gray-400 mb-2">
                Persona task output ({runMutation.data.task_ids.length})
              </h4>
              <div className="space-y-2">
                {runMutation.data.task_ids.map((taskId) => (
                  <TaskOutput key={taskId} taskId={taskId} />
                ))}
              </div>
            </div>
          )}

          {runMutation.data.requires_hitl && (
            <p className="text-xs text-amber-400">
              This run halted at a MEASURE gate and awaits a human review/collapse decision.
            </p>
          )}
        </div>
      )}
    </Panel>
  );
};

export default RunPanel;
