"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import type { ActorRole } from "@/lib/types";

export interface ClientAuthIdentity {
  id: string;
  label: string;
  email: string;
  role: ActorRole;
  actorId: string;
  scopedTenantId: string | null;
}

interface AuthContextValue {
  identity: ClientAuthIdentity | null;
  loading: boolean;
  authenticated: boolean;
  needsInitialAdmin: boolean;
  authStatusError: string | null;
  refreshAuth: () => Promise<ClientAuthIdentity | null>;
  logout: () => Promise<void>;
  authFetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
}

const AuthCtx = createContext<AuthContextValue | null>(null);

export function AuthContextProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [identity, setIdentity] = useState<ClientAuthIdentity | null>(null);
  const [loading, setLoading] = useState(true);
  const [needsInitialAdmin, setNeedsInitialAdmin] = useState(false);
  const [authStatusError, setAuthStatusError] = useState<string | null>(null);

  const refreshAuth = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", {
        credentials: "same-origin",
        cache: "no-store",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNeedsInitialAdmin(false);
        setAuthStatusError(
          typeof data?.message === "string"
            ? data.message
            : "Authentication service unavailable."
        );
        setIdentity(null);
        return null;
      }
      setAuthStatusError(null);
      setNeedsInitialAdmin(Boolean(data?.needsInitialAdmin));
      if (data?.authenticated && data.user) {
        const nextIdentity: ClientAuthIdentity = {
          id: data.user.actorId,
          label: data.user.actorName,
          email: data.user.actorEmail ?? "",
          role: data.user.role,
          actorId: data.user.actorId,
          scopedTenantId: data.user.scopedTenantId ?? null,
        };
        setIdentity(nextIdentity);
        return nextIdentity;
      }
      setIdentity(null);
      return null;
    } catch {
      setAuthStatusError("Unable to reach authentication service.");
      setIdentity(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshAuth();
  }, [refreshAuth]);

  const logout = useCallback(async () => {
    await fetch("/api/auth/logout", {
      method: "POST",
      credentials: "same-origin",
    }).catch(() => {});
    setIdentity(null);
    await refreshAuth();
  }, [refreshAuth]);

  const authFetch = useCallback(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      return fetch(input, {
        ...init,
        credentials: "same-origin",
      });
    },
    []
  );

  return (
    <AuthCtx.Provider
      value={{
        identity,
        loading,
        authenticated: Boolean(identity),
        needsInitialAdmin,
        authStatusError,
        refreshAuth,
        logout,
        authFetch,
      }}
    >
      {children}
    </AuthCtx.Provider>
  );
}

export function useRazorbillAuth() {
  const ctx = useContext(AuthCtx);
  if (!ctx) {
    throw new Error("useRazorbillAuth must be used inside AuthContextProvider");
  }
  return ctx;
}
