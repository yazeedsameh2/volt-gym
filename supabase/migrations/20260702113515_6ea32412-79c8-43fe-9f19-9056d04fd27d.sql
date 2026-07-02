--
-- PostgreSQL database dump
--



SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'SQL_ASCII';
SET standard_conforming_strings = off;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET escape_string_warning = off;
SET row_security = off;

COMMENT ON SCHEMA public IS 'standard public schema';

CREATE TYPE public.app_role AS ENUM ('admin','receptionist','trainer');
CREATE TYPE public.membership_status AS ENUM ('active','expired','frozen','cancelled');
CREATE TYPE public.notification_type AS ENUM ('membership_expiring','low_stock','payment_due','general');
CREATE TYPE public.payment_method AS ENUM ('cash','card','transfer','other');

CREATE FUNCTION public.decrement_stock() RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN UPDATE public.products SET stock = stock - NEW.quantity WHERE id = NEW.product_id; RETURN NEW; END; $$;

CREATE FUNCTION public.handle_new_user() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN INSERT INTO public.profiles (id, full_name, email) VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'full_name',''), NEW.email); RETURN NEW; END; $$;

CREATE FUNCTION public.handle_new_user_role() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE user_count int; assigned_role app_role;
BEGIN
  SELECT COUNT(*) INTO user_count FROM public.user_roles;
  IF user_count = 0 THEN assigned_role := 'admin'; ELSE assigned_role := 'receptionist'; END IF;
  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, assigned_role) ON CONFLICT DO NOTHING;
  RETURN NEW;
END; $$;

CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role);
$$;

CREATE FUNCTION public.is_staff(_user_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id);
$$;

CREATE SEQUENCE public.member_code_seq START WITH 1000 INCREMENT BY 1 NO MINVALUE NO MAXVALUE CACHE 1;
CREATE SEQUENCE public.receipt_seq START WITH 10000 INCREMENT BY 1 NO MINVALUE NO MAXVALUE CACHE 1;

CREATE FUNCTION public.set_member_code() RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN IF NEW.member_code IS NULL OR NEW.member_code = '' THEN NEW.member_code := 'VOLT-' || nextval('public.member_code_seq'); END IF; RETURN NEW; END; $$;

CREATE FUNCTION public.set_receipt_number() RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN IF NEW.receipt_number IS NULL OR NEW.receipt_number = '' THEN NEW.receipt_number := 'RCP-' || nextval('public.receipt_seq'); END IF; RETURN NEW; END; $$;

CREATE FUNCTION public.update_updated_at_column() RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

CREATE TABLE public.trainers (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  full_name text NOT NULL, email text, phone text, specialty text, bio text, photo_url text,
  active boolean DEFAULT true NOT NULL,
  created_at timestamptz DEFAULT now() NOT NULL, updated_at timestamptz DEFAULT now() NOT NULL
);

CREATE TABLE public.members (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  member_code text NOT NULL UNIQUE,
  full_name text NOT NULL, email text, phone text, gender text,
  date_of_birth date, address text, photo_url text,
  emergency_contact text,
  qr_token text DEFAULT (gen_random_uuid())::text NOT NULL UNIQUE,
  trainer_id uuid REFERENCES public.trainers(id) ON DELETE SET NULL,
  notes text,
  active boolean DEFAULT true NOT NULL,
  created_at timestamptz DEFAULT now() NOT NULL, updated_at timestamptz DEFAULT now() NOT NULL
);

CREATE TABLE public.membership_plans (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  name text NOT NULL, description text,
  duration_days integer NOT NULL, price numeric(10,2) NOT NULL,
  active boolean DEFAULT true NOT NULL,
  created_at timestamptz DEFAULT now() NOT NULL, updated_at timestamptz DEFAULT now() NOT NULL
);

CREATE TABLE public.memberships (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  member_id uuid NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  plan_id uuid NOT NULL REFERENCES public.membership_plans(id),
  start_date date DEFAULT CURRENT_DATE NOT NULL,
  end_date date NOT NULL,
  status public.membership_status DEFAULT 'active' NOT NULL,
  frozen_at timestamptz, frozen_days integer DEFAULT 0 NOT NULL,
  price_paid numeric(10,2) DEFAULT 0 NOT NULL,
  notes text,
  created_at timestamptz DEFAULT now() NOT NULL, updated_at timestamptz DEFAULT now() NOT NULL
);

