'use client';

import { SessionProvider, useSession } from "next-auth/react";
import type { Session } from "next-auth";
import { useEffect } from "react";
import { configureProgressScope, getLastProgressAccount } from "@/db";
import { requestCloudSync } from "@/lib/sync";
import { useUIStore } from "@/store/uiStore";

function ProgressConnection() {
  const { data, status } = useSession();
  const account = data?.user?.id ?? null;
  const setOnline = useUIStore((state) => state.setOnline);

  useEffect(() => {
    const connect = () => {
      setOnline(navigator.onLine);
      if (!navigator.onLine) configureProgressScope(getLastProgressAccount());
      else if (status !== 'loading') {
        configureProgressScope(account);
        if (account) requestCloudSync();
      }
    };
    const sync = () => { if (account) requestCloudSync(); };
    connect();
    const fallback = status === 'loading' ? setTimeout(() => {
      configureProgressScope(getLastProgressAccount());
    }, 4000) : undefined;
    window.addEventListener('online', connect);
    window.addEventListener('offline', connect);
    window.addEventListener('focus', sync);
    return () => {
      clearTimeout(fallback);
      window.removeEventListener('online', connect);
      window.removeEventListener('offline', connect);
      window.removeEventListener('focus', sync);
    };
  }, [account, status, setOnline]);

  return null;
}

export function AuthProvider({
  children,
  session,
}: {
  children: React.ReactNode;
  session?: Session | null;
}) {
  return <SessionProvider session={session}><ProgressConnection />{children}</SessionProvider>;
}
