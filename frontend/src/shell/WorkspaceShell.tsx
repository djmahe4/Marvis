import React from 'react';
import { Outlet } from 'react-router-dom';
import NavRail from './NavRail';
import CommandPalette from './CommandPalette';

// Route layout wrapping NavRail + the routed content -- replaces App.tsx's
// old useState tab switching. Same outer flex/main structure as before.
export const WorkspaceShell: React.FC = () => (
  <div className="flex h-screen overflow-hidden">
    <NavRail />
    <main className="flex-1 overflow-y-auto p-8">
      <div className="max-w-6xl mx-auto h-full space-y-8">
        <Outlet />
      </div>
    </main>
    <CommandPalette />
  </div>
);

export default WorkspaceShell;
