"use client";
import dynamic from 'next/dynamic';

const GlobalAuthGuard = dynamic(() => import('./GlobalAuthGuard').then(m => m.GlobalAuthGuard), { ssr: false });

export function GlobalAuthGuardWrapper() {
  return <GlobalAuthGuard />;
}
