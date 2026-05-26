import React, { useEffect } from 'react';
import { useAuthStore } from './store/useAuthStore';
import { useUIStore } from './store/useUIStore';
import { useWebSocket } from './hooks/useWebSocket';
import { AuthPage } from './components/auth/AuthPage';
import { DashboardLayout } from './components/layout/DashboardLayout';
import { DashboardView } from './components/dashboard/DashboardView';
import { FileExplorerView } from './components/explorer/FileExplorerView';
import { AnalyticsView } from './components/analytics/AnalyticsView';
import { SettingsView } from './components/settings/SettingsView';
import { ToastContainer } from './components/ui/ToastContainer';
import { RefreshCw } from 'lucide-react';

const App: React.FC = () => {
  const { isAuthenticated, initialize, isLoading } = useAuthStore();
  const { currentView } = useUIStore();
  
  // Initialize WebSocket sync listener (handles both mock events and real backend broadcasts)
  useWebSocket();

  useEffect(() => {
    initialize();
  }, [initialize]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-dark-400">
        <div className="flex flex-col items-center gap-3">
          <RefreshCw className="w-8 h-8 text-brand-500 animate-spin" />
          <span className="text-sm font-semibold text-gray-500 dark:text-gray-400">Connecting to CloudBox cluster...</span>
        </div>
      </div>
    );
  }

  return (
    <>
      {isAuthenticated ? (
        <DashboardLayout>
          {currentView === 'dashboard' && <DashboardView />}
          {currentView === 'explorer' && <FileExplorerView />}
          {currentView === 'analytics' && <AnalyticsView />}
          {currentView === 'settings' && <SettingsView />}
        </DashboardLayout>
      ) : (
        <AuthPage />
      )}
      
      {/* Toast Notification Container */}
      <ToastContainer />
    </>
  );
};

export default App;
