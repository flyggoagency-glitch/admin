"use client";
import dynamic from "next/dynamic";

const ClientPortalView = dynamic(() => import("./ClientPortalView"), { ssr: false });

export default function Page() {
  return <ClientPortalView />;
}
