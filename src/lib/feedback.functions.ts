import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const feedbackSchema = z.object({
  category: z.enum(["feature_request", "bug_report", "general"]),
  message: z.string().trim().min(1, "Message cannot be empty").max(2000, "Message is too long"),
  rating: z.number().int().min(1).max(5).nullable().optional(),
});

export type FeedbackInput = z.infer<typeof feedbackSchema>;

export const submitFeedback = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: FeedbackInput) => feedbackSchema.parse(data))
  .handler(async ({ data, context }) => {
    const { supabase, userId, claims } = context;

    const { data: userResult } = await supabase.auth.getUser();
    const email = userResult?.user?.email ?? (claims as { email?: string } | null)?.email ?? null;

    const { error } = await supabase.from("feedback").insert({
      user_id: userId,
      email: email,
      category: data.category,
      message: data.message,
      rating: data.rating ?? null,
    });

    if (error) throw new Error(error.message);

    return { ok: true as const };
  });
