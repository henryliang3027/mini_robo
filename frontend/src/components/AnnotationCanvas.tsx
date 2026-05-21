import React, { useEffect, useRef, useState, useCallback } from 'react'
import { Stage, Layer, Image as KonvaImage, Rect, Text, Circle, Group } from 'react-konva'
import type Konva from 'konva'
import type { BBox, ClassDef } from '../types'

const COLORS = [
  '#FF6B6B', '#4ECDC4', '#45B7D1', '#FFA07A',
  '#98D8C8', '#DDA0DD', '#87CEEB', '#F0E68C', '#90EE90',
]

function getColor(classId: number): string {
  return COLORS[classId % COLORS.length]
}

interface Props {
  imageUrl: string | null
  bboxes: BBox[]
  classes: ClassDef[]
  selectedClass: number
  tool: 'select' | 'draw'
  onChange: (bboxes: BBox[]) => void
  containerWidth: number
  containerHeight: number
}

interface Handle {
  cursor: string
  dx: number  // -1, 0, 1 : affect x/width
  dy: number  // -1, 0, 1 : affect y/height
  xAnchor: 'left' | 'center' | 'right'
  yAnchor: 'top' | 'center' | 'bottom'
}

const HANDLES: Handle[] = [
  { cursor: 'nw-resize', dx: -1, dy: -1, xAnchor: 'left',   yAnchor: 'top'    },
  { cursor: 'n-resize',  dx:  0, dy: -1, xAnchor: 'center', yAnchor: 'top'    },
  { cursor: 'ne-resize', dx:  1, dy: -1, xAnchor: 'right',  yAnchor: 'top'    },
  { cursor: 'e-resize',  dx:  1, dy:  0, xAnchor: 'right',  yAnchor: 'center' },
  { cursor: 'se-resize', dx:  1, dy:  1, xAnchor: 'right',  yAnchor: 'bottom' },
  { cursor: 's-resize',  dx:  0, dy:  1, xAnchor: 'center', yAnchor: 'bottom' },
  { cursor: 'sw-resize', dx: -1, dy:  1, xAnchor: 'left',   yAnchor: 'bottom' },
  { cursor: 'w-resize',  dx: -1, dy:  0, xAnchor: 'left',   yAnchor: 'center' },
]

interface PixelBox { x: number; y: number; w: number; h: number }

function yoloToPixel(b: BBox, imgW: number, imgH: number, scale: number, ox: number, oy: number): PixelBox {
  const pw = b.width * imgW * scale
  const ph = b.height * imgH * scale
  const px = b.x_center * imgW * scale + ox - pw / 2
  const py = b.y_center * imgH * scale + oy - ph / 2
  return { x: px, y: py, w: pw, h: ph }
}

function pixelToYolo(pb: PixelBox, imgW: number, imgH: number, scale: number, ox: number, oy: number): { x_center: number; y_center: number; width: number; height: number } {
  const width = pb.w / (imgW * scale)
  const height = pb.h / (imgH * scale)
  const x_center = (pb.x - ox + pb.w / 2) / (imgW * scale)
  const y_center = (pb.y - oy + pb.h / 2) / (imgH * scale)
  return { x_center, y_center, width, height }
}

function clamp(v: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, v))
}

