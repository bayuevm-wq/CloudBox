import React, { useState } from 'react';
import { useUIStore } from '../../store/useUIStore';
import { useAuthStore } from '../../store/useAuthStore';
import { useSyncStore } from '../../store/useSyncStore';
import { useFileStore } from '../../store/useFileStore';
import { useToastStore } from '../../store/useToastStore';
import { 
  Search, 
  Sun, 
  Moon, 
  Bell, 
  LogOut, 
  Menu, 
  User as UserIcon,
  HelpCircle,
  ToggleLeft,
  ToggleRight
} from 'lucide-react';

export const Header: React.FC = () => {
  const { toggleSidebar, theme, toggleTheme, searchQuery, setSearchQuery } = useUIStore();
  const { user, logout, isMockMode, isBackendOnline, setMockMode } = useAuthStore();
  const { syncEvents, clearEvents } = useSyncStore();
  const { addToast } = useToastStore();

  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);

  const getInitials = (name?: string) => {
    if (!name) return 'DU';
    return name.slice(0, 2).toUpperCase();
  };

  const handleMockToggle = () => {
    if (isMockMode) {
      if (!isBackendOnline) {
        addToast('Cannot connect: Backend server appears to be offline', 'error');
        return;
      }
      setMockMode(false);
      addToast('Connected to production backend server!', 'success');
    } else {
      setMockMode(true);
      addToast('Switched to high-fidelity offline mock mode.', 'info');
    }
  };

  return (
    <header className="sticky top-0 z-30 flex items-center justify-between w-full h-16 px-6 bg-white/80 dark:bg-dark-300/80 backdrop-blur-md border-b border-gray-150 dark:border-gray-800/60">
      
      {/* Mobile Sidebar Toggle & Search container */}
      <div className="flex items-center gap-3 flex-grow md:flex-grow-0">
        <button 
          onClick={toggleSidebar} 
          className="p-2 -ml-2 rounded-lg md:hidden hover:bg-gray-100 dark:hover:bg-dark-200 text-gray-500 dark:text-gray-400"
        >
          <Menu className="w-5 h-5" />
        </button>

        {/* Search Bar */}
        <div className="relative max-w-md w-60 sm:w-72 md:w-96">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
          <input
            type="text"
            placeholder="Search files, folders..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2 text-sm glass-input placeholder-gray-400 focus:w-full transition-all"
          />
        </div>
      </div>

      {/* Action panel (Mocks, theme, profile) */}
      <div className="flex items-center gap-3">
        
        {/* Mock Mode status pill */}
        <button
          onClick={handleMockToggle}
          className={`hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full border text-xs font-semibold shadow-sm transition-all duration-300
            ${isMockMode 
              ? 'bg-amber-500/10 border-amber-500/20 text-amber-600 dark:text-amber-400 hover:bg-amber-500/20' 
              : 'bg-emerald-500/10 border-emerald-500/20 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20'}`}
        >
          <span className={`w-2 h-2 rounded-full ${isMockMode ? 'bg-amber-500' : 'bg-emerald-500'} animate-pulse`} />
          {isMockMode ? 'Mock Offline Mode' : 'Real Mode Connected'}
          {isMockMode ? <ToggleLeft className="w-4 h-4" /> : <ToggleRight className="w-4 h-4" />}
        </button>

        {/* Dark/Light mode switcher */}
        <button
          onClick={toggleTheme}
          className="p-2 rounded-xl border border-gray-200/60 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-dark-200 text-gray-500 dark:text-gray-400 transition"
          title="Toggle Theme"
        >
          {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
        </button>

        {/* Notifications / Sync logs dropdown */}
        <div className="relative">
          <button
            onClick={() => {
              setIsNotificationsOpen(!isNotificationsOpen);
              setIsProfileOpen(false);
            }}
            className="relative p-2 rounded-xl border border-gray-200/60 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-dark-200 text-gray-500 dark:text-gray-400 transition"
          >
            <Bell className="w-4 h-4" />
            {syncEvents.length > 0 && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-rose-500 ring-2 ring-white dark:ring-dark-300" />
            )}
          </button>

          {/* Sync Events Dropdown panel */}
          {isNotificationsOpen && (
            <div className="absolute right-0 mt-2 w-80 glass-panel border border-white/10 dark:border-white/5 rounded-2xl shadow-xl p-4 z-50 space-y-3">
              <div className="flex justify-between items-center border-b border-gray-100 dark:border-gray-800 pb-2">
                <span className="text-sm font-bold text-gray-800 dark:text-white">Device Sync Log</span>
                {syncEvents.length > 0 && (
                  <button 
                    onClick={clearEvents}
                    className="text-[10px] text-rose-500 hover:underline font-semibold uppercase tracking-wider"
                  >
                    Clear All
                  </button>
                )}
              </div>

              {/* Events List */}
              <div className="max-h-60 overflow-y-auto space-y-2 text-xs">
                {syncEvents.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-6 text-gray-400">
                    <Bell className="w-8 h-8 opacity-30 mb-2" />
                    <span>No recent synchronization events</span>
                  </div>
                ) : (
                  syncEvents.map((ev) => (
                    <div key={ev.id} className="p-2 rounded-lg bg-gray-50 dark:bg-dark-200/50 border border-gray-100 dark:border-gray-800/40">
                      <div className="flex justify-between items-center mb-1">
                        <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase
                          ${ev.action === 'CREATE' ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' : ''}
                          ${ev.action === 'UPDATE' ? 'bg-blue-500/10 text-blue-600 dark:text-blue-400' : ''}
                          ${ev.action === 'DELETE' ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400' : ''}
                          ${ev.action === 'RENAME' ? 'bg-purple-500/10 text-purple-600 dark:text-purple-400' : ''}
                        `}>
                          {ev.action}
                        </span>
                        <span className="text-[10px] text-gray-400">{ev.timestamp}</span>
                      </div>
                      <div className="text-gray-700 dark:text-gray-300 font-medium truncate" title={ev.path}>
                        {ev.path.split('/').pop()}
                      </div>
                      <div className="text-[9px] text-gray-400 font-mono truncate">{ev.path}</div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Profile Avatar & Settings Dropdown */}
        <div className="relative">
          <button
            onClick={() => {
              setIsProfileOpen(!isProfileOpen);
              setIsNotificationsOpen(false);
            }}
            className="flex items-center gap-2 focus:outline-none"
          >
            <div className="flex items-center justify-center w-9 h-9 rounded-xl bg-gradient-to-tr from-indigo-500 to-brand-500 text-white font-bold text-sm shadow-md shadow-brand-500/10 hover:opacity-90 transition">
              {getInitials(user?.username)}
            </div>
          </button>

          {isProfileOpen && (
            <div className="absolute right-0 mt-2 w-56 glass-panel border border-white/10 dark:border-white/5 rounded-2xl shadow-xl p-3 z-50">
              <div className="px-3 py-2 border-b border-gray-150 dark:border-gray-800 mb-2">
                <p className="text-sm font-bold text-gray-800 dark:text-white leading-none mb-1">
                  {user?.username || 'Demo User'}
                </p>
                <p className="text-xs text-gray-400 dark:text-gray-500 truncate">
                  {user?.email || 'demo@dropbox.local'}
                </p>
              </div>

              <button
                onClick={() => {
                  logout();
                  setIsProfileOpen(false);
                }}
                className="flex items-center gap-2.5 w-full px-3 py-2.5 text-sm font-semibold rounded-xl text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/20 transition-all text-left"
              >
                <LogOut className="w-4 h-4" />
                Log Out
              </button>
            </div>
          )}
        </div>

      </div>
    </header>
  );
};
