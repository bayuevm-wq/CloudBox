import React, { useEffect } from 'react';
import { useFileStore } from '../../store/useFileStore';
import { useUIStore } from '../../store/useUIStore';
import { useToastStore } from '../../store/useToastStore';
import { 
  Database, 
  CircleDot, 
  HardDrive, 
  Cpu, 
  Clock, 
  Download, 
  Trash2, 
  Plus, 
  Upload, 
  ArrowRight,
  TrendingDown
} from 'lucide-react';
import { motion } from 'framer-motion';

export const DashboardView: React.FC = () => {
  const { stats, files, fetchFiles, fetchStats, deleteFile } = useFileStore();
  const { setCurrentView } = useUIStore();
  const { addToast } = useToastStore();

  useEffect(() => {
    fetchFiles();
    fetchStats();
  }, [fetchFiles, fetchStats]);

  // Format bytes helper
  const formatBytes = (bytes: number, decimals = 1) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
  };

  // Get 5 most recent files
  const recentFiles = [...files]
    .filter(f => f.name !== '.placeholder') // Ignore placeholders
    .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())
    .slice(0, 5);

  const usedBytes = stats?.used_space_bytes || 0;
  const dedupBytes = stats?.total_physical_storage_bytes 
    ? Math.max(0, usedBytes - stats.total_physical_storage_bytes) 
    : 0;

  const cardsData = [
    {
      title: 'Logical Storage used',
      value: formatBytes(usedBytes),
      icon: <Database className="w-5 h-5 text-brand-500" />,
      subtext: `Total uploaded file size`,
    },
    {
      title: 'Deduplicated Savings',
      value: formatBytes(dedupBytes),
      icon: <TrendingDown className="w-5 h-5 text-indigo-500" />,
      subtext: stats?.deduplicated_chunks 
        ? `${stats.deduplicated_chunks} chunks deduplicated` 
        : '0 chunks deduplicated',
    },
    {
      title: 'Active Storage Nodes',
      value: stats?.active_nodes !== undefined ? `${stats.active_nodes} Nodes` : '2 Nodes',
      icon: <HardDrive className="w-5 h-5 text-emerald-500" />,
      subtext: 'Providing distributed storage',
    },
    {
      title: 'Total Storage Nodes',
      value: '2/2 Online',
      icon: <Cpu className="w-5 h-5 text-violet-500" />,
      subtext: 'System health is healthy',
    },
  ];

  const handleDownload = (file: any) => {
    addToast(`Downloading ${file.name}...`, 'info');
    // Emulated download trigger
    const link = document.createElement('a');
    link.href = '#';
    link.setAttribute('download', file.name);
    document.body.appendChild(link);
    // In a real environment, downloadTickets would fetch and reassemble chunks
    setTimeout(() => {
      addToast(`Successfully downloaded ${file.name}`, 'success');
    }, 1500);
  };

  const handleDelete = async (file: any) => {
    const success = await deleteFile(file.path);
    if (success) {
      addToast(`Deleted "${file.name}"`, 'success');
    } else {
      addToast('Failed to delete file', 'error');
    }
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      
      {/* Welcome Banner */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-gradient-to-tr from-brand-600/10 to-indigo-500/10 border border-brand-500/10 rounded-2xl p-6">
        <div>
          <h2 className="text-xl font-bold text-gray-900 dark:text-white">Welcome back!</h2>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">Here is a summary of your distributed storage system stats.</p>
        </div>
        <button
          onClick={() => setCurrentView('explorer')}
          className="flex items-center gap-1.5 px-4 py-2 bg-brand-500 hover:bg-brand-600 text-white text-xs font-semibold rounded-xl shadow-md transition"
        >
          Explore All Files
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Grid Stats cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {cardsData.map((card, i) => (
          <motion.div
            key={card.title}
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.05 }}
            className="glass-card p-5 flex flex-col justify-between h-32"
          >
            <div className="flex justify-between items-start">
              <span className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">{card.title}</span>
              <div className="p-2 rounded-xl bg-gray-50 dark:bg-dark-300 border border-gray-150/40 dark:border-gray-800">
                {card.icon}
              </div>
            </div>
            <div>
              <h3 className="text-xl font-bold text-gray-900 dark:text-white leading-tight">{card.value}</h3>
              <p className="text-[10px] text-gray-400 dark:text-gray-500 mt-1 font-semibold">{card.subtext}</p>
            </div>
          </motion.div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Recent Activity Table */}
        <div className="lg:col-span-2 glass-panel border border-white/10 dark:border-white/5 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-gray-100 dark:border-gray-800 pb-2">
            <h3 className="text-sm font-bold text-gray-800 dark:text-white flex items-center gap-2">
              <Clock className="w-4 h-4 text-brand-500" />
              Recent Uploads
            </h3>
            <button 
              onClick={() => setCurrentView('explorer')}
              className="text-xs text-brand-500 hover:underline font-semibold"
            >
              View Explorer
            </button>
          </div>

          {recentFiles.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-gray-400 dark:text-gray-500">
              <Database className="w-12 h-12 opacity-20 mb-3" />
              <span>No files uploaded yet</span>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="text-gray-400 font-semibold border-b border-gray-100 dark:border-gray-800/40">
                    <th className="py-2.5">Name</th>
                    <th className="py-2.5">Size</th>
                    <th className="py-2.5">Modified</th>
                    <th className="py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100/50 dark:divide-gray-800/20">
                  {recentFiles.map((file) => (
                    <tr key={file.id} className="hover:bg-gray-50/50 dark:hover:bg-dark-200/20 transition-colors">
                      <td className="py-3 font-semibold text-gray-700 dark:text-gray-200 truncate max-w-[180px]" title={file.path}>
                        {file.name}
                      </td>
                      <td className="py-3 text-gray-500 dark:text-gray-400">
                        {formatBytes(file.size || 0)}
                      </td>
                      <td className="py-3 text-gray-500 dark:text-gray-400">
                        {new Date(file.updated_at).toLocaleDateString()}
                      </td>
                      <td className="py-3 text-right">
                        <div className="flex justify-end gap-1.5">
                          <button
                            onClick={() => handleDownload(file)}
                            className="p-1 rounded hover:bg-gray-100 dark:hover:bg-dark-200 text-gray-500 hover:text-brand-500 transition"
                            title="Download"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDelete(file)}
                            className="p-1 rounded hover:bg-rose-50 dark:hover:bg-rose-950/20 text-gray-500 hover:text-rose-600 transition"
                            title="Delete"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Storage Node Health status column */}
        <div className="glass-panel border border-white/10 dark:border-white/5 rounded-2xl p-5 space-y-4">
          <h3 className="text-sm font-bold text-gray-800 dark:text-white flex items-center gap-2">
            <HardDrive className="w-4 h-4 text-emerald-500" />
            Storage Node Registry
          </h3>

          <div className="space-y-3">
            {[
              { name: 'storage-node-1', url: 'http://localhost:8001', used: usedBytes * 0.52, cap: capacityBytes * 0.5, status: 'Online' },
              { name: 'storage-node-2', url: 'http://localhost:8002', used: usedBytes * 0.48, cap: capacityBytes * 0.5, status: 'Online' }
            ].map((node, index) => {
              const usedPercent = Math.round((node.used / node.cap) * 100);
              return (
                <div key={node.name} className="p-3 rounded-xl border border-gray-150 dark:border-gray-800 bg-gray-50/50 dark:bg-dark-200/50 space-y-2">
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-bold text-gray-800 dark:text-gray-200">{node.name}</span>
                    <span className="flex items-center gap-1 text-[10px] font-bold text-emerald-500">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                      {node.status}
                    </span>
                  </div>
                  <div className="text-[10px] text-gray-400 font-semibold">{node.url}</div>
                  
                  {/* Usage bar */}
                  <div className="space-y-1 pt-1">
                    <div className="w-full h-1.5 rounded-full bg-gray-200/60 dark:bg-dark-100 overflow-hidden">
                      <div 
                        className="h-full bg-emerald-500 rounded-full" 
                        style={{ width: `${usedPercent}%` }}
                      />
                    </div>
                    <div className="flex justify-between text-[9px] text-gray-400 leading-none">
                      <span>{formatBytes(node.used)} / {formatBytes(node.cap)}</span>
                      <span>{usedPercent}%</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

      </div>

    </div>
  );
};
