import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY

const supabase = createClient(supabaseUrl, supabaseServiceKey)

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const { slug } = req.query

  if (!slug) {
    return res.status(400).json({ error: 'Slug is required' })
  }

  try {
    // Get file by share slug - only return clean files
    const { data: file, error } = await supabase
      .from('files')
      .select('id, filename, size, mime_type, public_url, virus_scan_status, created_at')
      .eq('share_slug', slug)
      .eq('virus_scan_status', 'clean')
      .single()

    if (error || !file) {
      return res.status(404).json({ error: 'File not found' })
    }

    res.status(200).json({
      ...file,
      download_url: file.public_url,
    })
  } catch (error) {
    console.error('Share handler error:', error)
    res.status(500).json({ error: error.message || 'Failed to fetch file' })
  }
}
