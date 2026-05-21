import React from 'react'
import type { ImageMeta } from '../types'

interface Props {
  images: ImageMeta[]
  allImages: ImageMeta[]  // unfiltered, for tab counts
  selectedImage: string | null
  filter: 'all' | 'labeled' | 'unlabeled'
  search: string
  onSelect: (filename: string) => void
  onFilterChange: (f: 'all' | 'labeled' | 'unlabeled') => void
  onSearchChange: (s: string) => void
}

const FILTERS: { key: 'all' | 'labeled' | 'unlabeled'; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'labeled', label: 'Labeled' },
  { key: 'unlabeled', label: 'Unlabeled' },
]

export default function Sidebar({
  images,
  allImages,
  selectedImage,
  filter,
  search,
  onSelect,
  onFilterChange,
  onSearchChange,
}: Props) {
  // Tab counts always from unfiltered list
  const allCount = allImages.length
  const labeledCount = allImages.filter(i => i.has_label).length
  const unlabeledCount = allImages.filter(i => !i.has_label).length

  return (
    <aside className="flex flex-col bg-gray-900 border-r border-gray-800 w-72 flex-shrink-0 h-full">
      {/* Filter tabs */}
      <div className="flex border-b border-gray-800 flex-shrink-0">
        {FILTERS.map(f => {
          const count = f.key === 'all' ? allCount : f.key === 'labeled' ? labeledCount : unlabeledCount
          return (
            <button
              key={f.key}
              onClick={() => onFilterChange(f.key)}
              className={`flex-1 py-2.5 text-xs font-medium transition-colors ${
                filter === f.key
                  ? 'text-blue-400 border-b-2 border-blue-400 bg-gray-800/50'
                  : 'text-gray-400 hover:text-gray-200'
              }`}
            >
              {f.label}
              <span className={`ml-1 text-xs ${filter === f.key ? 'text-blue-300' : 'text-gray-600'}`}>
                ({count})
              </span>
            </button>
          )
        })}
      </div>

      {/* Search */}
      <div className="px-3 py-2 flex-shrink-0 border-b border-gray-800">
        <div className="relative">
          <svg
            className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-500"
            fill="none" stroke="currentColor" viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            type="text"
            value={search}
            onChange={e => onSearchChange(e.target.value)}
            placeholder="Search images..."
            className="w-full bg-gray-800 border border-gray-700 rounded-md pl-8 pr-3 py-1.5 text-xs text-gray-200 placeholder-gray-600 focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
          {search && (
            <button
              onClick={() => onSearchChange('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-300"
            >
              &times;
            </button>
          )}
        </div>
      </div>

      {/* Image grid */}
      <div className="flex-1 overflow-y-auto p-2">
        {images.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-32 text-gray-600 text-sm">
            <svg className="h-8 w-8 mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
            No images found
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-1.5">
            {images.map(img => (
              <ImageCard
                key={img.filename}
                img={img}
                selected={selectedImage === img.filename}
                onClick={() => onSelect(img.filename)}
              />
            ))}
          </div>
        )}
      </div>

      {/* Footer stats */}
      <div className="px-3 py-2 border-t border-gray-800 flex-shrink-0">
        <p className="text-xs text-gray-600 text-center">
          {images.length} image{images.length !== 1 ? 's' : ''} shown
        </p>
      </div>
    </aside>
  )
}

function ImageCard({
  img,
  selected,
  onClick,
}: {
  img: ImageMeta
  selected: boolean
  onClick: () => void
}) {
  return (
    <button
      onClick={onClick}
      className={`relative rounded-lg overflow-hidden border-2 transition-all text-left focus:outline-none ${
        selected
          ? 'border-blue-500 ring-1 ring-blue-500'
          : 'border-gray-700 hover:border-gray-500'
      }`}
    >
      {/* Thumbnail */}
      <div className="aspect-square bg-gray-800 relative">
        <img
          src={img.thumbnail_url}
          alt={img.filename}
          className="w-full h-full object-cover"
          loading="lazy"
          onError={e => {
            (e.target as HTMLImageElement).style.display = 'none'
          }}
        />
        {/* Unlabeled indicator */}
        {!img.has_label && (
          <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-orange-400" title="No labels" />
        )}
        {/* BBox count badge */}
        {img.has_label && img.bbox_count > 0 && (
          <span className="absolute bottom-1 right-1 bg-blue-600/90 text-white text-[10px] rounded px-1 leading-4">
            {img.bbox_count}
          </span>
        )}
      </div>
      {/* Filename */}
      <div className={`px-1.5 py-1 ${selected ? 'bg-blue-900/40' : 'bg-gray-800'}`}>
        <p className="text-[10px] text-gray-300 truncate leading-tight" title={img.filename}>
          {img.filename}
        </p>
      </div>
    </button>
  )
}
