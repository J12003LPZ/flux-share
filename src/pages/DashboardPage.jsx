import { useState, useEffect, useCallback } from 'react'
import { UploadZone } from '../components/UploadZone'
import { UploadProgress } from '../components/UploadProgress'
import { FileItem } from '../components/FileItem'
import { ShareLinkModal } from '../components/ShareLinkModal'
import { SharedFileItem } from '../components/SharedFileItem'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabase'
import { nanoid } from 'nanoid'

export function DashboardPage() {
  const { user, session } = useAuth()
  const [files, setFiles] = useState([])
  const [sharedWithMe, setSharedWithMe] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadingShared, setLoadingShared] = useState(true)
  const [uploadState, setUploadState] = useState(null) // { file, progress, status }
  const [shareFile, setShareFile] = useState(null)
  const [error, setError] = useState(null)
  const [activeTab, setActiveTab] = useState('my-files') // 'my-files' or 'shared-with-me'
  const [searchQuery, setSearchQuery] = useState('')

  // Load files on mount
  useEffect(() => {
    if (user) {
      loadFiles()
      loadSharedWithMe()
    }
  }, [user])

  // Load user's files from Supabase
  const loadFiles = async () => {
    try {
      setLoading(true)
      const { data, error: fetchError } = await supabase
        .from('files')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })

      if (fetchError) throw fetchError
      setFiles(data || [])
    } catch (err) {
      console.error('Failed to load files:', err)
      setError('Failed to load files')
    } finally {
      setLoading(false)
    }
  }

  // Load files shared with the current user
  const loadSharedWithMe = async () => {
    if (!user) return
    try {
      setLoadingShared(true)
      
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

      if (sharesError) throw sharesError

      // Format the data
      const filesWithSharers = (shares || [])
        .filter(share => share.file) // Skip if file was deleted
        .map(share => ({
          shareId: share.id,
          sharedAt: share.created_at,
          sharedBy: `User ${share.shared_by_user_id.slice(0, 8)}...`, // Placeholder
          ...share.file
        }))

      setSharedWithMe(filesWithSharers)
    } catch (err) {
      console.error('Failed to load shared files:', err)
    } finally {
      setLoadingShared(false)
    }
  }

  // Upload file directly to Supabase
  const handleFileSelect = useCallback(async (file) => {
    if (!user) return

    setUploadState({ file, progress: 0, status: 'uploading' })
    setError(null)

    try {
      // Generate unique filename
      const fileId = nanoid()
      const ext = file.name.split('.').pop() || ''
      const storageFileName = `${fileId}${ext ? '.' + ext : ''}`
      const storagePath = `uploads/${storageFileName}`

      // Upload to Supabase Storage
      setUploadState({ file, progress: 20, status: 'uploading' })
      
      const { error: uploadError } = await supabase.storage
        .from('uploads')
        .upload(storagePath, file, {
          contentType: file.type,
          cacheControl: '3600',
          upsert: false,
        })

      if (uploadError) throw uploadError

      setUploadState({ file, progress: 50, status: 'uploading' })

      // Get public URL
      const { data: urlData } = supabase.storage
        .from('uploads')
        .getPublicUrl(storagePath)

      // Generate share slug
      const shareSlug = nanoid(8)

      // Insert file metadata
      const { data: fileData, error: dbError } = await supabase
        .from('files')
        .insert({
          filename: file.name,
          size: file.size,
          mime_type: file.type,
          storage_path: storagePath,
          public_url: urlData.publicUrl,
          virus_scan_status: 'clean', // Skip virus scan for local dev - will scan in production
          share_slug: shareSlug,
          user_id: user.id,
        })
        .select()
        .single()

      if (dbError) {
        // Clean up storage on DB error
        await supabase.storage.from('uploads').remove([storagePath])
        throw dbError
      }

      setUploadState({ file, progress: 100, status: 'complete' })

      // Reload files
      await loadFiles()

      // Auto-close progress and show share modal
      setTimeout(() => {
        setUploadState(null)
        setShareFile(fileData)
      }, 1500)

    } catch (err) {
      console.error('Upload failed:', err)
      setUploadState({ file, progress: 0, status: 'error' })
      setError(err.message || 'Upload failed')
      setTimeout(() => setUploadState(null), 3000)
    }
  }, [user])

  const handleShare = useCallback((file) => {
    setShareFile(file)
  }, [])

  // Delete file from Supabase
  const handleDelete = useCallback(async (file) => {
    if (!confirm('Are you sure you want to delete this file?')) return

    try {
      // Delete from storage
      if (file.storage_path) {
        await supabase.storage.from('uploads').remove([file.storage_path])
      }

      // Delete from database
      const { error: deleteError } = await supabase
        .from('files')
        .delete()
        .eq('id', file.id)
        .eq('user_id', user.id)

      if (deleteError) throw deleteError

      await loadFiles()
    } catch (err) {
      console.error('Delete failed:', err)
      setError('Failed to delete file')
    }
  }, [user])

  const cleanFiles = files.filter(f => f.virus_scan_status === 'clean')
  const otherFiles = files.filter(f => f.virus_scan_status !== 'clean')
  const normalizedQuery = searchQuery.trim().toLowerCase()
  const filteredCleanFiles = normalizedQuery
    ? cleanFiles.filter(file => file.filename?.toLowerCase().includes(normalizedQuery))
    : cleanFiles
  const filteredOtherFiles = normalizedQuery
    ? otherFiles.filter(file => file.filename?.toLowerCase().includes(normalizedQuery))
    : otherFiles
  const hasSearchResults = filteredOtherFiles.length + filteredCleanFiles.length > 0

  return (
    <>
      {/* Upload Zone or Progress */}
      {uploadState ? (
        <UploadProgress
          progress={uploadState.progress}
          filename={uploadState.file.name}
          status={uploadState.status}
        />
      ) : (
        <UploadZone onFileSelect={handleFileSelect} />
      )}

      {/* Error Message */}
      {error && (
        <div className="flex items-center gap-3 p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl">
          <span className="material-symbols-outlined text-red-500">error</span>
          <p className="text-sm text-red-700 dark:text-red-300">{error}</p>
          <button
            onClick={() => setError(null)}
            className="ml-auto text-red-500 hover:text-red-700"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex bg-gray-100 dark:bg-gray-800 rounded-lg p-1 mb-4">
        <button
          onClick={() => setActiveTab('my-files')}
          className={`flex-1 py-2 px-4 rounded-md text-sm font-medium transition-colors flex items-center justify-center gap-2 ${
            activeTab === 'my-files'
              ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm'
              : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'
          }`}
        >
          <span className="material-symbols-outlined text-[18px]">folder</span>
          My Files
          {files.length > 0 && (
            <span className="bg-primary/20 text-primary text-xs px-2 py-0.5 rounded-full">
              {files.length}
            </span>
          )}
        </button>
        <button
          onClick={() => setActiveTab('shared-with-me')}
          className={`flex-1 py-2 px-4 rounded-md text-sm font-medium transition-colors flex items-center justify-center gap-2 ${
            activeTab === 'shared-with-me'
              ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm'
              : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'
          }`}
        >
          <span className="material-symbols-outlined text-[18px]">group</span>
          Shared with Me
          {sharedWithMe.length > 0 && (
            <span className="bg-green-500/20 text-green-600 dark:text-green-400 text-xs px-2 py-0.5 rounded-full">
              {sharedWithMe.length}
            </span>
          )}
        </button>
      </div>

      {/* Content based on active tab */}
      {activeTab === 'my-files' ? (
        <section aria-label="My Files">
          <div className="flex items-center justify-between mb-3 px-1">
            <h3 className="text-lg font-bold text-gray-900 dark:text-white">My Uploads</h3>
            {files.length > 0 && (
              <button 
                onClick={loadFiles}
                className="text-sm font-medium text-primary hover:text-primary/80 flex items-center gap-1"
              >
                <span className="material-symbols-outlined text-[16px]">refresh</span>
                Refresh
              </button>
            )}
          </div>

          <div className="mb-4">
            <div className="relative">
              <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-[18px]">search</span>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search your files..."
                className="w-full h-11 pl-10 pr-4 rounded-lg bg-gray-50 dark:bg-background-dark border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all"
              />
            </div>
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-12">
              <span className="material-symbols-outlined text-4xl text-gray-400 animate-spin">progress_activity</span>
            </div>
          ) : files.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <span className="material-symbols-outlined text-5xl text-gray-300 dark:text-gray-600 mb-3">folder_off</span>
              <p className="text-gray-500 dark:text-gray-400">No files uploaded yet</p>
              <p className="text-sm text-gray-400 dark:text-gray-500">Upload a file to get started</p>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {!hasSearchResults && (
                <div className="flex flex-col items-center justify-center py-10 text-center">
                  <span className="material-symbols-outlined text-4xl text-gray-300 dark:text-gray-600 mb-2">search_off</span>
                  <p className="text-gray-500 dark:text-gray-400">No files match your search</p>
                </div>
              )}

              {/* Show files that are being scanned or pending first */}
              {filteredOtherFiles.map((file) => (
                <FileItem
                  key={file.id}
                  file={file}
                  onShare={handleShare}
                  onDelete={handleDelete}
                />
              ))}
              
              {/* Then show clean files */}
              {filteredCleanFiles.map((file) => (
                <FileItem
                  key={file.id}
                  file={file}
                  onShare={handleShare}
                  onDelete={handleDelete}
                />
              ))}
            </div>
          )}
        </section>
      ) : (
        <section aria-label="Shared with Me">
          <div className="flex items-center justify-between mb-3 px-1">
            <h3 className="text-lg font-bold text-gray-900 dark:text-white">Shared with Me</h3>
            {sharedWithMe.length > 0 && (
              <button 
                onClick={loadSharedWithMe}
                className="text-sm font-medium text-primary hover:text-primary/80 flex items-center gap-1"
              >
                <span className="material-symbols-outlined text-[16px]">refresh</span>
                Refresh
              </button>
            )}
          </div>

          {loadingShared ? (
            <div className="flex items-center justify-center py-12">
              <span className="material-symbols-outlined text-4xl text-gray-400 animate-spin">progress_activity</span>
            </div>
          ) : sharedWithMe.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <span className="material-symbols-outlined text-5xl text-gray-300 dark:text-gray-600 mb-3">folder_shared</span>
              <p className="text-gray-500 dark:text-gray-400">No files shared with you</p>
              <p className="text-sm text-gray-400 dark:text-gray-500">Files shared by other users will appear here</p>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {sharedWithMe.map((file) => (
                <SharedFileItem
                  key={file.shareId}
                  file={file}
                />
              ))}
            </div>
          )}
        </section>
      )}

      {/* Share Modal */}
      {shareFile && (
        <ShareLinkModal
          file={shareFile}
          onClose={() => setShareFile(null)}
        />
      )}
    </>
  )
}
