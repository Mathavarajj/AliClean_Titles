GRANT SELECT ON public.plans TO anon;
GRANT SELECT ON public.plans TO authenticated;
GRANT ALL ON public.plans TO service_role;

GRANT SELECT ON public.user_subscriptions TO authenticated;
GRANT ALL ON public.user_subscriptions TO service_role;

GRANT EXECUTE ON FUNCTION public.get_or_init_subscription() TO authenticated;
GRANT EXECUTE ON FUNCTION public.consume_titles(integer) TO authenticated;

NOTIFY pgrst, 'reload schema';