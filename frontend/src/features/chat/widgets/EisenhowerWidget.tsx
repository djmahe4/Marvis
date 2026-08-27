import React, { useState, useEffect } from 'react';
import { CheckSquare, Square, Plus, Trash2, LayoutGrid, Flame, Calendar, Users, Archive } from 'lucide-react';
import { Badge } from '../../../ui';

export type QuadrantType = 'do_first' | 'schedule' | 'delegate' | 'dont_do';

export interface EisenhowerTask {
  id: string;
  title: string;
  quadrant: QuadrantType;
  completed: boolean;
}

interface EisenhowerWidgetProps {
  initialTasks?: EisenhowerTask[];
  tasks?: EisenhowerTask[];
  onTasksChange?: (tasks: EisenhowerTask[]) => void;
  className?: string;
}

const DEFAULT_TASKS: EisenhowerTask[] = [
  { id: '1', title: 'Submit quantum circuit simulation report', quadrant: 'do_first', completed: false },
  { id: '2', title: 'Review Feynman lecture notes on QED', quadrant: 'schedule', completed: false },
  { id: '3', title: 'Forward paper ingest logs to team', quadrant: 'delegate', completed: true },
  { id: '4', title: 'Organize old terminal prompt history', quadrant: 'dont_do', completed: false },
];

const QUADRANTS: {
  id: QuadrantType;
  title: string;
  subtitle: string;
  icon: React.ElementType;
  badgeColor: 'red' | 'blue' | 'amber' | 'gray';
  accentClass: string;
}[] = [
  {
    id: 'do_first',
    title: 'Do First',
    subtitle: 'Urgent & Important',
    icon: Flame,
    badgeColor: 'red',
    accentClass: 'border-rose-500/30 bg-rose-950/10 hover:border-rose-500/50',
  },
  {
    id: 'schedule',
    title: 'Schedule',
    subtitle: 'Not Urgent & Important',
    icon: Calendar,
    badgeColor: 'blue',
    accentClass: 'border-blue-500/30 bg-blue-950/10 hover:border-blue-500/50',
  },
  {
    id: 'delegate',
    title: 'Delegate',
    subtitle: 'Urgent & Not Important',
    icon: Users,
    badgeColor: 'amber',
    accentClass: 'border-amber-500/30 bg-amber-950/10 hover:border-amber-500/50',
  },
  {
    id: 'dont_do',
    title: 'Eliminate',
    subtitle: 'Not Urgent & Not Important',
    icon: Archive,
    badgeColor: 'gray',
    accentClass: 'border-gray-700 bg-gray-950/10 hover:border-gray-600',
  },
];

export const EisenhowerWidget: React.FC<EisenhowerWidgetProps> = ({
  initialTasks,
  tasks: propTasks,
  onTasksChange,
  className = '',
}) => {
  const [tasks, setTasks] = useState<EisenhowerTask[]>(propTasks || initialTasks || DEFAULT_TASKS);
  const [newTaskInput, setNewTaskInput] = useState<{ [key in QuadrantType]?: string }>({});

  useEffect(() => {
    if (propTasks) {
      setTasks(propTasks);
    }
  }, [propTasks]);

  const toggleTask = (id: string) => {
    const updated = tasks.map((t) => (t.id === id ? { ...t, completed: !t.completed } : t));
    setTasks(updated);
    onTasksChange?.(updated);
  };

  const deleteTask = (id: string) => {
    const updated = tasks.filter((t) => t.id !== id);
    setTasks(updated);
    onTasksChange?.(updated);
  };

  const addTask = (quadrant: QuadrantType) => {
    const text = newTaskInput[quadrant]?.trim();
    if (!text) return;
    const newTask: EisenhowerTask = {
      id: Date.now().toString(),
      title: text,
      quadrant,
      completed: false,
    };
    const updated = [...tasks, newTask];
    setTasks(updated);
    setNewTaskInput((prev) => ({ ...prev, [quadrant]: '' }));
    onTasksChange?.(updated);
  };

  return (
    <div className={`glass-panel rounded-xl border border-white/10 p-4 bg-gray-900/70 ${className}`}>
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-white/5 mb-3">
        <div className="flex items-center gap-2">
          <LayoutGrid className="w-4 h-4 text-purple-400" />
          <span className="text-sm font-semibold text-gray-200">Eisenhower Priority Matrix</span>
        </div>
        <div className="text-xs text-gray-400">
          {tasks.filter((t) => t.completed).length}/{tasks.length} Completed
        </div>
      </div>

      {/* 2x2 Quadrant Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {QUADRANTS.map((quad) => {
          const QuadIcon = quad.icon as any;
          const quadTasks = tasks.filter((t) => t.quadrant === quad.id);

          return (
            <div
              key={quad.id}
              className={`rounded-xl border p-3 flex flex-col justify-between transition-all ${quad.accentClass}`}
            >
              <div>
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-1.5">
                    <QuadIcon className="w-3.5 h-3.5 text-gray-300" />
                    <span className="text-xs font-semibold text-gray-200">{quad.title}</span>
                  </div>
                  <Badge color={quad.badgeColor}>
                    {quad.subtitle}
                  </Badge>
                </div>

                {/* Task items list */}
                <div className="space-y-1.5 my-2">
                  {quadTasks.length === 0 ? (
                    <div className="text-[11px] text-gray-500 italic py-1">No tasks in this quadrant</div>
                  ) : (
                    quadTasks.map((t) => (
                      <div
                        key={t.id}
                        className="flex items-center justify-between group p-1.5 rounded bg-black/30 hover:bg-black/50 text-xs border border-white/5"
                      >
                        <div
                          onClick={() => toggleTask(t.id)}
                          className="flex items-center gap-2 cursor-pointer flex-1 min-w-0"
                        >
                          {t.completed ? (
                            <CheckSquare className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          ) : (
                            <Square className="w-3.5 h-3.5 text-gray-500 shrink-0" />
                          )}
                          <span
                            className={`truncate text-xs ${
                              t.completed ? 'line-through text-gray-500' : 'text-gray-300'
                            }`}
                          >
                            {t.title}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => deleteTask(t.id)}
                          className="text-gray-600 hover:text-rose-400 opacity-0 group-hover:opacity-100 transition-opacity p-0.5"
                          title="Delete task"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Add task to quadrant */}
              <div className="mt-2 pt-2 border-t border-white/5 flex items-center gap-1">
                <input
                  type="text"
                  placeholder="Add item..."
                  value={newTaskInput[quad.id] || ''}
                  onChange={(e) =>
                    setNewTaskInput((prev) => ({ ...prev, [quad.id]: e.target.value }))
                  }
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') addTask(quad.id);
                  }}
                  className="bg-black/40 border border-white/10 rounded px-2 py-1 text-[11px] text-gray-200 placeholder-gray-500 flex-1 focus:outline-none focus:border-purple-500/50"
                />
                <button
                  type="button"
                  onClick={() => addTask(quad.id)}
                  className="p-1 rounded bg-white/5 hover:bg-white/10 text-gray-300 transition-colors"
                  title="Add"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
