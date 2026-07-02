
-- Trigger to auto-create profile
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Bootstrap: first user becomes admin, subsequent users default to receptionist
CREATE OR REPLACE FUNCTION public.handle_new_user_role()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  user_count int;
  assigned_role app_role;
BEGIN
  SELECT COUNT(*) INTO user_count FROM public.user_roles;
  IF user_count = 0 THEN
    assigned_role := 'admin';
  ELSE
    assigned_role := 'receptionist';
  END IF;
  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, assigned_role)
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created_role ON auth.users;
CREATE TRIGGER on_auth_user_created_role
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user_role();

-- Seed default membership plans if empty
INSERT INTO public.membership_plans (name, description, duration_days, price, active)
SELECT * FROM (VALUES
  ('Monthly', 'Standard monthly membership', 30, 49.99, true),
  ('Quarterly', '3 months membership - 10% off', 90, 134.99, true),
  ('Annual', 'Full year - best value', 365, 499.99, true),
  ('Day Pass', 'Single day access', 1, 9.99, true)
) AS v(name, description, duration_days, price, active)
WHERE NOT EXISTS (SELECT 1 FROM public.membership_plans);
