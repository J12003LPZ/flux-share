import { useRef, useState, useCallback } from 'react'

const MAX_FILE_SIZE = 25 * 1024 * 1024 // 25MB

export function UploadZone({ onFileSelect, disabled = false }) {
  const [isDragOver, setIsDragOver] = useState(false)
  const fileInputRef = useRef(null)

  const handleDragOver = useCallback((e) => {
    e.preventDefault()
    e.stopPropagation()
    if (!disabled) {
      setIsDragOver(true)
    }
  }, [disabled])

  const handleDragLeave = useCallback((e) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragOver(false)
  }, [])

  const handleDrop = useCallback((e) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragOver(false)

    if (disabled) return

    const files = Array.from(e.dataTransfer.files)
    if (files.length > 0) {
      const file = files[0]
      if (file.size > MAX_FILE_SIZE) {
        alert(`File too large. Maximum size is ${MAX_FILE_SIZE / (1024 * 1024)}MB`)
        return
      }
      onFileSelect(file)
    }
  }, [disabled, onFileSelect])

  const handleFileInputChange = useCallback((e) => {
    const file = e.target.files?.[0]
    if (file) {
      if (file.size > MAX_FILE_SIZE) {
        alert(`File too large. Maximum size is ${MAX_FILE_SIZE / (1024 * 1024)}MB`)
        return
      }
      onFileSelect(file)
    }
    // Reset input so same file can be selected again
    e.target.value = ''
  }, [onFileSelect])

  const handleBrowseClick = useCallback(() => {
    fileInputRef.current?.click()
  }, [])

  return (
    <section aria-label="Upload Area">
      <div
        className={`group relative flex flex-col items-center justify-center w-full rounded-2xl border-2 border-dashed transition-all duration-300 px-6 py-10 gap-5 ${
          isDragOver
            ? 'border-primary bg-primary/5 scale-[1.02]'
            : 'border-gray-300 dark:border-gray-700 bg-surface-light dark:bg-surface-dark/50 hover:bg-gray-50 dark:hover:bg-surface-dark'
        } ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={disabled ? undefined : handleBrowseClick}
      >
        <div className={`flex items-center justify-center w-16 h-16 rounded-full bg-primary/10 text-primary transition-transform duration-300 ${
          isDragOver ? 'scale-125' : 'group-hover:scale-110'
        }`}>
          <span className="material-symbols-outlined text-3xl">cloud_upload</span>
        </div>
        
        <div className="flex flex-col items-center gap-1.5 text-center">
          <h2 className="text-lg font-bold text-gray-900 dark:text-white">
            {isDragOver ? 'Drop your file here' : 'Tap to upload files'}
          </h2>
          <p className="text-sm text-gray-500 dark:text-gray-400 max-w-[240px]">
            Upload documents, photos, or videos safely to your cloud.
          </p>
          <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">
            Max file size: {MAX_FILE_SIZE / (1024 * 1024)}MB
          </p>
        </div>
        
        <button
          type="button"
          disabled={disabled}
          onClick={(e) => {
            e.stopPropagation()
            handleBrowseClick()
          }}
          className="flex w-full max-w-[200px] items-center justify-center gap-2 h-11 px-6 bg-primary hover:bg-primary/90 text-white text-sm font-bold rounded-xl shadow-lg shadow-primary/20 transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <span className="material-symbols-outlined text-[20px]">folder_open</span>
          <span>Browse Files</span>
        </button>

        <input
          ref={fileInputRef}
          type="file"
          className="hidden"
          onChange={handleFileInputChange}
          disabled={disabled}
        />
      </div>
    </section>
  )
}