CREATE TABLE public.payments (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  member_id uuid NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  membership_id uuid REFERENCES public.memberships(id) ON DELETE SET NULL,
  amount numeric(10,2) NOT NULL,
  method public.payment_method DEFAULT 'cash' NOT NULL,
  description text, receipt_number text UNIQUE,
  paid_at timestamptz DEFAULT now() NOT NULL,
  recorded_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz DEFAULT now() NOT NULL
);

CREATE TABLE public.attendance (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  member_id uuid NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  check_in timestamptz DEFAULT now() NOT NULL,
  check_out timestamptz,
  method text DEFAULT 'manual' NOT NULL,
  recorded_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz DEFAULT now() NOT NULL
);

CREATE TABLE public.products (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  name text NOT NULL, category text, sku text UNIQUE, description text,
  price numeric(10,2) DEFAULT 0 NOT NULL, cost numeric(10,2) DEFAULT 0 NOT NULL,
  stock integer DEFAULT 0 NOT NULL, low_stock_threshold integer DEFAULT 5 NOT NULL,
  image_url text, active boolean DEFAULT true NOT NULL,
  created_at timestamptz DEFAULT now() NOT NULL, updated_at timestamptz DEFAULT now() NOT NULL
);

CREATE TABLE public.product_sales (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  product_id uuid NOT NULL REFERENCES public.products(id),
  member_id uuid REFERENCES public.members(id) ON DELETE SET NULL,
  quantity integer DEFAULT 1 NOT NULL,
  unit_price numeric(10,2) NOT NULL, total numeric(10,2) NOT NULL,
  method public.payment_method DEFAULT 'cash' NOT NULL,
  sold_at timestamptz DEFAULT now() NOT NULL,
  recorded_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz DEFAULT now() NOT NULL
);

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text DEFAULT '' NOT NULL, email text, phone text, avatar_url text,
  created_at timestamptz DEFAULT now() NOT NULL, updated_at timestamptz DEFAULT now() NOT NULL
);

CREATE TABLE public.user_roles (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at timestamptz DEFAULT now() NOT NULL,
  UNIQUE (user_id, role)
);

CREATE TABLE public.notifications (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  type public.notification_type NOT NULL,
  title text NOT NULL, message text NOT NULL,
  related_id uuid, read boolean DEFAULT false NOT NULL,
  created_at timestamptz DEFAULT now() NOT NULL
);

CREATE INDEX idx_attendance_checkin ON public.attendance (check_in DESC);
CREATE INDEX idx_attendance_member ON public.attendance (member_id);
CREATE INDEX idx_members_name ON public.members (full_name);
CREATE INDEX idx_members_trainer ON public.members (trainer_id);
CREATE INDEX idx_memberships_end ON public.memberships (end_date);
CREATE INDEX idx_memberships_member ON public.memberships (member_id);
CREATE INDEX idx_notifications_read ON public.notifications (read, created_at DESC);
CREATE INDEX idx_payments_member ON public.payments (member_id);
CREATE INDEX idx_payments_paid_at ON public.payments (paid_at DESC);
CREATE INDEX idx_sales_product ON public.product_sales (product_id);
CREATE INDEX idx_sales_sold_at ON public.product_sales (sold_at DESC);

CREATE TRIGGER decrement_stock_trg AFTER INSERT ON public.product_sales FOR EACH ROW EXECUTE FUNCTION public.decrement_stock();
CREATE TRIGGER set_member_code_trg BEFORE INSERT ON public.members FOR EACH ROW EXECUTE FUNCTION public.set_member_code();
CREATE TRIGGER set_receipt_number_trg BEFORE INSERT ON public.payments FOR EACH ROW EXECUTE FUNCTION public.set_receipt_number();
CREATE TRIGGER update_members_updated_at BEFORE UPDATE ON public.members FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_memberships_updated_at BEFORE UPDATE ON public.memberships FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_plans_updated_at BEFORE UPDATE ON public.membership_plans FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_products_updated_at BEFORE UPDATE ON public.products FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_profiles_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_trainers_updated_at BEFORE UPDATE ON public.trainers FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
DROP TRIGGER IF EXISTS on_auth_user_created_role ON auth.users;
CREATE TRIGGER on_auth_user_created_role AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user_role();

