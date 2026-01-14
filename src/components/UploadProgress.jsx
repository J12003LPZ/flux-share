export function UploadProgress({ progress, filename, status }) {
  const getStatusText = () => {
    switch (status) {
      case 'uploading':
        return 'Uploading...'
      case 'scanning':
        return 'Scanning for viruses...'
      case 'processing':
        return 'Processing...'
      case 'complete':
        return 'Complete!'
      case 'error':
        return 'Error'
      default:
        return 'Preparing...'
    }
  }

  const getStatusIcon = () => {
    switch (status) {
      case 'uploading':
        return 'cloud_upload'
      case 'scanning':
        return 'shield'
      case 'processing':
        return 'sync'
      case 'complete':
        return 'check_circle'
      case 'error':
        return 'error'
      default:
        return 'pending'
    }
  }

  const getStatusColor = () => {
    switch (status) {
      case 'complete':
        return 'text-green-500'
      case 'error':
        return 'text-red-500'
      default:
        return 'text-primary'
    }
  }

  return (
    <div className="w-full bg-surface-light dark:bg-surface-dark rounded-xl p-4 border border-gray-200 dark:border-gray-700">
      <div className="flex items-center gap-3 mb-3">
        <div className={`flex items-center justify-center w-10 h-10 rounded-full bg-primary/10 ${getStatusColor()}`}>
          <span className={`material-symbols-outlined ${status === 'scanning' || status === 'processing' ? 'animate-spin' : ''}`}>
            {getStatusIcon()}
          </span>
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-gray-900 dark:text-white truncate">
            {filename}
          </p>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            {getStatusText()}
          </p>
        </div>
        <span className="text-sm font-medium text-gray-600 dark:text-gray-300">
          {progress}%
        </span>
      </div>
      
      {/* Progress bar */}
      <div className="w-full h-2 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
        <div
          className={`h-full transition-all duration-300 rounded-full ${
            status === 'error' ? 'bg-red-500' : status === 'complete' ? 'bg-green-500' : 'bg-primary'
          }`}
          style={{ width: `${progress}%` }}
        />
      </div>
    </div>
  )
}
