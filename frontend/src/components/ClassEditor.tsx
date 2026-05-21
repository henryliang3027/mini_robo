import React, { useState } from 'react'
import { updateClasses } from '../api'
import type { ClassDef } from '../types'

const COLORS = [
  '#FF6B6B', '#4ECDC4', '#45B7D1', '#FFA07A',
  '#98D8C8', '#DDA0DD', '#87CEEB', '#F0E68C', '#90EE90',
]

interface Props {
  datasetId: string
  classes: ClassDef[]
  onUpdate: (classes: ClassDef[]) => void
  onClose: () => void
}

export default function ClassEditor({ datasetId, classes, onUpdate, onClose }: Props) {
  const [localClasses, setLocalClasses] = useState<ClassDef[]>([...classes])
  const [editingId, setEditingId] = useState<number | null>(null)
  const [editValue, setEditValue] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function startEdit(cls: ClassDef) {
    setEditingId(cls.id)
    setEditValue(cls.name)
  }

  function commitEdit() {
    if (editingId === null) return
    setLocalClasses(prev =>
      prev.map(c => (c.id === editingId ? { ...c, name: editValue.trim() || c.name } : c))
    )
    setEditingId(null)
  }

  function addClass() {
    const nextId = localClasses.length > 0 ? Math.max(...localClasses.map(c => c.id)) + 1 : 0
    const newCls = { id: nextId, name: `class_${nextId}` }
    setLocalClasses(prev => [...prev, newCls])
    setEditingId(newCls.id)
    setEditValue(newCls.name)
  }

  function deleteClass(id: number) {
    setLocalClasses(prev => prev.filter(c => c.id !== id))
    if (editingId === id) setEditingId(null)
  }

  async function handleSave() {
    setSaving(true)
    setError(null)
    try {
      const res = await updateClasses(datasetId, localClasses)
      onUpdate(res.classes)
      onClose()
    } catch (e: unknown) {
      const axiosMsg = (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail
      setError(axiosMsg ?? 'Failed to save classes')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm">
      <div className="bg-gray-900 border border-gray-700 rounded-xl shadow-2xl w-full max-w-sm mx-4 p-6">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-lg font-semibold text-white">Edit Classes</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-white text-2xl leading-none">&times;</button>
        </div>

        <div className="space-y-2 max-h-72 overflow-y-auto mb-4">
          {localClasses.length === 0 && (
            <p className="text-gray-600 text-sm text-center py-4">No classes yet. Add one below.</p>
          )}
          {localClasses.map(cls => (
            <div key={cls.id} className="flex items-center gap-2 group">
              {/* Color swatch */}
              <div
                className="w-4 h-4 rounded-sm flex-shrink-0"
                style={{ backgroundColor: COLORS[cls.id % COLORS.length] }}
              />
              <span className="text-xs text-gray-500 w-5 flex-shrink-0">#{cls.id}</span>

              {editingId === cls.id ? (
                <input
                  type="text"
                  value={editValue}
                  onChange={e => setEditValue(e.target.value)}
                  onBlur={commitEdit}
                  onKeyDown={e => { if (e.key === 'Enter') commitEdit() }}
                  className="flex-1 bg-gray-700 border border-blue-500 rounded px-2 py-1 text-sm text-white focus:outline-none"
                  autoFocus
                />
              ) : (
                <span
                  className="flex-1 text-sm text-gray-200 cursor-pointer hover:text-white"
                  onDoubleClick={() => startEdit(cls)}
                >
                  {cls.name}
                </span>
              )}

              <button
                onClick={() => startEdit(cls)}
                className="opacity-0 group-hover:opacity-100 text-gray-500 hover:text-blue-400 text-xs px-1 transition-opacity"
              >
                Edit
              </button>
              <button
                onClick={() => deleteClass(cls.id)}
                className="opacity-0 group-hover:opacity-100 text-gray-500 hover:text-red-400 text-xs px-1 transition-opacity"
              >
                Del
              </button>
            </div>
          ))}
        </div>

        <button
          onClick={addClass}
          className="w-full py-2 border border-dashed border-gray-600 rounded-lg text-gray-400 hover:border-blue-500 hover:text-blue-400 text-sm transition-colors mb-4"
        >
          + Add Class
        </button>

        {error && (
          <div className="bg-red-900/40 border border-red-700 rounded-lg px-3 py-2 text-red-300 text-sm mb-3">
            {error}
          </div>
        )}

        <div className="flex gap-3">
          <button
            onClick={onClose}
            className="flex-1 px-4 py-2 rounded-lg border border-gray-600 text-gray-300 hover:bg-gray-800 text-sm transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="flex-1 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition-colors disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save'}
          </button>
        </div>
      </div>
    </div>
  )
}