GRANT SELECT, INSERT, UPDATE, DELETE ON public.members TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.membership_plans TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.memberships TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.attendance TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.payments TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.product_sales TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.products TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.trainers TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_roles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.notifications TO authenticated;
GRANT ALL ON public.members, public.membership_plans, public.memberships, public.attendance, public.payments, public.product_sales, public.products, public.profiles, public.trainers, public.user_roles, public.notifications TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.member_code_seq, public.receipt_seq TO authenticated, service_role;

ALTER TABLE public.attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.membership_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trainers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admin manage notifications" ON public.notifications TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE POLICY "Staff view notifications" ON public.notifications FOR SELECT TO authenticated USING (public.is_staff(auth.uid()));
CREATE POLICY "Staff update notifications" ON public.notifications FOR UPDATE TO authenticated USING (public.is_staff(auth.uid()));
CREATE POLICY "Admin manage plans" ON public.membership_plans TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE POLICY "Staff view plans" ON public.membership_plans FOR SELECT TO authenticated USING (public.is_staff(auth.uid()));
CREATE POLICY "Admin manage trainers" ON public.trainers TO authenticated USING (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'receptionist')) WITH CHECK (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'receptionist'));
CREATE POLICY "Staff view trainers" ON public.trainers FOR SELECT TO authenticated USING (public.is_staff(auth.uid()));
CREATE POLICY "Admin/reception manage members" ON public.members TO authenticated USING (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'receptionist')) WITH CHECK (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'receptionist'));
CREATE POLICY "Staff view members" ON public.members FOR SELECT TO authenticated USING (public.is_staff(auth.uid()));
CREATE POLICY "Admin/reception manage memberships" ON public.memberships TO authenticated USING (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'receptionist')) WITH CHECK (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'receptionist'));
CREATE POLICY "Staff view memberships" ON public.memberships FOR SELECT TO authenticated USING (public.is_staff(auth.uid()));
CREATE POLICY "Admin/reception manage payments" ON public.payments TO authenticated USING (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'receptionist')) WITH CHECK (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'receptionist'));
CREATE POLICY "Staff view payments" ON public.payments FOR SELECT TO authenticated USING (public.is_staff(auth.uid()));
CREATE POLICY "Admin/reception manage products" ON public.products TO authenticated USING (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'receptionist')) WITH CHECK (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'receptionist'));
CREATE POLICY "Staff view products" ON public.products FOR SELECT TO authenticated USING (public.is_staff(auth.uid()));
CREATE POLICY "Admin/reception manage sales" ON public.product_sales TO authenticated USING (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'receptionist')) WITH CHECK (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'receptionist'));
CREATE POLICY "Staff view sales" ON public.product_sales FOR SELECT TO authenticated USING (public.is_staff(auth.uid()));
CREATE POLICY "Staff manage attendance" ON public.attendance TO authenticated USING (public.is_staff(auth.uid())) WITH CHECK (public.is_staff(auth.uid()));
CREATE POLICY "Staff view attendance" ON public.attendance FOR SELECT TO authenticated USING (public.is_staff(auth.uid()));
CREATE POLICY "Admins delete profiles" ON public.profiles FOR DELETE TO authenticated USING (public.has_role(auth.uid(),'admin'));
CREATE POLICY "Users insert own profile" ON public.profiles FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);
CREATE POLICY "Users update own profile" ON public.profiles FOR UPDATE TO authenticated USING (auth.uid() = id OR public.has_role(auth.uid(),'admin'));
CREATE POLICY "Users view own profile" ON public.profiles FOR SELECT TO authenticated USING (auth.uid() = id OR public.is_staff(auth.uid()));
CREATE POLICY "Admins manage roles" ON public.user_roles TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE POLICY "Users view own roles" ON public.user_roles FOR SELECT TO authenticated USING (auth.uid() = user_id OR public.has_role(auth.uid(),'admin'));

INSERT INTO public.membership_plans (name, description, duration_days, price, active) VALUES
  ('Monthly','Standard monthly membership',30,49.99,true),
  ('Quarterly','3 months membership - 10% off',90,134.99,true),
  ('Annual','Full year - best value',365,499.99,true),
  ('Day Pass','Single day access',1,9.99,true);
