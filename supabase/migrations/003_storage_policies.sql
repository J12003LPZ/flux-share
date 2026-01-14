BEGIN;

DROP POLICY IF EXISTS "Public read access for uploads" ON storage.objects;
DROP POLICY IF EXISTS "Service role upload access" ON storage.objects;
DROP POLICY IF EXISTS "Service role delete access" ON storage.objects;
DROP POLICY IF EXISTS "Anon upload access" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can delete own files" ON storage.objects;

CREATE POLICY "Public read access for uploads"
  ON storage.objects FOR SELECT
  TO public
  USING (bucket_id = 'uploads');

CREATE POLICY "Service role upload access"
  ON storage.objects FOR INSERT
  TO service_role
  WITH CHECK (bucket_id = 'uploads');

CREATE POLICY "Service role delete access"
  ON storage.objects FOR DELETE
  TO service_role
  USING (bucket_id = 'uploads');

CREATE POLICY "Authenticated users can upload"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'uploads');

CREATE POLICY "Authenticated users can delete own files"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (bucket_id = 'uploads');

COMMIT;
