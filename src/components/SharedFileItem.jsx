// Helper to get icon and colors based on file type
function getFileTypeInfo(mimeType, filename) {
  const ext = filename?.split('.').pop()?.toLowerCase()
  
  if (mimeType?.startsWith('image/') || ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg'].includes(ext)) {
    return { icon: 'image', bgClass: 'bg-blue-50 dark:bg-blue-900/20', textClass: 'text-blue-500 dark:text-blue-400' }
  }
  if (mimeType === 'application/pdf' || ext === 'pdf') {
    return { icon: 'picture_as_pdf', bgClass: 'bg-red-50 dark:bg-red-900/20', textClass: 'text-red-500 dark:text-red-400' }
  }
  if (mimeType?.startsWith('audio/') || ['mp3', 'wav', 'ogg', 'flac'].includes(ext)) {
    return { icon: 'audio_file', bgClass: 'bg-purple-50 dark:bg-purple-900/20', textClass: 'text-purple-500 dark:text-purple-400' }
  }
  if (mimeType?.startsWith('video/') || ['mp4', 'webm', 'mov', 'avi'].includes(ext)) {
    return { icon: 'video_file', bgClass: 'bg-pink-50 dark:bg-pink-900/20', textClass: 'text-pink-500 dark:text-pink-400' }
  }
  if (['zip', 'rar', '7z', 'tar', 'gz'].includes(ext) || mimeType?.includes('zip') || mimeType?.includes('archive')) {
    return { icon: 'folder_zip', bgClass: 'bg-yellow-50 dark:bg-yellow-900/20', textClass: 'text-yellow-600 dark:text-yellow-400' }
  }
  if (['doc', 'docx'].includes(ext) || mimeType?.includes('word')) {
    return { icon: 'description', bgClass: 'bg-blue-50 dark:bg-blue-900/20', textClass: 'text-blue-600 dark:text-blue-400' }
  }
  if (['xls', 'xlsx'].includes(ext) || mimeType?.includes('spreadsheet')) {
    return { icon: 'table_chart', bgClass: 'bg-green-50 dark:bg-green-900/20', textClass: 'text-green-600 dark:text-green-400' }
  }
  
  return { icon: 'draft', bgClass: 'bg-gray-50 dark:bg-gray-800', textClass: 'text-gray-500 dark:text-gray-400' }
}

// Format file size
function formatFileSize(bytes) {
  if (bytes === 0) return '0 B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i]
}

// Format relative time
function formatRelativeTime(dateString) {
  const date = new Date(dateString)
  const now = new Date()
  const diffMs = now - date
  const diffMins = Math.floor(diffMs / 60000)
  const diffHours = Math.floor(diffMs / 3600000)
  const diffDays = Math.floor(diffMs / 86400000)

  if (diffMins < 1) return 'Just now'
  if (diffMins < 60) return `${diffMins}m ago`
  if (diffHours < 24) return `${diffHours}h ago`
  if (diffDays < 7) return `${diffDays}d ago`
  return date.toLocaleDateString()
}

export function SharedFileItem({ file }) {
  const { icon, bgClass, textClass } = getFileTypeInfo(file.mime_type, file.filename)
  
  const handleDownload = () => {
    if (file.public_url) {
      window.open(file.public_url, '_blank')
    }
  }

  return (
    <div className="flex items-center gap-4 bg-surface-light dark:bg-surface-dark p-3 rounded-xl border border-gray-100 dark:border-gray-800 shadow-sm">
      {/* File Icon */}
      <div className={`flex items-center justify-center shrink-0 w-12 h-12 rounded-lg ${bgClass} ${textClass}`}>
        <span className="material-symbols-outlined">{icon}</span>
      </div>
      
      {/* File Info */}
      <div className="flex flex-col flex-1 min-w-0">
        <p className="text-sm font-semibold truncate text-gray-900 dark:text-white">
          {file.filename}
        </p>
        <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400 flex-wrap">
          <span>{formatFileSize(file.size)}</span>
          <span className="w-1 h-1 rounded-full bg-gray-300 dark:bg-gray-600"></span>
          <span className="inline-flex items-center gap-1">
            <span className="material-symbols-outlined text-[14px]">person</span>
            {file.sharedBy}
          </span>
          <span className="w-1 h-1 rounded-full bg-gray-300 dark:bg-gray-600"></span>
          <span>{formatRelativeTime(file.sharedAt)}</span>
        </div>
      </div>
      
      {/* Actions */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          onClick={handleDownload}
          className="flex items-center justify-center w-9 h-9 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-primary/10 hover:text-primary transition-colors"
          title="Download file"
        >
          <span className="material-symbols-outlined text-[20px]">download</span>
        </button>
      </div>
    </div>
  )
}
