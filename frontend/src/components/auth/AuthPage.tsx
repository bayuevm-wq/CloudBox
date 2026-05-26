import React, { useState } from 'react';
import { useAuthStore } from '../../store/useAuthStore';
import { useToastStore } from '../../store/useToastStore';
import { Cloud, Lock, Mail, User as UserIcon, ArrowRight, RefreshCw, Key } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

export const AuthPage: React.FC = () => {
  const { login, register, isLoading, error, clearError, isMockMode, setMockMode } = useAuthStore();
  const { addToast } = useToastStore();
  
  const [isLogin, setIsLogin] = useState(true);
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password.trim()) {
      addToast('Please fill in all required fields', 'error');
      return;
    }

    if (!isLogin) {
      if (!email.trim()) {
        addToast('Email is required', 'error');
        return;
      }
      if (password !== confirmPassword) {
        addToast('Passwords do not match', 'error');
        return;
      }
      if (password.length < 6) {
        addToast('Password must be at least 6 characters', 'error');
        return;
      }
      
      const success = await register(username.trim(), email.trim(), password);
      if (success) {
        addToast(`Welcome ${username}! Account created.`, 'success');
      }
    } else {
      const success = await login(username.trim(), password);
      if (success) {
        addToast(`Welcome back, ${username}!`, 'success');
      }
    }
  };

  const toggleAuthMode = () => {
    setIsLogin(!isLogin);
    clearError();
    setPassword('');
    setConfirmPassword('');
  };

  return (
    <div className="relative min-h-screen flex items-center justify-center bg-gray-50 dark:bg-dark-400 overflow-hidden px-4">
      {/* Abstract Background Blobs */}
      <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-brand-500/10 dark:bg-brand-500/5 rounded-full blur-3xl" />
      <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-indigo-500/10 dark:bg-indigo-500/5 rounded-full blur-3xl" />

      {/* Floating Demo Mode Switch */}
      <div className="absolute top-5 right-5 z-20">
        <button
          onClick={() => {
            setMockMode(!isMockMode);
            addToast(isMockMode ? 'Connected to live coordinator API' : 'Switched to offline Demo Mode', 'info');
          }}
          className={`flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-full border shadow-sm transition
            ${isMockMode 
              ? 'bg-amber-500/15 border-amber-500/25 text-amber-600 dark:text-amber-400 hover:bg-amber-500/25' 
              : 'bg-emerald-500/15 border-emerald-500/25 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/25'}`}
        >
          <span className={`w-2 h-2 rounded-full ${isMockMode ? 'bg-amber-500' : 'bg-emerald-500'} animate-pulse`} />
          {isMockMode ? 'Demo Mode Active' : 'Live API Active'}
        </button>
      </div>

      <div className="relative w-full max-w-md z-10 space-y-6">
        
        {/* Brand Logo */}
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="flex items-center justify-center w-12 h-12 rounded-2xl bg-gradient-to-tr from-brand-600 to-indigo-500 text-white shadow-xl shadow-brand-500/25">
            <Cloud className="w-7 h-7 animate-pulse-slow" />
          </div>
          <div>
            <h2 className="text-2xl font-bold text-gray-900 dark:text-white leading-none">CloudBox</h2>
            <p className="text-xs text-gray-400 dark:text-gray-500 font-semibold tracking-wider uppercase mt-1">Distributed File Storage</p>
          </div>
        </div>

        {/* Card Form */}
        <motion.div
          layout
          className="glass-panel border border-white/15 dark:border-white/5 shadow-2xl rounded-2xl p-8 max-w-sm w-full mx-auto"
        >
          <h3 className="text-lg font-bold text-gray-800 dark:text-white mb-6">
            {isLogin ? 'Sign In' : 'Create Account'}
          </h3>

          {/* Backend Error Alert */}
          {error && (
            <div className="p-3 mb-4 rounded-xl bg-rose-50 dark:bg-rose-950/20 border border-rose-200/20 text-rose-500 text-xs font-semibold">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            
            {/* Username Input */}
            <div className="space-y-1">
              <label className="text-xs font-semibold text-gray-500 dark:text-gray-400">Username</label>
              <div className="relative">
                <UserIcon className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  type="text"
                  required
                  placeholder="Enter username..."
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full pl-9 pr-3 py-2.5 text-sm glass-input"
                />
              </div>
            </div>

            {/* Email Input (only on Register) */}
            {!isLogin && (
              <div className="space-y-1">
                <label className="text-xs font-semibold text-gray-500 dark:text-gray-400">Email Address</label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input
                    type="email"
                    required
                    placeholder="Enter email..."
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full pl-9 pr-3 py-2.5 text-sm glass-input"
                  />
                </div>
              </div>
            )}

            {/* Password Input */}
            <div className="space-y-1">
              <div className="flex justify-between items-center">
                <label className="text-xs font-semibold text-gray-500 dark:text-gray-400">Password</label>
                {isLogin && (
                  <button type="button" className="text-[10px] text-brand-500 hover:underline font-semibold">
                    Forgot Password?
                  </button>
                )}
              </div>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  type="password"
                  required
                  placeholder="Enter password..."
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-9 pr-3 py-2.5 text-sm glass-input"
                />
              </div>
            </div>

            {/* Confirm Password Input (only on Register) */}
            {!isLogin && (
              <div className="space-y-1">
                <label className="text-xs font-semibold text-gray-500 dark:text-gray-400">Confirm Password</label>
                <div className="relative">
                  <Key className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input
                    type="password"
                    required
                    placeholder="Repeat password..."
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full pl-9 pr-3 py-2.5 text-sm glass-input"
                  />
                </div>
              </div>
            )}

            {/* Submit Button */}
            <button
              type="submit"
              disabled={isLoading}
              className="flex items-center justify-center gap-2 w-full py-3 rounded-xl bg-brand-500 hover:bg-brand-600 disabled:opacity-50 text-white font-semibold text-sm shadow-lg shadow-brand-500/25 transition active:scale-[0.98] mt-2"
            >
              {isLoading ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  {isLogin ? 'Sign In' : 'Sign Up'}
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          {/* Footer toggle */}
          <div className="text-center mt-6">
            <button
              onClick={toggleAuthMode}
              className="text-xs font-semibold text-gray-500 dark:text-gray-400 hover:text-brand-500 transition"
            >
              {isLogin ? "Don't have an account? Sign Up" : 'Already have an account? Sign In'}
            </button>
          </div>

        </motion.div>
      </div>
    </div>
  );
};
