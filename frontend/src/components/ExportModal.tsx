import React, { useState } from 'react'
import { exportDataset } from '../api'

interface Props {
  datasetId: string
  labeledCount: number
  onClose: () => void
}

export default function ExportModal({ datasetId, labeledCount, onClose }: Props) {
  const [outputPath, setOutputPath] = useState('')
  const [datasetName, setDatasetName] = useState('my_dataset')
  const [trainRatio, setTrainRatio] = useState(0.8)
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<{ output_path: string; train_count: number; val_count: number } | null>(null)
  const [error, setError] = useState<string | null>(null)

  const trainCount = Math.round(labeledCount * trainRatio)
  const valCount = labeledCount - trainCount

  async function handleExport() {
    if (!outputPath.trim() || !datasetName.trim()) return
    setLoading(true)
    setError(null)
    setResult(null)
    try {
      const res = await exportDataset(datasetId, trainRatio, outputPath.trim(), datasetName.trim())
      setResult(res)
    } catch (e: unknown) {
      const axiosMsg = (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail
      setError(axiosMsg ?? 'Export failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm">
      <div className="bg-gray-900 border border-gray-700 rounded-xl shadow-2xl w-full max-w-md mx-4 p-6">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-xl font-semibold text-white">Export Dataset</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-white text-2xl leading-none">&times;</button>
        </div>

        {result ? (
          <div className="space-y-4">
            <div className="bg-green-900/40 border border-green-700 rounded-lg px-4 py-4 text-green-300">
              <p className="font-medium mb-2">Export successful!</p>
              <p className="text-sm text-green-400 break-all">{result.output_path}</p>
              <div className="mt-3 flex gap-6 text-sm">
                <span>Train: <strong className="text-white">{result.train_count}</strong></span>
                <span>Val: <strong className="text-white">{result.val_count}</strong></span>
              </div>
            </div>
            <button
              onClick={onClose}
              className="w-full px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium transition-colors"
            >
              Done
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-1.5">Output Directory</label>
              <input
                type="text"
                value={outputPath}
                onChange={e => setOutputPath(e.target.value)}
                placeholder="/path/to/output"
                className="w-full bg-gray-800 border border-gray-600 rounded-lg px-3 py-2.5 text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-300 mb-1.5">Dataset Name</label>
              <input
                type="text"
                value={datasetName}
                onChange={e => setDatasetName(e.target.value)}
                placeholder="my_dataset"
                className="w-full bg-gray-800 border border-gray-600 rounded-lg px-3 py-2.5 text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">
                Train/Val Split
                <span className="ml-2 text-blue-400">{Math.round(trainRatio * 100)}% / {Math.round((1 - trainRatio) * 100)}%</span>
              </label>
              <input
                type="range"
                min="50"
                max="95"
                value={Math.round(trainRatio * 100)}
                onChange={e => setTrainRatio(parseInt(e.target.value) / 100)}
                className="w-full accent-blue-500"
              />
              <div className="flex justify-between text-xs text-gray-500 mt-1">
                <span>50%</span>
                <span>95%</span>
              </div>
            </div>

            {/* Split preview */}
            <div className="bg-gray-800 rounded-lg px-4 py-3 flex justify-around text-sm">
              <div className="text-center">
                <p className="text-gray-400 text-xs mb-1">Total labeled</p>
                <p className="text-white font-semibold text-lg">{labeledCount}</p>
              </div>
              <div className="text-center">
                <p className="text-blue-400 text-xs mb-1">Train</p>
                <p className="text-white font-semibold text-lg">{trainCount}</p>
              </div>
              <div className="text-center">
                <p className="text-purple-400 text-xs mb-1">Val</p>
                <p className="text-white font-semibold text-lg">{valCount}</p>
              </div>
            </div>

            {error && (
              <div className="bg-red-900/40 border border-red-700 rounded-lg px-4 py-3 text-red-300 text-sm">
                {error}
              </div>
            )}

            <div className="flex gap-3 pt-1">
              <button
                onClick={onClose}
                className="flex-1 px-4 py-2.5 rounded-lg border border-gray-600 text-gray-300 hover:bg-gray-800 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleExport}
                disabled={loading || !outputPath.trim() || !datasetName.trim()}
                className="flex-1 px-4 py-2.5 rounded-lg bg-purple-600 hover:bg-purple-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium transition-colors flex items-center justify-center gap-2"
              >
                {loading ? (
                  <>
                    <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                    </svg>
                    Exporting...
                  </>
                ) : 'Export'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
