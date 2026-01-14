import { useState, useEffect } from 'react'
import { useParams, Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import logo from '../assets/logo/logo.png'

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

export function SharedFilePage() {
  const { slug } = useParams()
  const [file, setFile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    async function fetchFile() {
      try {
        setLoading(true)
        
        // Fetch directly from Supabase - works locally and in production
        const { data, error: fetchError } = await supabase
          .from('files')
          .select('*')
          .eq('share_slug', slug)
          .eq('virus_scan_status', 'clean')
          .single()

        if (fetchError || !data) {
          setError('File not found or has been removed')
          return
        }

        setFile(data)
      } catch (err) {
        console.error('Failed to fetch file:', err)
        setError('Failed to load file')
      } finally {
        setLoading(false)
      }
    }

    if (slug) {
      fetchFile()
    }
  }, [slug])

  const handleDownload = () => {
    if (file?.public_url) {
      window.open(file.public_url, '_blank')
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-background-light dark:bg-background-dark flex items-center justify-center">
        <div className="text-center">
          <span className="material-symbols-outlined text-5xl text-primary animate-spin">progress_activity</span>
          <p className="text-gray-500 dark:text-gray-400 mt-4">Loading file...</p>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="min-h-screen bg-background-light dark:bg-background-dark flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-surface-light dark:bg-surface-dark rounded-2xl p-8 text-center shadow-xl">
          <div className="w-16 h-16 mx-auto rounded-full bg-red-500/10 flex items-center justify-center mb-4">
            <span className="material-symbols-outlined text-red-500 text-4xl">error</span>
          </div>
          <h1 className="text-xl font-bold text-gray-900 dark:text-white mb-2">{error}</h1>
          <p className="text-gray-500 dark:text-gray-400 mb-6">
            The file you're looking for might have been removed or the link is invalid.
          </p>
          <Link
            to="/"
            className="inline-flex items-center gap-2 px-6 py-3 bg-primary hover:bg-primary/90 text-white font-semibold rounded-xl transition-colors"
          >
            <span className="material-symbols-outlined">home</span>
            Go to Dashboard
          </Link>
        </div>
      </div>
    )
  }

  const { icon, bgClass, textClass } = getFileIcon(file?.mime_type, file?.filename)

  return (
    <div className="min-h-screen bg-background-light dark:bg-background-dark flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-surface-light dark:bg-surface-dark rounded-2xl shadow-xl overflow-hidden">
        {/* Header */}
        <div className="bg-gradient-to-r from-primary to-blue-600 p-6 text-center">
          <img src={logo} alt="FluxShare" className="h-10 w-auto mx-auto mb-4 brightness-0 invert" />
          <h1 className="text-xl font-bold text-white">Shared File</h1>
        </div>

        {/* File Info */}
        <div className="p-6">
          <div className="flex items-center gap-4 p-4 bg-gray-50 dark:bg-background-dark rounded-xl mb-6">
            <div className={`w-14 h-14 shrink-0 rounded-xl ${bgClass} flex items-center justify-center ${textClass}`}>
              <span className="material-symbols-outlined text-3xl">{icon}</span>
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-gray-900 dark:text-white truncate">{file?.filename}</p>
              <p className="text-sm text-gray-500 dark:text-gray-400">{formatFileSize(file?.size || 0)}</p>
            </div>
          </div>

          {/* Security Badge */}
          <div className="flex items-center gap-3 p-4 bg-green-50 dark:bg-green-900/20 rounded-xl mb-6">
            <span className="material-symbols-outlined text-green-500">verified</span>
            <div>
              <p className="font-medium text-green-700 dark:text-green-300">Scanned & Safe</p>
              <p className="text-sm text-green-600 dark:text-green-400">No threats detected by VirusTotal</p>
            </div>
          </div>

          {/* Download Button */}
          <button
            onClick={handleDownload}
            className="w-full flex items-center justify-center gap-2 h-14 bg-primary hover:bg-primary/90 text-white font-bold rounded-xl shadow-lg shadow-primary/20 transition-all active:scale-95"
          >
            <span className="material-symbols-outlined">download</span>
            Download File
          </button>

          {/* Upload Your Own */}
          <div className="mt-6 text-center">
            <p className="text-sm text-gray-500 dark:text-gray-400 mb-2">Want to share your own files?</p>
            <Link
              to="/"
              className="text-primary hover:text-primary/80 font-medium inline-flex items-center gap-1"
            >
              Go to Dashboard
              <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
