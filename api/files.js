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
  // Verify authentication for all requests
  const { user, error: authError } = await verifyAuth(req)
  if (authError) {
    return res.status(401).json({ error: authError })
  }

  if (req.method === 'GET') {
    return handleGet(req, res, user)
  } else if (req.method === 'DELETE') {
    return handleDelete(req, res, user)
  } else {
    return res.status(405).json({ error: 'Method not allowed' })
  }
}

async function handleGet(req, res, user) {
  try {
    const { data, error } = await supabase
      .from('files')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })

    if (error) {
      console.error('Files fetch error:', error)
      return res.status(500).json({ error: 'Failed to fetch files' })
    }

    res.status(200).json(data || [])
  } catch (error) {
    console.error('Files handler error:', error)
    res.status(500).json({ error: error.message || 'Failed to fetch files' })
  }
}

async function handleDelete(req, res, user) {
  const { id } = req.query

  if (!id) {
    return res.status(400).json({ error: 'File ID is required' })
  }

  try {
    // Get file info first - ensure it belongs to the user
    const { data: file, error: fetchError } = await supabase
      .from('files')
      .select('storage_path, user_id')
      .eq('id', id)
      .eq('user_id', user.id)
      .single()

    if (fetchError || !file) {
      return res.status(404).json({ error: 'File not found' })
    }

    // Delete from storage
    if (file.storage_path) {
      await supabase.storage.from('uploads').remove([file.storage_path])
    }

    // Delete from database
    const { error: deleteError } = await supabase
      .from('files')
      .delete()
      .eq('id', id)
      .eq('user_id', user.id)

    if (deleteError) {
      console.error('File delete error:', deleteError)
      return res.status(500).json({ error: 'Failed to delete file' })
    }

    res.status(200).json({ success: true })
  } catch (error) {
    console.error('Delete handler error:', error)
    res.status(500).json({ error: error.message || 'Failed to delete file' })
  }
}
