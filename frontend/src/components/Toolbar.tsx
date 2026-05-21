import React, { useState } from 'react'
import type { ClassDef } from '../types'
import ExportModal from './ExportModal'
import ClassEditor from './ClassEditor'

const COLORS = [
  '#FF6B6B', '#4ECDC4', '#45B7D1', '#FFA07A',
  '#98D8C8', '#DDA0DD', '#87CEEB', '#F0E68C', '#90EE90',
]

interface Props {
  datasetId: string | null
  classes: ClassDef[]
  selectedClass: number
  onClassChange: (id: number) => void
  onSave: () => void
  tool: 'select' | 'draw'
  onToolChange: (t: 'select' | 'draw') => void
  hasUnsaved: boolean
  labeledCount: number
  totalCount: number
  onClassesUpdate: (classes: ClassDef[]) => void
}

export default function Toolbar({
  datasetId,
  classes,
  selectedClass,
  onClassChange,
  onSave,
  tool,
  onToolChange,
  hasUnsaved,
  labeledCount,
  totalCount,
  onClassesUpdate,
}: Props) {
  const [showExport, setShowExport] = useState(false)
  const [showClassEditor, setShowClassEditor] = useState(false)

  return (
    <>
      <div className="h-14 bg-gray-900 border-t border-gray-800 flex items-center px-4 gap-4 flex-shrink-0">
        {/* Tool buttons */}
        <div className="flex items-center gap-1 border-r border-gray-700 pr-4">
          <button
            onClick={() => onToolChange('select')}
            title="Select tool (Esc)"
            className={`px-3 py-1.5 rounded text-sm font-medium transition-colors flex items-center gap-1.5 ${
              tool === 'select'
                ? 'bg-blue-600 text-white'
                : 'text-gray-400 hover:bg-gray-800 hover:text-white'
            }`}
          >
            <svg className="h-3.5 w-3.5" fill="currentColor" viewBox="0 0 20 20">
              <path d="M6.672 1.911a1 1 0 10-1.932.518l.259.966a1 1 0 001.932-.518l-.26-.966zM2.429 4.74a1 1 0 10-.517 1.932l.966.259a1 1 0 00.517-1.932l-.966-.26zm8.814-.569a1 1 0 00-1.415-1.414l-.707.707a1 1 0 101.415 1.415l.707-.708zm-7.071 7.072l.707-.707A1 1 0 003.465 9.12l-.708.707a1 1 0 001.415 1.415zm3.2-5.171a1 1 0 00-1.3 1.3l4 10a1 1 0 001.823.075l1.38-2.759 3.018 3.02a1 1 0 001.414-1.415l-3.019-3.02 2.76-1.379a1 1 0 00-.076-1.822l-10-4z" />
            </svg>
            Select
          </button>
          <button
            onClick={() => onToolChange('draw')}
            title="Draw tool (W)"
            className={`px-3 py-1.5 rounded text-sm font-medium transition-colors flex items-center gap-1.5 ${
              tool === 'draw'
                ? 'bg-green-600 text-white'
                : 'text-gray-400 hover:bg-gray-800 hover:text-white'
            }`}
          >
            <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M12 4v16m8-8H4" />
            </svg>
            Draw <span className="text-xs opacity-60">[W]</span>
          </button>
        </div>

        {/* Class selector */}
        <div className="flex items-center gap-1.5 flex-1 overflow-x-auto">
          <span className="text-xs text-gray-500 flex-shrink-0">Class:</span>
          {classes.length === 0 ? (
            <button
              onClick={() => setShowClassEditor(true)}
              className="text-xs text-blue-400 hover:text-blue-300 flex-shrink-0"
            >
              + Add classes
            </button>
          ) : (
            classes.slice(0, 9).map((cls, i) => (
              <button
                key={cls.id}
                onClick={() => onClassChange(cls.id)}
                title={`${cls.name} [${i + 1}]`}
                className={`flex-shrink-0 flex items-center gap-1 px-2 py-1 rounded text-xs font-medium transition-all ${
                  selectedClass === cls.id
                    ? 'ring-2 ring-white/50 scale-105'
                    : 'opacity-70 hover:opacity-100'
                }`}
                style={{
                  backgroundColor: `${COLORS[cls.id % COLORS.length]}22`,
                  borderColor: COLORS[cls.id % COLORS.length],
                  border: `1px solid ${COLORS[cls.id % COLORS.length]}`,
                  color: COLORS[cls.id % COLORS.length],
                }}
              >
                <span className="text-[10px] opacity-60">{i + 1}</span>
                {cls.name}
              </button>
            ))
          )}
          <button
            onClick={() => setShowClassEditor(true)}
            className="flex-shrink-0 ml-1 text-gray-600 hover:text-gray-400 text-xs px-1"
            title="Edit classes"
          >
            Edit
          </button>
        </div>

        {/* Stats */}
        {totalCount > 0 && (
          <div className="text-xs text-gray-600 flex-shrink-0 border-l border-gray-700 pl-4">
            <span className="text-gray-400">{labeledCount}</span>/{totalCount} labeled
          </div>
        )}

        {/* Action buttons */}
        <div className="flex items-center gap-2 border-l border-gray-700 pl-4">
          <button
            onClick={onSave}
            className={`px-4 py-1.5 rounded text-sm font-medium transition-colors ${
              hasUnsaved
                ? 'bg-amber-600 hover:bg-amber-500 text-white animate-pulse'
                : 'bg-gray-700 hover:bg-gray-600 text-gray-200'
            }`}
            title="Save (Ctrl+S)"
          >
            {hasUnsaved ? 'Save*' : 'Saved'}
          </button>
          <button
            onClick={() => setShowExport(true)}
            disabled={!datasetId}
            className="px-4 py-1.5 rounded text-sm font-medium bg-purple-700 hover:bg-purple-600 text-white transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Export
          </button>
        </div>
      </div>

      {showExport && datasetId && (
        <ExportModal
          datasetId={datasetId}
          labeledCount={labeledCount}
          onClose={() => setShowExport(false)}
        />
      )}

      {showClassEditor && datasetId && (
        <ClassEditor
          datasetId={datasetId}
          classes={classes}
          onUpdate={onClassesUpdate}
          onClose={() => setShowClassEditor(false)}
        />
      )}
    </>
  )
}
