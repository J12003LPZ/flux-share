import { createClient } from '@supabase/supabase-js'
import formidable from 'formidable'
import fs from 'fs'
import { nanoid } from 'nanoid'

export const config = {
  api: {
    bodyParser: false,
  },
}

const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY
const virusTotalApiKey = process.env.VIRUS_TOTAL_KEY

const supabase = createClient(supabaseUrl, supabaseServiceKey)

const MAX_FILE_SIZE = 25 * 1024 * 1024 // 25MB

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  if (!supabaseUrl || !supabaseServiceKey) {
    return res.status(500).json({ error: 'Supabase not configured' })
  }

  // Verify authentication
  const authHeader = req.headers.authorization
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required' })
  }

  const token = authHeader.split(' ')[1]
  const { data: { user }, error: authError } = await supabase.auth.getUser(token)

  if (authError || !user) {
    return res.status(401).json({ error: 'Invalid or expired token' })
  }

  const form = formidable({
    maxFileSize: MAX_FILE_SIZE,
    keepExtensions: true,
  })

  try {
    const [fields, files] = await form.parse(req)
    const file = files.file?.[0]

    if (!file) {
      return res.status(400).json({ error: 'No file uploaded' })
    }

    const { filepath, originalFilename, mimetype, size } = file

    // Generate unique filename for storage
    const fileId = nanoid()
    const ext = originalFilename?.split('.').pop() || ''
    const storageFileName = `${fileId}${ext ? '.' + ext : ''}`
    const storagePath = `uploads/${storageFileName}`

    // Read file content
    const fileBuffer = fs.readFileSync(filepath)

    // Upload to Supabase Storage
    const { data: uploadData, error: uploadError } = await supabase
      .storage
      .from('uploads')
      .upload(storagePath, fileBuffer, {
        contentType: mimetype,
        cacheControl: '3600',
        upsert: false,
      })

    if (uploadError) {
      console.error('Storage upload error:', uploadError)
      return res.status(500).json({ error: 'Failed to upload file to storage' })
    }

    // Get public URL
    const { data: urlData } = supabase
      .storage
      .from('uploads')
      .getPublicUrl(storagePath)

    // Generate share slug
    const shareSlug = nanoid(8)

    // Insert file metadata into database
    const { data: dbData, error: dbError } = await supabase
      .from('files')
      .insert({
        filename: originalFilename,
        size: size,
        mime_type: mimetype,
        storage_path: storagePath,
        public_url: urlData.publicUrl,
        virus_scan_status: 'pending',
        share_slug: shareSlug,
        user_id: user.id,
      })
      .select()
      .single()

    if (dbError) {
      console.error('Database insert error:', dbError)
      // Clean up storage on DB error
      await supabase.storage.from('uploads').remove([storagePath])
      return res.status(500).json({ error: 'Failed to save file metadata' })
    }

    // Trigger virus scan in background
    if (virusTotalApiKey) {
      // Don't await - let it run in background
      scanFileWithVirusTotal(dbData.id, filepath, virusTotalApiKey)
        .catch(err => console.error('VirusTotal scan error:', err))
    } else {
      // No VirusTotal key - mark as clean (for development)
      await supabase
        .from('files')
        .update({ virus_scan_status: 'clean' })
        .eq('id', dbData.id)
    }

    // Clean up temp file
    try {
      fs.unlinkSync(filepath)
    } catch (e) {
      // Ignore cleanup errors
    }

    res.status(200).json({
      success: true,
      fileId: dbData.id,
      filename: originalFilename,
      shareSlug: shareSlug,
    })

  } catch (error) {
    console.error('Upload handler error:', error)
    res.status(500).json({ error: error.message || 'Upload failed' })
  }
}

async function scanFileWithVirusTotal(fileId, filePath, apiKey) {
  const FormData = (await import('formdata-node')).FormData
  const { fileFromPath } = await import('formdata-node/file-from-path')
  
  try {
    // Update status to scanning
    await supabase
      .from('files')
      .update({ virus_scan_status: 'scanning' })
      .eq('id', fileId)

    // Upload to VirusTotal
    const formData = new FormData()
    const fileBlob = await fileFromPath(filePath)
    formData.append('file', fileBlob)

    const uploadResponse = await fetch('https://www.virustotal.com/api/v3/files', {
      method: 'POST',
      headers: {
        'x-apikey': apiKey,
      },
      body: formData,
    })

    if (!uploadResponse.ok) {
      throw new Error(`VirusTotal upload failed: ${uploadResponse.status}`)
    }

    const uploadData = await uploadResponse.json()
    const analysisId = uploadData.data?.id

    if (!analysisId) {
      throw new Error('No analysis ID returned from VirusTotal')
    }

    // Store analysis ID for polling
    await supabase
      .from('files')
      .update({ 
        virus_scan_status: 'scanning',
        virus_total_analysis_id: analysisId,
      })
      .eq('id', fileId)

  } catch (error) {
    console.error('VirusTotal scan error:', error)
    await supabase
      .from('files')
      .update({ 
        virus_scan_status: 'error',
        virus_scan_error: error.message,
      })
      .eq('id', fileId)
  }
}
