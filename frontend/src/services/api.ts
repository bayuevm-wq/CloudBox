import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000/api/v1';

export const api = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor to inject JWT token
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('dropbox_token');
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor for session expiration
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (error.response?.status === 401) {
      // Clear storage and logout if unauthorized
      localStorage.removeItem('dropbox_token');
      localStorage.removeItem('dropbox_user');
      // Trigger a page reload or store redirect if needed
    }
    return Promise.reject(error);
  }
);

// Health check helper to check if backend is online
export const checkBackendHealth = async (): Promise<boolean> => {
  try {
    // Ping root URL (http://localhost:8000)
    await axios.get(API_URL.replace('/api/v1', ''), { timeout: 2000 });
    return true;
  } catch (e) {
    return false;
  }
};
