import axios from 'axios'
import type { BBox, ClassDef, Dataset, ImageMeta } from './types'

const api = axios.create({ baseURL: '/api' })

// ── Dataset ────────────────────────────────────────────────────────────────────

export async function importDataset(path: string): Promise<{
  dataset_id: string
  images: ImageMeta[]
  stats: { total: number; labeled: number; unlabeled: number }
}> {
  const res = await api.post('/dataset/import', { path })
  return res.data
}

export async function findFolders(name: string): Promise<{ paths: string[] }> {
  const res = await api.get('/find-folders', { params: { name } })
  return res.data
}

export async function uploadDataset(
  folderName: string,
  files: Array<{ file: File; relativePath: string }>,
  onProgress?: (pct: number) => void,
): Promise<{ dataset_id: string }> {
  const formData = new FormData()
  formData.append('name', folderName)
  for (const { file, relativePath } of files) {
    formData.append('files', file, relativePath)
  }
  const res = await api.post('/dataset/upload', formData, {
    onUploadProgress: e => {
      if (onProgress && e.total) onProgress(Math.round((e.loaded / e.total) * 100))
    },
  })
  return res.data
}

export async function listDatasets(): Promise<{ datasets: Dataset[] }> {
  const res = await api.get('/datasets')
  return res.data
}

export async function deleteDataset(datasetId: string): Promise<void> {
  await api.delete(`/dataset/${datasetId}`)
}

// ── Images ─────────────────────────────────────────────────────────────────────

export async function listImages(
  datasetId: string,
  filter: 'all' | 'labeled' | 'unlabeled' = 'all',
  search?: string,
): Promise<{ images: ImageMeta[] }> {
  const params: Record<string, string> = { filter }
  if (search) params.search = search
  const res = await api.get(`/dataset/${datasetId}/images`, { params })
  return res.data
}

export function getImageUrl(datasetId: string, imageName: string): string {
  return `/api/dataset/${datasetId}/image/${encodeURIComponent(imageName)}`
}

export function getThumbnailUrl(datasetId: string, imageName: string): string {
  return `/api/dataset/${datasetId}/thumbnail/${encodeURIComponent(imageName)}`
}

// ── Labels ─────────────────────────────────────────────────────────────────────

export async function getLabels(
  datasetId: string,
  imageName: string,
): Promise<{ labels: BBox[] }> {
  const res = await api.get(`/dataset/${datasetId}/labels/${encodeURIComponent(imageName)}`)
  return res.data
}

export async function saveLabels(
  datasetId: string,
  imageName: string,
  labels: BBox[],
): Promise<{ status: string; count: number }> {
  const res = await api.post(`/dataset/${datasetId}/labels/${encodeURIComponent(imageName)}`, {
    labels,
  })
  return res.data
}

// ── Classes ────────────────────────────────────────────────────────────────────

export async function getClasses(
  datasetId: string,
): Promise<{ classes: ClassDef[] }> {
  const res = await api.get(`/dataset/${datasetId}/classes`)
  return res.data
}

export async function updateClasses(
  datasetId: string,
  classes: ClassDef[],
): Promise<{ classes: ClassDef[] }> {
  const res = await api.post(`/dataset/${datasetId}/classes`, { classes })
  return res.data
}

// ── Export ─────────────────────────────────────────────────────────────────────

export async function exportDataset(
  datasetId: string,
  trainRatio: number,
  outputPath: string,
  datasetName: string,
): Promise<{ status: string; output_path: string; train_count: number; val_count: number }> {
  const res = await api.post(`/dataset/${datasetId}/export`, {
    train_ratio: trainRatio,
    output_path: outputPath,
    dataset_name: datasetName,
  })
  return res.data
}
