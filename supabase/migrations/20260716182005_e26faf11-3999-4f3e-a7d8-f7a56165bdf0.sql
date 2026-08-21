
-- Align plans schema: rename price_cents -> price_monthly_cents, add trial_days
ALTER TABLE public.plans RENAME COLUMN price_cents TO price_monthly_cents;
ALTER TABLE public.plans ADD COLUMN IF NOT EXISTS trial_days integer NOT NULL DEFAULT 0;

UPDATE public.plans SET trial_days = 7 WHERE id = 'trial';

-- Align user_subscriptions: add status and current_period_end
ALTER TABLE public.user_subscriptions
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS current_period_end timestamp with time zone;

-- Backfill current_period_end for existing rows
UPDATE public.user_subscriptions
   SET current_period_end = COALESCE(
     current_period_end,
     CASE WHEN plan_id = 'trial' THEN trial_ends_at
          ELSE plan_period_start_at + interval '1 month'
     END
   );

-- Recreate get_or_init_subscription using new fields
CREATE OR REPLACE FUNCTION public.get_or_init_subscription()
 RETURNS public.user_subscriptions
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  uid uuid := auth.uid();
  sub public.user_subscriptions;
  trial_plan public.plans;
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT * INTO sub FROM public.user_subscriptions WHERE user_id = uid;
  IF NOT FOUND THEN
    SELECT * INTO trial_plan FROM public.plans WHERE id = 'trial';
    INSERT INTO public.user_subscriptions (
      user_id, plan_id, status, plan_period_start_at, trial_ends_at, current_period_end
    )
    VALUES (
      uid, 'trial', 'trialing', now(),
      now() + make_interval(days => COALESCE(trial_plan.trial_days, 7)),
      now() + make_interval(days => COALESCE(trial_plan.trial_days, 7))
    )
    RETURNING * INTO sub;
  END IF;

  -- Roll over paid plan period if elapsed
  IF sub.plan_id <> 'trial'
     AND sub.current_period_end IS NOT NULL
     AND now() >= sub.current_period_end THEN
    UPDATE public.user_subscriptions
       SET plan_period_start_at = now(),
           current_period_end = now() + interval '1 month',
           titles_cleaned_this_period = 0,
           status = 'active'
     WHERE user_id = uid
    RETURNING * INTO sub;
  END IF;

  RETURN sub;
END;
$function$;

-- Recreate consume_titles
CREATE OR REPLACE FUNCTION public.consume_titles(count integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  uid uuid := auth.uid();
  sub public.user_subscriptions;
  plan public.plans;
  new_used integer;
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;
  IF count IS NULL OR count < 1 THEN
    RAISE EXCEPTION 'count must be >= 1';
  END IF;

  sub := public.get_or_init_subscription();
  SELECT * INTO plan FROM public.plans WHERE id = sub.plan_id;

  IF sub.plan_id = 'trial' THEN
    IF sub.trial_ends_at IS NULL OR now() >= sub.trial_ends_at THEN
      RETURN jsonb_build_object(
        'allowed', false, 'reason', 'trial_expired',
        'remaining', GREATEST(plan.max_titles_clean - sub.titles_cleaned_this_period, 0),
        'plan_id', sub.plan_id, 'max_titles_clean', plan.max_titles_clean
      );
    END IF;
  ELSE
    IF sub.current_period_end IS NULL OR now() >= sub.current_period_end THEN
      RETURN jsonb_build_object(
        'allowed', false, 'reason', 'period_expired',
        'remaining', 0, 'plan_id', sub.plan_id, 'max_titles_clean', plan.max_titles_clean
      );
    END IF;
  END IF;

  IF sub.titles_cleaned_this_period + count > plan.max_titles_clean THEN
    RETURN jsonb_build_object(
      'allowed', false, 'reason', 'limit_exceeded',
      'remaining', GREATEST(plan.max_titles_clean - sub.titles_cleaned_this_period, 0),
      'plan_id', sub.plan_id, 'max_titles_clean', plan.max_titles_clean
    );
  END IF;

  UPDATE public.user_subscriptions
     SET titles_cleaned_this_period = titles_cleaned_this_period + count
   WHERE user_id = uid
  RETURNING titles_cleaned_this_period INTO new_used;

  RETURN jsonb_build_object(
    'allowed', true, 'reason', null, 'consumed', count,
    'remaining', plan.max_titles_clean - new_used,
    'plan_id', sub.plan_id, 'max_titles_clean', plan.max_titles_clean
  );
END;
$function$;

NOTIFY pgrst, 'reload schema';
