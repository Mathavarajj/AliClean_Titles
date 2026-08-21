REVOKE ALL ON FUNCTION public.get_or_init_subscription() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.consume_titles(integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_or_init_subscription_for_user(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.consume_titles_for_user(uuid, integer) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.get_or_init_subscription() TO service_role;
GRANT EXECUTE ON FUNCTION public.consume_titles(integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_or_init_subscription_for_user(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.consume_titles_for_user(uuid, integer) TO service_role;

NOTIFY pgrst, 'reload schema';