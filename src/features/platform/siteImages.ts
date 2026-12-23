import { useEffect, useRef, useState } from 'react'

import { ApiError, errorMessage } from '@/lib/api'
import { useUploadPublicSiteImage } from '@/lib/queries'
import type { SiteImage, SiteUpload } from '@/lib/types'

export type LocalImage = { file: File; url: string; width: number; height: number }
export type DraftImage = SiteImage | LocalImage

export function useSiteImages(purpose: 'police_icon' | 'case_screenshot' | 'case_qrcode') {
  const upload = useUploadPublicSiteImage(purpose)
  const [reading, setReading] = useState(false)
  const [error, setError] = useState('')
  const urls = useRef(new Set<string>())
  const tickets = useRef(new WeakMap<File, SiteUpload>())
  const multiple = purpose === 'case_screenshot'
  const accept = multiple ? 'image/png,image/jpeg,image/webp' : 'image/png,image/jpeg'

  useEffect(() => {
    const previews = urls.current
    return () => previews.forEach(url => URL.revokeObjectURL(url))
  }, [])

  function release(image: DraftImage | null) {
    if (image && 'file' in image && urls.current.delete(image.url)) URL.revokeObjectURL(image.url)
    setError('')
  }

  async function choose(selected: FileList | null, apply: (images: LocalImage[]) => void) {
    if (!selected?.length) return
    if (!multiple && selected.length !== 1) return setError('一次请选择一张图片。')
    const files = Array.from(selected)
    if (files.some(file => !accept.split(',').includes(file.type) || !file.size || file.size > 512 * 1024)) {
      setError(`请选择不超过 512 KB 的 ${multiple ? 'PNG、JPEG 或 WebP' : 'PNG 或 JPEG'} 图片。`)
      return
    }
    setReading(true)
    try {
      const dimensions = await Promise.all(files.map(async file => {
        const bitmap = await createImageBitmap(file)
        const { width, height } = bitmap
        bitmap.close()
        return { file, width, height }
      }))
      apply(dimensions.map(image => {
        const url = URL.createObjectURL(image.file)
        urls.current.add(url)
        return { ...image, url }
      }))
      setError('')
    } catch {
      setError('无法读取图片，请更换后重试。')
    } finally {
      setReading(false)
    }
  }

  async function prepare(image: DraftImage): Promise<SiteUpload> {
    if ('file_id' in image) return { file_id: image.file_id }
    const cached = tickets.current.get(image.file)
    if (cached) return cached
    setError('')
    try {
      const result = await upload.mutateAsync(image.file)
      const ref = { file_id: result.fileID, upload_ticket: result.ticket }
      tickets.current.set(image.file, ref)
      return ref
    } catch (reason) {
      setError(errorMessage(reason))
      throw reason
    }
  }

  function expire(reason: unknown) {
    if (reason instanceof ApiError && reason.code === 409) tickets.current = new WeakMap()
  }

  return { accept, choose, reading, error, release, prepare, expire }
}
