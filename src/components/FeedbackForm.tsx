import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, MessageSquare, Star, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { submitFeedback, type FeedbackInput } from "@/lib/feedback.functions";
import { cn } from "@/lib/utils";

const CATEGORIES: { value: FeedbackInput["category"]; label: string }[] = [
  { value: "feature_request", label: "Feature Request" },
  { value: "bug_report", label: "Bug Report" },
  { value: "general", label: "General" },
];

const MAX_LENGTH = 2000;

export function FeedbackForm({
  onSuccess,
  variant = "card",
}: {
  onSuccess?: () => void;
  variant?: "card" | "plain";
}) {
  const send = useServerFn(submitFeedback);
  const [category, setCategory] = useState<FeedbackInput["category"]>("general");
  const [message, setMessage] = useState("");
  const [rating, setRating] = useState<number | null>(null);
  const [hovered, setHovered] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = message.trim();
    if (!trimmed) {
      toast.error("Please write a short message before submitting.");
      return;
    }
    if (trimmed.length > MAX_LENGTH) {
      toast.error(`Message must be under ${MAX_LENGTH} characters.`);
      return;
    }

    setSubmitting(true);
    try {
      await send({ data: { category, message: trimmed, rating } });
      toast.success("Thanks for your feedback!", {
        description: "We read every message and use it to improve AliClean.",
      });
      setMessage("");
      setRating(null);
      setCategory("general");
      onSuccess?.();
    } catch (err) {
      toast.error("Couldn't send your feedback", {
        description: err instanceof Error ? err.message : "Please try again in a moment.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const form = (
    <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="feedback-category">Category</Label>
          <Select
            value={category}
            onValueChange={(v) => setCategory(v as FeedbackInput["category"])}
            disabled={submitting}
          >
            <SelectTrigger id="feedback-category" className="w-full sm:w-64">
              <SelectValue placeholder="Choose a category" />
            </SelectTrigger>
            <SelectContent>
              {CATEGORIES.map((c) => (
                <SelectItem key={c.value} value={c.value}>
                  {c.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="feedback-message">Message</Label>
            <span className="text-xs text-muted-foreground">
              {message.trim().length}/{MAX_LENGTH}
            </span>
          </div>
          <Textarea
            id="feedback-message"
            value={message}
            onChange={(e) => setMessage(e.target.value.slice(0, MAX_LENGTH))}
            placeholder="Describe your idea or the issue you ran into…"
            rows={5}
            disabled={submitting}
            className="resize-y"
          />
        </div>

        <div className="space-y-2">
          <Label>Rating (optional)</Label>
          <div className="flex items-center gap-1" role="radiogroup" aria-label="Star rating">
            {[1, 2, 3, 4, 5].map((star) => {
              const active = (hovered ?? rating ?? 0) >= star;
              return (
                <button
                  key={star}
                  type="button"
                  role="radio"
                  aria-checked={rating === star}
                  aria-label={`${star} star${star > 1 ? "s" : ""}`}
                  disabled={submitting}
                  onMouseEnter={() => setHovered(star)}
                  onMouseLeave={() => setHovered(null)}
                  onClick={() => setRating(rating === star ? null : star)}
                  className="rounded-md p-1 transition hover:bg-secondary disabled:opacity-50"
                >
                  <Star
                    className={cn(
                      "h-5 w-5 transition",
                      active ? "fill-amber-400 text-amber-400" : "text-muted-foreground/50",
                    )}
                  />
                </button>
              );
            })}
            {rating !== null && (
              <button
                type="button"
                onClick={() => setRating(null)}
                className="ml-2 text-xs text-muted-foreground underline-offset-2 hover:underline"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        <Button type="submit" disabled={submitting || !message.trim()} className="w-full sm:w-auto">
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Sending…
            </>
          ) : (
            <>
              <Send className="h-4 w-4" />
              Submit feedback
            </>
          )}
        </Button>
      </form>
  );

  if (variant === "plain") return form;

  return (
    <section className="rounded-xl border border-border bg-card p-5 sm:p-6">
      <div className="mb-5 flex items-start gap-3">
        <span className="rounded-lg bg-primary/10 p-2 text-primary">
          <MessageSquare className="h-4 w-4" />
        </span>
        <div>
          <h2 className="text-base font-semibold text-foreground">Send feedback</h2>
          <p className="text-sm text-muted-foreground">
            Tell us what's working, what's broken, or what you'd like next.
          </p>
        </div>
      </div>
      {form}
    </section>
  );
}
