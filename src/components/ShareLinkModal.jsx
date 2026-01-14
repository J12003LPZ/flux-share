import { useState, useCallback, useEffect } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabase'

// Format file size
function formatFileSize(bytes) {
  if (bytes === 0) return '0 B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i]
}

// Get file icon based on type
function getFileIcon(mimeType, filename) {
  const ext = filename?.split('.').pop()?.toLowerCase()
  
  if (mimeType?.startsWith('image/')) return { icon: 'image', bgClass: 'bg-blue-500/20', textClass: 'text-blue-500' }
  if (mimeType === 'application/pdf' || ext === 'pdf') return { icon: 'picture_as_pdf', bgClass: 'bg-red-500/20', textClass: 'text-red-500' }
  if (mimeType?.startsWith('audio/')) return { icon: 'audio_file', bgClass: 'bg-purple-500/20', textClass: 'text-purple-500' }
  if (mimeType?.startsWith('video/')) return { icon: 'video_file', bgClass: 'bg-pink-500/20', textClass: 'text-pink-500' }
  if (['zip', 'rar', '7z'].includes(ext)) return { icon: 'folder_zip', bgClass: 'bg-yellow-500/20', textClass: 'text-yellow-500' }
  
  return { icon: 'draft', bgClass: 'bg-gray-500/20', textClass: 'text-gray-500' }
}

