import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn('Supabase credentials not found. Please set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your .env file.')
}

export const supabase = createClient(
  supabaseUrl || 'https://placeholder.supabase.co',
  supabaseAnonKey || 'placeholder-key'
)

// Helper function to generate a unique share slug
export function generateShareSlug() {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
  let slug = ''
  for (let i = 0; i < 8; i++) {
    slug += chars.charAt(Math.floor(Math.random() * chars.length))
  }
  return slug
}

// File upload to Supabase Storage
export async function uploadFileToStorage(file, fileName) {
  const { data, error } = await supabase
    .storage
    .from('uploads')
    .upload(fileName, file, {
      cacheControl: '3600',
      upsert: false,
      contentType: file.type
    })

  if (error) throw error
  return data
}

// Get public URL for a file
export function getFilePublicUrl(filePath) {
  const { data } = supabase
    .storage
    .from('uploads')
    .getPublicUrl(filePath)
  
  return data.publicUrl
}

// Insert file metadata into database
export async function insertFileMetadata(metadata) {
  const { data, error } = await supabase
    .from('files')
    .insert(metadata)
    .select()
    .single()

  if (error) throw error
  return data
}

// Update file metadata (e.g., after virus scan)
export async function updateFileMetadata(fileId, updates) {
  const { data, error } = await supabase
    .from('files')
    .update(updates)
    .eq('id', fileId)
    .select()
    .single()

  if (error) throw error
  return data
}

// Get all files (for dashboard)
export async function getFiles() {
  const { data, error } = await supabase
    .from('files')
    .select('*')
    .order('created_at', { ascending: false })

  if (error) throw error
  return data || []
}

// Get file by share slug (for public access)
export async function getFileBySlug(slug) {
  const { data, error } = await supabase
    .from('files')
    .select('*')
    .eq('share_slug', slug)
    .eq('virus_scan_status', 'clean')
    .single()

  if (error) throw error
  return data
}

// Delete file from storage and database
export async function deleteFile(fileId, storagePath) {
  // Delete from storage
  const { error: storageError } = await supabase
    .storage
    .from('uploads')
    .remove([storagePath])

  if (storageError) throw storageError

  // Delete from database
  const { error: dbError } = await supabase
    .from('files')
    .delete()
    .eq('id', fileId)

  if (dbError) throw dbError
}
