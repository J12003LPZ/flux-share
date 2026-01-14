-- FluxShare Database Schema
-- Run this in your Supabase SQL Editor: https://supabase.com/dashboard/project/YOUR_PROJECT/sql

-- Create files table
CREATE TABLE IF NOT EXISTS public.files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  filename text NOT NULL,
  size bigint NOT NULL,
  mime_type text NOT NULL,
  storage_path text NOT NULL,
  public_url text,
  virus_scan_status text DEFAULT 'pending' CHECK (virus_scan_status IN ('pending', 'scanning', 'clean', 'infected', 'error')),
  virus_scan_result jsonb,
  virus_scan_error text,
  virus_total_analysis_id text,
  share_slug text UNIQUE,
  created_at timestamp with time zone DEFAULT timezone('utc'::text, now())
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_files_share_slug ON public.files(share_slug);
CREATE INDEX IF NOT EXISTS idx_files_created_at ON public.files(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_files_virus_scan_status ON public.files(virus_scan_status);

-- Enable Row Level Security
ALTER TABLE public.files ENABLE ROW LEVEL SECURITY;

-- Policy: Allow public read access to clean files with share_slug (for sharing)
DROP POLICY IF EXISTS "Public can view files with share_slug" ON public.files;
CREATE POLICY "Public can view files with share_slug"
  ON public.files FOR SELECT
  TO anon
  USING (share_slug IS NOT NULL AND virus_scan_status = 'clean');

-- Policy: Allow all operations for service role (used by API routes)
DROP POLICY IF EXISTS "Service role full access" ON public.files;
CREATE POLICY "Service role full access"
  ON public.files FOR ALL
  TO service_role
  USING (true);

-- Policy: Allow authenticated users to manage their files (future auth feature)
-- CREATE POLICY "Users can view own files" 
--   ON public.files FOR SELECT
--   TO authenticated
--   USING (auth.uid() = user_id);
