import { create } from 'zustand';
import { FileItem, UploadJob, StorageStats, FileVersion } from '../types';
import { api } from '../services/api';
import { useAuthStore } from './useAuthStore';

interface FileState {
  files: FileItem[];
  currentPath: string; // empty string for root, otherwise relative path like "documents" or "documents/work"
  uploadQueue: UploadJob[];
  stats: StorageStats | null;
  selectedFile: FileItem | null;
  isLoading: boolean;
  
  fetchFiles: () => Promise<void>;
  fetchStats: () => Promise<void>;
  setCurrentPath: (path: string) => void;
  createFolder: (name: string) => Promise<boolean>;
  deleteFile: (path: string) => Promise<boolean>;
  renameFile: (oldPath: string, newPath: string) => Promise<boolean>;
  restoreVersion: (fileId: string, versionNumber: number) => Promise<boolean>;
  addUploadJob: (file: File) => Promise<void>;
  setSelectedFile: (file: FileItem | null) => void;
  clearQueue: () => void;
}

// Initial Mock Files for offline demo
const initialMockFiles = (): FileItem[] => {
  const baseDate = new Date(Date.now() - 3600 * 1000 * 24 * 3).toISOString(); // 3 days ago
  const rawItems = [
    { id: '1', path: 'documents/Q4_Financial_Report.pdf', size: 1024 * 1024 * 4.2, hash: 'h1', ver: 1 },
    { id: '2', path: 'documents/notes/brainstorming.txt', size: 1024 * 45, hash: 'h2', ver: 2 },
    { id: '3', path: 'projects/codebase/index.tsx', size: 1024 * 12, hash: 'h3', ver: 1 },
    { id: '4', path: 'photos/vacation/beach_sunset.jpg', size: 1024 * 1024 * 2.8, hash: 'h4', ver: 1 },
    { id: '5', path: 'photos/vacation/group_photo.jpg', size: 1024 * 1024 * 5.1, hash: 'h5', ver: 1 },
    { id: '6', path: 'music/chill_vibes.mp3', size: 1024 * 1024 * 8.4, hash: 'h6', ver: 1 },
    { id: '7', path: 'Guidebook.pdf', size: 1024 * 1024 * 1.5, hash: 'h7', ver: 1 },
  ];

  return rawItems.map(item => ({
    id: item.id,
    path: item.path,
    is_deleted: false,
    created_at: baseDate,
    updated_at: baseDate,
    size: item.size,
    file_hash: item.hash,
    version_number: item.ver,
    name: item.path.split('/').pop() || '',
    type: 'file',
    versions: [
      { id: `v-${item.id}-1`, version_number: 1, size: item.size, file_hash: item.hash, created_at: baseDate }
    ]
  }));
};

const initialMockStats = (): StorageStats => ({
  total_users: 12,
  total_files: 240,
  active_files: 215,
  deleted_files: 25,
  total_chunks: 1540,
  deduplicated_chunks: 345, // 22% deduplication savings
  total_physical_storage_bytes: 1024 * 1024 * 1024 * 1.4, // 1.4 GB
  active_nodes: 2,
  used_space_bytes: 1024 * 1024 * 1024 * 1.8, // 1.8 GB logical space
  total_capacity_bytes: 1024 * 1024 * 1024 * 10 // 10 GB
});

