import React, { useState, useCallback, useEffect } from 'react'
import { uploadDataset, importDataset, listDatasets } from '../api'
import type { Dataset } from '../types'

interface Props {
  onImport: (dataset: Dataset) => void
  onClose: () => void
}

// readEntries() returns at most 100 entries per call — keep calling until empty
async function readAllEntries(reader: FileSystemDirectoryReader): Promise<FileSystemEntry[]> {
  const all: FileSystemEntry[] = []
  while (true) {
    const batch = await new Promise<FileSystemEntry[]>((resolve, reject) =>
      reader.readEntries(resolve, reject)
    )
    if (batch.length === 0) break
    all.push(...batch)
  }
  return all
}

// Recursively collect every File with its relative path inside the folder
async function collectFiles(
  dir: FileSystemDirectoryEntry,
  prefix = '',
): Promise<Array<{ file: File; relativePath: string }>> {
  const entries = await readAllEntries(dir.createReader())
  const results: Array<{ file: File; relativePath: string }> = []

  for (const entry of entries) {
    if (entry.isFile) {
      const file = await new Promise<File>((resolve, reject) =>
        (entry as FileSystemFileEntry).file(resolve, reject)
      )
      results.push({ file, relativePath: prefix + entry.name })
    } else if (entry.isDirectory) {
      const children = await collectFiles(
        entry as FileSystemDirectoryEntry,
        prefix + entry.name + '/',
      )
      results.push(...children)
    }
  }
  return results
}

export default function ImportModal({ onImport, onClose }: Props) {
  const [path, setPath] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [dragOver, setDragOver] = useState(false)
  const [statusMsg, setStatusMsg] = useState<string | null>(null)
  const [uploadPct, setUploadPct] = useState<number | null>(null)

  const finishImport = useCallback(async (datasetId: string) => {
    const { datasets } = await listDatasets()
    const ds = datasets.find(d => d.id === datasetId)
    if (ds) onImport(ds)
  }, [onImport])

  // Drop a folder → read all files → upload to backend
  const handleFolderDrop = useCallback(async (entry: FileSystemDirectoryEntry) => {
    setLoading(true)
    setError(null)
    setUploadPct(null)

    try {
      setStatusMsg(`Reading "${entry.name}"…`)
      const files = await collectFiles(entry)

      if (files.length === 0) {
        throw new Error('No files found in the dropped folder.')
      }

      setStatusMsg(`Uploading ${files.length} files…`)
      const result = await uploadDataset(entry.name, files, pct => {
        setUploadPct(pct)
        setStatusMsg(`Uploading… ${pct}%`)
      })

      setStatusMsg('Processing…')
      await finishImport(result.dataset_id)
    } catch (e: unknown) {
      const msg = (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail
        ?? (e instanceof Error ? e.message : 'Upload failed')
      setError(msg)
      setStatusMsg(null)
    } finally {
      setLoading(false)
      setUploadPct(null)
    }
  }, [finishImport])

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setDragOver(true)
  }, [])

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setDragOver(false)
  }, [])

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setDragOver(false)
    setError(null)

    const item = Array.from(e.dataTransfer.items).find(it => it.kind === 'file')
    if (!item) { setError('Please drag a folder from Finder.'); return }

    const entry = item.webkitGetAsEntry?.()
    if (!entry) { setError('Browser does not support folder reading.'); return }
    if (!entry.isDirectory) { setError('Please drop a folder, not a file.'); return }

    handleFolderDrop(entry as FileSystemDirectoryEntry)
  }, [handleFolderDrop])

  // Manual path import (fallback)
  const runPathImport = useCallback(async () => {
    if (!path.trim()) return
    setLoading(true)
    setError(null)
    setStatusMsg('Importing…')
    try {
      const result = await importDataset(path.trim())
      await finishImport(result.dataset_id)
    } catch (e: unknown) {
      const msg = (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail
        ?? (e instanceof Error ? e.message : 'Import failed')
      setError(msg)
    } finally {
      setLoading(false)
      setStatusMsg(null)
    }
  }, [path, finishImport])

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'Enter' && !loading && path.trim()) runPathImport()
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [onClose, loading, path, runPathImport])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm">
      <div className="bg-gray-900 border border-gray-700 rounded-xl shadow-2xl w-full max-w-md mx-4 p-6">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-xl font-semibold text-white">Import Dataset</h2>
          <button onClick={onClose} disabled={loading}
            className="text-gray-400 hover:text-white transition-colors text-2xl leading-none disabled:opacity-40">
            &times;
          </button>
        </div>

        <div className="space-y-4">
          {/* Drop zone */}
          <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={`border-2 border-dashed rounded-xl py-10 px-6 text-center transition-all select-none ${
              loading
                ? 'border-blue-500 bg-blue-950/30'
                : dragOver
                ? 'border-blue-400 bg-blue-950/40 scale-[1.01]'
                : 'border-gray-600 hover:border-gray-500 bg-gray-800/20'
            }`}
          >
            {loading ? (
              <div className="flex flex-col items-center gap-3">
                <svg className="animate-spin h-7 w-7 text-blue-400" viewBox="0 0 24 24" fill="none">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                </svg>
                <p className="text-blue-300 text-sm">{statusMsg}</p>
                {uploadPct !== null && (
                  <div className="w-48 bg-gray-700 rounded-full h-1.5">
                    <div
                      className="bg-blue-500 h-1.5 rounded-full transition-all duration-150"
                      style={{ width: `${uploadPct}%` }}
                    />
                  </div>
                )}
              </div>
            ) : (
              <div className="flex flex-col items-center gap-3 pointer-events-none">
                <svg
                  className={`h-10 w-10 transition-colors ${dragOver ? 'text-blue-400' : 'text-gray-500'}`}
                  fill="none" stroke="currentColor" viewBox="0 0 24 24"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                    d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V7z" />
                </svg>
                <div>
                  <p className={`text-sm font-medium transition-colors ${dragOver ? 'text-blue-300' : 'text-gray-300'}`}>
                    {dragOver ? 'Drop your folder here' : 'Drag a folder from Finder'}
                  </p>
                  <p className="text-xs text-gray-600 mt-1">or type the path below</p>
                </div>
              </div>
            )}
          </div>

          {error && (
            <div className="bg-red-900/40 border border-red-700 rounded-lg px-4 py-3 text-red-300 text-sm">
              {error}
            </div>
          )}

          {/* Manual path fallback */}
          {!loading && (
            <>
              <div>
                <input
                  type="text"
                  value={path}
                  onChange={e => { setPath(e.target.value); setError(null) }}
                  placeholder="/path/to/your/dataset"
                  className="w-full bg-gray-800 border border-gray-600 rounded-lg px-4 py-3 text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition text-sm"
                />
                <p className="mt-1.5 text-xs text-gray-500">
                  Supports both flat folders and images/labels subfolder structure
                </p>
              </div>
              <div className="flex gap-3">
                <button onClick={onClose}
                  className="flex-1 px-4 py-2.5 rounded-lg border border-gray-600 text-gray-300 hover:bg-gray-800 transition-colors">
                  Cancel
                </button>
                <button onClick={runPathImport} disabled={!path.trim()}
                  className="flex-1 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium transition-colors">
                  Import
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
