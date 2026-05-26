import React from 'react';
import { useAuthStore } from '../../store/useAuthStore';
import { useFileStore } from '../../store/useFileStore';
import { useUIStore } from '../../store/useUIStore';
import { useToastStore } from '../../store/useToastStore';
import { 
  User, 
  Lock, 
  Settings as SettingsIcon, 
  Cpu, 
  RefreshCw, 
  Moon, 
  Sun,
  ShieldCheck
} from 'lucide-react';
import { motion } from 'framer-motion';

export const SettingsView: React.FC = () => {
  const { user, isMockMode, isBackendOnline, setMockMode } = useAuthStore();
  const { clearQueue } = useFileStore();
  const { theme, toggleTheme } = useUIStore();
  const { addToast } = useToastStore();

  const handleMockToggle = () => {
    if (isMockMode) {
      if (!isBackendOnline) {
        addToast('Coordinator server appears offline. Cannot connect to real API.', 'error');
        return;
      }
      setMockMode(false);
      addToast('Real Mode Activated! Connecting to FastAPI backend.', 'success');
    } else {
      setMockMode(true);
      addToast('Mock Mode Activated! Running fully client-side.', 'info');
    }
  };

  const handleClearHistory = () => {
    clearQueue();
    addToast('Upload queue history cleared', 'success');
  };

  const handleSavePassword = (e: React.FormEvent) => {
    e.preventDefault();
    addToast('Password updated successfully (mock)', 'success');
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      
      <div className="flex items-center gap-2">
        <SettingsIcon className="w-5 h-5 text-brand-500" />
        <h2 className="text-xl font-bold text-gray-900 dark:text-white">Account Settings</h2>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        
        {/* Profile Card */}
        <div className="glass-panel border border-white/10 dark:border-white/5 rounded-2xl p-5 space-y-4 text-center">
          <div className="mx-auto flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-tr from-brand-600 to-indigo-500 text-white font-bold text-2xl shadow-lg shadow-brand-500/25">
            {user?.username.slice(0, 2).toUpperCase() || 'DU'}
          </div>
          <div>
            <h3 className="text-sm font-bold text-gray-950 dark:text-white">{user?.username || 'Demo User'}</h3>
            <span className="text-xs text-gray-400 dark:text-gray-500">{user?.email || 'demo@dropbox.local'}</span>
          </div>
          <div className="text-[10px] text-gray-400 dark:text-gray-500 uppercase tracking-wider font-bold bg-gray-50 dark:bg-dark-200 py-1.5 rounded-lg border border-gray-150/40 dark:border-gray-800">
            {isMockMode ? 'Mock User Account' : 'Authenticated JWT Session'}
          </div>
        </div>

        {/* Configurations Column */}
        <div className="md:col-span-2 space-y-6">
          
          {/* Mode Switch Settings */}
          <div className="glass-panel border border-white/10 dark:border-white/5 rounded-2xl p-5 space-y-4">
            <h3 className="text-sm font-bold text-gray-800 dark:text-white flex items-center gap-2">
              <Cpu className="w-4 h-4 text-brand-500" />
              SaaS Engine Mode
            </h3>

            <div className="flex items-center justify-between p-3 rounded-xl bg-gray-50 dark:bg-dark-200/50 border border-gray-150 dark:border-gray-800">
              <div className="space-y-0.5">
                <span className="text-xs font-bold text-gray-800 dark:text-gray-200">
                  {isMockMode ? 'Offline Mock Provider' : 'Production Coordinator Server'}
                </span>
                <p className="text-[10px] text-gray-400 dark:text-gray-500 max-w-[280px]">
                  {isMockMode 
                    ? 'Mock mode simulates parallel uploads, versioning, and sync events completely in-browser.' 
                    : 'Real mode connects to your active FastAPI metadata server and performs real chunk uploads.'}
                </p>
              </div>

              <button
                onClick={handleMockToggle}
                className={`px-4 py-2 text-xs font-bold rounded-xl shadow-md transition active:scale-[0.98]
                  ${isMockMode 
                    ? 'bg-amber-500 hover:bg-amber-600 text-white' 
                    : 'bg-emerald-500 hover:bg-emerald-600 text-white'}`}
              >
                {isMockMode ? 'Use Real API' : 'Use Mock API'}
              </button>
            </div>

            <div className="flex justify-between items-center text-xs font-semibold text-gray-500 dark:text-gray-400">
              <span>FastAPI Backend Health:</span>
              <span className={`flex items-center gap-1 font-bold ${isBackendOnline ? 'text-emerald-500' : 'text-rose-500'}`}>
                <span className={`w-1.5 h-1.5 rounded-full ${isBackendOnline ? 'bg-emerald-500' : 'bg-rose-500'} animate-pulse`} />
                {isBackendOnline ? 'Online' : 'Offline'}
              </span>
            </div>
          </div>

          {/* Theme & Transfers Preferences */}
          <div className="glass-panel border border-white/10 dark:border-white/5 rounded-2xl p-5 space-y-4">
            <h3 className="text-sm font-bold text-gray-800 dark:text-white flex items-center gap-2">
              <SettingsIcon className="w-4 h-4 text-brand-500" />
              General Preferences
            </h3>

            <div className="space-y-3">
              <div className="flex justify-between items-center py-2 border-b border-gray-100 dark:border-gray-800/40 text-xs font-semibold text-gray-500 dark:text-gray-400">
                <span className="flex items-center gap-1.5">
                  {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
                  Theme Mode
                </span>
                <button
                  onClick={toggleTheme}
                  className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 dark:bg-dark-200 dark:hover:bg-dark-100 text-gray-800 dark:text-white text-xs font-bold rounded-xl transition"
                >
                  Switch to {theme === 'light' ? 'Dark' : 'Light'} Mode
                </button>
              </div>

              <div className="flex justify-between items-center py-2 text-xs font-semibold text-gray-500 dark:text-gray-400">
                <span className="flex items-center gap-1.5">
                  <RefreshCw className="w-4 h-4" />
                  Transfers History
                </span>
                <button
                  onClick={handleClearHistory}
                  className="px-3 py-1.5 border border-gray-250 dark:border-gray-800 text-gray-700 dark:text-gray-300 text-xs font-bold rounded-xl hover:bg-gray-50 dark:hover:bg-dark-200 transition"
                >
                  Clear Queue History
                </button>
              </div>
            </div>
          </div>

          {/* Security Change password form */}
          <div className="glass-panel border border-white/10 dark:border-white/5 rounded-2xl p-5 space-y-4">
            <h3 className="text-sm font-bold text-gray-800 dark:text-white flex items-center gap-2">
              <Lock className="w-4 h-4 text-brand-500" />
              Change Password
            </h3>

            <form onSubmit={handleSavePassword} className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-[10px] font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">New Password</label>
                <input
                  type="password"
                  placeholder="Enter new password..."
                  className="w-full p-2.5 text-xs glass-input"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Repeat Password</label>
                <input
                  type="password"
                  placeholder="Repeat new password..."
                  className="w-full p-2.5 text-xs glass-input"
                />
              </div>
              <button
                type="submit"
                className="md:col-span-2 w-full py-2.5 bg-brand-500 hover:bg-brand-600 text-white text-xs font-semibold rounded-xl shadow-md transition active:scale-[0.98] mt-2"
              >
                Update Password
              </button>
            </form>
          </div>

        </div>

      </div>

    </div>
  );
};
