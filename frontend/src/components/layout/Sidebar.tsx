import React, { useRef, useState } from 'react';
import { useUIStore, ActiveView } from '../../store/useUIStore';
import { useFileStore } from '../../store/useFileStore';
import { useSyncStore } from '../../store/useSyncStore';
import { useToastStore } from '../../store/useToastStore';
import { 
  Cloud, 
  LayoutDashboard, 
  Files, 
  PieChart, 
  Settings, 
  Upload, 
  FolderPlus, 
  Circle, 
  Database,
  RefreshCw,
  X
} from 'lucide-react';

export const Sidebar: React.FC = () => {
  const { currentView, setCurrentView, isSidebarOpen, setSidebarOpen } = useUIStore();
  const { stats, createFolder, addUploadJob } = useFileStore();
  const { status } = useSyncStore();
  const { addToast } = useToastStore();
  
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isFolderModalOpen, setIsFolderModalOpen] = useState(false);
  const [folderName, setFolderName] = useState('');
  const [isCreatingFolder, setIsCreatingFolder] = useState(false);

  const navItems = [
    { view: 'dashboard' as ActiveView, label: 'Dashboard', icon: <LayoutDashboard className="w-5 h-5" /> },
    { view: 'explorer' as ActiveView, label: 'All Files', icon: <Files className="w-5 h-5" /> },
    { view: 'analytics' as ActiveView, label: 'Analytics', icon: <PieChart className="w-5 h-5" /> },
    { view: 'settings' as ActiveView, label: 'Settings', icon: <Settings className="w-5 h-5" /> },
  ];

  // Format bytes helper
  const formatBytes = (bytes: number, decimals = 1) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
  };

  const usedBytes = stats?.used_space_bytes || 0;
  const capacityBytes = stats?.total_capacity_bytes || 1024 * 1024 * 1024 * 10; // Default 10GB
  const storagePercentage = Math.min(100, Math.round((usedBytes / capacityBytes) * 100));

  const handleUploadClick = () => {
    if (fileInputRef.current) {
      fileInputRef.current.click();
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const filesArray = Array.from(e.target.files);
      for (const file of filesArray) {
        addToast(`Added ${file.name} to upload queue`, 'info');
        await addUploadJob(file);
      }
      // Reset input
      e.target.value = '';
    }
  };

  const handleFolderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!folderName.trim()) return;
    
    setIsCreatingFolder(true);
    const success = await createFolder(folderName.trim());
    setIsCreatingFolder(false);
    
    if (success) {
      addToast(`Folder "${folderName}" created successfully`, 'success');
      setFolderName('');
      setIsFolderModalOpen(false);
    } else {
      addToast('Failed to create folder', 'error');
    }
  };

  const getSyncStatusIndicator = () => {
    switch (status) {
      case 'connected':
        return (
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-semibold">
            <Circle className="w-2.5 h-2.5 fill-emerald-500 animate-pulse text-transparent" />
            Live Synced
          </div>
        );
      case 'connecting':
        return (
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 text-xs font-semibold">
            <RefreshCw className="w-3 h-3 animate-spin" />
            Connecting...
          </div>
        );
      default:
        return (
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-gray-500/10 border border-gray-500/20 text-gray-500 text-xs font-semibold">
            <Circle className="w-2.5 h-2.5 fill-gray-400 text-transparent" />
            Offline
          </div>
        );
    }
  };

  return (
    <>
      {/* Sidebar Container */}
      <aside className={`fixed inset-y-0 left-0 z-40 flex flex-col w-64 bg-white dark:bg-dark-300 border-r border-gray-150 dark:border-gray-800 transition-transform duration-300 transform 
        ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full'} md:translate-x-0`}>
        
        {/* Mobile close button */}
        <div className="md:hidden absolute top-4 right-4">
          <button onClick={() => setSidebarOpen(false)} className="p-1 rounded-lg hover:bg-gray-100 dark:hover:bg-dark-200">
            <X className="w-5 h-5 text-gray-500 dark:text-gray-400" />
          </button>
        </div>

        {/* Logo Section */}
        <div className="flex items-center gap-3 px-6 py-6 border-b border-gray-150 dark:border-gray-800/60">
          <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-gradient-to-tr from-brand-600 to-brand-400 text-white shadow-md shadow-brand-500/25">
            <Cloud className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-base font-bold text-gray-900 dark:text-white leading-none">CloudBox</h1>
            <span className="text-[10px] text-gray-400 dark:text-gray-500 font-semibold tracking-wider uppercase">Distributed</span>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col gap-2 px-4 py-6">
          <button 
            onClick={handleUploadClick}
            className="flex items-center justify-center gap-2 w-full py-3 rounded-xl bg-brand-500 hover:bg-brand-600 text-white font-medium shadow-lg shadow-brand-500/20 transition-all active:scale-[0.98]"
          >
            <Upload className="w-4 h-4" />
            Upload Files
          </button>
          <input 
            type="file" 
            ref={fileInputRef} 
            onChange={handleFileChange} 
            multiple 
            className="hidden" 
          />

          <button 
            onClick={() => setIsFolderModalOpen(true)}
            className="flex items-center justify-center gap-2 w-full py-2.5 rounded-xl border border-gray-200 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-dark-200 text-gray-700 dark:text-gray-300 font-medium transition-all active:scale-[0.98]"
          >
            <FolderPlus className="w-4 h-4 text-brand-500" />
            New Folder
          </button>
        </div>

        {/* Navigation Menu */}
        <nav className="flex-grow px-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const isActive = currentView === item.view;
            return (
              <button
                key={item.view}
                onClick={() => {
                  setCurrentView(item.view);
                  setSidebarOpen(false);
                }}
                className={`flex items-center gap-3 w-full px-4 py-3 rounded-xl font-medium text-sm transition-all duration-200
                  ${isActive 
                    ? 'bg-brand-500/10 text-brand-600 dark:text-brand-400' 
                    : 'text-gray-500 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-dark-200/50 hover:text-gray-800 dark:hover:text-gray-200'}`}
              >
                <div className={`transition-transform duration-200 ${isActive ? 'scale-110 text-brand-500' : 'text-gray-400 dark:text-gray-500'}`}>
                  {item.icon}
                </div>
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Bottom Widgets */}
        <div className="p-4 border-t border-gray-150 dark:border-gray-800 space-y-4">
          {/* Storage usage widget */}
          <div className="space-y-2">
            <div className="flex justify-between items-center text-xs font-semibold text-gray-500 dark:text-gray-400">
              <span className="flex items-center gap-1"><Database className="w-3.5 h-3.5" /> Storage</span>
              <span>{storagePercentage}% Used</span>
            </div>
            
            {/* Progress Bar */}
            <div className="w-full h-2 rounded-full bg-gray-100 dark:bg-dark-100 overflow-hidden">
              <div 
                className="h-full bg-gradient-to-r from-brand-500 to-indigo-500 rounded-full transition-all duration-500" 
                style={{ width: `${storagePercentage}%` }}
              />
            </div>
            
            <div className="text-[11px] text-gray-400 dark:text-gray-500">
              {formatBytes(usedBytes)} of {formatBytes(capacityBytes)} used
            </div>
          </div>

          {/* Sync widget */}
          <div className="flex flex-col gap-1 items-start">
            <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">Sync State</span>
            <div className="flex justify-between items-center w-full">
              {getSyncStatusIndicator()}
              <span className="text-[11px] text-gray-400 dark:text-gray-500 flex items-center gap-1">
                {stats?.active_nodes || 0} Nodes
              </span>
            </div>
          </div>
        </div>
      </aside>

      {/* New Folder Modal */}
      {isFolderModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/45 dark:bg-black/60 backdrop-blur-sm" onClick={() => setIsFolderModalOpen(false)} />
          <form onSubmit={handleFolderSubmit} className="relative w-full max-w-sm glass-panel border border-white/15 dark:border-white/5 rounded-2xl p-6 shadow-2xl z-10 space-y-4">
            <h3 className="text-lg font-bold text-gray-900 dark:text-white">Create New Folder</h3>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-gray-500 dark:text-gray-400">Folder Name</label>
              <input
                type="text"
                autoFocus
                placeholder="Enter folder name..."
                value={folderName}
                onChange={(e) => setFolderName(e.target.value)}
                className="w-full p-2.5 text-sm glass-input"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsFolderModalOpen(false)}
                className="px-4 py-2 border border-gray-250 dark:border-gray-800 text-sm font-medium rounded-xl hover:bg-gray-50 dark:hover:bg-dark-200 text-gray-700 dark:text-gray-300 transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isCreatingFolder || !folderName.trim()}
                className="px-4 py-2 bg-brand-500 hover:bg-brand-600 disabled:opacity-50 text-sm font-medium text-white rounded-xl shadow-md transition"
              >
                {isCreatingFolder ? 'Creating...' : 'Create Folder'}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
};