export default function AnnotationCanvas({
  imageUrl,
  bboxes,
  classes,
  selectedClass,
  tool,
  onChange,
  containerWidth,
  containerHeight,
}: Props) {
  const [htmlImage, setHtmlImage] = useState<HTMLImageElement | null>(null)
  const [imgNatW, setImgNatW] = useState(1)
  const [imgNatH, setImgNatH] = useState(1)
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null)
  const [drawing, setDrawing] = useState(false)
  const [drawStart, setDrawStart] = useState({ x: 0, y: 0 })
  const [drawRect, setDrawRect] = useState<PixelBox | null>(null)
  const [spaceDown, setSpaceDown] = useState(false)
  const [panning, setPanning] = useState(false)
  const [panStart, setPanStart] = useState({ x: 0, y: 0, panX: 0, panY: 0 })
  const stageRef = useRef<Konva.Stage>(null)
  const prevImageUrl = useRef<string | null>(null)

  // Compute scale to fit image into container
  const baseScale = Math.min(containerWidth / imgNatW, containerHeight / imgNatH, 1)
  const scale = baseScale * zoom

  // Center the image
  const imgDisplayW = imgNatW * scale
  const imgDisplayH = imgNatH * scale
  const originX = (containerWidth - imgDisplayW) / 2 + pan.x
  const originY = (containerHeight - imgDisplayH) / 2 + pan.y

  // Load image
  useEffect(() => {
    if (!imageUrl) {
      setHtmlImage(null)
      return
    }
    if (imageUrl === prevImageUrl.current && htmlImage) return
    prevImageUrl.current = imageUrl
    const img = new window.Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      setHtmlImage(img)
      setImgNatW(img.naturalWidth)
      setImgNatH(img.naturalHeight)
      setZoom(1)
      setPan({ x: 0, y: 0 })
      setSelectedIdx(null)
    }
    img.src = imageUrl
  }, [imageUrl]) // eslint-disable-line react-hooks/exhaustive-deps

  // Reset selection when tool changes
  useEffect(() => {
    if (tool === 'draw') setSelectedIdx(null)
  }, [tool])

  // Keyboard: space down/up for pan
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code === 'Space') { e.preventDefault(); setSpaceDown(true) }
    }
    const up = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpaceDown(false)
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up) }
  }, [])

  // Keyboard: delete selected bbox
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if ((e.code === 'Delete' || e.code === 'Backspace') && selectedIdx !== null) {
        e.preventDefault()
        onChange(bboxes.filter((_, i) => i !== selectedIdx))
        setSelectedIdx(null)
      }
    }
    window.addEventListener('keydown', down)
    return () => window.removeEventListener('keydown', down)
  }, [selectedIdx, bboxes, onChange])

  // Wheel zoom
  const handleWheel = useCallback((e: Konva.KonvaEventObject<WheelEvent>) => {
    e.evt.preventDefault()
    const delta = e.evt.deltaY > 0 ? 0.9 : 1.1
    setZoom(z => clamp(z * delta, 0.1, 20))
  }, [])

  // Stage mouse down
  const handleStageMouseDown = useCallback((e: Konva.KonvaEventObject<MouseEvent>) => {
    const evt = e.evt
    // Middle mouse button or space+left → pan
    if (evt.button === 1 || (evt.button === 0 && spaceDown)) {
      setPanning(true)
      setPanStart({ x: evt.clientX, y: evt.clientY, panX: pan.x, panY: pan.y })
      return
    }
    if (evt.button !== 0) return

    const stage = stageRef.current
    if (!stage) return
    const pos = stage.getPointerPosition()
    if (!pos) return

    if (tool === 'draw' && htmlImage) {
      setDrawing(true)
      setDrawStart({ x: pos.x, y: pos.y })
      setDrawRect({ x: pos.x, y: pos.y, w: 0, h: 0 })
      return
    }

    if (tool === 'select') {
      // Clicked on stage background → deselect
      if (e.target === stage || e.target.name() === 'image') {
        setSelectedIdx(null)
      }
    }
  }, [spaceDown, pan, tool, htmlImage])

  // Stage mouse move
  const handleStageMouseMove = useCallback((e: Konva.KonvaEventObject<MouseEvent>) => {
    const evt = e.evt
    if (panning) {
      setPan({
        x: panStart.panX + (evt.clientX - panStart.x),
        y: panStart.panY + (evt.clientY - panStart.y),
      })
      return
    }
    if (drawing) {
      const stage = stageRef.current
      if (!stage) return
      const pos = stage.getPointerPosition()
      if (!pos) return
      setDrawRect({
        x: Math.min(pos.x, drawStart.x),
        y: Math.min(pos.y, drawStart.y),
        w: Math.abs(pos.x - drawStart.x),
        h: Math.abs(pos.y - drawStart.y),
      })
    }
  }, [panning, panStart, drawing, drawStart])

  // Stage mouse up
  const handleStageMouseUp = useCallback((_e: Konva.KonvaEventObject<MouseEvent>) => {
    if (panning) {
      setPanning(false)
      return
    }
    if (drawing && drawRect && drawRect.w > 4 && drawRect.h > 4 && htmlImage) {
      const yolo = pixelToYolo(drawRect, imgNatW, imgNatH, scale, originX, originY)
      // Clamp
      const clamped = {
        class_id: selectedClass,
        x_center: clamp(yolo.x_center, 0, 1),
        y_center: clamp(yolo.y_center, 0, 1),
        width: clamp(yolo.width, 0.001, 1),
        height: clamp(yolo.height, 0.001, 1),
      }
      const newBboxes = [...bboxes, clamped]
      onChange(newBboxes)
      setSelectedIdx(newBboxes.length - 1)
    }
    setDrawing(false)
    setDrawRect(null)
  }, [panning, drawing, drawRect, htmlImage, imgNatW, imgNatH, scale, originX, originY, selectedClass, bboxes, onChange])

  // Drag a bbox (move)
  const handleBoxDragEnd = useCallback((idx: number, newX: number, newY: number) => {
    const b = bboxes[idx]
    const pb = yoloToPixel(b, imgNatW, imgNatH, scale, originX, originY)
    const dx = newX - pb.x
    const dy = newY - pb.y
    const updPb = { ...pb, x: pb.x + dx, y: pb.y + dy }
    const yolo = pixelToYolo(updPb, imgNatW, imgNatH, scale, originX, originY)
    const next = [...bboxes]
    next[idx] = {
      ...b,
      x_center: clamp(yolo.x_center, 0, 1),
      y_center: clamp(yolo.y_center, 0, 1),
    }
    onChange(next)
  }, [bboxes, imgNatW, imgNatH, scale, originX, originY, onChange])

  // Resize via handle
  const handleResizeDrag = useCallback((
    idx: number,
    handle: Handle,
    newHX: number,
    newHY: number,
  ) => {
    const b = bboxes[idx]
    let pb = yoloToPixel(b, imgNatW, imgNatH, scale, originX, originY)

    if (handle.dx === -1) {
      const oldRight = pb.x + pb.w
      pb.x = newHX
      pb.w = oldRight - newHX
    } else if (handle.dx === 1) {
      pb.w = newHX - pb.x
    }

    if (handle.dy === -1) {
      const oldBottom = pb.y + pb.h
      pb.y = newHY
      pb.h = oldBottom - newHY
    } else if (handle.dy === 1) {
      pb.h = newHY - pb.y
    }

    if (pb.w < 2) pb.w = 2
    if (pb.h < 2) pb.h = 2

    const yolo = pixelToYolo(pb, imgNatW, imgNatH, scale, originX, originY)
    const next = [...bboxes]
    next[idx] = {
      ...b,
      x_center: clamp(yolo.x_center, 0, 1),
      y_center: clamp(yolo.y_center, 0, 1),
      width: clamp(yolo.width, 0.001, 1),
      height: clamp(yolo.height, 0.001, 1),
    }
    onChange(next)
  }, [bboxes, imgNatW, imgNatH, scale, originX, originY, onChange])

  const getClassName = (classId: number) => {
    const cls = classes.find(c => c.id === classId)
    return cls ? cls.name : `cls_${classId}`
  }

  const stageStyle = {
    cursor: spaceDown ? 'grab' : tool === 'draw' ? 'crosshair' : 'default',
  }

  if (!imageUrl) {
    return (
      <div className="flex-1 flex items-center justify-center bg-gray-950 text-gray-600 select-none">
        <div className="text-center">
          <svg className="h-16 w-16 mx-auto mb-4 opacity-30" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1}
              d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
          </svg>
          <p className="text-sm">Select an image from the sidebar</p>
          <p className="text-xs mt-1 opacity-60">or import a dataset to get started</p>
        </div>
      </div>
    )
  }

  return (
    <div className="flex-1 bg-gray-950 overflow-hidden" style={stageStyle}>
      <Stage
        ref={stageRef}
        width={containerWidth}
        height={containerHeight}
        onWheel={handleWheel}
        onMouseDown={handleStageMouseDown}
        onMouseMove={handleStageMouseMove}
        onMouseUp={handleStageMouseUp}
      >
        <Layer>
          {/* Background image */}
          {htmlImage && (
            <KonvaImage
              name="image"
              image={htmlImage}
              x={originX}
              y={originY}
              width={imgDisplayW}
              height={imgDisplayH}
            />
          )}

          {/* Bounding boxes */}
          {bboxes.map((b, idx) => {
            const pb = yoloToPixel(b, imgNatW, imgNatH, scale, originX, originY)
            const color = getColor(b.class_id)
            const isSelected = selectedIdx === idx
            const labelText = getClassName(b.class_id)

            return (
              <Group key={idx}>
                {/* Box */}
                <Rect
                  x={pb.x}
                  y={pb.y}
                  width={pb.w}
                  height={pb.h}
                  stroke={color}
                  strokeWidth={isSelected ? 2 : 1.5}
                  fill={isSelected ? `${color}22` : `${color}11`}
                  draggable={tool === 'select'}
                  onClick={() => { if (tool === 'select') setSelectedIdx(idx) }}
                  onDragEnd={e => {
                    handleBoxDragEnd(idx, e.target.x(), e.target.y())
                    // Reset node position; React re-render will place it correctly
                    e.target.x(pb.x)
                    e.target.y(pb.y)
                  }}
                  onMouseEnter={e => {
                    const stage = e.target.getStage()
                    if (stage && tool === 'select') stage.container().style.cursor = 'move'
                  }}
                  onMouseLeave={e => {
                    const stage = e.target.getStage()
                    if (stage) stage.container().style.cursor = spaceDown ? 'grab' : tool === 'draw' ? 'crosshair' : 'default'
                  }}
                />
                {/* Class label */}
                <Text
                  x={pb.x + 3}
                  y={pb.y + 2}
                  text={labelText}
                  fontSize={Math.max(10, Math.min(14, pb.h * 0.18))}
                  fill={color}
                  shadowColor="black"
                  shadowBlur={2}
                  shadowOpacity={0.8}
                  listening={false}
                />

                {/* Delete button (only when selected) */}
                {isSelected && (
                  <Group
                    x={pb.x + pb.w}
                    y={pb.y}
                    onClick={() => {
                      onChange(bboxes.filter((_, i) => i !== idx))
                      setSelectedIdx(null)
                    }}
                    onMouseEnter={e => {
                      const stage = e.target.getStage()
                      if (stage) stage.container().style.cursor = 'pointer'
                    }}
                    onMouseLeave={e => {
                      const stage = e.target.getStage()
                      if (stage) stage.container().style.cursor = spaceDown ? 'grab' : tool === 'draw' ? 'crosshair' : 'default'
                    }}
                  >
                    <Circle radius={8} fill="#ef4444" stroke="white" strokeWidth={1} />
                    <Text
                      text="×"
                      fontSize={13}
                      fontStyle="bold"
                      fill="white"
                      align="center"
                      verticalAlign="middle"
                      width={16}
                      height={16}
                      offsetX={8}
                      offsetY={8}
                      listening={false}
                    />
                  </Group>
                )}

                {/* Resize handles (only when selected) */}
                {isSelected && HANDLES.map((h, hi) => {
                  const hx =
                    h.xAnchor === 'left' ? pb.x :
                    h.xAnchor === 'right' ? pb.x + pb.w :
                    pb.x + pb.w / 2
                  const hy =
                    h.yAnchor === 'top' ? pb.y :
                    h.yAnchor === 'bottom' ? pb.y + pb.h :
                    pb.y + pb.h / 2
                  return (
                    <Circle
                      key={hi}
                      x={hx}
                      y={hy}
                      radius={5}
                      fill="white"
                      stroke={color}
                      strokeWidth={1.5}
                      draggable
                      onMouseEnter={e => {
                        const stage = e.target.getStage()
                        if (stage) stage.container().style.cursor = h.cursor
                      }}
                      onMouseLeave={e => {
                        const stage = e.target.getStage()
                        if (stage) stage.container().style.cursor = spaceDown ? 'grab' : tool === 'draw' ? 'crosshair' : 'default'
                      }}
                      onDragMove={e => {
                        handleResizeDrag(idx, h, e.target.x(), e.target.y())
                        // Keep the handle at the correct position after resize
                        const newPb = yoloToPixel(bboxes[idx], imgNatW, imgNatH, scale, originX, originY)
                        const nhx =
                          h.xAnchor === 'left' ? newPb.x :
                          h.xAnchor === 'right' ? newPb.x + newPb.w :
                          newPb.x + newPb.w / 2
                        const nhy =
                          h.yAnchor === 'top' ? newPb.y :
                          h.yAnchor === 'bottom' ? newPb.y + newPb.h :
                          newPb.y + newPb.h / 2
                        e.target.position({ x: nhx, y: nhy })
                      }}
                    />
                  )
                })}
              </Group>
            )
          })}

          {/* Drawing rubber-band rect */}
          {drawing && drawRect && (
            <Rect
              x={drawRect.x}
              y={drawRect.y}
              width={drawRect.w}
              height={drawRect.h}
              stroke={getColor(selectedClass)}
              strokeWidth={2}
              dash={[4, 4]}
              fill={`${getColor(selectedClass)}22`}
              listening={false}
            />
          )}
        </Layer>
      </Stage>

      {/* Zoom indicator */}
      <div className="absolute bottom-16 right-4 bg-gray-900/80 text-gray-400 text-xs px-2 py-1 rounded pointer-events-none">
        {Math.round(zoom * 100)}%
      </div>
    </div>
  )
}
