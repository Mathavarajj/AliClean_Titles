import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowLeft, CalendarDays, Check, Clock, Gauge, Loader2, Sparkles, XCircle } from "lucide-react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import logoAsset from "@/assets/aliclean-logo.png";
import { cancelPlan } from "@/lib/subscription.functions";
import { useSubscriptionStatus } from "@/lib/useSubscriptionStatus";
import { useAuth } from "@/lib/auth-context";
import { usePaddle } from "@/lib/paddle-provider";
import { getPaddleConfig } from "@/lib/paddle-config.functions";

export const Route = createFileRoute("/_authenticated/manage-plan")({
  head: () => ({
    meta: [
      { title: "Manage Plan — AliClean" },
      { name: "description", content: "View your current AliClean subscription, usage, and switch plans." },
      { property: "og:title", content: "Manage Plan — AliClean" },
      { property: "og:description", content: "Manage your AliClean subscription and usage." },
    ],
  }),
  component: ManagePlanPage,
});

type PricingCard = {
  id: "starter" | "pro" | "premium";
  name: string;
  price: string;
  titles: number;
  features: string[];
  highlight?: boolean;
};

const PRICING: PricingCard[] = [
  {
    id: "starter",
    name: "Starter",
    price: "$12",
    titles: 1000,
    features: ["Up to 1000 titles / month", "Bulk CSV upload", "PDF, Docs & CSV export"],
  },
  {
    id: "pro",
    name: "Pro",
    price: "$29",
    titles: 5000,
    features: ["Up to 5000 titles / month", "Bulk CSV upload", "PDF, Docs & CSV export"],
  },
  {
    id: "premium",
    name: "Premium",
    price: "$59",
    titles: 20000,
    features: ["Up to 20000 titles / month", "Bulk CSV upload", "PDF, Docs & CSV export"],
  },
];

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

function daysUntil(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const ms = new Date(iso).getTime() - Date.now();
  return Math.max(0, Math.ceil(ms / (1000 * 60 * 60 * 24)));
}

function ManagePlanPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const sub = useSubscriptionStatus();
  const { openCheckout, ready: paddleReady } = usePaddle();
  const fetchConfig = useServerFn(getPaddleConfig);
  const [upgradingId, setUpgradingId] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [priceIds, setPriceIds] = useState<Record<string, string>>({});
  const cancelFn = useServerFn(cancelPlan);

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

  async function handleUpgrade(planId: PricingCard["id"], planName: string) {
    const priceId = priceIds[planId];
    if (!priceId) {
      toast.error("Paddle price ID not configured for this plan");
      return;
    }
    if (!paddleReady) {
      toast.error("Paddle checkout is still initializing");
      return;
    }
    setUpgradingId(planId);
    try {
      openCheckout(priceId, {
        customerEmail: user?.email,
        customData: { user_id: user?.id, plan_id: planId },
        successUrl: `${window.location.origin}/dashboard?upgrade=success`,
      });
      toast.success("Checkout opened", {
        description: `Complete payment to switch to the ${planName} plan.`,
      });
    } catch (err) {
      console.error(err);
      toast.error(err instanceof Error ? err.message : "Failed to open checkout");
    } finally {
      setUpgradingId(null);
    }
  }

  async function handleCancel() {
    if (!window.confirm("Cancel your subscription? You'll keep access until the current period ends.")) return;
    setCancelling(true);
    try {
      await cancelFn();
      await sub.refresh();
      toast.success("Subscription cancellation scheduled");
    } catch (err) {
      console.error(err);
      toast.error(err instanceof Error ? err.message : "Failed to cancel subscription");
    } finally {
      setCancelling(false);
    }
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border/60 bg-background/80 backdrop-blur sticky top-0 z-30">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2">
            <img src={logoAsset} alt="AliClean logo" className="h-9 w-9 rounded-lg object-cover" />
            <span className="font-semibold tracking-tight">AliClean</span>
          </Link>
          <button
            onClick={() => navigate({ to: "/dashboard" })}
            className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-3 py-1.5 text-xs font-medium text-muted-foreground transition hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to dashboard
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="mb-6 flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-primary" />
          <h1 className="text-2xl font-semibold tracking-tight">Your subscription</h1>
        </div>
        <p className="mb-8 text-sm text-muted-foreground">
          Full details of your current plan and usage. Switch plans anytime.
        </p>

        {sub.loading || !sub.subscription ? (
          <div className="grid place-items-center rounded-2xl border border-border bg-card py-20">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <ManagePlanBody
            sub={sub}
            priceIds={priceIds}
            upgradingId={upgradingId}
            cancelling={cancelling}
            onUpgrade={handleUpgrade}
            onCancel={handleCancel}
          />
        )}
      </main>
    </div>
  );
}

