"use client";

import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { AlertCircle, CheckCircle2, Info, AlertTriangle, X } from 'lucide-react';
import { cn } from '@/lib/utils';

export type AlertType = 'info' | 'error' | 'success' | 'warning';

export interface AlertOptions {
  title?: string;
  message: string;
  type?: AlertType;
  confirmText?: string;
}

export interface ConfirmOptions {
  title?: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  isDestructive?: boolean;
  type?: 'info' | 'warning' | 'danger';
}

interface ModalContextType {
  showAlert: (options: string | AlertOptions) => Promise<void>;
  showConfirm: (options: string | ConfirmOptions) => Promise<boolean>;
}

const ModalContext = createContext<ModalContextType | undefined>(undefined);

export function CustomModalProvider({ children }: { children: React.ReactNode }) {
  // Alert State
  const [alertState, setAlertState] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    type: AlertType;
    confirmText: string;
    resolve?: () => void;
  }>({
    isOpen: false,
    title: '',
    message: '',
    type: 'info',
    confirmText: 'OK',
  });

  // Confirm State
  const [confirmState, setConfirmState] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    confirmText: string;
    cancelText: string;
    isDestructive: boolean;
    resolve?: (value: boolean) => void;
  }>({
    isOpen: false,
    title: '',
    message: '',
    confirmText: 'Confirm',
    cancelText: 'Cancel',
    isDestructive: false,
  });

  const showAlert = useCallback((options: string | AlertOptions): Promise<void> => {
    return new Promise((resolve) => {
      if (typeof options === 'string') {
        const lower = options.toLowerCase();
        let derivedType: AlertType = 'info';
        if (lower.includes('fail') || lower.includes('error') || lower.includes('cannot') || lower.includes('denied')) {
          derivedType = 'error';
        } else if (lower.includes('success') || lower.includes('completed') || lower.includes('saved')) {
          derivedType = 'success';
        } else if (lower.includes('warn') || lower.includes('required') || lower.includes('please')) {
          derivedType = 'warning';
        }

        setAlertState({
          isOpen: true,
          title: derivedType === 'error' ? 'Error' : derivedType === 'success' ? 'Success' : 'Notice',
          message: options,
          type: derivedType,
          confirmText: 'OK',
          resolve,
        });
      } else {
        setAlertState({
          isOpen: true,
          title: options.title || (options.type === 'error' ? 'Error' : options.type === 'success' ? 'Success' : 'Notice'),
          message: options.message,
          type: options.type || 'info',
          confirmText: options.confirmText || 'OK',
          resolve,
        });
      }
    });
  }, []);

  const showConfirm = useCallback((options: string | ConfirmOptions): Promise<boolean> => {
    return new Promise((resolve) => {
      if (typeof options === 'string') {
        const isDestr = options.toLowerCase().includes('delete') || options.toLowerCase().includes('clear') || options.toLowerCase().includes('remove');
        setConfirmState({
          isOpen: true,
          title: isDestr ? 'Confirm Action' : 'Please Confirm',
          message: options,
          confirmText: isDestr ? 'Delete' : 'Confirm',
          cancelText: 'Cancel',
          isDestructive: isDestr,
          resolve,
        });
      } else {
        setConfirmState({
          isOpen: true,
          title: options.title || (options.isDestructive ? 'Confirm Action' : 'Please Confirm'),
          message: options.message,
          confirmText: options.confirmText || (options.isDestructive ? 'Delete' : 'Confirm'),
          cancelText: options.cancelText || 'Cancel',
          isDestructive: options.isDestructive ?? (options.type === 'danger'),
          resolve,
        });
      }
    });
  }, []);

  // Intercept native window.alert so absolutely zero native popups appear anywhere
  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.alert = (message?: any) => {
        showAlert(String(message ?? ''));
      };
    }
  }, [showAlert]);

  const closeAlert = () => {
    if (alertState.resolve) {
      alertState.resolve();
    }
    setAlertState((prev) => ({ ...prev, isOpen: false, resolve: undefined }));
  };

  const handleConfirmDecision = (result: boolean) => {
    if (confirmState.resolve) {
      confirmState.resolve(result);
    }
    setConfirmState((prev) => ({ ...prev, isOpen: false, resolve: undefined }));
  };

  return (
    <ModalContext.Provider value={{ showAlert, showConfirm }}>
      {children}

      {/* Custom Alert Modal */}
      <AnimatePresence>
        {alertState.isOpen && (
          <div className="fixed inset-0 z-[100000] flex items-center justify-center p-4 bg-background/80 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              transition={{ duration: 0.15 }}
              className="bg-card border border-border rounded-2xl p-6 w-full max-w-sm shadow-2xl relative text-center"
            >
              <div className="flex justify-center mb-3">
                {alertState.type === 'error' && (
                  <div className="w-12 h-12 rounded-full bg-red-100 dark:bg-red-950/50 text-red-600 dark:text-red-400 flex items-center justify-center">
                    <AlertCircle className="w-6 h-6" />
                  </div>
                )}
                {alertState.type === 'warning' && (
                  <div className="w-12 h-12 rounded-full bg-amber-100 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                    <AlertTriangle className="w-6 h-6" />
                  </div>
                )}
                {alertState.type === 'success' && (
                  <div className="w-12 h-12 rounded-full bg-emerald-100 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                )}
                {alertState.type === 'info' && (
                  <div className="w-12 h-12 rounded-full bg-blue-100 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                    <Info className="w-6 h-6" />
                  </div>
                )}
              </div>

              <h3 className="text-lg font-bold text-foreground mb-1.5">{alertState.title}</h3>
              <p className="text-sm text-muted-foreground whitespace-pre-wrap break-words mb-6 leading-relaxed">
                {alertState.message}
              </p>

              <button
                type="button"
                onClick={closeAlert}
                autoFocus
                className="w-full bg-foreground text-background hover:opacity-90 font-semibold py-2.5 px-4 rounded-xl text-sm transition-opacity"
              >
                {alertState.confirmText}
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Custom Confirm Modal */}
      <AnimatePresence>
        {confirmState.isOpen && (
          <div className="fixed inset-0 z-[100000] flex items-center justify-center p-4 bg-background/80 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              transition={{ duration: 0.15 }}
              className="bg-card border border-border rounded-2xl p-6 w-full max-w-sm shadow-2xl relative text-center"
            >
              <div className="flex justify-center mb-3">
                {confirmState.isDestructive ? (
                  <div className="w-12 h-12 rounded-full bg-red-100 dark:bg-red-950/50 text-red-600 dark:text-red-400 flex items-center justify-center">
                    <AlertTriangle className="w-6 h-6" />
                  </div>
                ) : (
                  <div className="w-12 h-12 rounded-full bg-blue-100 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                    <Info className="w-6 h-6" />
                  </div>
                )}
              </div>

              <h3 className="text-lg font-bold text-foreground mb-1.5">{confirmState.title}</h3>
              <p className="text-sm text-muted-foreground whitespace-pre-wrap break-words mb-6 leading-relaxed">
                {confirmState.message}
              </p>

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => handleConfirmDecision(false)}
                  className="flex-1 px-4 py-2.5 rounded-xl border border-border text-foreground hover:bg-secondary/60 text-sm font-semibold transition-colors"
                >
                  {confirmState.cancelText}
                </button>
                <button
                  type="button"
                  onClick={() => handleConfirmDecision(true)}
                  autoFocus
                  className={cn(
                    "flex-1 px-4 py-2.5 rounded-xl text-sm font-semibold transition-opacity hover:opacity-90",
                    confirmState.isDestructive
                      ? "bg-red-600 text-white"
                      : "bg-foreground text-background"
                  )}
                >
                  {confirmState.confirmText}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </ModalContext.Provider>
  );
}

export function useModal() {
  const context = useContext(ModalContext);
  if (!context) {
    throw new Error('useModal must be used within a CustomModalProvider');
  }
  return context;
}
