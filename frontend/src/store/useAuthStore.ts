import { create } from 'zustand';
import { User } from '../types';
import { api, checkBackendHealth } from '../services/api';

interface AuthState {
  token: string | null;
  user: User | null;
  isAuthenticated: boolean;
  isBackendOnline: boolean;
  isMockMode: boolean;
  isLoading: boolean;
  error: string | null;
  
  initialize: () => Promise<void>;
  setMockMode: (mode: boolean) => void;
  login: (username: string, password: string) => Promise<boolean>;
  register: (username: string, email: string, password: string) => Promise<boolean>;
  logout: () => void;
  clearError: () => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  token: localStorage.getItem('dropbox_token'),
  user: JSON.parse(localStorage.getItem('dropbox_user') || 'null'),
  isAuthenticated: !!localStorage.getItem('dropbox_token'),
  isBackendOnline: false,
  isMockMode: true, // Default to mock mode until healthcheck confirms online
  isLoading: false,
  error: null,

  initialize: async () => {
    set({ isLoading: true });
    const isOnline = await checkBackendHealth();
    
    // If backend is online, we can use real mode if we have a token
    const token = localStorage.getItem('dropbox_token');
    const user = JSON.parse(localStorage.getItem('dropbox_user') || 'null');
    
    set({
      isBackendOnline: isOnline,
      isMockMode: !isOnline, // Auto-enable mock mode if server is offline
      isAuthenticated: !!token && isOnline,
      token: isOnline ? token : null,
      user: isOnline ? user : null,
      isLoading: false
    });
  },

  setMockMode: (mode: boolean) => {
    set({ isMockMode: mode });
    if (mode) {
      // Setup mock user
      const mockUser = { id: 'mock-uuid-1234', username: 'DemoUser', email: 'demo@dropbox.local' };
      localStorage.setItem('dropbox_token', 'mock-token-abcde');
      localStorage.setItem('dropbox_user', JSON.stringify(mockUser));
      set({ token: 'mock-token-abcde', user: mockUser, isAuthenticated: true, error: null });
    } else {
      // Clear mock and force login if backend is online
      localStorage.removeItem('dropbox_token');
      localStorage.removeItem('dropbox_user');
      set({ token: null, user: null, isAuthenticated: false });
    }
  },

  login: async (username, password) => {
    set({ isLoading: true, error: null });
    
    if (get().isMockMode) {
      // Simulate slow networking
      await new Promise(r => setTimeout(r, 600));
      const mockUser: User = { id: 'mock-uuid-1234', username, email: `${username}@local.dev` };
      localStorage.setItem('dropbox_token', 'mock-token-abcde');
      localStorage.setItem('dropbox_user', JSON.stringify(mockUser));
      set({ token: 'mock-token-abcde', user: mockUser, isAuthenticated: true, isLoading: false });
      return true;
    }

    try {
      const res = await api.post('/auth/login', { username, password });
      const { access_token, user_id } = res.data;
      
      const loggedUser: User = { id: user_id, username, email: `${username}@dropbox.com` };
      localStorage.setItem('dropbox_token', access_token);
      localStorage.setItem('dropbox_user', JSON.stringify(loggedUser));
      
      set({
        token: access_token,
        user: loggedUser,
        isAuthenticated: true,
        isLoading: false
      });
      return true;
    } catch (e: any) {
      const msg = e.response?.data?.detail || 'Invalid username or password';
      set({ error: msg, isLoading: false });
      return false;
    }
  },

  register: async (username, email, password) => {
    set({ isLoading: true, error: null });

    if (get().isMockMode) {
      await new Promise(r => setTimeout(r, 800));
      const mockUser: User = { id: 'mock-uuid-1234', username, email };
      localStorage.setItem('dropbox_token', 'mock-token-abcde');
      localStorage.setItem('dropbox_user', JSON.stringify(mockUser));
      set({ token: 'mock-token-abcde', user: mockUser, isAuthenticated: true, isLoading: false });
      return true;
    }

    try {
      const res = await api.post('/auth/register', { username, email, password });
      const { access_token, user_id } = res.data;
      
      const newUser: User = { id: user_id, username, email };
      localStorage.setItem('dropbox_token', access_token);
      localStorage.setItem('dropbox_user', JSON.stringify(newUser));
      
      set({
        token: access_token,
        user: newUser,
        isAuthenticated: true,
        isLoading: false
      });
      return true;
    } catch (e: any) {
      const msg = e.response?.data?.detail || 'Username or email already registered';
      set({ error: msg, isLoading: false });
      return false;
    }
  },

  logout: () => {
    localStorage.removeItem('dropbox_token');
    localStorage.removeItem('dropbox_user');
    set({ token: null, user: null, isAuthenticated: false, error: null });
  },

  clearError: () => set({ error: null })
}));
