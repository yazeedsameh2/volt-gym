
DROP POLICY IF EXISTS "Staff delete member photos" ON storage.objects;
DROP POLICY IF EXISTS "Staff delete product images" ON storage.objects;
DROP POLICY IF EXISTS "Staff read member photos" ON storage.objects;
DROP POLICY IF EXISTS "Staff read product images" ON storage.objects;
DROP POLICY IF EXISTS "Staff update member photos" ON storage.objects;
DROP POLICY IF EXISTS "Staff update product images" ON storage.objects;
DROP POLICY IF EXISTS "Staff write member photos" ON storage.objects;
DROP POLICY IF EXISTS "Staff write product images" ON storage.objects;
DROP POLICY IF EXISTS "VOLT storage open access" ON storage.objects;

CREATE POLICY "VOLT storage open access" ON storage.objects
  FOR ALL TO anon, authenticated
  USING (bucket_id IN ('member-photos','product-images'))
  WITH CHECK (bucket_id IN ('member-photos','product-images'));