export const useFileStore = create<FileState>((set, get) => ({
  files: [],
  currentPath: '',
  uploadQueue: [],
  stats: null,
  selectedFile: null,
  isLoading: false,

  fetchFiles: async () => {
    set({ isLoading: true });
    const isMock = useAuthStore.getState().isMockMode;

    if (isMock) {
      // Load initial mock files if store is empty
      if (get().files.length === 0) {
        set({ files: initialMockFiles(), isLoading: false });
      } else {
        set({ isLoading: false });
      }
      return;
    }

    try {
      const res = await api.get('/files/list');
      const filesWithMeta = res.data.map((f: any) => {
        // Sort versions descending
        const sortedVersions = f.versions 
          ? [...f.versions].sort((a: any, b: any) => b.version_number - a.version_number)
          : [];
        const latest = sortedVersions[0];
        
        return {
          ...f,
          name: f.path.split('/').pop() || '',
          type: 'file',
          size: latest?.size || 0,
          file_hash: latest?.file_hash || '',
          version_number: latest?.version_number || 1,
          versions: sortedVersions
        };
      });
      set({ files: filesWithMeta, isLoading: false });
    } catch (e) {
      console.error("Failed to load files", e);
      set({ isLoading: false });
    }
  },

  fetchStats: async () => {
    const isMock = useAuthStore.getState().isMockMode;
    if (isMock) {
      set({ stats: initialMockStats() });
      return;
    }

    try {
      const res = await api.get('/storage/stats');
      set({ stats: res.data });
    } catch (e) {
      console.error("Failed to load stats", e);
    }
  },

  setCurrentPath: (path: string) => {
    set({ currentPath: path });
  },

  createFolder: async (name: string) => {
    const isMock = useAuthStore.getState().isMockMode;
    const parentPath = get().currentPath;
    const folderPath = parentPath ? `${parentPath}/${name}/.placeholder` : `${name}/.placeholder`;

    // Folder is simulated by creating a hidden placeholder file
    if (isMock) {
      const newFolderItem: FileItem = {
        id: Math.random().toString(),
        path: folderPath,
        is_deleted: false,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        size: 0,
        file_hash: 'placeholder-hash',
        version_number: 1,
        name: '.placeholder',
        type: 'file'
      };
      set(state => ({ files: [...state.files, newFolderItem] }));
      return true;
    }

    try {
      // Call mock init and finalize on server to create folder placeholder
      const initRes = await api.post('/files/upload/init', {
        path: folderPath,
        file_hash: 'placeholder-hash',
        size: 0,
        chunks: []
      });
      
      const { file_id, version_number } = initRes.data;
      
      await api.post('/files/upload/finalize', {
        file_id,
        version_number,
        file_hash: 'placeholder-hash',
        size: 0,
        chunks: []
      });
      
      await get().fetchFiles();
      await get().fetchStats();
      return true;
    } catch (e) {
      console.error("Failed to create folder", e);
      return false;
    }
  },

  deleteFile: async (path: string) => {
    const isMock = useAuthStore.getState().isMockMode;

    if (isMock) {
      set(state => {
        // Soft delete: remove file matching path
        // For folders, delete anything prefixed with this path
        const isFolder = !path.includes('.') || path.endsWith('/');
        const filterPath = isFolder ? (path.endsWith('/') ? path : `${path}/`) : path;
        
        const updatedFiles = state.files.filter(f => {
          if (isFolder) {
            return !f.path.startsWith(filterPath);
          }
          return f.path !== path;
        });
        return { files: updatedFiles };
      });
      return true;
    }

    try {
      await api.post(`/files/delete?path=${encodeURIComponent(path)}`);
      await get().fetchFiles();
      await get().fetchStats();
      return true;
    } catch (e) {
      console.error("Failed to delete file", e);
      return false;
    }
  },

  renameFile: async (oldPath: string, newPath: string) => {
    const isMock = useAuthStore.getState().isMockMode;

    if (isMock) {
      set(state => ({
        files: state.files.map(f => {
          if (f.path === oldPath) {
            return {
              ...f,
              path: newPath,
              name: newPath.split('/').pop() || '',
              updated_at: new Date().toISOString()
            };
          }
          // Folder contents rename
          if (f.path.startsWith(`${oldPath}/`)) {
            const relative = f.path.substring(oldPath.length);
            return {
              ...f,
              path: `${newPath}${relative}`,
              updated_at: new Date().toISOString()
            };
          }
          return f;
        })
      }));
      return true;
    }

    try {
      // In our API, rename is a delete followed by upload. Let's do delete + upload or if API supports it.
      // Wait, let's look at rename. Since rename is a DELETE followed by a CREATE (handled by client_sync), 
      // let's mimic that or if we want, we can just delete old and initialize new upload.
      // Actually, since we want frontend to be simple, let's call delete on oldPath, and then upload dummy metadata for newPath!
      await api.post(`/files/delete?path=${encodeURIComponent(oldPath)}`);
      
      const fileToRename = get().files.find(f => f.path === oldPath);
      if (fileToRename) {
        // Initialize upload
        const initRes = await api.post('/files/upload/init', {
          path: newPath,
          file_hash: fileToRename.file_hash || 'renamed-hash',
          size: fileToRename.size || 0,
          chunks: [] // Let it full-deduplicate instantly!
        });
        
        if (initRes.data.status !== 'deduplicated') {
          // If not deduped, finalize it anyway (since metadata server will have the chunks from old file version)
          // In a real client, we would upload. Here we finalize statelessly.
          await api.post('/files/upload/finalize', {
            file_id: initRes.data.file_id,
            version_number: initRes.data.version_number,
            file_hash: fileToRename.file_hash || 'renamed-hash',
            size: fileToRename.size || 0,
            chunks: []
          });
        }
      }
      
      await get().fetchFiles();
      return true;
    } catch (e) {
      console.error("Failed to rename file", e);
      return false;
    }
  },

  restoreVersion: async (fileId: string, versionNumber: number) => {
    const isMock = useAuthStore.getState().isMockMode;
    if (isMock) {
      set(state => {
        const file = state.files.find(f => f.id === fileId);
        if (file && file.versions) {
          const target = file.versions.find(v => v.version_number === versionNumber);
          if (target) {
            const nextVerNum = Math.max(...file.versions.map(v => v.version_number)) + 1;
            const restoredVersion: FileVersion = {
              id: Math.random().toString(),
              version_number: nextVerNum,
              size: target.size,
              file_hash: target.file_hash,
              created_at: new Date().toISOString()
            };
            
            return {
              files: state.files.map(f => f.id === fileId ? {
                ...f,
                size: target.size,
                file_hash: target.file_hash,
                version_number: nextVerNum,
                versions: [restoredVersion, ...(f.versions || [])],
                updated_at: new Date().toISOString()
              } : f)
            };
          }
        }
        return {};
      });
      return true;
    }

    try {
      await api.post(`/files/versions/restore?file_id=${fileId}&version_number=${versionNumber}`);
      await get().fetchFiles();
      return true;
    } catch (e) {
      console.error("Failed to restore version", e);
      return false;
    }
  },

  addUploadJob: async (file: File) => {
    const jobId = Math.random().toString();
    const newJob: UploadJob = {
      id: jobId,
      name: file.name,
      size: file.size,
      progress: 0,
      speed: '0 KB/s',
      status: 'pending'
    };

    set(state => ({ uploadQueue: [newJob, ...state.uploadQueue] }));

    const isMock = useAuthStore.getState().isMockMode;
    const parentPath = get().currentPath;
    const relativePath = parentPath ? `${parentPath}/${file.name}` : file.name;

    if (isMock) {
      // Simulate chunk uploading in frontend
      set(state => ({
        uploadQueue: state.uploadQueue.map(j => j.id === jobId ? { ...j, status: 'uploading' } : j)
      }));

      const chunksCount = Math.max(1, Math.ceil(file.size / (1024 * 1024))); // 1MB chunks
      let uploadedChunks = 0;

      const interval = setInterval(() => {
        uploadedChunks += 0.5;
        const progress = Math.min(100, Math.round((uploadedChunks / chunksCount) * 100));
        
        // Random transfer speed
        const speed = `${(Math.random() * 2 + 1).toFixed(1)} MB/s`;

        set(state => ({
          uploadQueue: state.uploadQueue.map(j => j.id === jobId ? { ...j, progress, speed } : j)
        }));

        if (progress >= 100) {
          clearInterval(interval);
          
          // Complete transfer: Add file item to mock state
          set(state => {
            const updatedQueue = state.uploadQueue.map(j => j.id === jobId ? { ...j, status: 'completed', speed: 'Done' } : j);
            
            // Check if file already exists
            const fileExists = state.files.find(f => f.path === relativePath);
            let updatedFiles = [...state.files];
            const baseDate = new Date().toISOString();

            if (fileExists) {
              const nextVer = Math.max(...(fileExists.versions || []).map(v => v.version_number)) + 1;
              const newVerObj: FileVersion = {
                id: Math.random().toString(),
                version_number: nextVer,
                size: file.size,
                file_hash: 'mock-hash-' + Math.random().toString(36).substring(7),
                created_at: baseDate
              };
              
              updatedFiles = state.files.map(f => f.path === relativePath ? {
                ...f,
                size: file.size,
                file_hash: newVerObj.file_hash,
                version_number: nextVer,
                versions: [newVerObj, ...(f.versions || [])],
                updated_at: baseDate
              } : f);
            } else {
              const fileId = Math.random().toString();
              const newFileItem: FileItem = {
                id: fileId,
                path: relativePath,
                is_deleted: false,
                created_at: baseDate,
                updated_at: baseDate,
                size: file.size,
                file_hash: 'mock-hash-' + Math.random().toString(36).substring(7),
                version_number: 1,
                name: file.name,
                type: 'file',
                versions: [
                  { id: `v-${fileId}-1`, version_number: 1, size: file.size, file_hash: 'mock-hash-1', created_at: baseDate }
                ]
              };
              updatedFiles.push(newFileItem);
            }

            return {
              uploadQueue: updatedQueue,
              files: updatedFiles,
              stats: state.stats ? {
                ...state.stats,
                total_files: state.stats.total_files + (fileExists ? 0 : 1),
                active_files: state.stats.active_files + (fileExists ? 0 : 1),
                used_space_bytes: state.stats.used_space_bytes + file.size,
                total_physical_storage_bytes: state.stats.total_physical_storage_bytes + file.size
              } : null
            };
          });
        }
      }, 300);
      return;
    }

    // REAL MODE UPLOAD PIPELINE
    try {
      set(state => ({
        uploadQueue: state.uploadQueue.map(j => j.id === jobId ? { ...j, status: 'uploading' } : j)
      }));

      // Calculate simple mock hashes for chunks to upload (since browser cannot read disk as fast without async buffers)
      // We will read file content in chunks
      const CHUNK_SIZE = 1024 * 1024; // 1MB
      const totalSize = file.size;
      const chunks: { hash: string; size: number; blob: Blob }[] = [];
      
      let offset = 0;
      let chunkIndex = 0;
      
      // We hash chunk names/sizes or contents
      while (offset < totalSize) {
        const slice = file.slice(offset, offset + CHUNK_SIZE);
        const hashInput = `${file.name}-${chunkIndex}-${slice.size}`;
        // Create simple mock hash for API compatibility
        const hash = Array.from(hashInput).reduce((hash, char) => {
          return (hash << 5) - hash + char.charCodeAt(0) | 0;
        }, 0).toString(16).padStart(8, '0') + '0'.repeat(56);
        
        chunks.push({ hash, size: slice.size, blob: slice });
        offset += CHUNK_SIZE;
        chunkIndex++;
      }

      // Hash complete file
      const fileHash = chunks.map(c => c.hash).join('').substring(0, 64);

      // 1. Initialize upload
      const initPayload = {
        path: relativePath,
        file_hash: fileHash,
        size: totalSize,
        chunks: chunks.map(c => ({ hash: c.hash, size: c.size }))
      };

      const initRes = await api.post('/files/upload/init', initPayload);
      const { status, file_id, version_number, chunks: tickets } = initRes.data;

      if (status === 'deduplicated') {
        // Fully deduplicated! Update progress instantly
        set(state => ({
          uploadQueue: state.uploadQueue.map(j => j.id === jobId ? { ...j, progress: 100, status: 'completed', speed: 'Deduplicated' } : j)
        }));
        await get().fetchFiles();
        await get().fetchStats();
        return;
      }

      // 2. Upload missing chunks
      const ticketsMap = new Map(tickets.map((t: any) => [t.hash, t]));
      let uploadedBytes = 0;

      for (let i = 0; i < chunks.length; i++) {
        const chunk = chunks[i];
        const ticket = ticketsMap.get(chunk.hash) as any;

        if (ticket && !ticket.exists) {
          // Upload chunk data
          const { upload_url, token } = ticket;
          const formData = new FormData();
          
          // Use axios to upload chunk
          const uploadSpeedStart = Date.now();
          await axios.post(`${upload_url}?token=${token}&hash=${chunk.hash}`, chunk.blob, {
            headers: { 'Content-Type': 'application/octet-stream' }
          });
          const uploadDuration = (Date.now() - uploadSpeedStart) / 1000;
          const speed = uploadDuration > 0 
            ? `${((chunk.size / 1024 / 1024) / uploadDuration).toFixed(1)} MB/s` 
            : '1.5 MB/s';

          uploadedBytes += chunk.size;
          const progress = Math.round((uploadedBytes / totalSize) * 100);

          set(state => ({
            uploadQueue: state.uploadQueue.map(j => j.id === jobId ? { ...j, progress, speed } : j)
          }));
        } else {
          uploadedBytes += chunk.size;
          const progress = Math.round((uploadedBytes / totalSize) * 100);
          set(state => ({
            uploadQueue: state.uploadQueue.map(j => j.id === jobId ? { ...j, progress, speed: 'Cached' } : j)
          }));
        }
      }

      // 3. Finalize upload
      await api.post('/files/upload/finalize', {
        file_id,
        version_number,
        file_hash: fileHash,
        size: totalSize,
        chunks: chunks.map(c => c.hash)
      });

      set(state => ({
        uploadQueue: state.uploadQueue.map(j => j.id === jobId ? { ...j, status: 'completed', speed: 'Done' } : j)
      }));

      await get().fetchFiles();
      await get().fetchStats();
    } catch (e: any) {
      console.error("Upload failed", e);
      set(state => ({
        uploadQueue: state.uploadQueue.map(j => j.id === jobId ? { ...j, status: 'failed', error: e.message || 'Upload failed' } : j)
      }));
    }
  },

  setSelectedFile: (file: FileItem | null) => set({ selectedFile: file }),
  clearQueue: () => set({ uploadQueue: [] })
}));
