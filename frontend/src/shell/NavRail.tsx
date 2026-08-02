import React from 'react';
import { NavLink } from 'react-router-dom';
import { BookOpen, Cpu, Telescope, Users, BarChart3, Inbox, Library } from 'lucide-react';

interface NavItem {
  to: string;
  label: string;
  icon: React.ReactNode;
  accent: string;
}

// Order mirrors the plan's spine: Ingest -> Sources -> Personas -> Circuits
// -> Research -> Knowledge, plus /agents and /analytics.
const NAV_ITEMS: NavItem[] = [
  { to: '/ingest', label: 'Ingest', icon: <Inbox className="w-5 h-5" />, accent: 'blue' },
  { to: '/sources', label: 'Sources', icon: <Library className="w-5 h-5" />, accent: 'blue' },
  { to: '/personas', label: 'Personas', icon: <Users className="w-5 h-5" />, accent: 'purple' },
  { to: '/circuits', label: 'Circuits', icon: <Cpu className="w-5 h-5" />, accent: 'green' },
  { to: '/research', label: 'Research', icon: <Telescope className="w-5 h-5" />, accent: 'teal' },
  { to: '/knowledge', label: 'Wiki & CVE', icon: <BookOpen className="w-5 h-5" />, accent: 'blue' },
  { to: '/wiki', label: 'Wiki Vault', icon: <BookOpen className="w-5 h-5" />, accent: 'blue' },
  { to: '/agents', label: 'Agents', icon: <Users className="w-5 h-5" />, accent: 'purple' },
  { to: '/analytics', label: 'Analytics', icon: <BarChart3 className="w-5 h-5" />, accent: 'purple' },
];

const accentClasses: Record<string, string> = {
  teal: 'bg-teal-500/20 text-teal-300 border-teal-500/30 shadow-[0_0_15px_rgba(45,212,191,0.15)]',
  green: 'bg-green-500/20 text-green-300 border-green-500/30 shadow-[0_0_15px_rgba(34,197,94,0.15)]',
  purple: 'bg-purple-500/20 text-purple-300 border-purple-500/30 shadow-[0_0_15px_rgba(168,85,247,0.15)]',
  blue: 'bg-blue-500/20 text-blue-300 border-blue-500/30 shadow-[0_0_15px_rgba(59,130,246,0.15)]',
};

export const NavRail: React.FC = () => (
  <aside className="w-64 glass-panel border-r border-white/10 flex flex-col">
    <div className="p-6">
      <h1 className="text-2xl font-extrabold bg-clip-text text-transparent bg-gradient-to-r from-purple-400 to-blue-400 tracking-tight">
        MARVIS
      </h1>
      <p className="text-xs text-gray-500 uppercase tracking-widest mt-1">Control Center</p>
    </div>

    <nav className="flex-1 px-4 space-y-2 mt-4">
      {NAV_ITEMS.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          className={({ isActive }) =>
            `w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all ${
              isActive ? accentClasses[item.accent] : 'text-gray-400 hover:bg-white/5 hover:text-gray-200'
            }`
          }
        >
          {item.icon}
          <span className="font-medium">{item.label}</span>
        </NavLink>
      ))}
    </nav>

    <div className="p-4 m-4 rounded-xl bg-black/40 border border-white/5">
      <div className="flex items-center justify-between text-xs mb-2">
        <span className="text-gray-400">System Status</span>
        <span className="text-green-400 flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-green-400 animate-pulse"></span>
          Online
        </span>
      </div>
    </div>
  </aside>
);

export default NavRail;
