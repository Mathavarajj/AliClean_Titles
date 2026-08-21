import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { supabase } from "@/integrations/supabase/client";
import { getSubscriptionStatus } from "@/lib/subscription.functions";

export type SubscriptionRecord = {
  user_id: string;
  plan_id: string;
  status: string;
  plan_period_start_at: string;
  trial_ends_at: string | null;
  current_period_end: string | null;
  titles_cleaned_this_period: number;
  updated_at: string;
  plan_cancel: boolean;
};

export type SubscriptionStatus = {
  loading: boolean;
  error: string | null;
  isAllowedToUpload: boolean;
  isExpired: boolean;
  usageRemaining: number;

  usageUsed: number;
  usageLimit: number;
  planDetails: { id: string; name: string } | null;
  isTrial: boolean;
  trialExpired: boolean;
  periodExpired: boolean;
  limitExceeded: boolean;
  status: string;
  periodStart: string;
  periodEnd: string | null;
  trialEndsAt: string | null;
  subscription: SubscriptionRecord | null;
  refresh: () => Promise<void>;
};

type LoadedSubscriptionStatus = Omit<SubscriptionStatus, "loading" | "error" | "refresh">;

export function useSubscriptionStatus(): SubscriptionStatus {
  const { user, loading: authLoading } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<LoadedSubscriptionStatus | null>(null);

  const load = useCallback(async () => {
    if (!user) {
      setStatus(null);
      setLoading(false);
      return;
    }

    // Only call the protected server fn when a live token actually exists,
    // otherwise the request 401s (e.g. right after sign-out or token expiry).
    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData.session?.access_token) {
      setStatus(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const data = await getSubscriptionStatus();
      setStatus(data);
    } catch (err) {
      setStatus(null);
      const message = err instanceof Error ? err.message : "Failed to load subscription";
      setError(message);
      if (/Unauthorized|Invalid or expired token/i.test(message)) {
        // Stale/invalid session — clear it so the app returns to /login instead of crashing.
        await supabase.auth.signOut({ scope: "local" }).catch(() => {});
      }
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (authLoading) return;
    void load();
  }, [authLoading, load]);

  if (!status) {
    return {
      loading: loading || authLoading,
      error,
      isAllowedToUpload: false,
      isExpired: false,
      usageRemaining: 0,


      usageUsed: 0,
      usageLimit: 0,
      planDetails: null,
      isTrial: false,
      trialExpired: false,
      periodExpired: false,
      limitExceeded: false,
      status: "",
      periodStart: new Date().toISOString(),
      periodEnd: null,
      trialEndsAt: null,
      subscription: null,
      refresh: load,
    };
  }

  return {
    loading,
    error,
    ...status,
    refresh: load,
  };
}
