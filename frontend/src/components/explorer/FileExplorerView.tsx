import React, { useState, useEffect } from 'react';
import { useFileStore } from '../../store/useFileStore';
import { useUIStore } from '../../store/useUIStore';
import { useToastStore } from '../../store/useToastStore';
import { 
  Folder, 
  File, 
  MoreVertical, 
  ArrowLeft, 
  ChevronRight, 
  LayoutGrid, 
  List as ListIcon, 
  Download, 
  Trash2, 
  Edit, 
  History, 
  Share2, 
  Upload,
  Calendar,
  Layers,
  Database
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

export const FileExplorerView: React.FC = () => {
  const { 
    files, 
    currentPath, 
    setCurrentPath, 
    fetchFiles, 
    deleteFile, 
    renameFile, 
    addUploadJob,
    restoreVersion
  } = useFileStore();
  const { searchQuery } = useUIStore();
  const { addToast } = useToastStore();

  const [isGridView, setIsGridView] = useState(true);
  const [activeMenuId, setActiveMenuId] = useState<string | null>(null);
  
  // Modals state
  const [isVersionModalOpen, setIsVersionModalOpen] = useState(false);
  const [activeFileForVersion, setActiveFileForVersion] = useState<any>(null);
  
  const [isRenameModalOpen, setIsRenameModalOpen] = useState(false);
  const [renameInput, setRenameInput] = useState('');
  const [activeFileForRename, setActiveFileForRename] = useState<any>(null);

  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [activeFileForShare, setActiveFileForShare] = useState<any>(null);

  // Drag and drop state
  const [isDragActive, setIsDragActive] = useState(false);

  useEffect(() => {
    fetchFiles();
  }, [fetchFiles]);

  // Format bytes helper
  const formatBytes = (bytes: number, decimals = 1) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
  };

  // Group files and folders based on currentPath
  const currentPathPrefix = currentPath ? `${currentPath}/` : '';
  const itemsMap = new Map<string, { id: string; name: string; type: 'file' | 'folder'; size: number; updated_at: string; path: string; file_hash: string; versions: any[] }>();

  files.forEach(f => {
    if (!f.path.startsWith(currentPathPrefix)) return;
    const relativePath = f.path.substring(currentPathPrefix.length);
    if (!relativePath) return;

    const parts = relativePath.split('/');
    if (parts.length === 1) {
      // It's a file directly in this folder
      if (parts[0] !== '.placeholder') {
        itemsMap.set(parts[0], {
          id: f.id,
          name: parts[0],
          type: 'file',
          size: f.size || 0,
          updated_at: f.updated_at,
          path: f.path,
          file_hash: f.file_hash || '',
          versions: f.versions || []
        });
      }
    } else {
      // It's in a subfolder. Register folder prefix.
      const folderName = parts[0];
      const folderPath = currentPathPrefix + folderName;
      
      if (!itemsMap.has(folderName)) {
        itemsMap.set(folderName, {
          id: 'folder-' + folderName,
          name: folderName,
          type: 'folder',
          size: 0,
          updated_at: f.updated_at,
          path: folderPath,
          file_hash: '',
          versions: []
        });
      }
    }
  });

  const parsedItems = Array.from(itemsMap.values());

  // Filter based on search query
  const filteredItems = parsedItems.filter(item => 
    item.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleFolderClick = (folderPath: string) => {
    setCurrentPath(folderPath);
    setActiveMenuId(null);
  };

  const handleBackClick = () => {
    if (!currentPath) return;
    const parts = currentPath.split('/');
    parts.pop();
    setCurrentPath(parts.join('/'));
    setActiveMenuId(null);
  };

  // Breadcrumbs parsing
  const getBreadcrumbs = () => {
    if (!currentPath) return [{ name: 'Home', path: '' }];
    const parts = currentPath.split('/');
    const crumbs = [{ name: 'Home', path: '' }];
    let accumPath = '';
    
    parts.forEach(p => {
      accumPath = accumPath ? `${accumPath}/${p}` : p;
      crumbs.push({ name: p, path: accumPath });
    });
    return crumbs;
  };

  // Actions
  const handleDownload = (item: any) => {
    addToast(`Downloading ${item.name}...`, 'info');
    setTimeout(() => {
      addToast(`Successfully downloaded ${item.name}`, 'success');
    }, 1200);
    setActiveMenuId(null);
  };

  const handleDelete = async (item: any) => {
    const success = await deleteFile(item.path);
    if (success) {
      addToast(`Deleted "${item.name}"`, 'success');
    } else {
      addToast('Failed to delete', 'error');
    }
    setActiveMenuId(null);
  };

  const openRenameModal = (item: any) => {
    setActiveFileForRename(item);
    setRenameInput(item.name);
    setIsRenameModalOpen(true);
    setActiveMenuId(null);
  };

  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renameInput.trim() || !activeFileForRename) return;
    
    const parts = activeFileForRename.path.split('/');
    parts.pop();
    parts.push(renameInput.trim());
    const newPath = parts.join('/');

    const success = await renameFile(activeFileForRename.path, newPath);
    if (success) {
      addToast('Renamed successfully', 'success');
      setIsRenameModalOpen(false);
    } else {
      addToast('Failed to rename', 'error');
    }
  };

  const openVersionModal = (item: any) => {
    setActiveFileForVersion(item);
    setIsVersionModalOpen(true);
    setActiveMenuId(null);
  };

  const handleRestoreVersion = async (versionNum: number) => {
    if (!activeFileForVersion) return;
    const success = await restoreVersion(activeFileForVersion.id, versionNum);
    if (success) {
      addToast(`Restored version ${versionNum} successfully`, 'success');
      setIsVersionModalOpen(false);
      fetchFiles();
    } else {
      addToast('Failed to restore version', 'error');
    }
  };

  const openShareModal = (item: any) => {
    setActiveFileForShare(item);
    setIsShareModalOpen(true);
    setActiveMenuId(null);
  };

  // Drag and Drop handlers
  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setIsDragActive(true);
    } else if (e.type === 'dragleave') {
      setIsDragActive(false);
    }
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const filesArray = Array.from(e.dataTransfer.files);
      for (const file of filesArray) {
        addToast(`Uploading file ${file.name}`, 'info');
        await addUploadJob(file);
      }
    }
  };

  return (
    <div 
      className="space-y-6 relative max-w-6xl mx-auto min-h-[70vh]"
      onDragEnter={handleDrag}
      onDragOver={handleDrag}
      onDragLeave={handleDrag}
      onDrop={handleDrop}
    >
      {/* Drag overlay portal */}
      {isDragActive && (
        <div className="absolute inset-0 bg-brand-500/10 dark:bg-brand-500/5 border-2 border-dashed border-brand-500 rounded-2xl flex flex-col items-center justify-center gap-3 z-50 pointer-events-none backdrop-blur-xs">
          <div className="w-16 h-16 rounded-full bg-brand-500/20 border border-brand-500 flex items-center justify-center text-brand-500">
            <Upload className="w-8 h-8 animate-bounce" />
          </div>
          <span className="text-sm font-bold text-brand-600 dark:text-brand-400 bg-white dark:bg-dark-300 px-4 py-2 rounded-full border shadow-md">
            Drop files to upload directly here
          </span>
        </div>
      )}

      {/* Toolbar / Explorer Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        
        {/* Breadcrumb Navigation */}
        <div className="flex items-center gap-1 text-sm font-medium text-gray-500 dark:text-gray-400">
          {currentPath && (
            <button 
              onClick={handleBackClick}
              className="p-1 rounded-lg hover:bg-gray-150 dark:hover:bg-dark-200 text-gray-700 dark:text-gray-300 mr-1 transition"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}

          {getBreadcrumbs().map((crumb, idx, arr) => (
            <React.Fragment key={crumb.path}>
              <button
                onClick={() => setCurrentPath(crumb.path)}
                className={`hover:text-brand-500 font-semibold transition truncate max-w-[80px] sm:max-w-none
                  ${idx === arr.length - 1 ? 'text-gray-900 dark:text-white pointer-events-none' : ''}`}
              >
                {crumb.name}
              </button>
              {idx < arr.length - 1 && <ChevronRight className="w-3.5 h-3.5 mx-0.5 text-gray-300 dark:text-gray-600" />}
            </React.Fragment>
          ))}
        </div>

        {/* List Grid switch & sorts */}
        <div className="flex items-center gap-2 self-end sm:self-auto">
          <button
            onClick={() => setIsGridView(true)}
            className={`p-2 rounded-xl border transition ${isGridView ? 'bg-brand-500/10 border-brand-500/30 text-brand-500' : 'border-gray-200 dark:border-gray-800 text-gray-400 hover:bg-gray-50 dark:hover:bg-dark-200'}`}
          >
            <LayoutGrid className="w-4 h-4" />
          </button>
          <button
            onClick={() => setIsGridView(false)}
            className={`p-2 rounded-xl border transition ${!isGridView ? 'bg-brand-500/10 border-brand-500/30 text-brand-500' : 'border-gray-200 dark:border-gray-800 text-gray-400 hover:bg-gray-50 dark:hover:bg-dark-200'}`}
          >
            <ListIcon className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Explorer Grid/List */}
      {filteredItems.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-28 text-gray-400 dark:text-gray-500 glass-panel border border-white/10 dark:border-white/5 rounded-2xl">
          <Folder className="w-16 h-16 opacity-20 mb-3 text-brand-500" />
          <span className="font-semibold text-sm">This folder is empty</span>
          <span className="text-xs text-gray-400 mt-1">Drag and drop files to upload</span>
        </div>
      ) : isGridView ? (
        
        // GRID VIEW
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
          {filteredItems.map((item) => {
            const isFolder = item.type === 'folder';
            return (
              <motion.div
                key={item.id}
                layout
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="relative group glass-card p-4 flex flex-col justify-between h-36 select-none cursor-pointer"
                onDoubleClick={() => isFolder ? handleFolderClick(item.path) : null}
              >
                
                {/* File/Folder icon & Dropdown Menu */}
                <div className="flex justify-between items-start">
                  <div 
                    onClick={() => isFolder ? handleFolderClick(item.path) : null}
                    className={`p-2.5 rounded-xl border ${isFolder ? 'bg-amber-500/10 border-amber-500/20 text-amber-500' : 'bg-brand-500/10 border-brand-500/20 text-brand-500'}`}
                  >
                    {isFolder ? <Folder className="w-6 h-6 fill-amber-500/20" /> : <File className="w-6 h-6" />}
                  </div>
                  
                  {/* Actions dropdown trigger */}
                  <div className="relative">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveMenuId(activeMenuId === item.id ? null : item.id);
                      }}
                      className="p-1 rounded hover:bg-gray-150 dark:hover:bg-dark-200 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition"
                    >
                      <MoreVertical className="w-4 h-4" />
                    </button>

                    {/* Context Dropdown menu */}
                    {activeMenuId === item.id && (
                      <div className="absolute right-0 mt-1 w-44 glass-panel border border-white/10 dark:border-white/5 rounded-xl shadow-xl p-1.5 z-40 space-y-0.5">
                        {!isFolder && (
                          <button
                            onClick={() => handleDownload(item)}
                            className="flex items-center gap-2 w-full px-2.5 py-2 text-xs font-semibold rounded-lg text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-dark-200 transition"
                          >
                            <Download className="w-3.5 h-3.5" />
                            Download
                          </button>
                        )}
                        <button
                          onClick={() => openRenameModal(item)}
                          className="flex items-center gap-2 w-full px-2.5 py-2 text-xs font-semibold rounded-lg text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-dark-200 transition"
                        >
                          <Edit className="w-3.5 h-3.5" />
                          Rename
                        </button>
                        {!isFolder && (
                          <>
                            <button
                              onClick={() => openVersionModal(item)}
                              className="flex items-center gap-2 w-full px-2.5 py-2 text-xs font-semibold rounded-lg text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-dark-200 transition"
                            >
                              <History className="w-3.5 h-3.5" />
                              Version History
                            </button>
                            <button
                              onClick={() => openShareModal(item)}
                              className="flex items-center gap-2 w-full px-2.5 py-2 text-xs font-semibold rounded-lg text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-dark-200 transition"
                            >
                              <Share2 className="w-3.5 h-3.5" />
                              Share
                            </button>
                          </>
                        )}
                        <button
                          onClick={() => handleDelete(item)}
                          className="flex items-center gap-2 w-full px-2.5 py-2 text-xs font-semibold rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/20 transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Delete
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Info Text */}
                <div 
                  onClick={() => isFolder ? handleFolderClick(item.path) : null}
                  className="space-y-1"
                >
                  <p className="text-xs font-bold text-gray-800 dark:text-white truncate" title={item.name}>
                    {item.name}
                  </p>
                  <p className="text-[10px] text-gray-400 dark:text-gray-500 font-semibold leading-none">
                    {isFolder ? 'Folder' : formatBytes(item.size)}
                  </p>
                </div>

              </motion.div>
            );
          })}
        </div>
      ) : (
        
        // LIST VIEW
        <div className="glass-panel border border-white/10 dark:border-white/5 rounded-2xl overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-gray-50/50 dark:bg-dark-200/30 text-gray-400 font-semibold border-b border-gray-150 dark:border-gray-800">
                  <th className="p-4">Name</th>
                  <th className="p-4">Type</th>
                  <th className="p-4">Size</th>
                  <th className="p-4">Modified</th>
                  <th className="p-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-800/40">
                {filteredItems.map((item) => {
                  const isFolder = item.type === 'folder';
                  return (
                    <tr 
                      key={item.id}
                      className="hover:bg-gray-50/50 dark:hover:bg-dark-200/20 select-none cursor-pointer transition"
                      onDoubleClick={() => isFolder ? handleFolderClick(item.path) : null}
                    >
                      <td className="p-4 font-bold text-gray-700 dark:text-gray-200 flex items-center gap-3">
                        <div className={`${isFolder ? 'text-amber-500' : 'text-brand-500'}`}>
                          {isFolder ? <Folder className="w-5 h-5 fill-amber-500/10" /> : <File className="w-5 h-5" />}
                        </div>
                        <span className="truncate max-w-[200px]" title={item.name}>{item.name}</span>
                      </td>
                      <td className="p-4 text-gray-400 dark:text-gray-500 font-semibold uppercase text-[10px]">
                        {item.type}
                      </td>
                      <td className="p-4 text-gray-500 dark:text-gray-400 font-medium">
                        {isFolder ? '--' : formatBytes(item.size)}
                      </td>
                      <td className="p-4 text-gray-500 dark:text-gray-400 font-medium">
                        {new Date(item.updated_at).toLocaleDateString()}
                      </td>
                      <td className="p-4 text-right">
                        <div className="flex justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
                          {!isFolder && (
                            <button
                              onClick={() => handleDownload(item)}
                              className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-dark-200 text-gray-400 hover:text-brand-500 transition"
                              title="Download"
                            >
                              <Download className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            onClick={() => openRenameModal(item)}
                            className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-dark-200 text-gray-400 hover:text-brand-500 transition"
                            title="Rename"
                          >
                            <Edit className="w-4 h-4" />
                          </button>
                          {!isFolder && (
                            <button
                              onClick={() => openVersionModal(item)}
                              className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-dark-200 text-gray-400 hover:text-brand-500 transition"
                              title="Version History"
                            >
                              <History className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            onClick={() => handleDelete(item)}
                            className="p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/20 text-gray-400 hover:text-rose-500 transition"
                            title="Delete"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 1. Rename Modal */}
      {isRenameModalOpen && activeFileForRename && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/45 dark:bg-black/60 backdrop-blur-sm" onClick={() => setIsRenameModalOpen(false)} />
          <form onSubmit={handleRenameSubmit} className="relative w-full max-w-sm glass-panel border border-white/15 dark:border-white/5 rounded-2xl p-6 shadow-2xl z-10 space-y-4">
            <h3 className="text-lg font-bold text-gray-900 dark:text-white">Rename Item</h3>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-gray-500 dark:text-gray-400">Rename "{activeFileForRename.name}" to</label>
              <input
                type="text"
                autoFocus
                value={renameInput}
                onChange={(e) => setRenameInput(e.target.value)}
                className="w-full p-2.5 text-sm glass-input"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsRenameModalOpen(false)}
                className="px-4 py-2 border border-gray-250 dark:border-gray-800 text-sm font-medium rounded-xl hover:bg-gray-50 dark:hover:bg-dark-200 text-gray-700 dark:text-gray-300 transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!renameInput.trim() || renameInput.trim() === activeFileForRename.name}
                className="px-4 py-2 bg-brand-500 hover:bg-brand-600 disabled:opacity-50 text-sm font-medium text-white rounded-xl shadow-md transition"
              >
                Rename
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 2. Version History Modal */}
      {isVersionModalOpen && activeFileForVersion && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/45 dark:bg-black/60 backdrop-blur-sm" onClick={() => setIsVersionModalOpen(false)} />
          <div className="relative w-full max-w-md glass-panel border border-white/15 dark:border-white/5 rounded-2xl p-6 shadow-2xl z-10 space-y-4">
            <div className="flex justify-between items-center border-b border-gray-150 dark:border-gray-800 pb-3">
              <h3 className="text-base font-bold text-gray-900 dark:text-white flex items-center gap-2">
                <History className="w-5 h-5 text-brand-500" />
                Version History
              </h3>
              <button onClick={() => setIsVersionModalOpen(false)} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200">
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-gray-500 dark:text-gray-400">
              Restore previous versions of <strong className="text-gray-700 dark:text-gray-200">{activeFileForVersion.name}</strong>.
            </p>

            {/* Timeline version list */}
            <div className="space-y-3 max-h-60 overflow-y-auto pr-1">
              {activeFileForVersion.versions && activeFileForVersion.versions.map((ver: any, index: number) => {
                const isLatest = index === 0;
                return (
                  <div key={ver.id} className={`flex justify-between items-center p-3 rounded-xl border transition
                    ${isLatest 
                      ? 'bg-brand-500/5 border-brand-500/25 dark:border-brand-500/10' 
                      : 'bg-gray-50/50 dark:bg-dark-200/50 border-gray-150 dark:border-gray-800'}`}>
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-gray-800 dark:text-gray-200">Version {ver.version_number}</span>
                        {isLatest && (
                          <span className="px-1.5 py-0.5 rounded bg-brand-500/10 text-brand-600 dark:text-brand-400 text-[8px] font-bold uppercase tracking-wider">
                            Active
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-gray-400 dark:text-gray-500 flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5" />
                        {new Date(ver.created_at).toLocaleString()}
                      </div>
                      <div className="text-[10px] text-gray-400 dark:text-gray-500 flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5" />
                        Size: {formatBytes(ver.size)}
                      </div>
                      <div className="text-[9px] text-gray-400 font-mono truncate max-w-[180px] flex items-center gap-1.5">
                        <Database className="w-3.5 h-3.5" />
                        {ver.file_hash.substring(0, 16)}...
                      </div>
                    </div>

                    {!isLatest && (
                      <button
                        onClick={() => handleRestoreVersion(ver.version_number)}
                        className="px-3 py-1.5 bg-brand-500 hover:bg-brand-600 text-white text-xs font-bold rounded-lg shadow-sm transition active:scale-[0.98]"
                      >
                        Restore
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* 3. Share Modal */}
      {isShareModalOpen && activeFileForShare && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/45 dark:bg-black/60 backdrop-blur-sm" onClick={() => setIsShareModalOpen(false)} />
          <div className="relative w-full max-w-sm glass-panel border border-white/15 dark:border-white/5 rounded-2xl p-6 shadow-2xl z-10 space-y-4">
            <h3 className="text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2">
              <Share2 className="w-5 h-5 text-brand-500" />
              Share Link
            </h3>
            <p className="text-xs text-gray-500 dark:text-gray-400">Generate a public link to share <strong className="text-gray-700 dark:text-gray-200">{activeFileForShare.name}</strong>.</p>
            
            <div className="space-y-2">
              <input
                type="text"
                readOnly
                value={`http://localhost:8000/shares/download/${activeFileForShare.id}`}
                className="w-full p-2.5 text-xs font-mono glass-input cursor-text bg-gray-50/50"
              />
              <button
                onClick={() => {
                  navigator.clipboard.writeText(`http://localhost:8000/shares/download/${activeFileForShare.id}`);
                  addToast('Share link copied to clipboard!', 'success');
                  setIsShareModalOpen(false);
                }}
                className="w-full py-2 bg-brand-500 hover:bg-brand-600 text-white text-xs font-semibold rounded-xl shadow-md transition"
              >
                Copy Link
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

// Simple Close Icon mapping
const X: React.FC<React.SVGProps<SVGSVGElement>> = (props) => (
  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth="1.5" stroke="currentColor" {...props}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
  </svg>
);
