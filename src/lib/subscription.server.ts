import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

type SubscriptionRow = Database["public"]["Tables"]["user_subscriptions"]["Row"];
type PlanRow = Pick<Database["public"]["Tables"]["plans"]["Row"], "id" | "name" | "max_titles_clean">;

export type SubscriptionStatusData = {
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
  subscription: {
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
};

export type ConsumeTitlesResult = {
  allowed: boolean;
  reason: string | null;
  remaining: number;
  plan_id: string;
  max_titles_clean: number;
  consumed?: number;
};

export type UpgradePlanResult = {
  plan_id: string;
  plan_name: string;
  status: string;
  current_period_end: string | null;
};

export async function upgradeUserPlan(userId: string, planId: string): Promise<UpgradePlanResult> {
  const admin = createAdminClient();

  const { data: plan, error: planError } = await admin
    .from("plans")
    .select("id, name, max_titles_clean")
    .eq("id", planId)
    .maybeSingle();

  if (planError || !plan) {
    throw new Error(planError?.message ?? `Plan '${planId}' not found`);
  }
  if (plan.id === "trial") {
    throw new Error("Cannot downgrade to trial");
  }

  await getOrInitSubscription(admin, userId);

  const now = new Date();
  const periodEnd = new Date(now);
  periodEnd.setMonth(periodEnd.getMonth() + 1);

  const { data: updated, error: updateError } = await admin
    .from("user_subscriptions")
    .update({
      plan_id: plan.id,
      status: "active",
      plan_period_start_at: now.toISOString(),
      current_period_end: periodEnd.toISOString(),
      titles_cleaned_this_period: 0,
      trial_ends_at: null,
      plan_cancel: false,
      updated_at: now.toISOString(),
    } as never)
    .eq("user_id", userId)
    .select("*")
    .single();

  if (updateError || !updated) {
    throw new Error(updateError?.message ?? "Failed to update subscription");
  }

  return {
    plan_id: plan.id,
    plan_name: plan.name,
    status: updated.status,
    current_period_end: updated.current_period_end,
  };
}

function isNewSupabaseApiKey(value: string): boolean {
  return value.startsWith("sb_publishable_") || value.startsWith("sb_secret_");
}

function createSupabaseFetch(supabaseKey: string): typeof fetch {
  return (input, init) => {
    const headers = new Headers(
      typeof Request !== "undefined" && input instanceof Request ? input.headers : undefined,
    );

    if (init?.headers) {
      new Headers(init.headers).forEach((value, key) => headers.set(key, value));
    }

    if (isNewSupabaseApiKey(supabaseKey) && headers.get("Authorization") === `Bearer ${supabaseKey}`) {
      headers.delete("Authorization");
    }

    headers.set("apikey", supabaseKey);
    return fetch(input, { ...init, headers });
  };
}

function createAdminClient() {
  const SUPABASE_URL = process.env.MY_SUPABASE_URL || process.env.SUPABASE_URL;
  const SUPABASE_SERVICE_ROLE_KEY =
    process.env.MY_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error("Backend server configuration is missing.");
  }

  return createClient<Database>(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    global: { fetch: createSupabaseFetch(SUPABASE_SERVICE_ROLE_KEY) },
    auth: {
      storage: undefined,
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

function computeAllowance(sub: SubscriptionRow, plan: PlanRow): SubscriptionStatusData {
  const now = Date.now();
  const isTrial = sub.plan_id === "trial";
  const isExpiredStatus = sub.status === "expired";
  const statusOk = isTrial
    ? sub.status === "active" || sub.status === "trialing"
    : sub.status === "active";
  const trialExpired =
    isTrial && (!sub.trial_ends_at || now >= new Date(sub.trial_ends_at).getTime());
  const fallbackPeriodEnd = new Date(sub.plan_period_start_at);
  fallbackPeriodEnd.setMonth(fallbackPeriodEnd.getMonth() + 1);
  const periodEnd = sub.current_period_end
    ? new Date(sub.current_period_end).getTime()
    : fallbackPeriodEnd.getTime();
  const periodExpired = !isTrial && now >= periodEnd;
  const usageRemaining = Math.max(plan.max_titles_clean - sub.titles_cleaned_this_period, 0);
  const limitExceeded = usageRemaining <= 0;
  const windowOk = isTrial ? !trialExpired : !periodExpired;

  return {
    isAllowedToUpload: statusOk && windowOk && !limitExceeded && !isExpiredStatus,
    isExpired: isExpiredStatus || trialExpired || periodExpired,
    usageRemaining,
    usageUsed: sub.titles_cleaned_this_period,
    usageLimit: plan.max_titles_clean,
    planDetails: { id: plan.id, name: plan.name },
    isTrial,
    trialExpired,
    periodExpired,
    limitExceeded,
    status: sub.status,
    periodStart: sub.plan_period_start_at,
    periodEnd: sub.current_period_end,
    trialEndsAt: sub.trial_ends_at,
    subscription: {
      user_id: sub.user_id,
      plan_id: sub.plan_id,
      status: sub.status,
      plan_period_start_at: sub.plan_period_start_at,
      trial_ends_at: sub.trial_ends_at,
      current_period_end: sub.current_period_end,
      titles_cleaned_this_period: sub.titles_cleaned_this_period,
      updated_at: sub.updated_at,
      plan_cancel: (sub as SubscriptionRow & { plan_cancel?: boolean }).plan_cancel ?? false,
    },
  };
}


export async function getSubscriptionStatusForUser(userId: string): Promise<SubscriptionStatusData> {
  const admin = createAdminClient();
  const sub = await getOrInitSubscription(admin, userId);
  const { data: planData, error: planError } = await admin
    .from("plans")
    .select("id, name, max_titles_clean")
    .eq("id", sub.plan_id)
    .maybeSingle();

  if (planError || !planData) {
    throw new Error(planError?.message ?? "Failed to load plan");
  }

  return computeAllowance(sub, planData as PlanRow);
}

export async function consumeTitlesForUser(userId: string, count: number): Promise<ConsumeTitlesResult> {
  if (!Number.isInteger(count) || count < 1) {
    throw new Error("count must be >= 1");
  }

  const admin = createAdminClient();
  const sub = await getOrInitSubscription(admin, userId);
  const { data: planData, error: planError } = await admin
    .from("plans")
    .select("id, name, max_titles_clean")
    .eq("id", sub.plan_id)
    .maybeSingle();

  if (planError || !planData) {
    throw new Error(planError?.message ?? "Failed to load plan");
  }

  const plan = planData as PlanRow;
  const allowance = computeAllowance(sub, plan);

  if (!allowance.isAllowedToUpload) {
    const reason =
      allowance.trialExpired
        ? "trial_expired"
        : allowance.periodExpired
          ? "period_expired"
          : allowance.limitExceeded
            ? "limit_exceeded"
            : "inactive";

    return {
      allowed: false,
      reason,
      remaining: allowance.usageRemaining,
      plan_id: sub.plan_id,
      max_titles_clean: plan.max_titles_clean,
    };
  }

  if (sub.titles_cleaned_this_period + count > plan.max_titles_clean) {
    return {
      allowed: false,
      reason: "limit_exceeded",
      remaining: Math.max(plan.max_titles_clean - sub.titles_cleaned_this_period, 0),
      plan_id: sub.plan_id,
      max_titles_clean: plan.max_titles_clean,
    };
  }

  const newUsed = sub.titles_cleaned_this_period + count;
  const { error: updateError } = await admin
    .from("user_subscriptions")
    .update({ titles_cleaned_this_period: newUsed, updated_at: new Date().toISOString() })
    .eq("user_id", userId);

  if (updateError) {
    throw new Error(updateError.message);
  }

  return {
    allowed: true,
    reason: null,
    consumed: count,
    remaining: plan.max_titles_clean - newUsed,
    plan_id: sub.plan_id,
    max_titles_clean: plan.max_titles_clean,
  };
}

async function getOrInitSubscription(
  admin: ReturnType<typeof createAdminClient>,
  userId: string,
): Promise<SubscriptionRow> {
  const { data: existing, error: existingError } = await admin
    .from("user_subscriptions")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();

  if (existingError) {
    throw new Error(existingError.message);
  }

  if (existing) {
    const row = existing as SubscriptionRow;
    const now = Date.now();
    const endIso = row.plan_id === "trial" ? row.trial_ends_at : row.current_period_end;
    const reachedEnd = !!endIso && now >= new Date(endIso).getTime();

    if (reachedEnd && row.status !== "expired") {
      const { data: expired, error: expireError } = await admin
        .from("user_subscriptions")
        .update({ status: "expired", updated_at: new Date().toISOString() })
        .eq("user_id", userId)
        .select("*")
        .single();

      if (expireError || !expired) {
        throw new Error(expireError?.message ?? "Failed to expire subscription");
      }
      return expired as SubscriptionRow;
    }

    return row;
  }


  const { data: trialPlan, error: trialPlanError } = await admin
    .from("plans")
    .select("id, trial_days")
    .eq("id", "trial")
    .maybeSingle();

  if (trialPlanError || !trialPlan) {
    throw new Error(trialPlanError?.message ?? "Trial plan is missing");
  }

  const now = new Date();
  const trialEndsAt = new Date(now);
  trialEndsAt.setDate(trialEndsAt.getDate() + (trialPlan.trial_days || 7));

  const { data: created, error: createError } = await admin
    .from("user_subscriptions")
    .insert({
      user_id: userId,
      plan_id: "trial",
      status: "trialing",
      plan_period_start_at: now.toISOString(),
      trial_ends_at: trialEndsAt.toISOString(),
      current_period_end: trialEndsAt.toISOString(),
      titles_cleaned_this_period: 0,
    })
    .select("*")
    .single();

  if (createError || !created) {
    throw new Error(createError?.message ?? "Failed to create trial subscription");
  }

  return created as SubscriptionRow;
}

export type CancelPlanResult = {
  plan_cancel: boolean;
  current_period_end: string | null;
};

export async function cancelUserPlan(userId: string): Promise<CancelPlanResult> {
  const admin = createAdminClient();
  await getOrInitSubscription(admin, userId);

  const { data: updated, error } = await admin
    .from("user_subscriptions")
    .update({ plan_cancel: true, updated_at: new Date().toISOString() } as never)
    .eq("user_id", userId)
    .select("*")
    .single();

  if (error || !updated) {
    throw new Error(error?.message ?? "Failed to cancel subscription");
  }

  return {
    plan_cancel: (updated as SubscriptionRow & { plan_cancel?: boolean }).plan_cancel ?? true,
    current_period_end: updated.current_period_end,
  };
}