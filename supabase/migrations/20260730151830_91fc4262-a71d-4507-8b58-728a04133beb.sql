ALTER TABLE public.feedback RENAME COLUMN user_email TO email;
NOTIFY pgrst, 'reload schema';