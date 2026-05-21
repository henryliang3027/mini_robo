import React, { useCallback, useEffect, useRef, useState } from 'react'
import { getClasses, getImageUrl, getLabels, listDatasets, listImages, saveLabels } from './api'
import AnnotationCanvas from './components/AnnotationCanvas'
import ImportModal from './components/ImportModal'
import Sidebar from './components/Sidebar'
import Toolbar from './components/Toolbar'
import type { BBox, ClassDef, Dataset, ImageMeta } from './types'

export default function App() {
  const [currentDataset, setCurrentDataset] = useState<Dataset | null>(null)
  const [datasets, setDatasets] = useState<Dataset[]>([])
  const [images, setImages] = useState<ImageMeta[]>([])
  const [allImages, setAllImages] = useState<ImageMeta[]>([]) // unfiltered for counts
  const [selectedImage, setSelectedImage] = useState<string | null>(null)
  const [bboxes, setBboxes] = useState<BBox[]>([])
  const [classes, setClasses] = useState<ClassDef[]>([])
  const [selectedClass, setSelectedClass] = useState(0)
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false)
  const [tool, setTool] = useState<'select' | 'draw'>('select')
  const [filter, setFilter] = useState<'all' | 'labeled' | 'unlabeled'>('all')
  const [search, setSearch] = useState('')
  const [showImport, setShowImport] = useState(false)
  const [showDatasetPicker, setShowDatasetPicker] = useState(false)
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')

  // Container dimensions for canvas
  const canvasContainerRef = useRef<HTMLDivElement>(null)
  const [canvasSize, setCanvasSize] = useState({ width: 800, height: 600 })

  // Track selected image index in the filtered list
  const selectedIdx = images.findIndex(img => img.filename === selectedImage)

  // ── Canvas size observer ────────────────────────────────────────────────────
  useEffect(() => {
    const el = canvasContainerRef.current
    if (!el) return
    const obs = new ResizeObserver(entries => {
      const e = entries[0]
      setCanvasSize({ width: e.contentRect.width, height: e.contentRect.height })
    })
    obs.observe(el)
    setCanvasSize({ width: el.clientWidth, height: el.clientHeight })
    return () => obs.disconnect()
  }, [])

  // ── Load datasets on mount ──────────────────────────────────────────────────
  useEffect(() => {
    listDatasets().then(res => setDatasets(res.datasets)).catch(() => {})
  }, [])

  // ── Load images when dataset or filter/search changes ──────────────────────
  useEffect(() => {
    if (!currentDataset) return
    listImages(currentDataset.id, filter, search || undefined)
      .then(res => setImages(res.images))
      .catch(() => {})
  }, [currentDataset, filter, search])

  // Load all images (for counts in sidebar tabs)
  useEffect(() => {
    if (!currentDataset) return
    listImages(currentDataset.id, 'all')
      .then(res => setAllImages(res.images))
      .catch(() => {})
  }, [currentDataset])

  // ── Load labels + classes when image changes ───────────────────────────────
  useEffect(() => {
    if (!currentDataset || !selectedImage) {
      setBboxes([])
      return
    }
    getLabels(currentDataset.id, selectedImage)
      .then(res => {
        setBboxes(res.labels)
        setHasUnsavedChanges(false)
      })
      .catch(() => setBboxes([]))
  }, [currentDataset, selectedImage])

  useEffect(() => {
    if (!currentDataset) return
    getClasses(currentDataset.id)
      .then(res => {
        setClasses(res.classes)
        if (res.classes.length > 0) setSelectedClass(res.classes[0].id)
      })
      .catch(() => {})
  }, [currentDataset])

  // ── Save labels ────────────────────────────────────────────────────────────
  const handleSave = useCallback(async () => {
    if (!currentDataset || !selectedImage) return
    setSaveStatus('saving')
    try {
      await saveLabels(currentDataset.id, selectedImage, bboxes)
      setHasUnsavedChanges(false)
      setSaveStatus('saved')
      // Refresh image list to update bbox counts + has_label
      const [res, allRes] = await Promise.all([
        listImages(currentDataset.id, filter, search || undefined),
        listImages(currentDataset.id, 'all'),
      ])
      setImages(res.images)
      setAllImages(allRes.images)
      setTimeout(() => setSaveStatus('idle'), 1500)
    } catch {
      setSaveStatus('error')
      setTimeout(() => setSaveStatus('idle'), 2000)
    }
  }, [currentDataset, selectedImage, bboxes, filter, search])

  // ── Select image (with unsaved-changes guard) ──────────────────────────────
  const handleSelectImage = useCallback((filename: string) => {
    if (hasUnsavedChanges) {
      const ok = window.confirm('You have unsaved changes. Discard them?')
      if (!ok) return
    }
    setSelectedImage(filename)
    setHasUnsavedChanges(false)
  }, [hasUnsavedChanges])

  // ── Navigate prev/next ─────────────────────────────────────────────────────
  const navigatePrev = useCallback(() => {
    if (images.length === 0) return
    const idx = images.findIndex(i => i.filename === selectedImage)
    const prev = idx <= 0 ? images[images.length - 1] : images[idx - 1]
    handleSelectImage(prev.filename)
  }, [images, selectedImage, handleSelectImage])

  const navigateNext = useCallback(() => {
    if (images.length === 0) return
    const idx = images.findIndex(i => i.filename === selectedImage)
    const next = idx === -1 || idx >= images.length - 1 ? images[0] : images[idx + 1]
    handleSelectImage(next.filename)
  }, [images, selectedImage, handleSelectImage])

  // ── Keyboard shortcuts ─────────────────────────────────────────────────────
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName.toLowerCase()
      if (tag === 'input' || tag === 'textarea') return

      if (e.key === 'w' || e.key === 'W') {
        setTool('draw')
      } else if (e.key === 'Escape') {
        setTool('select')
      } else if (e.key === 's' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault()
        handleSave()
      } else if (e.key === 'a' || e.key === 'A') {
        navigatePrev()
      } else if (e.key === 'd' || e.key === 'D') {
        navigateNext()
      } else if (e.key >= '1' && e.key <= '9') {
        const n = parseInt(e.key) - 1
        if (n < classes.length) setSelectedClass(classes[n].id)
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [handleSave, navigatePrev, navigateNext, classes])

  // ── Dataset change ─────────────────────────────────────────────────────────
  const handleDatasetChange = useCallback((ds: Dataset) => {
    if (hasUnsavedChanges) {
      if (!window.confirm('You have unsaved changes. Discard?')) return
    }
    setCurrentDataset(ds)
    setSelectedImage(null)
    setBboxes([])
    setHasUnsavedChanges(false)
    setFilter('all')
    setSearch('')
    setShowDatasetPicker(false)
  }, [hasUnsavedChanges])

  const handleImport = useCallback((ds: Dataset) => {
    setDatasets(prev => {
      const exists = prev.find(d => d.id === ds.id)
      return exists ? prev : [...prev, ds]
    })
    handleDatasetChange(ds)
    setShowImport(false)
  }, [handleDatasetChange])

  const handleBboxChange = useCallback((newBboxes: BBox[]) => {
    setBboxes(newBboxes)
    setHasUnsavedChanges(true)
  }, [])

  const imageUrl = currentDataset && selectedImage
    ? getImageUrl(currentDataset.id, selectedImage)
    : null

  const labeledCount = allImages.filter(i => i.has_label).length

  return (
    <div className="flex flex-col h-screen bg-gray-950 text-gray-100 overflow-hidden">
      {/* Top Navbar */}
      <header className="h-12 bg-gray-900 border-b border-gray-800 flex items-center px-4 gap-4 flex-shrink-0 z-10">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 bg-blue-600 rounded flex items-center justify-center flex-shrink-0">
            <svg className="w-3.5 h-3.5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M4 5a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1H5a1 1 0 01-1-1V5zm10 0a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1h-4a1 1 0 01-1-1V5zM4 15a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1H5a1 1 0 01-1-1v-4zm10 0a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1h-4a1 1 0 01-1-1v-4z" />
            </svg>
          </div>
          <span className="font-semibold text-sm text-white">YOLO Annotator</span>
        </div>

        {/* Dataset selector */}
        <div className="flex items-center gap-2 ml-4">
          <div className="relative">
            <button
              onClick={() => setShowDatasetPicker(p => !p)}
              className="flex items-center gap-2 bg-gray-800 hover:bg-gray-700 border border-gray-700 rounded-lg px-3 py-1.5 text-sm text-gray-200 transition-colors"
            >
              <svg className="h-3.5 w-3.5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M4 7v10c0 2.21 3.582 4 8 4s8-1.79 8-4V7M4 7c0 2.21 3.582 4 8 4s8-1.79 8-4M4 7c0-2.21 3.582 4 8 4m0 0v4" />
              </svg>
              {currentDataset ? currentDataset.name : 'No dataset'}
              <svg className="h-3 w-3 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </button>

            {showDatasetPicker && (
              <div className="absolute top-full left-0 mt-1 w-72 bg-gray-800 border border-gray-700 rounded-lg shadow-xl z-50 overflow-hidden">
                {datasets.length > 0 && (
                  <div className="max-h-48 overflow-y-auto">
                    {datasets.map(ds => (
                      <button
                        key={ds.id}
                        onClick={() => handleDatasetChange(ds)}
                        className={`w-full text-left px-4 py-3 hover:bg-gray-700 transition-colors ${
                          currentDataset?.id === ds.id ? 'bg-blue-900/30' : ''
                        }`}
                      >
                        <p className="text-sm text-white font-medium">{ds.name}</p>
                        <p className="text-xs text-gray-500 mt-0.5 truncate">{ds.path}</p>
                        <p className="text-xs text-gray-600 mt-0.5">
                          {ds.image_count} images · {ds.labeled_count} labeled
                        </p>
                      </button>
                    ))}
                  </div>
                )}
                {datasets.length === 0 && (
                  <p className="text-gray-500 text-sm px-4 py-3">No datasets imported yet</p>
                )}
                <div className="border-t border-gray-700 p-2">
                  <button
                    onClick={() => { setShowDatasetPicker(false); setShowImport(true) }}
                    className="w-full text-left px-3 py-2 text-sm text-blue-400 hover:bg-gray-700 rounded-md transition-colors flex items-center gap-2"
                  >
                    <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                    </svg>
                    Import new dataset
                  </button>
                </div>
              </div>
            )}
          </div>

          {!currentDataset && (
            <button
              onClick={() => setShowImport(true)}
              className="flex items-center gap-1.5 bg-blue-600 hover:bg-blue-500 text-white text-sm px-3 py-1.5 rounded-lg transition-colors font-medium"
            >
              <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
              </svg>
              Import Dataset
            </button>
          )}
        </div>

        {/* Center: current image name + navigation */}
        {selectedImage && (
          <div className="flex items-center gap-2 mx-auto">
            <button
              onClick={navigatePrev}
              className="text-gray-400 hover:text-white p-1 rounded hover:bg-gray-700 transition-colors"
              title="Previous (A)"
            >
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
            </button>
            <span className="text-sm text-gray-300 max-w-xs truncate">{selectedImage}</span>
            {selectedIdx >= 0 && (
              <span className="text-xs text-gray-600">{selectedIdx + 1}/{images.length}</span>
            )}
            <button
              onClick={navigateNext}
              className="text-gray-400 hover:text-white p-1 rounded hover:bg-gray-700 transition-colors"
              title="Next (D)"
            >
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
            </button>
          </div>
        )}

        {/* Save status */}
        <div className="ml-auto flex items-center gap-2">
          {saveStatus === 'saving' && (
            <span className="text-xs text-gray-400 flex items-center gap-1">
              <svg className="animate-spin h-3 w-3" viewBox="0 0 24 24" fill="none">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
              </svg>
              Saving...
            </span>
          )}
          {saveStatus === 'saved' && (
            <span className="text-xs text-green-400">Saved</span>
          )}
          {saveStatus === 'error' && (
            <span className="text-xs text-red-400">Save failed</span>
          )}
          <span className="text-xs text-gray-600">v0.1.0</span>
        </div>
      </header>

      {/* Main content */}
      <div className="flex flex-1 overflow-hidden">
        {/* Sidebar */}
        <Sidebar
          images={images}
          allImages={allImages}
          selectedImage={selectedImage}
          filter={filter}
          search={search}
          onSelect={handleSelectImage}
          onFilterChange={f => { setFilter(f); setSearch('') }}
          onSearchChange={setSearch}
        />

        {/* Canvas area */}
        <main className="flex-1 flex flex-col overflow-hidden">
          <div ref={canvasContainerRef} className="flex-1 relative overflow-hidden">
            <AnnotationCanvas
              imageUrl={imageUrl}
              bboxes={bboxes}
              classes={classes}
              selectedClass={selectedClass}
              tool={tool}
              onChange={handleBboxChange}
              containerWidth={canvasSize.width}
              containerHeight={canvasSize.height}
            />
          </div>

          {/* Toolbar */}
          <Toolbar
            datasetId={currentDataset?.id ?? null}
            classes={classes}
            selectedClass={selectedClass}
            onClassChange={setSelectedClass}
            onSave={handleSave}
            tool={tool}
            onToolChange={setTool}
            hasUnsaved={hasUnsavedChanges}
            labeledCount={labeledCount}
            totalCount={allImages.length}
            onClassesUpdate={setClasses}
          />
        </main>
      </div>

      {/* Import modal */}
      {showImport && (
        <ImportModal
          onImport={handleImport}
          onClose={() => setShowImport(false)}
        />
      )}

      {/* Click-away for dataset picker */}
      {showDatasetPicker && (
        <div className="fixed inset-0 z-40" onClick={() => setShowDatasetPicker(false)} />
      )}
    </div>
  )
}
