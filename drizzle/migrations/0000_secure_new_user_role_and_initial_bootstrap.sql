CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role public.app_role := 'operador';
BEGIN
  PERFORM pg_advisory_xact_lock(73013652);

  -- app_metadata é controlado pelo servidor; user_metadata nunca define papéis.
  IF NEW.raw_app_meta_data ->> 'bootstrap_admin' = 'true' THEN
    IF EXISTS (SELECT 1 FROM auth.users WHERE id <> NEW.id)
       OR EXISTS (SELECT 1 FROM public.profiles)
       OR EXISTS (SELECT 1 FROM public.user_roles) THEN
      RAISE EXCEPTION 'O sistema já possui usuários cadastrados';
    END IF;
    v_role := 'admin';
  END IF;

  INSERT INTO public.profiles (id, email, nome)
  VALUES (NEW.id, NEW.email, COALESCE(NEW.raw_user_meta_data ->> 'nome', split_part(NEW.email, '@', 1)))
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, v_role)
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$;