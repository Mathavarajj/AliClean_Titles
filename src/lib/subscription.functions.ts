import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  cancelUserPlan,
  consumeTitlesForUser,
  getSubscriptionStatusForUser,
  upgradeUserPlan,
} from "@/lib/subscription.server";

export const getSubscriptionStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => getSubscriptionStatusForUser(context.userId));

export const consumeTitles = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ count: z.number().int().min(1) }).parse(data))
  .handler(async ({ context, data }) => consumeTitlesForUser(context.userId, data.count));

export const upgradePlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) =>
    z.object({ planId: z.enum(["starter", "pro", "premium"]) }).parse(data),
  )
  .handler(async ({ context, data }) => upgradeUserPlan(context.userId, data.planId));

export const cancelPlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => cancelUserPlan(context.userId));
