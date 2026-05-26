import React from 'react';
import { Sidebar } from './Sidebar';
import { Header } from './Header';
import { useFileStore } from '../../store/useFileStore';
import { useUIStore } from '../../store/useUIStore';
import { useToastStore } from '../../store/useToastStore';
import { 
  CheckCircle2, 
  X, 
  ArrowUpCircle,
  AlertCircle,
  Clock,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

interface DashboardLayoutProps {
  children: React.ReactNode;
}

export const DashboardLayout: React.FC<DashboardLayoutProps> = ({ children }) => {
  const { uploadQueue, clearQueue } = useFileStore();
  const { isSidebarOpen, setSidebarOpen } = useUIStore();
  const { addToast } = useToastStore();
  
  const [isQueueCollapsed, setIsQueueCollapsed] = React.useState(false);

  const activeJobs = uploadQueue.filter(j => j.status === 'uploading' || j.status === 'pending');
  const completedJobs = uploadQueue.filter(j => j.status === 'completed');
  const failedJobs = uploadQueue.filter(j => j.status === 'failed');

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  return (
    <div className="min-h-screen flex bg-gray-50 dark:bg-dark-400">
      
      {/* Sidebar navigation */}
      <Sidebar />

      {/* Mobile Sidebar Backdrop Overlay */}
      {isSidebarOpen && (
        <div 
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-30 bg-black/35 backdrop-blur-xs md:hidden"
        />
      )}

      {/* Main Container */}
      <div className="flex flex-col flex-1 min-w-0 md:pl-64">
        {/* Navbar */}
        <Header />
        
        {/* Page Content Viewport */}
        <main className="flex-1 p-6 overflow-y-auto">
          {children}
        </main>
      </div>

      {/* Floating Upload Queue Panel (Dropbox style) */}
      <AnimatePresence>
        {uploadQueue.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 50, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20 }}
            className="fixed bottom-5 right-5 z-[80] w-80 glass-panel border border-white/10 dark:border-white/5 rounded-2xl shadow-2xl overflow-hidden"
          >
            {/* Queue Header */}
            <div className="flex items-center justify-between px-4 py-3 bg-gray-50/50 dark:bg-dark-200/50 border-b border-gray-150 dark:border-gray-800">
              <div className="flex items-center gap-2">
                <ArrowUpCircle className={`w-4 h-4 ${activeJobs.length > 0 ? 'text-brand-500 animate-bounce' : 'text-gray-400'}`} />
                <span className="text-xs font-bold text-gray-800 dark:text-white">
                  {activeJobs.length > 0 
                    ? `Uploading ${activeJobs.length} file${activeJobs.length > 1 ? 's' : ''}` 
                    : 'Transfers Completed'}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setIsQueueCollapsed(!isQueueCollapsed)}
                  className="p-1 rounded hover:bg-gray-200 dark:hover:bg-dark-100 text-gray-500"
                >
                  {isQueueCollapsed ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>
                {activeJobs.length === 0 && (
                  <button
                    onClick={clearQueue}
                    className="p-1 rounded hover:bg-gray-200 dark:hover:bg-dark-100 text-gray-500"
                    title="Clear Transfers List"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Transfers List */}
            <AnimatePresence>
              {!isQueueCollapsed && (
                <motion.div 
                  initial={{ height: 0 }}
                  animate={{ height: 'auto' }}
                  exit={{ height: 0 }}
                  className="max-h-60 overflow-y-auto divide-y divide-gray-100 dark:divide-gray-800/50 p-2 space-y-1.5"
                >
                  {uploadQueue.map((job) => (
                    <div key={job.id} className="pt-2 px-2 pb-1 space-y-1.5">
                      <div className="flex justify-between items-center gap-3">
                        <span className="text-xs font-semibold text-gray-700 dark:text-gray-200 truncate flex-grow" title={job.name}>
                          {job.name}
                        </span>
                        <div className="flex-shrink-0 text-[10px] font-semibold text-gray-400">
                          {job.status === 'completed' && <CheckCircle2 className="w-4 h-4 text-emerald-500" />}
                          {job.status === 'failed' && <AlertCircle className="w-4 h-4 text-rose-500" />}
                          {job.status === 'pending' && <Clock className="w-4 h-4 text-gray-400" />}
                          {job.status === 'uploading' && <span>{job.progress}%</span>}
                        </div>
                      </div>
                      
                      {/* Job details / progress bar */}
                      {job.status === 'uploading' && (
                        <div className="space-y-1">
                          <div className="w-full h-1.5 rounded-full bg-gray-100 dark:bg-dark-100 overflow-hidden">
                            <div 
                              className="h-full bg-brand-500 rounded-full transition-all duration-300"
                              style={{ width: `${job.progress}%` }}
                            />
                          </div>
                          <div className="flex justify-between text-[9px] text-gray-400 font-medium leading-none">
                            <span>{formatBytes(job.size)}</span>
                            <span>{job.speed}</span>
                          </div>
                        </div>
                      )}

                      {job.status === 'completed' && (
                        <div className="text-[10px] text-gray-400 flex justify-between leading-none mt-0.5">
                          <span>{formatBytes(job.size)}</span>
                          <span className="text-emerald-500 font-semibold">{job.speed || 'Done'}</span>
                        </div>
                      )}

                      {job.status === 'failed' && (
                        <div className="text-[10px] text-rose-500 font-medium leading-none truncate" title={job.error}>
                          Error: {job.error || 'Failed'}
                        </div>
                      )}
                    </div>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>

          </motion.div>
        )}
      </AnimatePresence>

    </div>
  );
};
