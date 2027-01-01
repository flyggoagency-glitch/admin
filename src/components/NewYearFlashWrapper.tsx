"use client";
import dynamic from 'next/dynamic';
const NewYearFlash = dynamic(() => import('./NewYearFlash').then(m => m.NewYearFlash), { ssr: false });
export function NewYearFlashWrapper() {
  return <NewYearFlash />;
}
