
-- Plans catalog
CREATE TABLE public.plans (
  id text PRIMARY KEY,
  name text NOT NULL,
  max_titles_clean integer NOT NULL,
  price_cents integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.plans TO anon, authenticated;
GRANT ALL ON public.plans TO service_role;

ALTER TABLE public.plans ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Plans are readable by everyone"
  ON public.plans FOR SELECT
  USING (true);

INSERT INTO public.plans (id, name, max_titles_clean, price_cents) VALUES
  ('trial', 'Trial', 100, 0),
  ('starter', 'Starter', 1000, 1900),
  ('pro', 'Pro', 10000, 4900);

-- User subscriptions
CREATE TABLE public.user_subscriptions (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  plan_id text NOT NULL REFERENCES public.plans(id),
  trial_ends_at timestamptz,
  plan_period_start_at timestamptz NOT NULL DEFAULT now(),
  titles_cleaned_this_period integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.user_subscriptions TO authenticated;
GRANT ALL ON public.user_subscriptions TO service_role;

ALTER TABLE public.user_subscriptions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own subscription"
  ON public.user_subscriptions FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE TRIGGER update_user_subscriptions_updated_at
  BEFORE UPDATE ON public.user_subscriptions
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Return current user's subscription, initializing a trial if missing.
CREATE OR REPLACE FUNCTION public.get_or_init_subscription()
RETURNS public.user_subscriptions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid uuid := auth.uid();
  sub public.user_subscriptions;
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT * INTO sub FROM public.user_subscriptions WHERE user_id = uid;
  IF NOT FOUND THEN
    INSERT INTO public.user_subscriptions (user_id, plan_id, trial_ends_at, plan_period_start_at)
    VALUES (uid, 'trial', now() + interval '7 days', now())
    RETURNING * INTO sub;
  END IF;

  -- Roll over paid plan period if a month has elapsed.
  IF sub.plan_id <> 'trial'
     AND now() >= sub.plan_period_start_at + interval '1 month' THEN
    UPDATE public.user_subscriptions
       SET plan_period_start_at = now(),
           titles_cleaned_this_period = 0
     WHERE user_id = uid
    RETURNING * INTO sub;
  END IF;

  RETURN sub;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_or_init_subscription() TO authenticated;

-- Atomically check the limit and increment usage.
-- Returns json: { allowed, reason, consumed, remaining, plan_id, max_titles_clean }
CREATE OR REPLACE FUNCTION public.consume_titles(count integer)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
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
    IF now() >= sub.plan_period_start_at + interval '1 month' THEN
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
$$;

GRANT EXECUTE ON FUNCTION public.consume_titles(integer) TO authenticated;
