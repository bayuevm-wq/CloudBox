import { create } from 'zustand';
import { SyncEvent } from '../types';

interface SyncState {
  status: 'connected' | 'disconnected' | 'connecting';
  syncEvents: SyncEvent[];
  
  setStatus: (status: 'connected' | 'disconnected' | 'connecting') => void;
  addEvent: (action: SyncEvent['action'], path: string, version: number, hash: string) => void;
  clearEvents: () => void;
}

export const useSyncStore = create<SyncState>((set) => ({
  status: 'disconnected',
  syncEvents: [],

  setStatus: (status) => set({ status }),
  
  addEvent: (action, path, version, hash) => {
    const newEvent: SyncEvent = {
      id: Math.round(Math.random() * 100000),
      action,
      path,
      version,
      file_hash: hash,
      timestamp: new Date().toLocaleTimeString()
    };
    
    set(state => ({
      syncEvents: [newEvent, ...state.syncEvents].slice(0, 50) // keep last 50 events
    }));
  },

  clearEvents: () => set({ syncEvents: [] })
}));
