import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY

const supabase = createClient(supabaseUrl, supabaseServiceKey)

// Helper to verify auth token and get user
async function verifyAuth(req) {
  const authHeader = req.headers.authorization
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { user: null, error: 'Authentication required' }
  }

  const token = authHeader.split(' ')[1]
  const { data: { user }, error } = await supabase.auth.getUser(token)

  if (error || !user) {
    return { user: null, error: 'Invalid or expired token' }
  }

  return { user, error: null }
}

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  // Verify authentication
  const { user, error: authError } = await verifyAuth(req)
  if (authError) {
    return res.status(401).json({ error: authError })
  }

  try {
    // Get files shared with the current user
    const { data: shares, error: sharesError } = await supabase
      .from('shared_files')
      .select(`
        id,
        created_at,
        shared_by_user_id,
        file:file_id (
          id,
          filename,
          size,
          mime_type,
          storage_path,
          public_url,
          virus_scan_status,
          share_slug,
          created_at
        )
      `)
      .eq('shared_with_user_id', user.id)
      .order('created_at', { ascending: false })

    if (sharesError) {
      console.error('Shares fetch error:', sharesError)
      return res.status(500).json({ error: 'Failed to fetch shared files' })
    }

    // Get sharer emails
    const filesWithSharers = []
    for (const share of shares || []) {
      if (!share.file) continue // Skip if file was deleted
      
      let sharerEmail = 'Unknown'
      try {
        const { data: userData } = await supabase.auth.admin.getUserById(share.shared_by_user_id)
        if (userData?.user?.email) {
          sharerEmail = userData.user.email
        }
      } catch (e) {
        console.error('Failed to get sharer email:', e)
      }

      filesWithSharers.push({
        shareId: share.id,
        sharedAt: share.created_at,
        sharedBy: sharerEmail,
        ...share.file
      })
    }

    res.status(200).json(filesWithSharers)
  } catch (error) {
    console.error('Shared-with-me handler error:', error)
    res.status(500).json({ error: error.message || 'Failed to fetch shared files' })
  }
}
