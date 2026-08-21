CREATE OR REPLACE FUNCTION public.get_or_init_subscription_for_user(target_user_id uuid)
RETURNS public.user_subscriptions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  sub public.user_subscriptions;
  trial_plan public.plans;
BEGIN
  IF target_user_id IS NULL THEN
    RAISE EXCEPTION 'target_user_id is required';
  END IF;

  SELECT * INTO sub
    FROM public.user_subscriptions
   WHERE user_id = target_user_id;

  IF NOT FOUND THEN
    SELECT * INTO trial_plan FROM public.plans WHERE id = 'trial';

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Trial plan is missing';
    END IF;

    INSERT INTO public.user_subscriptions (
      user_id,
      plan_id,
      status,
      plan_period_start_at,
      trial_ends_at,
      current_period_end,
      titles_cleaned_this_period
    )
    VALUES (
      target_user_id,
      'trial',
      'trialing',
      now(),
      now() + make_interval(days => COALESCE(trial_plan.trial_days, 7)),
      now() + make_interval(days => COALESCE(trial_plan.trial_days, 7)),
      0
    )
    RETURNING * INTO sub;
  END IF;

  IF sub.plan_id <> 'trial'
     AND sub.current_period_end IS NOT NULL
     AND now() >= sub.current_period_end THEN
    UPDATE public.user_subscriptions
       SET plan_period_start_at = now(),
           current_period_end = now() + interval '1 month',
           titles_cleaned_this_period = 0,
           status = 'active',
           updated_at = now()
     WHERE user_id = target_user_id
    RETURNING * INTO sub;
  END IF;

  RETURN sub;
END;
$$;

CREATE OR REPLACE FUNCTION public.consume_titles_for_user(target_user_id uuid, count integer)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  sub public.user_subscriptions;
  plan public.plans;
  new_used integer;
BEGIN
  IF target_user_id IS NULL THEN
    RAISE EXCEPTION 'target_user_id is required';
  END IF;

  IF count IS NULL OR count < 1 THEN
    RAISE EXCEPTION 'count must be >= 1';
  END IF;

  sub := public.get_or_init_subscription_for_user(target_user_id);

  SELECT * INTO sub
    FROM public.user_subscriptions
   WHERE user_id = target_user_id
   FOR UPDATE;

  SELECT * INTO plan FROM public.plans WHERE id = sub.plan_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Plan % is missing', sub.plan_id;
  END IF;

  IF sub.status NOT IN ('active', 'trialing') THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'reason', 'inactive',
      'remaining', GREATEST(plan.max_titles_clean - sub.titles_cleaned_this_period, 0),
      'plan_id', sub.plan_id,
      'max_titles_clean', plan.max_titles_clean
    );
  END IF;

  IF sub.plan_id = 'trial' THEN
    IF sub.trial_ends_at IS NULL OR now() >= sub.trial_ends_at THEN
      RETURN jsonb_build_object(
        'allowed', false,
        'reason', 'trial_expired',
        'remaining', GREATEST(plan.max_titles_clean - sub.titles_cleaned_this_period, 0),
        'plan_id', sub.plan_id,
        'max_titles_clean', plan.max_titles_clean
      );
    END IF;
  ELSE
    IF sub.current_period_end IS NULL OR now() >= sub.current_period_end THEN
      RETURN jsonb_build_object(
        'allowed', false,
        'reason', 'period_expired',
        'remaining', 0,
        'plan_id', sub.plan_id,
        'max_titles_clean', plan.max_titles_clean
      );
    END IF;
  END IF;

  IF sub.titles_cleaned_this_period + count > plan.max_titles_clean THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'reason', 'limit_exceeded',
      'remaining', GREATEST(plan.max_titles_clean - sub.titles_cleaned_this_period, 0),
      'plan_id', sub.plan_id,
      'max_titles_clean', plan.max_titles_clean
    );
  END IF;

  UPDATE public.user_subscriptions
     SET titles_cleaned_this_period = titles_cleaned_this_period + count,
         updated_at = now()
   WHERE user_id = target_user_id
  RETURNING titles_cleaned_this_period INTO new_used;

  RETURN jsonb_build_object(
    'allowed', true,
    'reason', null,
    'consumed', count,
    'remaining', plan.max_titles_clean - new_used,
    'plan_id', sub.plan_id,
    'max_titles_clean', plan.max_titles_clean
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_or_init_subscription() FROM anon, authenticated;
REVOKE ALL ON FUNCTION public.consume_titles(integer) FROM anon, authenticated;
REVOKE ALL ON FUNCTION public.get_or_init_subscription_for_user(uuid) FROM anon, authenticated;
REVOKE ALL ON FUNCTION public.consume_titles_for_user(uuid, integer) FROM anon, authenticated;

GRANT EXECUTE ON FUNCTION public.get_or_init_subscription() TO service_role;
GRANT EXECUTE ON FUNCTION public.consume_titles(integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_or_init_subscription_for_user(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.consume_titles_for_user(uuid, integer) TO service_role;

NOTIFY pgrst, 'reload schema';