function ManagePlanBody({
  sub,
  upgradingId,
  cancelling,
  onUpgrade,
  onCancel,
}: {
  sub: ReturnType<typeof useSubscriptionStatus>;
  priceIds: Record<string, string>;
  upgradingId: string | null;
  cancelling: boolean;
  onUpgrade: (id: PricingCard["id"], name: string) => void;
  onCancel: () => void;
}) {
  const subscription = sub.subscription!;
  const isExpired = sub.isExpired || subscription.status === "expired";
  const currentPlanId = isExpired ? null : subscription.plan_id;
  const currentPlanName = subscription.plan_id;
  const isTrial = currentPlanName == "trial";
  const endDate = isTrial ? subscription.trial_ends_at : subscription.current_period_end;
  const daysLeft = daysUntil(endDate);
  const usagePct = sub.usageLimit > 0 ? Math.min(100, Math.round((sub.usageUsed / sub.usageLimit) * 100)) : 0;

  return (
    <>
      {isExpired && (
        <div className="mb-4 flex items-start gap-2 rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm">
          <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
          <div>
            <p className="font-semibold text-destructive">
              Your {isTrial ? "free trial" : `${currentPlanName} plan`} expired on {formatDate(endDate)}
            </p>
            <p className="mt-0.5 text-muted-foreground">
              You have no active plan. Choose a plan below to continue cleaning titles.
            </p>
          </div>
        </div>
      )}

      <div
        className={`rounded-2xl border p-5 ${
          isExpired ? "border-destructive/30 bg-destructive/5" : "border-primary/30 bg-primary/5"
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p
              className={`text-xs font-medium uppercase tracking-wide ${
                isExpired ? "text-destructive" : "text-primary"
              }`}
            >
              Current plan
            </p>
            <div className="mt-1 flex items-center gap-2">
              <h3 className="text-2xl font-semibold capitalize tracking-tight">
                {isExpired ? "No active plan" : currentPlanName}
              </h3>
              <span
                className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                  isExpired
                    ? "bg-destructive/15 text-destructive"
                    : isTrial
                      ? "bg-amber-500/15 text-amber-700"
                      : "bg-success/15 text-success"
                }`}
              >
                {isExpired ? "Expired" : isTrial ? "Trial" : subscription.status}
              </span>
            </div>
          </div>
          {daysLeft !== null && !isExpired && (
            <div className="text-right">
              <p className="text-xs text-muted-foreground">{isTrial ? "Trial ends in" : "Renews in"}</p>
              <p className="text-lg font-semibold">
                {daysLeft} day{daysLeft === 1 ? "" : "s"}
              </p>
            </div>
          )}
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-border/60 bg-background p-3">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <CalendarDays className="h-3.5 w-3.5" />
              {isTrial ? "Trial started" : "Period started"}
            </div>
            <p className="mt-1 text-sm font-medium">{formatDate(subscription.plan_period_start_at)}</p>
          </div>
          <div className="rounded-xl border border-border/60 bg-background p-3">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Clock className="h-3.5 w-3.5" />
              {isExpired ? "Expired on" : isTrial ? "Trial ends" : "Renews on"}
            </div>
            <p className="mt-1 text-sm font-medium">{formatDate(endDate)}</p>
          </div>
          <div className="rounded-xl border border-border/60 bg-background p-3">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Gauge className="h-3.5 w-3.5" />
              Plan limit
            </div>
            <p className="mt-1 text-sm font-medium">{sub.usageLimit.toLocaleString()} titles</p>
          </div>
        </div>

        <div className="mt-4">
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground">Usage this period</span>
            <span className="font-medium">
              {subscription.titles_cleaned_this_period.toLocaleString()} / {sub.usageLimit.toLocaleString()} titles
              <span className="ml-1 text-muted-foreground">({sub.usageRemaining.toLocaleString()} remaining)</span>
            </span>
          </div>
          <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-secondary">
            <div
              className={`h-full transition-all ${
                usagePct >= 90 ? "bg-destructive" : usagePct >= 70 ? "bg-amber-500" : "bg-success"
              }`}
              style={{ width: `${usagePct}%` }}
            />
          </div>
        </div>
      </div>

      <div className="mt-8">
        <h4 className="text-sm font-semibold">{isExpired || isTrial ? "Choose a plan" : "Switch plan"}</h4>
        <div className="mt-3 grid gap-4 md:grid-cols-3">
          {PRICING.map((plan) => {
            const isCurrent = plan.id === currentPlanId;
            const isBusy = upgradingId === plan.id;
            return (
              <div
                key={plan.id}
                className={`relative flex flex-col rounded-2xl border bg-card p-5 transition ${
                  isCurrent
                    ? "border-primary ring-2 ring-primary/30 shadow-(--shadow-elegant)"
                    : plan.highlight
                      ? "border-primary/40"
                      : "border-border"
                }`}
              >
                {isCurrent && (
                  <span className="absolute -top-2.5 left-4 rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-primary-foreground">
                    Current
                  </span>
                )}

                <p className="text-sm font-medium text-muted-foreground">{plan.name}</p>
                <div className="mt-2 flex items-baseline gap-1">
                  <span className="text-3xl font-semibold tracking-tight">{plan.price}</span>
                  <span className="text-sm text-muted-foreground">/month</span>
                </div>
                <ul className="mt-4 space-y-2 text-sm">
                  {plan.features.map((f) => (
                    <li key={f} className="flex items-start gap-2">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
                <div className="mt-5 flex-1" />
                <button
                  onClick={() => onUpgrade(plan.id, plan.name)}
                  disabled={isCurrent || isBusy || upgradingId !== null}
                  className={`inline-flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-60 ${
                    isCurrent
                      ? "border border-primary/40 bg-primary/10 text-primary"
                      : plan.highlight
                        ? "bg-primary text-primary-foreground hover:opacity-90"
                        : "border border-border bg-background text-foreground hover:bg-secondary"
                  }`}
                >
                  {isBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {isCurrent ? "Current Plan" : isBusy ? "Updating..." : "Upgrade"}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}
