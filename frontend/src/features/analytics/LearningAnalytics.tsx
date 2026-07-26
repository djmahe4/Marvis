import React from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { BarChart3 } from 'lucide-react';

const data = [
  { name: 'Gemma-7B', rpd: 4000, usage: 2400 },
  { name: 'Gemini-1.5', rpd: 3000, usage: 1398 },
  { name: 'Claude-3.5', rpd: 2000, usage: 9800 },
];

const LearningAnalytics: React.FC = () => {
  return (
    <div className="glass-panel p-6 rounded-xl">
      <h2 className="text-2xl font-bold mb-4 flex items-center gap-2">
        <BarChart3 className="w-6 h-6 text-blue-400" />
        Learning & Usage Analytics
      </h2>
      <div className="h-80">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
            <XAxis dataKey="name" stroke="#9ca3af" />
            <YAxis stroke="#9ca3af" />
            <Tooltip 
              contentStyle={{ backgroundColor: 'rgba(17, 24, 39, 0.8)', border: '1px solid #374151', borderRadius: '0.5rem' }}
              itemStyle={{ color: '#e5e7eb' }}
            />
            <Legend />
            <Bar dataKey="rpd" name="RPD Capacity" fill="#3b82f6" radius={[4, 4, 0, 0]} />
            <Bar dataKey="usage" name="Actual Usage" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};

export default LearningAnalytics;
