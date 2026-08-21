import { Loader2, Sparkles } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { useSubscriptionStatus } from "@/lib/useSubscriptionStatus";

export function UpgradeHeaderButton({ compact = false }: { compact?: boolean }) {
  const sub = useSubscriptionStatus();

  if (sub.loading || !sub.subscription) {
    return (
      <div className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-border bg-background sm:w-auto sm:px-3">
        <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const isTrial = sub.subscription.plan_id === "trial";
  const buttonLabel = isTrial ? "Upgrade" : "Manage Plan";

  return (
    <Link
      to="/manage-plan"
      title={buttonLabel}
      aria-label={buttonLabel}
      className={
        isTrial
          ? "inline-flex h-8 w-8 items-center justify-center gap-1.5 rounded-md bg-primary text-xs font-semibold text-primary-foreground transition hover:opacity-90 sm:w-auto sm:px-3"
          : "inline-flex h-8 w-8 items-center justify-center gap-1.5 rounded-md border border-border bg-background text-xs font-medium text-foreground transition hover:bg-secondary sm:w-auto sm:px-3"
      }
    >
      <Sparkles className="h-3.5 w-3.5" />
      <span className={compact ? "hidden sm:inline" : ""}>{buttonLabel}</span>
    </Link>

  );
}

