-- FluxShare Storage Setup
-- Run this in your Supabase SQL Editor: https://supabase.com/dashboard/project/YOUR_PROJECT/sql

-- Create storage bucket for uploads
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'uploads',
  'uploads',
  true,  -- Public bucket so files can be downloaded via URL
  26214400,  -- 25MB limit
  NULL  -- Allow all file types (VirusTotal will scan them)
)
ON CONFLICT (id) DO UPDATE SET
  public = true,
  file_size_limit = 26214400;

-- Storage policies

DROP POLICY IF EXISTS "Public read access for uploads" ON storage.objects;
DROP POLICY IF EXISTS "Service role upload access" ON storage.objects;
DROP POLICY IF EXISTS "Service role delete access" ON storage.objects;
DROP POLICY IF EXISTS "Anon upload access" ON storage.objects;

-- Allow public read access (for downloading shared files)
CREATE POLICY "Public read access for uploads"
  ON storage.objects FOR SELECT
  TO public
  USING (bucket_id = 'uploads');

-- Allow service role to upload files
CREATE POLICY "Service role upload access"
  ON storage.objects FOR INSERT
  TO service_role
  WITH CHECK (bucket_id = 'uploads');

-- Allow service role to delete files
CREATE POLICY "Service role delete access"
  ON storage.objects FOR DELETE
  TO service_role
  USING (bucket_id = 'uploads');

-- Allow anon uploads (for unauthenticated file sharing)
-- Note: This is needed because the API routes use the anon key
CREATE POLICY "Anon upload access"
  ON storage.objects FOR INSERT
  TO anon
  WITH CHECK (bucket_id = 'uploads');