export function ShareLinkModal({ file, onClose }) {
  const { session, user } = useAuth()
  const [copied, setCopied] = useState(false)
  const [activeTab, setActiveTab] = useState('link') // 'link' or 'user'
  const [recipientEmail, setRecipientEmail] = useState('')
  const [shareLoading, setShareLoading] = useState(false)
  const [shareError, setShareError] = useState(null)
  const [shareSuccess, setShareSuccess] = useState(null)
  const [sharedWith, setSharedWith] = useState([])
  const [loadingShares, setLoadingShares] = useState(false)
  
  const shareUrl = `${window.location.origin}/f/${file.share_slug}`
  const { icon, bgClass, textClass } = getFileIcon(file.mime_type, file.filename)

  // Load existing shares when user tab is active
  useEffect(() => {
    if (activeTab === 'user' && session?.access_token) {
      loadSharedWith()
    }
  }, [activeTab, session])

  const loadSharedWith = async () => {
    if (!session?.access_token) return
    setLoadingShares(true)
    try {
      // Get shares for this file
      const { data: shares, error } = await supabase
        .from('shared_files')
        .select('id, shared_with_user_id, created_at')
        .eq('file_id', file.id)
        .eq('shared_by_user_id', user.id)

      if (error) throw error

      // Get user emails using RPC
      const sharedWithEmails = []
      for (const share of shares || []) {
        // We can't get emails directly, so we'll store user_id for now
        // In production, you'd have a profiles table or use an API
        sharedWithEmails.push({
          id: share.id,
          recipientId: share.shared_with_user_id,
          email: `User ${share.shared_with_user_id.slice(0, 8)}...`, // Placeholder
          sharedAt: share.created_at
        })
      }
      setSharedWith(sharedWithEmails)
    } catch (err) {
      console.error('Failed to load shares:', err)
    } finally {
      setLoadingShares(false)
    }
  }

  const handleShareWithUser = async (e) => {
    e.preventDefault()
    if (!recipientEmail.trim() || !user) return

    setShareLoading(true)
    setShareError(null)
    setShareSuccess(null)

    try {
      // Prevent sharing with self
      if (recipientEmail.toLowerCase() === user.email?.toLowerCase()) {
        throw new Error('You cannot share a file with yourself')
      }

      // Find recipient user by email using RPC
      const { data: recipientId, error: lookupError } = await supabase
        .rpc('get_user_id_by_email', { target_email: recipientEmail.trim() })

      if (lookupError) throw lookupError
      if (!recipientId) {
        throw new Error('User not found with that email')
      }

      // Create share record
      const { error: shareError } = await supabase
        .from('shared_files')
        .insert({
          file_id: file.id,
          shared_by_user_id: user.id,
          shared_with_user_id: recipientId
        })

      if (shareError) {
        if (shareError.code === '23505') {
          throw new Error('File already shared with this user')
        }
        throw shareError
      }

      const { error: notificationError } = await supabase.from('notifications').insert({
        user_id: recipientId,
        type: 'file_shared',
        title: 'New file shared with you',
        message: `${user.email} shared "${file.filename}" with you`,
        data: { fileId: file.id, sharedBy: user.id, sharedByEmail: user.email }
      })

      if (notificationError) {
        console.error('Failed to create notification:', notificationError)
      }

      setShareSuccess(`Shared with ${recipientEmail}`)
      setRecipientEmail('')
      loadSharedWith()

      setTimeout(() => setShareSuccess(null), 3000)
    } catch (err) {
      setShareError(err.message)
    } finally {
      setShareLoading(false)
    }
  }

  const handleRemoveShare = async (shareId, email) => {
    if (!confirm(`Remove ${email}'s access to this file?`)) return

    try {
      const { error } = await supabase
        .from('shared_files')
        .delete()
        .eq('id', shareId)

      if (error) throw error
      loadSharedWith()
    } catch (err) {
      console.error('Failed to remove share:', err)
    }
  }

  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(shareUrl)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch (err) {
      console.error('Failed to copy:', err)
    }
  }, [shareUrl])

  const handleShare = useCallback(async (method) => {
    const title = `Shared file: ${file.filename}`
    const text = `Check out this file: ${file.filename}`
    
    switch (method) {
      case 'email':
        // Use window.open for better compatibility
        window.open(`mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(text + '\n\n' + shareUrl)}`, '_self')
        break
      case 'message':
        window.open(`sms:?body=${encodeURIComponent(text + ' ' + shareUrl)}`, '_self')
        break
      case 'social':
        if (navigator.share) {
          try {
            await navigator.share({ title, text, url: shareUrl })
          } catch (err) {
            if (err.name !== 'AbortError') {
              console.error('Share failed:', err)
            }
          }
        } else {
          window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(shareUrl)}`, '_blank')
        }
        break
      case 'more':
        if (navigator.share) {
          try {
            await navigator.share({ title, text, url: shareUrl })
          } catch (err) {
            if (err.name !== 'AbortError') {
              console.error('Share failed:', err)
            }
          }
        }
        break
    }
  }, [file.filename, shareUrl])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      {/* Modal Card */}
      <div className="relative w-full max-w-sm flex flex-col bg-surface-dark border border-gray-700 rounded-2xl shadow-2xl p-6 animate-in zoom-in-95 duration-200 max-h-[90vh] overflow-hidden">
        {/* Header */}
        <div className="flex flex-col items-center gap-3 mb-4">
          <div className="rounded-full bg-green-500/20 p-3 flex items-center justify-center">
            <span className="material-symbols-outlined text-green-500 text-[32px]">check_circle</span>
          </div>
          <h2 className="text-white text-xl font-bold leading-tight">Share File</h2>
        </div>

        {/* File Info */}
        <div className="w-full bg-background-dark rounded-xl p-4 flex items-center gap-4 mb-4 border border-gray-700">
          <div className={`w-12 h-12 shrink-0 rounded-lg ${bgClass} flex items-center justify-center ${textClass}`}>
            <span className="material-symbols-outlined text-[28px]">{icon}</span>
          </div>
          <div className="flex flex-col overflow-hidden">
            <p className="text-white text-sm font-semibold truncate">{file.filename}</p>
            <p className="text-gray-400 text-xs">{formatFileSize(file.size)}</p>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex w-full mb-4 bg-background-dark rounded-lg p-1 border border-gray-700">
          <button
            onClick={() => setActiveTab('link')}
            className={`flex-1 py-2 px-3 rounded-md text-sm font-medium transition-colors ${
              activeTab === 'link'
                ? 'bg-primary text-white'
                : 'text-gray-400 hover:text-white'
            }`}
          >
            <span className="material-symbols-outlined text-[16px] mr-1 align-middle">link</span>
            Public Link
          </button>
          <button
            onClick={() => setActiveTab('user')}
            className={`flex-1 py-2 px-3 rounded-md text-sm font-medium transition-colors ${
              activeTab === 'user'
                ? 'bg-primary text-white'
                : 'text-gray-400 hover:text-white'
            }`}
          >
            <span className="material-symbols-outlined text-[16px] mr-1 align-middle">person_add</span>
            Share with User
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto">
          {activeTab === 'link' ? (
            <>
              {/* Copy Link Section */}
              <div className="w-full mb-4">
                <label className="text-gray-400 text-xs font-medium uppercase tracking-wider mb-2 block ml-1">
                  Share Link
                </label>
                <div className="flex w-full items-stretch rounded-lg group focus-within:ring-2 focus-within:ring-primary/50">
                  <input
                    className="flex w-full min-w-0 flex-1 resize-none overflow-hidden rounded-l-lg text-white border border-gray-600 bg-background-dark h-12 px-4 text-sm font-normal leading-normal focus:outline-none focus:border-primary border-r-0"
                    readOnly
                    value={shareUrl}
                  />
                  <button
                    onClick={handleCopy}
                    className="flex items-center justify-center px-4 bg-primary hover:bg-primary/90 transition-colors text-white font-medium text-sm rounded-r-lg cursor-pointer min-w-[80px]"
                  >
                    <span className="material-symbols-outlined mr-2 text-[20px]">
                      {copied ? 'check' : 'content_copy'}
                    </span>
                    {copied ? 'Copied!' : 'Copy'}
                  </button>
                </div>
              </div>

              {/* QR Code */}
              <div className="flex flex-col items-center gap-3 mb-4 w-full">
                <div className="bg-white p-3 rounded-lg">
                  <QRCodeSVG value={shareUrl} size={100} />
                </div>
                <p className="text-gray-400 text-xs">Scan to open on mobile</p>
              </div>

              {/* Social Actions */}
              <div className="w-full grid grid-cols-4 gap-2 mb-4">
                <a 
                  href={`https://mail.google.com/mail/?view=cm&fs=1&su=${encodeURIComponent(`Shared file: ${file.filename}`)}&body=${encodeURIComponent(`Check out this file: ${file.filename}\n\n${shareUrl}`)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex flex-col items-center gap-2 group"
                >
                  <div className="w-10 h-10 rounded-full bg-gray-800 group-hover:bg-gray-700 transition-colors flex items-center justify-center border border-gray-700">
                    <span className="material-symbols-outlined text-white text-[18px]">mail</span>
                  </div>
                  <span className="text-gray-400 text-[10px] font-medium">Email</span>
                </a>
                
                <button onClick={() => handleShare('message')} className="flex flex-col items-center gap-2 group">
                  <div className="w-10 h-10 rounded-full bg-gray-800 group-hover:bg-gray-700 transition-colors flex items-center justify-center border border-gray-700">
                    <span className="material-symbols-outlined text-white text-[18px]">chat_bubble</span>
                  </div>
                  <span className="text-gray-400 text-[10px] font-medium">Message</span>
                </button>
                
                <button onClick={() => handleShare('social')} className="flex flex-col items-center gap-2 group">
                  <div className="w-10 h-10 rounded-full bg-gray-800 group-hover:bg-gray-700 transition-colors flex items-center justify-center border border-gray-700">
                    <span className="material-symbols-outlined text-white text-[18px]">share</span>
                  </div>
                  <span className="text-gray-400 text-[10px] font-medium">Social</span>
                </button>
                
                <button onClick={() => handleShare('more')} className="flex flex-col items-center gap-2 group">
                  <div className="w-10 h-10 rounded-full bg-gray-800 group-hover:bg-gray-700 transition-colors flex items-center justify-center border border-gray-700">
                    <span className="material-symbols-outlined text-white text-[18px]">more_horiz</span>
                  </div>
                  <span className="text-gray-400 text-[10px] font-medium">More</span>
                </button>
              </div>
            </>
          ) : (
            <>
              {/* Share with User Form */}
              <form onSubmit={handleShareWithUser} className="w-full mb-4">
                <label className="text-gray-400 text-xs font-medium uppercase tracking-wider mb-2 block ml-1">
                  Share with FluxShare User
                </label>
                <div className="flex w-full items-stretch rounded-lg group focus-within:ring-2 focus-within:ring-primary/50">
                  <input
                    type="email"
                    placeholder="Enter user's email..."
                    className="flex w-full min-w-0 flex-1 rounded-l-lg text-white border border-gray-600 bg-background-dark h-12 px-4 text-sm font-normal leading-normal focus:outline-none focus:border-primary border-r-0 placeholder:text-gray-500"
                    value={recipientEmail}
                    onChange={(e) => setRecipientEmail(e.target.value)}
                    disabled={shareLoading}
                  />
                  <button
                    type="submit"
                    disabled={shareLoading || !recipientEmail.trim()}
                    className="flex items-center justify-center px-4 bg-primary hover:bg-primary/90 transition-colors text-white font-medium text-sm rounded-r-lg cursor-pointer min-w-[80px] disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {shareLoading ? (
                      <span className="material-symbols-outlined animate-spin text-[20px]">progress_activity</span>
                    ) : (
                      <>
                        <span className="material-symbols-outlined mr-1 text-[20px]">person_add</span>
                        Share
                      </>
                    )}
                  </button>
                </div>
              </form>

              {/* Error/Success Messages */}
              {shareError && (
                <div className="w-full p-3 mb-4 bg-red-900/20 border border-red-800 rounded-lg text-red-400 text-sm flex items-center gap-2">
                  <span className="material-symbols-outlined text-[18px]">error</span>
                  {shareError}
                </div>
              )}
              {shareSuccess && (
                <div className="w-full p-3 mb-4 bg-green-900/20 border border-green-800 rounded-lg text-green-400 text-sm flex items-center gap-2">
                  <span className="material-symbols-outlined text-[18px]">check_circle</span>
                  {shareSuccess}
                </div>
              )}

              {/* Shared With List */}
              <div className="w-full">
                <label className="text-gray-400 text-xs font-medium uppercase tracking-wider mb-2 block ml-1">
                  Shared With ({sharedWith.length})
                </label>
                {loadingShares ? (
                  <div className="flex items-center justify-center py-4">
                    <span className="material-symbols-outlined text-gray-400 animate-spin">progress_activity</span>
                  </div>
                ) : sharedWith.length === 0 ? (
                  <div className="text-center py-4 text-gray-500 text-sm">
                    Not shared with any users yet
                  </div>
                ) : (
                  <div className="space-y-2 max-h-32 overflow-y-auto">
                    {sharedWith.map((share) => (
                      <div
                        key={share.id}
                        className="flex items-center justify-between p-3 bg-background-dark rounded-lg border border-gray-700"
                      >
                        <div className="flex items-center gap-3 overflow-hidden">
                          <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center">
                            <span className="material-symbols-outlined text-primary text-[16px]">person</span>
                          </div>
                          <span className="text-white text-sm truncate">{share.email}</span>
                        </div>
                        <button
                          onClick={() => handleRemoveShare(share.id, share.email)}
                          className="text-gray-400 hover:text-red-400 transition-colors p-1"
                          title="Remove access"
                        >
                          <span className="material-symbols-outlined text-[18px]">close</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Close Button */}
        <button
          onClick={onClose}
          className="w-full h-12 mt-4 bg-gray-800 hover:bg-gray-700 text-white text-sm font-bold rounded-lg transition-colors border border-gray-700"
        >
          Close
        </button>
      </div>
    </div>
  )
}
