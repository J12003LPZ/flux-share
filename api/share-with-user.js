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
  // Verify authentication
  const { user, error: authError } = await verifyAuth(req)
  if (authError) {
    return res.status(401).json({ error: authError })
  }

  if (req.method === 'POST') {
    return handleShare(req, res, user)
  } else if (req.method === 'DELETE') {
    return handleUnshare(req, res, user)
  } else if (req.method === 'GET') {
    return handleGetShares(req, res, user)
  } else {
    return res.status(405).json({ error: 'Method not allowed' })
  }
}

// POST: Share a file with another user by email
async function handleShare(req, res, user) {
  const { fileId, recipientEmail } = req.body

  if (!fileId || !recipientEmail) {
    return res.status(400).json({ error: 'fileId and recipientEmail are required' })
  }

  // Prevent sharing with self
  if (recipientEmail.toLowerCase() === user.email.toLowerCase()) {
    return res.status(400).json({ error: 'You cannot share a file with yourself' })
  }

  try {
    // Verify file belongs to user
    const { data: file, error: fileError } = await supabase
      .from('files')
      .select('id, filename, user_id')
      .eq('id', fileId)
      .eq('user_id', user.id)
      .single()

    if (fileError || !file) {
      return res.status(404).json({ error: 'File not found or access denied' })
    }

    // Find recipient user by email
    const { data: recipientId, error: lookupError } = await supabase
      .rpc('get_user_id_by_email', { target_email: recipientEmail })

    if (lookupError) {
      console.error('Lookup error:', lookupError)
      return res.status(500).json({ error: 'Failed to lookup user' })
    }

    if (!recipientId) {
      return res.status(404).json({ error: 'User not found with that email' })
    }

    // Create share record
    const { data: share, error: shareError } = await supabase
      .from('shared_files')
      .insert({
        file_id: fileId,
        shared_by_user_id: user.id,
        shared_with_user_id: recipientId
      })
      .select()
      .single()

    if (shareError) {
      if (shareError.code === '23505') { // Unique constraint violation
        return res.status(400).json({ error: 'File already shared with this user' })
      }
      console.error('Share error:', shareError)
      return res.status(500).json({ error: 'Failed to share file' })
    }

    res.status(200).json({ 
      success: true, 
      message: `File shared with ${recipientEmail}`,
      share 
    })
  } catch (error) {
    console.error('Share handler error:', error)
    res.status(500).json({ error: error.message || 'Failed to share file' })
  }
}

// DELETE: Remove a share
async function handleUnshare(req, res, user) {
  const { shareId, fileId, recipientEmail } = req.query

  try {
    let query = supabase
      .from('shared_files')
      .delete()
      .eq('shared_by_user_id', user.id)

    if (shareId) {
      query = query.eq('id', shareId)
    } else if (fileId && recipientEmail) {
      // Find recipient ID first
      const { data: recipientId } = await supabase
        .rpc('get_user_id_by_email', { target_email: recipientEmail })

      if (!recipientId) {
        return res.status(404).json({ error: 'Recipient not found' })
      }

      query = query.eq('file_id', fileId).eq('shared_with_user_id', recipientId)
    } else {
      return res.status(400).json({ error: 'shareId or (fileId + recipientEmail) required' })
    }

    const { error } = await query

    if (error) {
      console.error('Unshare error:', error)
      return res.status(500).json({ error: 'Failed to remove share' })
    }

    res.status(200).json({ success: true })
  } catch (error) {
    console.error('Unshare handler error:', error)
    res.status(500).json({ error: error.message || 'Failed to remove share' })
  }
}

// GET: Get users a file is shared with
async function handleGetShares(req, res, user) {
  const { fileId } = req.query

  if (!fileId) {
    return res.status(400).json({ error: 'fileId is required' })
  }

  try {
    // Verify file belongs to user
    const { data: file, error: fileError } = await supabase
      .from('files')
      .select('id, user_id')
      .eq('id', fileId)
      .eq('user_id', user.id)
      .single()

    if (fileError || !file) {
      return res.status(404).json({ error: 'File not found or access denied' })
    }

    // Get all shares for this file
    const { data: shares, error: sharesError } = await supabase
      .from('shared_files')
      .select('id, shared_with_user_id, created_at')
      .eq('file_id', fileId)
      .eq('shared_by_user_id', user.id)

    if (sharesError) {
      console.error('Shares fetch error:', sharesError)
      return res.status(500).json({ error: 'Failed to fetch shares' })
    }

    // Get user emails for shares
    const sharedWithEmails = []
    for (const share of shares || []) {
      const { data: userData } = await supabase.auth.admin.getUserById(share.shared_with_user_id)
      if (userData?.user) {
        sharedWithEmails.push({
          id: share.id,
          email: userData.user.email,
          sharedAt: share.created_at
        })
      }
    }

    res.status(200).json(sharedWithEmails)
  } catch (error) {
    console.error('Get shares handler error:', error)
    res.status(500).json({ error: error.message || 'Failed to fetch shares' })
  }
}
