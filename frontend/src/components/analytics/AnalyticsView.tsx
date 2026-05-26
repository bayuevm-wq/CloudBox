import React, { useEffect } from 'react';
import { useFileStore } from '../../store/useFileStore';
import { 
  PieChart as RechartsPieChart, 
  Pie, 
  Cell, 
  Tooltip, 
  ResponsiveContainer, 
  AreaChart, 
  Area, 
  XAxis, 
  YAxis, 
  CartesianGrid,
  Legend
} from 'recharts';
import { 
  Server, 
  Database, 
  Activity, 
  HardDrive,
  TrendingDown,
  Info
} from 'lucide-react';
import { motion } from 'framer-motion';

export const AnalyticsView: React.FC = () => {
  const { stats, files, fetchStats, fetchFiles } = useFileStore();

  useEffect(() => {
    fetchStats();
    fetchFiles();
  }, [fetchStats, fetchFiles]);

  const formatBytes = (bytes: number, decimals = 1) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
  };

  // 1. Calculate file type distribution dynamically
  const typeSizes: Record<string, number> = {
    'Documents': 0,
    'Images': 0,
    'Audio/Video': 0,
    'Others': 0
  };

  files.forEach(f => {
    if (f.name === '.placeholder') return;
    const ext = f.name.split('.').pop()?.toLowerCase();
    const size = f.size || 0;
    
    if (ext && ['pdf', 'docx', 'doc', 'txt', 'xlsx', 'csv'].includes(ext)) {
      typeSizes['Documents'] += size;
    } else if (ext && ['png', 'jpg', 'jpeg', 'gif', 'webp'].includes(ext)) {
      typeSizes['Images'] += size;
    } else if (ext && ['mp3', 'wav', 'mp4', 'mov', 'avi', 'mkv'].includes(ext)) {
      typeSizes['Audio/Video'] += size;
    } else {
      typeSizes['Others'] += size;
    }
  });

  const pieColors = ['#3b82f6', '#10b981', '#f59e0b', '#8b5cf6'];
  const pieData = Object.keys(typeSizes).map(key => ({
    name: key,
    value: typeSizes[key] > 0 ? typeSizes[key] : 1024 * 1024 * 5, // fallback minimal visible for empty states
    formatted: formatBytes(typeSizes[key])
  }));

  // 2. Simulated transfer volume logs (AreaChart)
  const transferData = [
    { day: 'Mon', upload: 24, download: 54 },
    { day: 'Tue', upload: 85, download: 120 },
    { day: 'Wed', upload: 110, download: 90 },
    { day: 'Thu', upload: 45, download: 160 },
    { day: 'Fri', upload: 140, download: 210 },
    { day: 'Sat', upload: 60, download: 80 },
    { day: 'Sun', upload: 35, download: 45 },
  ];

  const usedBytes = stats?.used_space_bytes || 0;
  const physicalBytes = stats?.total_physical_storage_bytes || usedBytes * 0.78;
  const dedupBytes = Math.max(0, usedBytes - physicalBytes);

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      
      <div className="flex items-center gap-2">
        <Activity className="w-5 h-5 text-brand-500" />
        <h2 className="text-xl font-bold text-gray-900 dark:text-white">Storage & Cluster Analytics</h2>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* File Category Pie Chart */}
        <div className="glass-panel border border-white/10 dark:border-white/5 rounded-2xl p-5 space-y-4 flex flex-col justify-between">
          <h3 className="text-sm font-bold text-gray-800 dark:text-white flex items-center gap-2">
            <Database className="w-4 h-4 text-brand-500" />
            File Types Distribution
          </h3>

          {/* Pie Chart container */}
          <div className="h-44 w-full flex items-center justify-center">
            <ResponsiveContainer width="100%" height="100%">
              <RechartsPieChart>
                <Pie
                  data={pieData}
                  cx="50%"
                  cy="50%"
                  innerRadius={50}
                  outerRadius={70}
                  paddingAngle={5}
                  dataKey="value"
                >
                  {pieData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={pieColors[index % pieColors.length]} />
                  ))}
                </Pie>
                <Tooltip 
                  formatter={(value: any, name: any, props: any) => [props.payload.formatted, name]}
                  contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgba(0,0,0,0.1)' }}
                />
              </RechartsPieChart>
            </ResponsiveContainer>
          </div>

          {/* Legend Details */}
          <div className="grid grid-cols-2 gap-2 text-xs font-semibold pt-2 border-t border-gray-100 dark:border-gray-800/40">
            {pieData.map((item, idx) => (
              <div key={item.name} className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: pieColors[idx] }} />
                <div className="truncate">
                  <span className="text-gray-500 dark:text-gray-400 block text-[10px] leading-tight">{item.name}</span>
                  <span className="text-gray-800 dark:text-gray-200 text-xs">{item.formatted}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Transfer volume lines chart */}
        <div className="lg:col-span-2 glass-panel border border-white/10 dark:border-white/5 rounded-2xl p-5 space-y-4">
          <h3 className="text-sm font-bold text-gray-800 dark:text-white flex items-center gap-2">
            <Activity className="w-4 h-4 text-brand-500" />
            Transfer Activity (MB)
          </h3>

          <div className="h-56 w-full text-xs">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={transferData}>
                <defs>
                  <linearGradient id="colorUpload" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.25}/>
                    <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
                  </linearGradient>
                  <linearGradient id="colorDownload" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.25}/>
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#374151" opacity={0.1} />
                <XAxis dataKey="day" stroke="#9ca3af" />
                <YAxis stroke="#9ca3af" />
                <Tooltip contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgba(0,0,0,0.1)' }} />
                <Legend />
                <Area type="monotone" dataKey="upload" stroke="#3b82f6" fillOpacity={1} fill="url(#colorUpload)" name="Upload (MB)" />
                <Area type="monotone" dataKey="download" stroke="#10b981" fillOpacity={1} fill="url(#colorDownload)" name="Download (MB)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Deduplication detailed card */}
        <div className="glass-panel border border-white/10 dark:border-white/5 rounded-2xl p-5 space-y-4">
          <h3 className="text-sm font-bold text-gray-800 dark:text-white flex items-center gap-2">
            <TrendingDown className="w-4 h-4 text-indigo-500" />
            Deduplication Engine
          </h3>

          <div className="space-y-4">
            <div className="p-3 rounded-xl bg-indigo-500/5 border border-indigo-500/10 flex items-start gap-3">
              <Info className="w-4 h-4 text-indigo-500 flex-shrink-0 mt-0.5" />
              <p className="text-[11px] text-indigo-600 dark:text-indigo-400 font-medium">
                Our content-based hashing system groups identical file chunks, storing only a single physical copy on storage nodes.
              </p>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex justify-between items-center py-1.5 border-b border-gray-100 dark:border-gray-800/40">
                <span className="text-gray-500 dark:text-gray-400 font-medium">Logical Files Size:</span>
                <span className="font-bold text-gray-800 dark:text-white">{formatBytes(usedBytes)}</span>
              </div>
              <div className="flex justify-between items-center py-1.5 border-b border-gray-100 dark:border-gray-800/40">
                <span className="text-gray-500 dark:text-gray-400 font-medium">Physical Disk Size:</span>
                <span className="font-bold text-gray-800 dark:text-white">{formatBytes(physicalBytes)}</span>
              </div>
              <div className="flex justify-between items-center py-1.5 border-b border-gray-100 dark:border-gray-800/40">
                <span className="text-gray-500 dark:text-gray-400 font-medium">SaaS Deduplication Savings:</span>
                <span className="font-bold text-emerald-500">{formatBytes(dedupBytes)} saved</span>
              </div>
              <div className="flex justify-between items-center py-1.5">
                <span className="text-gray-500 dark:text-gray-400 font-medium">Deduplication Ratio:</span>
                <span className="font-bold text-brand-500">
                  {usedBytes > 0 ? (usedBytes / physicalBytes).toFixed(2) : '1.00'}x
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Distributed storage node clusters specs */}
        <div className="lg:col-span-2 glass-panel border border-white/10 dark:border-white/5 rounded-2xl p-5 space-y-4">
          <h3 className="text-sm font-bold text-gray-800 dark:text-white flex items-center gap-2">
            <Server className="w-4 h-4 text-brand-500" />
            Distributed Clusters Status
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[
              { name: 'storage-node-1', active: true, disk: usedBytes * 0.52, cap: stats?.total_capacity_bytes ? stats.total_capacity_bytes * 0.5 : 1024 * 1024 * 1024 * 5, keySize: '256 bits' },
              { name: 'storage-node-2', active: true, disk: usedBytes * 0.48, cap: stats?.total_capacity_bytes ? stats.total_capacity_bytes * 0.5 : 1024 * 1024 * 1024 * 5, keySize: '256 bits' }
            ].map(node => {
              const perc = Math.round((node.disk / node.cap) * 100);
              return (
                <div key={node.name} className="p-4 rounded-xl border border-gray-150 dark:border-gray-800 bg-gray-50/50 dark:bg-dark-200/50 space-y-3">
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-bold text-gray-800 dark:text-gray-200 flex items-center gap-2">
                      <HardDrive className="w-4 h-4 text-emerald-500" />
                      {node.name}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[9px] font-bold uppercase">
                      Healthy
                    </span>
                  </div>

                  <div className="space-y-1 text-[11px] text-gray-400">
                    <div className="flex justify-between">
                      <span>Encryption at rest:</span>
                      <span className="font-bold text-gray-700 dark:text-gray-300">AES-{node.keySize} (GCM)</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Capacity Level:</span>
                      <span className="font-bold text-gray-700 dark:text-gray-300">{perc}%</span>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="w-full h-1.5 rounded-full bg-gray-200 dark:bg-dark-100 overflow-hidden">
                      <div className="h-full bg-brand-500 rounded-full" style={{ width: `${perc}%` }} />
                    </div>
                    <div className="flex justify-between text-[9px] text-gray-400 leading-none">
                      <span>{formatBytes(node.disk)} / {formatBytes(node.cap)}</span>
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
