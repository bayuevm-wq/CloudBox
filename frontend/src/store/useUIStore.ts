import { create } from 'zustand';

export type ActiveView = 'dashboard' | 'explorer' | 'analytics' | 'settings';

interface UIState {
  currentView: ActiveView;
  isSidebarOpen: boolean;
  searchQuery: string;
  theme: 'light' | 'dark';
  
  setCurrentView: (view: ActiveView) => void;
  toggleSidebar: () => void;
  setSidebarOpen: (isOpen: boolean) => void;
  setSearchQuery: (query: string) => void;
  toggleTheme: () => void;
}

export const useUIStore = create<UIState>((set) => {
  // Sync default theme with local storage
  const savedTheme = localStorage.getItem('dropbox_theme') as 'light' | 'dark' | null;
  const systemTheme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  const activeTheme = savedTheme || systemTheme;
  
  if (activeTheme === 'dark') {
    document.documentElement.classList.add('dark');
    document.body.classList.add('dark');
  } else {
    document.documentElement.classList.remove('dark');
    document.body.classList.remove('dark');
  }

  return {
    currentView: 'dashboard',
    isSidebarOpen: false,
    searchQuery: '',
    theme: activeTheme,
    
    setCurrentView: (view) => set({ currentView: view }),
    toggleSidebar: () => set((state) => ({ isSidebarOpen: !state.isSidebarOpen })),
    setSidebarOpen: (isOpen) => set({ isSidebarOpen: isOpen }),
    setSearchQuery: (query) => set({ searchQuery: query }),
    toggleTheme: () => set((state) => {
      const nextTheme = state.theme === 'light' ? 'dark' : 'light';
      localStorage.setItem('dropbox_theme', nextTheme);
      
      if (nextTheme === 'dark') {
        document.documentElement.classList.add('dark');
        document.body.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
        document.body.classList.remove('dark');
      }
      
      return { theme: nextTheme };
    })
  };
});
