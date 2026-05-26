export interface User {
  id: string;
  username: string;
  email: string;
}

export interface FileVersion {
  id: string;
  version_number: number;
  size: number;
  file_hash: string;
  created_at: string;
}

export interface FileItem {
  id: string;
  path: string;
  is_deleted: boolean;
  created_at: string;
  updated_at: string;
  size?: number;
  file_hash?: string;
  version_number?: number;
  versions?: FileVersion[];
  // Calculated properties
  name: string;
  type: 'file' | 'folder';
}

export interface UploadJob {
  id: string;
  name: string;
  size: number;
  progress: number; // 0 to 100
  speed: string; // e.g. "1.2 MB/s"
  status: 'pending' | 'uploading' | 'completed' | 'failed';
  error?: string;
}

export interface StorageStats {
  total_users: number;
  total_files: number;
  active_files: number;
  deleted_files: number;
  total_chunks: number;
  deduplicated_chunks: number;
  total_physical_storage_bytes: number;
  active_nodes: number;
  used_space_bytes: number;
  total_capacity_bytes: number;
}

export interface SyncEvent {
  id: number;
  action: 'CREATE' | 'UPDATE' | 'DELETE' | 'RENAME';
  path: string;
  version: number;
  file_hash: string;
  timestamp: string;
}
