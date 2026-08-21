import { useEffect, useMemo, useState } from "react";
import { Check, Sparkles, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { usePaddle } from "@/lib/paddle-provider";
import { getPaddleConfig } from "@/lib/paddle-config.functions";

type Plan = {
  id: string;
  name: string;
  max_titles_clean: number;
  price_monthly_cents: number;
  trial_days: number;
};

type Subscription = {
  user_id: string;
  plan_id: string;
  status: string;
  plan_period_start_at: string;
  trial_ends_at: string | null;
  current_period_end: string | null;
  titles_cleaned_this_period: number;
};

const PAID_ORDER = ["starter", "pro", "premium"];

function formatPrice(cents: number) {
  if (!cents) return "Free";
  const dollars = cents / 100;
  return `$${dollars % 1 === 0 ? dollars.toFixed(0) : dollars.toFixed(2)}`;
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function addOneMonth(iso: string) {
  const d = new Date(iso);
  d.setMonth(d.getMonth() + 1);
  return d.toISOString();
}

export function UpgradePricing() {
  const { user } = useAuth();
  const { openCheckout, ready: paddleReady } = usePaddle();
  const fetchConfig = useServerFn(getPaddleConfig);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [loading, setLoading] = useState(true);
  const [upgrading, setUpgrading] = useState<string | null>(null);
  const [priceIds, setPriceIds] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    (async () => {
      setLoading(true);
      const [{ data: planData, error: planErr }, { data: subData, error: subErr }] =
        await Promise.all([
          supabase.from("plans").select("*").order("price_monthly_cents", { ascending: true }),
          supabase
            .from("user_subscriptions")
            .select("*")
            .eq("user_id", user.id)
            .maybeSingle(),
        ]);

      if (cancelled) return;
      if (planErr) toast.error("Couldn't load plans");
      if (subErr) toast.error("Couldn't load your subscription");
      setPlans((planData ?? []) as Plan[]);
      setSubscription((subData ?? null) as Subscription | null);
      setLoading(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [user]);

  const paidPlans = useMemo(
    () =>
      plans
        .filter((p) => PAID_ORDER.includes(p.id))
        .sort((a, b) => PAID_ORDER.indexOf(a.id) - PAID_ORDER.indexOf(b.id)),
    [plans],
  );

  const currentPlanId = subscription?.plan_id ?? null;
  const currentPlan = plans.find((p) => p.id === currentPlanId) ?? null;
  const isTrial = currentPlanId === "trial";

  useEffect(() => {
    let cancelled = false;
    fetchConfig()
      .then((config) => {
        if (!cancelled) setPriceIds(config.priceIds);
      })
      .catch((err) => {
        console.error(err);
        toast.error("Checkout configuration failed to load");
      });
    return () => {
      cancelled = true;
    };
  }, [fetchConfig]);

  async function handleUpgrade(planId: string) {
    const priceId = priceIds[planId];
    if (!priceId) {
      toast.error("Paddle price ID not configured for this plan");
      return;
    }
    if (!paddleReady) {
      toast.error("Paddle checkout is still initializing");
      return;
    }
    setUpgrading(planId);
    try {
      openCheckout(priceId, {
        customerEmail: user?.email,
        customData: { user_id: user?.id, plan_id: planId },
        successUrl: `${window.location.origin}/dashboard?upgrade=success`,
      });
      await new Promise((r) => setTimeout(r, 400));
    } finally {
      setUpgrading(null);
    }
  }

  if (loading) {
    return (
      <div className="mx-auto flex max-w-6xl items-center justify-center py-12 text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin" />
      </div>
    );
  }

  return (
    <section className="mx-auto max-w-6xl px-4 pt-4 pb-16 sm:px-6">
      {/* Current plan / Trial banner */}
      {isTrial ? (
        <div className="mb-8 flex flex-col gap-3 rounded-2xl border border-primary/30 bg-gradient-to-br from-primary/10 to-transparent p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-semibold">You're on the free trial</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Upgrade to Pro to unlock higher monthly limits and keep cleaning
                without interruption.
              </p>
            </div>
          </div>
          <button
            onClick={() => handleUpgrade("pro")}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition hover:opacity-90"
          >
            Upgrade to Pro
          </button>
        </div>
      ) : currentPlan && subscription ? (
        <div className="mb-8 rounded-2xl border border-border bg-card p-5">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Current Plan
              </p>
              <p className="mt-1 text-lg font-semibold">{currentPlan.name}</p>
            </div>
            <div className="text-sm text-muted-foreground">
              Renews{" "}
              <span className="font-medium text-foreground">
                {formatDate(
                  subscription.current_period_end ??
                    addOneMonth(subscription.plan_period_start_at),
                )}
              </span>
            </div>
          </div>
        </div>
      ) : null}

      {/* Pricing grid */}
      <div>
        <h2 className="text-2xl font-semibold tracking-tight">Pricing</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Simple monthly plans. Cancel anytime.
        </p>

        <div className="mt-6 grid gap-5 md:grid-cols-3">
          {paidPlans.map((plan) => {
            const isCurrent = plan.id === currentPlanId;
            const highlight = plan.id === "pro";
            return (
              <div
                key={plan.id}
                className={`relative flex flex-col rounded-2xl border bg-card p-6 transition ${
                  highlight
                    ? "border-primary/40 shadow-[var(--shadow-elegant)]"
                    : "border-border"
                }`}
              >
                {highlight && (
                  <span className="absolute -top-3 left-6 rounded-full bg-primary px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-primary-foreground">
                    Most Popular
                  </span>
                )}
                <div>
                  <p className="text-sm font-medium text-muted-foreground">
                    {plan.name}
                  </p>
                  <div className="mt-2 flex items-baseline gap-1">
                    <span className="text-3xl font-semibold tracking-tight">
                      {formatPrice(plan.price_monthly_cents)}
                    </span>
                    <span className="text-sm text-muted-foreground">/month</span>
                  </div>
                </div>

                <ul className="mt-5 space-y-2 text-sm">
                  <li className="flex items-start gap-2">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                    <span>
                      Up to{" "}
                      <span className="font-medium">
                        {plan.max_titles_clean.toLocaleString()}
                      </span>{" "}
                      titles / month
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                    <span>AI-polished titles + regex cleanup</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                    <span>CSV & XML export</span>
                  </li>
                </ul>

                <div className="mt-6 flex-1" />
                <button
                  onClick={() => handleUpgrade(plan.id)}
                  disabled={isCurrent || upgrading === plan.id}
                  className={`inline-flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-60 ${
                    highlight
                      ? "bg-primary text-primary-foreground hover:opacity-90"
                      : "border border-border bg-background text-foreground hover:bg-secondary"
                  }`}
                >
                  {upgrading === plan.id && (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  )}
                  {isCurrent ? "Current Plan" : "Select Plan"}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
