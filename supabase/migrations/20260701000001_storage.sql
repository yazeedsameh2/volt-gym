-- Storage buckets (private)
INSERT INTO storage.buckets (id, name, public) VALUES
  ('member-photos', 'member-photos', false),
  ('product-images', 'product-images', false)
ON CONFLICT (id) DO NOTHING;

-- Member photos policies
CREATE POLICY "Staff read member photos" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'member-photos' AND public.is_staff(auth.uid()));
CREATE POLICY "Staff write member photos" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'member-photos' AND public.is_staff(auth.uid()));
CREATE POLICY "Staff update member photos" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'member-photos' AND public.is_staff(auth.uid()));
CREATE POLICY "Staff delete member photos" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'member-photos' AND public.is_staff(auth.uid()));

-- Product images policies
CREATE POLICY "Staff read product images" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'product-images' AND public.is_staff(auth.uid()));
CREATE POLICY "Staff write product images" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'product-images' AND public.is_staff(auth.uid()));
CREATE POLICY "Staff update product images" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'product-images' AND public.is_staff(auth.uid()));
CREATE POLICY "Staff delete product images" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'product-images' AND public.is_staff(auth.uid()));
