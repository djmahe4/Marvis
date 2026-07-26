import React from 'react';
import { Outlet, useNavigate } from 'react-router-dom';
import { Inbox } from 'lucide-react';
import NavRail from './NavRail';
import CommandPalette from './CommandPalette';
import Button from '../ui/Button';

// Route layout wrapping NavRail + the routed content -- replaces App.tsx's
// old useState tab switching. Same outer flex/main structure as before.
// The global Ingest button (per the plan: "lives in the shell header on
// every route") lets any surface start the pipeline from its base.
export const WorkspaceShell: React.FC = () => {
  const navigate = useNavigate();
  return (
    <div className="flex h-screen overflow-hidden">
      <NavRail />
      <main className="flex-1 overflow-y-auto p-8">
        <div className="max-w-6xl mx-auto h-full space-y-8">
          <div className="flex justify-end">
            <Button variant="primary" onClick={() => navigate('/ingest')}>
              <Inbox className="w-4 h-4 inline mr-1" /> Ingest
            </Button>
          </div>
          <Outlet />
        </div>
      </main>
      <CommandPalette />
    </div>
  );
};

export default WorkspaceShell;
