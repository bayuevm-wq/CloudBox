import { useEffect, useRef } from 'react';
import { useAuthStore } from '../store/useAuthStore';
import { useFileStore } from '../store/useFileStore';
import { useSyncStore } from '../store/useSyncStore';
import { useToastStore } from '../store/useToastStore';

export const useWebSocket = () => {
  const { token, isMockMode, user } = useAuthStore();
  const { fetchFiles, fetchStats } = useFileStore();
  const { setStatus, addEvent } = useSyncStore();
  const { addToast } = useToastStore();
  
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<number | null>(null);
  
  useEffect(() => {
    // 1. MOCK MODE WEBSOCKET EMULATION
    if (isMockMode) {
      if (token) {
        setStatus('connected');
        
        // Emulate background sync updates every 45 seconds to make the UI look alive
        const mockSyncInterval = setInterval(() => {
          const mockActions: ('CREATE' | 'UPDATE' | 'DELETE')[] = ['CREATE', 'UPDATE', 'DELETE'];
          const action = mockActions[Math.floor(Math.random() * mockActions.length)];
          
          let path = '';
          const randomName = `incoming_report_${Math.floor(Math.random() * 90 + 10)}`;
          
          if (action === 'DELETE') {
            const files = useFileStore.getState().files;
            if (files.length > 0) {
              path = files[Math.floor(Math.random() * files.length)].path;
            } else {
              return;
            }
          } else {
            path = `documents/${randomName}.pdf`;
          }

          addEvent(action, path, 1, 'mock-hash-ws-' + Math.random().toString(36).substring(8));
          addToast(`Device Sync: ${action} event received for ${path.split('/').pop()}`, 'success');

          // Trigger simulated database update in fileStore
          const store = useFileStore.getState();
          if (action === 'DELETE') {
            store.deleteFile(path);
          } else {
            // Mock-insert file
            const newFile = {
              id: Math.random().toString(),
              path,
              is_deleted: false,
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
              size: 1024 * 1024 * 1.5,
              file_hash: 'mock-ws-hash',
              version_number: 1,
              name: path.split('/').pop() || '',
              type: 'file' as const
            };
            store.setState(state => ({ files: [...state.files, newFile] }));
          }
        }, 45000);

        return () => {
          clearInterval(mockSyncInterval);
        };
      } else {
        setStatus('disconnected');
        return;
      }
    }

    // 2. REAL WEBSOCKET CONNECTION
    if (!token) {
      setStatus('disconnected');
      return;
    }

    const connect = () => {
      setStatus('connecting');
      const wsUrl = import.meta.env.VITE_WS_URL || 'ws://localhost:8000/api/v1';
      const ws = new WebSocket(`${wsUrl}/files/sync/ws?token=${token}`);
      wsRef.current = ws;

      ws.onopen = () => {
        setStatus('connected');
        addToast('Connected to live sync server', 'success');
        // Fetch fresh state on connection
        fetchFiles();
        fetchStats();
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.event === 'sync') {
            const { action, path, version, file_hash } = data;
            
            // Log sync event in store
            addEvent(action, path, version, file_hash);
            addToast(`File ${action.toLowerCase()}d: ${path.split('/').pop()}`, 'info');
            
            // Refresh files and statistics
            fetchFiles();
            fetchStats();
          }
        } catch (e) {
          console.error("Error parsing WebSocket message", e);
        }
      };

      ws.onclose = (e) => {
        setStatus('disconnected');
        if (e.code !== 1000) {
          // Reconnect after 5 seconds if not closed cleanly
          reconnectTimeoutRef.current = window.setTimeout(() => {
            connect();
          }, 5000);
        }
      };

      ws.onerror = () => {
        setStatus('disconnected');
        ws.close();
      };
    };

    connect();

    return () => {
      if (wsRef.current) {
        wsRef.current.close(1000);
      }
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
    };
  }, [token, isMockMode, fetchFiles, fetchStats, setStatus, addEvent, addToast]);
};
