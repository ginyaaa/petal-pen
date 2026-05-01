import { type ChangeEvent, type PointerEvent, useEffect, useRef, useState } from 'react'
import { useSound } from '../SoundManager'
import { cn, preloadSectionAssets } from '../../utils'

interface UploadFlowerPopupProps {
  isOpen: boolean
  onClose: () => void
  onModeChange?: (mode: PopupMode) => void
  disableCloseButton?: boolean
  onUploadProcessingChange?: (isProcessing: boolean) => void
  onSaveEdits?: (editedImage: Blob) => void
  onImageUploaded?: (uploadedImage: Blob) => void
  resetSignal?: number
  plantAttemptErrorSignal?: number
}

type PopupMode = 'upload' | 'edit'

const WHITE_THRESHOLD = 245
const CONTENT_PADDING = 5
const FOREGROUND_DISTANCE_THRESHOLD = 28
const BRIGHTNESS_DELTA_THRESHOLD = 18
const MIN_FLOWER_COMPONENT_AREA = 90
const REDO_BUTTON_GUARD_RADIUS = 23
const BG_REMOVAL_MODEL = 'isnet_quint8'
const MAX_BG_REMOVAL_INPUT_SIDE = 1024
const VERY_LOW_MEMORY_BG_REMOVAL_INPUT_SIDE = 512
const LOW_MEMORY_LARGE_IMAGE_SIDE_THRESHOLD = 2200
const MOBILE_LARGE_UPLOAD_BYTES = 3 * 1024 * 1024
const MAX_MOBILE_UPLOAD_BYTES = 8 * 1024 * 1024
const MOBILE_MAX_BG_REMOVAL_INPUT_PIXELS = 850_000
const ALPHA_SCAN_YIELD_EVERY_ROWS = 32
const STROKE_BRIGHTNESS_THRESHOLD = 196
const STROKE_CONTRAST_THRESHOLD = 9
const DENSE_COMPONENT_FILL_RATIO_LIMIT = 0.52
const MIN_STROKE_COMPONENT_AREA = 10
const MIN_RETAINED_NOISE_AREA = 14
const SMALL_COMPONENT_AREA = 26
const LARGE_SHADOW_COMPONENT_AREA_RATIO = 0.14
const EDGE_SHADOW_COMPONENT_AREA_RATIO = 0.03
const LARGE_SPAN_STROKE_RATIO = 0.58
const OUTLIER_STROKE_CENTER_DISTANCE_RATIO = 0.42
const OUTLIER_STROKE_DISTANCE_FROM_INK_CORE_RATIO = 0.34
const SATURATED_OBJECT_SPREAD_RATIO = 0.14
const SATURATED_OBJECT_AVERAGE_SPREAD = 56
const PALETTE_COLOURS = ['#FFFFFF', '#FFD57C', '#FFB2B6', '#E88771', '#7FA631'] as const
const POPUP_UI_CRITICAL_ASSETS = [
  '/edit%20button.svg',
  '/exit_button.svg',
  '/photo%20upload.svg',
  '/redo%20button.svg',
  '/example%20photo.jpg',
  '/drop_down.svg',
] as const
const PHOTO_PICKER_CANCEL_FALLBACK_MS = 2400

type BgRemovalModule = typeof import('@imgly/background-removal')

let bgRemovalModulePromise: Promise<BgRemovalModule> | null = null
let bgRemovalPreloadPromise: Promise<void> | null = null
const PROCESSED_UPLOAD_CACHE_LIMIT = 8
const processedUploadCache = new Map<string, Blob>()

function loadBackgroundRemovalModule() {
  if (!bgRemovalModulePromise) {
    bgRemovalModulePromise = import('@imgly/background-removal')
  }

  return bgRemovalModulePromise
}

function scheduleIdleTask(callback: () => void, timeout = 800) {
  if (typeof globalThis === 'undefined') {
    callback()
    return
  }

  const idleHost = globalThis as typeof globalThis & {
    requestIdleCallback?: (cb: () => void, options?: { timeout: number }) => number
  }

  if (typeof idleHost.requestIdleCallback === 'function') {
    idleHost.requestIdleCallback(callback, { timeout })
    return
  }

  globalThis.setTimeout(callback, 80)
}

interface RgbColour {
  r: number
  g: number
  b: number
}

function mapBackgroundRemovalProgress(stage: string, loaded: number, total: number) {
  if (!(typeof total === 'number' && total > 0)) {
    return null
  }

  const ratio = Math.max(0, Math.min(1, loaded / total))
  const normalizedStage = stage.toLowerCase()

  if (normalizedStage.includes('fetch') || normalizedStage.includes('download')) {
    return Math.round(5 + ratio * 40)
  }

  if (normalizedStage.includes('decode') || normalizedStage.includes('preprocess')) {
    return Math.round(45 + ratio * 15)
  }

  if (
    normalizedStage.includes('inference') ||
    normalizedStage.includes('segment') ||
    normalizedStage.includes('remove')
  ) {
    return Math.round(60 + ratio * 30)
  }

  return Math.round(20 + ratio * 70)
}

function shouldUseLowMemoryBackgroundPipeline() {
  return false
}

function isMobileLikeDevice() {
  return false
}

function isTabletLikeDevice() {
  if (typeof navigator === 'undefined' || typeof window === 'undefined') {
    return false
  }

  const userAgent = navigator.userAgent || ''
  const isIPadUserAgent = /iPad/i.test(userAgent)
  const isIPadDesktopUserAgent = /Macintosh/i.test(userAgent) && navigator.maxTouchPoints > 1
  const hasCoarsePointer =
    typeof window.matchMedia === 'function' ? window.matchMedia('(pointer: coarse)').matches : false
  const minViewportSide = Math.min(window.innerWidth, window.innerHeight)
  const maxViewportSide = Math.max(window.innerWidth, window.innerHeight)
  const isTabletViewport = minViewportSide >= 750 && maxViewportSide >= 900

  return isIPadUserAgent || isIPadDesktopUserAgent || (navigator.maxTouchPoints > 1 && hasCoarsePointer && isTabletViewport)
}

function getUploadSizeAdjustedMaxSide(_file: File, maxSide: number) {
  return maxSide
}

function getUploadResizeJpegQuality(_file: File) {
  return 0.9
}

function getBackgroundRemovalInputMaxSide() {
  return MAX_BG_REMOVAL_INPUT_SIDE
}

function shouldSkipProcessedUploadCache() {
  return false
}

function yieldToMainThread() {
  return new Promise<void>((resolve) => {
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => resolve())
      return
    }

    globalThis.setTimeout(() => resolve(), 0)
  })
}

function getMobileUploadTooLargeMessage() {
  return 'This photo is too large for mobile processing. Please crop/compress it (under 8MB) and try again.'
}

function createBrushCursor(colour: string) {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='20' height='20' viewBox='0 0 20 20'><circle cx='10' cy='10' r='6' fill='${colour}' fill-opacity='0.35' stroke='#443014' stroke-width='1.5'/><circle cx='10' cy='10' r='4.5' fill='none' stroke='${colour}' stroke-width='1.25'/></svg>`
  return `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}") 10 10, auto`
}

function canvasToBlob(canvas: HTMLCanvasElement, type = 'image/png'): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('Unable to create image blob'))
        return
      }

      resolve(blob)
    }, type)
  })
}

function canvasToBlobWithQuality(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Unable to create image blob'))
          return
        }

        resolve(blob)
      },
      type,
      quality,
    )
  })
}

function ensureBackgroundModelPreloaded() {
  if (!bgRemovalPreloadPromise) {
    bgRemovalPreloadPromise = loadBackgroundRemovalModule().then((backgroundRemovalModule) =>
      backgroundRemovalModule.preload({
        model: BG_REMOVAL_MODEL,
        output: {
          format: 'image/png',
        },
      }),
    )
  }

  return bgRemovalPreloadPromise
}

function getUploadFileCacheKey(file: File) {
  return `${file.name}:${file.size}:${file.lastModified}`
}

function getCachedProcessedUpload(file: File) {
  if (shouldSkipProcessedUploadCache()) {
    return null
  }

  const cacheKey = getUploadFileCacheKey(file)
  return processedUploadCache.get(cacheKey) ?? null
}

function cacheProcessedUpload(file: File, processedBlob: Blob) {
  if (shouldSkipProcessedUploadCache()) {
    processedUploadCache.clear()
    return
  }

  const cacheKey = getUploadFileCacheKey(file)
  if (processedUploadCache.has(cacheKey)) {
    processedUploadCache.delete(cacheKey)
  }

  processedUploadCache.set(cacheKey, processedBlob)

  while (processedUploadCache.size > PROCESSED_UPLOAD_CACHE_LIMIT) {
    const firstKey = processedUploadCache.keys().next().value
    if (!firstKey) {
      break
    }

    processedUploadCache.delete(firstKey)
  }
}

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file)
    const image = new Image()

    image.onload = () => {
      URL.revokeObjectURL(objectUrl)
      resolve(image)
    }

    image.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      reject(new Error('Unable to load selected image'))
    }

    image.src = objectUrl
  })
}

function loadImageFromBlob(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(blob)
    const image = new Image()

    image.onload = () => {
      URL.revokeObjectURL(objectUrl)
      resolve(image)
    }

    image.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      reject(new Error('Unable to load processed image'))
    }

    image.src = objectUrl
  })
}

function loadImageFromUrl(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()

    image.onload = () => {
      resolve(image)
    }

    image.onerror = () => {
      reject(new Error('Unable to load image from URL'))
    }

    image.src = url
  })
}

async function loadBlobFromUrl(url: string): Promise<Blob> {
  const response = await fetch(url)
  if (!response.ok) {
    throw new Error('Unable to load image blob from URL')
  }

  return response.blob()
}

function getContainedImageRect(containerWidth: number, containerHeight: number, imageWidth: number, imageHeight: number) {
  if (containerWidth <= 0 || containerHeight <= 0 || imageWidth <= 0 || imageHeight <= 0) {
    return { x: 0, y: 0, width: containerWidth, height: containerHeight }
  }

  const imageRatio = imageWidth / imageHeight
  const containerRatio = containerWidth / containerHeight

  if (imageRatio > containerRatio) {
    const width = containerWidth
    const height = width / imageRatio
    return {
      x: 0,
      y: (containerHeight - height) / 2,
      width,
      height,
    }
  }

  const height = containerHeight
  const width = height * imageRatio
  return {
    x: (containerWidth - width) / 2,
    y: 0,
    width,
    height,
  }
}

async function resizeImageForBackgroundRemoval(file: File, maxSide = MAX_BG_REMOVAL_INPUT_SIDE): Promise<Blob> {
  const image = await loadImageFromFile(file)
  const largestSide = Math.max(image.width, image.height)
  const shouldUseVeryLowMemoryCap =
    shouldUseLowMemoryBackgroundPipeline() && largestSide >= LOW_MEMORY_LARGE_IMAGE_SIDE_THRESHOLD
  const effectiveMaxSide = shouldUseVeryLowMemoryCap
    ? Math.min(maxSide, VERY_LOW_MEMORY_BG_REMOVAL_INPUT_SIDE)
    : maxSide
  const uploadSizeAdjustedMaxSide = getUploadSizeAdjustedMaxSide(file, effectiveMaxSide)
  const jpegQuality = getUploadResizeJpegQuality(file)

  // Large mobile uploads can still crash despite normal dimensions; re-encode to a lighter JPEG blob.
  const shouldForceReencodeForLargeMobileUpload =
    isMobileLikeDevice() && file.size >= MOBILE_LARGE_UPLOAD_BYTES

  if (largestSide <= uploadSizeAdjustedMaxSide && !shouldForceReencodeForLargeMobileUpload) {
    return file
  }

  const scale = Math.min(1, uploadSizeAdjustedMaxSide / largestSide)
  let nextWidth = Math.max(1, Math.round(image.width * scale))
  let nextHeight = Math.max(1, Math.round(image.height * scale))

  if (isMobileLikeDevice() && nextWidth * nextHeight > MOBILE_MAX_BG_REMOVAL_INPUT_PIXELS) {
    const pixelScale = Math.sqrt(MOBILE_MAX_BG_REMOVAL_INPUT_PIXELS / (nextWidth * nextHeight))
    nextWidth = Math.max(1, Math.round(nextWidth * pixelScale))
    nextHeight = Math.max(1, Math.round(nextHeight * pixelScale))
  }

  if (typeof createImageBitmap === 'function') {
    try {
      const resizedBitmap = await createImageBitmap(image, {
        resizeWidth: nextWidth,
        resizeHeight: nextHeight,
        resizeQuality: 'high',
      })

      const bitmapCanvas = document.createElement('canvas')
      const bitmapContext = bitmapCanvas.getContext('2d')
      if (!bitmapContext) {
        resizedBitmap.close()
        throw new Error('Canvas context is unavailable')
      }

      bitmapCanvas.width = nextWidth
      bitmapCanvas.height = nextHeight
      bitmapContext.drawImage(resizedBitmap, 0, 0, nextWidth, nextHeight)
      resizedBitmap.close()

      return canvasToBlobWithQuality(bitmapCanvas, 'image/jpeg', jpegQuality)
    } catch {
      // Fall back to drawImage path when bitmap resize is unavailable.
    }
  }

  const canvas = document.createElement('canvas')
  const context = canvas.getContext('2d')

  if (!context) {
    throw new Error('Canvas context is unavailable')
  }

  canvas.width = nextWidth
  canvas.height = nextHeight
  context.drawImage(image, 0, 0, nextWidth, nextHeight)

  // JPEG significantly reduces payload size and improves bg-removal runtime.
  return canvasToBlobWithQuality(canvas, 'image/jpeg', jpegQuality)
}

async function cropTransparentBlobToAlphaBounds(transparentBlob: Blob, padding = CONTENT_PADDING) {
  const transparentImage = await loadImageFromBlob(transparentBlob)
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('2d')

  if (!context) {
    throw new Error('Canvas context is unavailable')
  }

  canvas.width = transparentImage.width
  canvas.height = transparentImage.height
  context.drawImage(transparentImage, 0, 0)

  const { data, width, height } = context.getImageData(0, 0, canvas.width, canvas.height)
  let top = height
  let left = width
  let right = -1
  let bottom = -1

  for (let y = 0; y < height; y += 1) {
    if (y > 0 && y % ALPHA_SCAN_YIELD_EVERY_ROWS === 0) {
      await yieldToMainThread()
    }

    for (let x = 0; x < width; x += 1) {
      const pixelIndex = (y * width + x) * 4
      const alpha = data[pixelIndex + 3]
      if (alpha <= 25) {
        continue
      }

      top = Math.min(top, y)
      left = Math.min(left, x)
      right = Math.max(right, x)
      bottom = Math.max(bottom, y)
    }
  }

  if (right < left || bottom < top) {
    return transparentBlob
  }

  const expanded = expandBounds(top, left, right, bottom, width, height, padding)
  const cropWidth = expanded.right - expanded.left + 1
  const cropHeight = expanded.bottom - expanded.top + 1
  const croppedCanvas = document.createElement('canvas')
  const croppedContext = croppedCanvas.getContext('2d')

  if (!croppedContext) {
    throw new Error('Canvas context is unavailable')
  }

  croppedCanvas.width = cropWidth
  croppedCanvas.height = cropHeight
  croppedContext.drawImage(
    canvas,
    expanded.left,
    expanded.top,
    cropWidth,
    cropHeight,
    0,
    0,
    cropWidth,
    cropHeight,
  )

  return canvasToBlob(croppedCanvas, 'image/png')
}

async function removeBackgroundAndCropToAlphaBounds(
  file: File,
  onProgress?: (progressPercent: number) => void,
): Promise<Blob> {
  const backgroundRemovalModulePromise = loadBackgroundRemovalModule()
  const modelReadyPromise = ensureBackgroundModelPreloaded()

  onProgress?.(5)

  const resizedInput = await resizeImageForBackgroundRemoval(file, getBackgroundRemovalInputMaxSide())

  await modelReadyPromise
  const backgroundRemovalModule = await backgroundRemovalModulePromise

  onProgress?.(12)

  const runBackgroundRemoval = async () => {
    let highestProgress = 12

    return backgroundRemovalModule.removeBackground(resizedInput, {
      model: BG_REMOVAL_MODEL,
      progress: (stage, loaded, total) => {
        const mappedProgress = mapBackgroundRemovalProgress(stage, loaded, total)
        if (mappedProgress !== null) {
          highestProgress = Math.max(highestProgress, mappedProgress)
          onProgress?.(highestProgress)
          return
        }

        // Some stages can report without totals; nudge forward to keep progress responsive.
        highestProgress = Math.min(90, highestProgress + 2)
        onProgress?.(highestProgress)
      },
      output: {
        format: 'image/png',
      },
    })
  }

  let transparentBlob: Blob

  try {
    transparentBlob = await runBackgroundRemoval()
  } catch (firstError) {
    if (!isTabletLikeDevice()) {
      throw firstError
    }

    // Tablets (especially iPad Safari) can fail the first inference pass under memory pressure.
    onProgress?.(16)
    await yieldToMainThread()
    await ensureBackgroundModelPreloaded()
    transparentBlob = await runBackgroundRemoval()
  }

  onProgress?.(92)

  const shouldUseLightweightCropPipeline =
    isMobileLikeDevice() || shouldUseLowMemoryBackgroundPipeline()

  if (shouldUseLightweightCropPipeline) {
    onProgress?.(96)
    const lightweightCrop = await cropTransparentBlobToAlphaBounds(transparentBlob)
    onProgress?.(100)
    return lightweightCrop
  }

  const sourceImagePromise = loadImageFromBlob(resizedInput)

  const image = await loadImageFromBlob(transparentBlob)
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('2d')

  if (!context) {
    throw new Error('Canvas context is unavailable')
  }

  canvas.width = image.width
  canvas.height = image.height
  context.drawImage(image, 0, 0)

  const sourceImage = await sourceImagePromise
  const sourceCanvas = document.createElement('canvas')
  const sourceContext = sourceCanvas.getContext('2d')

  if (!sourceContext) {
    throw new Error('Canvas context is unavailable')
  }

  sourceCanvas.width = canvas.width
  sourceCanvas.height = canvas.height
  sourceContext.drawImage(sourceImage, 0, 0, sourceCanvas.width, sourceCanvas.height)

  const imageData = context.getImageData(0, 0, canvas.width, canvas.height)
  const sourceImageData = sourceContext.getImageData(0, 0, sourceCanvas.width, sourceCanvas.height)
  const alphaMask = new Uint8Array(canvas.width * canvas.height)

  for (let y = 0; y < canvas.height; y += 1) {
    for (let x = 0; x < canvas.width; x += 1) {
      const pixelIndex = (y * canvas.width + x) * 4
      alphaMask[y * canvas.width + x] = imageData.data[pixelIndex + 3] > 25 ? 1 : 0
    }
  }

  const strokeMask = createStrokeMask(imageData.data, canvas.width, canvas.height)
  const sourceStrokeMask = createStrokeMask(sourceImageData.data, canvas.width, canvas.height)
  const cleanedStrokeMask = erodeMask(
    dilateMask(strokeMask, canvas.width, canvas.height, 1),
    canvas.width,
    canvas.height,
    1,
  )
  const cleanedSourceStrokeMask = erodeMask(
    dilateMask(sourceStrokeMask, canvas.width, canvas.height, 1),
    canvas.width,
    canvas.height,
    1,
  )
  const mergedStrokeMask = unionMasks(cleanedStrokeMask, cleanedSourceStrokeMask)
  const alphaGatedStrokeMask = intersectMasks(dilateMask(alphaMask, canvas.width, canvas.height, 2), mergedStrokeMask)

  // Keep model segmentation as primary while preserving source-detected flower strokes.
  let activeMask = alphaGatedStrokeMask
  activeMask = removeDenseMaskComponents(activeMask, canvas.width, canvas.height, sourceImageData.data)

  if (countMaskPixels(activeMask) < MIN_FLOWER_COMPONENT_AREA) {
    activeMask = removeDenseMaskComponents(mergedStrokeMask, canvas.width, canvas.height, sourceImageData.data)
  }

  if (countMaskPixels(activeMask) < MIN_FLOWER_COMPONENT_AREA) {
    activeMask = removeDenseMaskComponents(cleanedSourceStrokeMask, canvas.width, canvas.height, sourceImageData.data)
  }

  if (countMaskPixels(activeMask) < MIN_FLOWER_COMPONENT_AREA) {
    throw new Error('Unable to isolate flower strokes from transparent mask')
  }

  const bounds = findBoundingBoxFromMask(activeMask, canvas.width, canvas.height)
  if (bounds.right < bounds.left || bounds.bottom < bounds.top) {
    throw new Error('Unable to compute stroke bounds')
  }

  const expanded = expandBounds(
    bounds.top,
    bounds.left,
    bounds.right,
    bounds.bottom,
    canvas.width,
    canvas.height,
    CONTENT_PADDING,
  )

  const result = await renderMaskedPngFromBounds(
    context,
    activeMask,
    canvas.width,
    expanded.top,
    expanded.left,
    expanded.right,
    expanded.bottom,
  )

  onProgress?.(100)
  return result
}

async function cropDrawingFromWhiteBackground(file: File, onProgress?: (progressPercent: number) => void): Promise<Blob> {
  try {
    return await removeBackgroundAndCropToAlphaBounds(file, onProgress)
  } catch {
    // Fall through to geometric fallback for edge cases (offline/model load failures).
  }

  onProgress?.(25)

  const fallbackInput = await resizeImageForBackgroundRemoval(file, getBackgroundRemovalInputMaxSide())
  const image = await loadImageFromBlob(fallbackInput)
  const sourceCanvas = document.createElement('canvas')
  const sourceContext = sourceCanvas.getContext('2d')

  if (!sourceContext) {
    throw new Error('Canvas context is unavailable')
  }

  sourceCanvas.width = image.width
  sourceCanvas.height = image.height
  sourceContext.drawImage(image, 0, 0)
  onProgress?.(35)

  const { data, width, height } = sourceContext.getImageData(0, 0, sourceCanvas.width, sourceCanvas.height)
  let activeMask = new Uint8Array(width * height)
  let top = height
  let left = width
  let right = -1
  let bottom = -1

  const backgroundColour = sampleBorderAverageColour(data, width, height)
  const strokeMask = createStrokeMask(data, width, height)
  const cleanedStrokeMask = erodeMask(dilateMask(strokeMask, width, height, 1), width, height, 1)
  activeMask = removeDenseMaskComponents(cleanedStrokeMask, width, height, data)

  if (countMaskPixels(activeMask) < MIN_FLOWER_COMPONENT_AREA) {
    activeMask = removeDenseMaskComponents(dilateMask(cleanedStrokeMask, width, height, 1), width, height, data)
  }

  ;({ top, left, right, bottom } = findBoundingBoxFromMask(activeMask, width, height))

  if (countMaskPixels(activeMask) < MIN_FLOWER_COMPONENT_AREA || right < left || bottom < top) {
    const floodBackgroundMask = createEdgeFloodBackgroundMask(data, width, height, backgroundColour)
    const foregroundMask = createForegroundMaskFromBackground(data, floodBackgroundMask, width, height)
    activeMask = foregroundMask
    ;({ top, left, right, bottom } = findLargestForegroundBoundingBox(foregroundMask, width, height))
  }

  if (right < left || bottom < top) {
    const colourMask = createForegroundMaskFromColourDistance(data, width, height, backgroundColour)
    activeMask = colourMask
    ;({ top, left, right, bottom } = findLargestForegroundBoundingBox(colourMask, width, height))
  }

  if (right < left || bottom < top) {
    const thresholdMask = createWhiteThresholdMask(data, width, height)
    activeMask = thresholdMask
    ;({ top, left, right, bottom } = findLargestForegroundBoundingBox(thresholdMask, width, height))
  }

  if (right < left || bottom < top) {
    activeMask = createWhiteThresholdMask(data, width, height)
    ;({ top, left, right, bottom } = findBoundingBoxByWhiteThreshold(data, width, height))
  }

  if (right < left || bottom < top) {
    return canvasToBlob(sourceCanvas, 'image/png')
  }

  ;({ top, left, right, bottom } = expandBounds(top, left, right, bottom, width, height, CONTENT_PADDING))
  onProgress?.(90)
  const fallbackResult = await renderMaskedPngFromBounds(sourceContext, activeMask, width, top, left, right, bottom)
  onProgress?.(100)

  return fallbackResult
}

function expandBounds(
  top: number,
  left: number,
  right: number,
  bottom: number,
  width: number,
  height: number,
  padding: number,
) {
  return {
    top: Math.max(0, top - padding),
    left: Math.max(0, left - padding),
    right: Math.min(width - 1, right + padding),
    bottom: Math.min(height - 1, bottom + padding),
  }
}

function renderMaskedPngFromBounds(
  sourceContext: CanvasRenderingContext2D,
  activeMask: Uint8Array,
  width: number,
  top: number,
  left: number,
  right: number,
  bottom: number,
) {
  const cropLeft = left
  const cropTop = top
  const cropRight = right
  const cropBottom = bottom
  const cropWidth = cropRight - cropLeft + 1
  const cropHeight = cropBottom - cropTop + 1

  const croppedCanvas = document.createElement('canvas')
  const croppedContext = croppedCanvas.getContext('2d')

  if (!croppedContext) {
    throw new Error('Canvas context is unavailable')
  }

  croppedCanvas.width = cropWidth
  croppedCanvas.height = cropHeight

  const croppedImageData = sourceContext.getImageData(cropLeft, cropTop, cropWidth, cropHeight)
  const croppedPixels = croppedImageData.data

  for (let y = 0; y < cropHeight; y += 1) {
    for (let x = 0; x < cropWidth; x += 1) {
      const maskIndex = (cropTop + y) * width + (cropLeft + x)
      if (activeMask[maskIndex]) {
        continue
      }

      const pixelIndex = (y * cropWidth + x) * 4
      croppedPixels[pixelIndex + 3] = 0
    }
  }

  croppedContext.putImageData(croppedImageData, 0, 0)

  return canvasToBlob(croppedCanvas, 'image/png')
}

function createWhiteThresholdMask(data: Uint8ClampedArray, width: number, height: number) {
  const mask = new Uint8Array(width * height)

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const pixelIndex = (y * width + x) * 4
      const r = data[pixelIndex]
      const g = data[pixelIndex + 1]
      const b = data[pixelIndex + 2]
      const a = data[pixelIndex + 3]

      mask[y * width + x] = a > 10 && (r < WHITE_THRESHOLD || g < WHITE_THRESHOLD || b < WHITE_THRESHOLD) ? 1 : 0
    }
  }

  return mask
}

function createStrokeMask(data: Uint8ClampedArray, width: number, height: number) {
  const mask = new Uint8Array(width * height)

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const pixelIndex = (y * width + x) * 4
      const r = data[pixelIndex]
      const g = data[pixelIndex + 1]
      const b = data[pixelIndex + 2]
      const a = data[pixelIndex + 3]
      const brightness = (r + g + b) / 3
      const leftBrightness = x > 0 ? (data[(y * width + (x - 1)) * 4] + data[(y * width + (x - 1)) * 4 + 1] + data[(y * width + (x - 1)) * 4 + 2]) / 3 : brightness
      const rightBrightness = x < width - 1 ? (data[(y * width + (x + 1)) * 4] + data[(y * width + (x + 1)) * 4 + 1] + data[(y * width + (x + 1)) * 4 + 2]) / 3 : brightness
      const upBrightness = y > 0 ? (data[((y - 1) * width + x) * 4] + data[((y - 1) * width + x) * 4 + 1] + data[((y - 1) * width + x) * 4 + 2]) / 3 : brightness
      const downBrightness = y < height - 1 ? (data[((y + 1) * width + x) * 4] + data[((y + 1) * width + x) * 4 + 1] + data[((y + 1) * width + x) * 4 + 2]) / 3 : brightness
      const maxContrast = Math.max(
        Math.abs(brightness - leftBrightness),
        Math.abs(brightness - rightBrightness),
        Math.abs(brightness - upBrightness),
        Math.abs(brightness - downBrightness),
      )
      const channelSpread = Math.max(r, g, b) - Math.min(r, g, b)

      const hasStrokeContrast = maxContrast >= STROKE_CONTRAST_THRESHOLD
      const isDarkStrokePixel = brightness <= STROKE_BRIGHTNESS_THRESHOLD
      const hasNeutralInkTone = channelSpread <= 84

      mask[y * width + x] =
        a > 20 && ((isDarkStrokePixel && hasStrokeContrast) || (brightness <= 165 && hasNeutralInkTone)) ? 1 : 0
    }
  }

  return mask
}

function dilateMask(mask: Uint8Array, width: number, height: number, radius: number) {
  if (radius <= 0) {
    return mask.slice()
  }

  const dilated = new Uint8Array(mask.length)

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let hit = 0

      for (let offsetY = -radius; offsetY <= radius && !hit; offsetY += 1) {
        for (let offsetX = -radius; offsetX <= radius; offsetX += 1) {
          if (offsetX * offsetX + offsetY * offsetY > radius * radius) {
            continue
          }

          const nextX = x + offsetX
          const nextY = y + offsetY
          if (nextX < 0 || nextX >= width || nextY < 0 || nextY >= height) {
            continue
          }

          if (mask[nextY * width + nextX]) {
            hit = 1
            break
          }
        }
      }

      dilated[y * width + x] = hit
    }
  }

  return dilated
}

function erodeMask(mask: Uint8Array, width: number, height: number, radius: number) {
  if (radius <= 0) {
    return mask.slice()
  }

  const eroded = new Uint8Array(mask.length)

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let keep = 1

      for (let offsetY = -radius; offsetY <= radius && keep; offsetY += 1) {
        for (let offsetX = -radius; offsetX <= radius; offsetX += 1) {
          if (offsetX * offsetX + offsetY * offsetY > radius * radius) {
            continue
          }

          const nextX = x + offsetX
          const nextY = y + offsetY
          if (nextX < 0 || nextX >= width || nextY < 0 || nextY >= height) {
            keep = 0
            break
          }

          if (!mask[nextY * width + nextX]) {
            keep = 0
            break
          }
        }
      }

      eroded[y * width + x] = keep
    }
  }

  return eroded
}


function unionMasks(first: Uint8Array, second: Uint8Array) {
  const union = new Uint8Array(first.length)

  for (let index = 0; index < first.length; index += 1) {
    union[index] = first[index] || second[index] ? 1 : 0
  }

  return union
}

function intersectMasks(first: Uint8Array, second: Uint8Array) {
  const intersection = new Uint8Array(first.length)

  for (let index = 0; index < first.length; index += 1) {
    intersection[index] = first[index] && second[index] ? 1 : 0
  }

  return intersection
}

function countMaskPixels(mask: Uint8Array) {
  let count = 0
  for (let index = 0; index < mask.length; index += 1) {
    if (mask[index]) {
      count += 1
    }
  }

  return count
}

function removeDenseMaskComponents(
  mask: Uint8Array,
  width: number,
  height: number,
  sourceData?: Uint8ClampedArray,
) {
  const visited = new Uint8Array(mask.length)
  const queue = new Int32Array(mask.length)
  const refined = new Uint8Array(mask.length)
  const imageArea = width * height
  let inkCoreX = width / 2
  let inkCoreY = height / 2

  if (sourceData) {
    let inkCoreXSum = 0
    let inkCoreYSum = 0
    let inkCoreCount = 0

    for (let index = 0; index < mask.length; index += 1) {
      if (!mask[index]) {
        continue
      }

      const pixelIndex = index * 4
      const r = sourceData[pixelIndex]
      const g = sourceData[pixelIndex + 1]
      const b = sourceData[pixelIndex + 2]
      const brightness = (r + g + b) / 3
      const spread = Math.max(r, g, b) - Math.min(r, g, b)

      if (brightness > STROKE_BRIGHTNESS_THRESHOLD || spread > 84) {
        continue
      }

      const x = index % width
      const y = Math.floor(index / width)
      inkCoreXSum += x
      inkCoreYSum += y
      inkCoreCount += 1
    }

    if (inkCoreCount > 0) {
      inkCoreX = inkCoreXSum / inkCoreCount
      inkCoreY = inkCoreYSum / inkCoreCount
    }
  }

  for (let start = 0; start < mask.length; start += 1) {
    if (!mask[start] || visited[start]) {
      continue
    }

    let queueStart = 0
    let queueEnd = 0
    queue[queueEnd] = start
    queueEnd += 1
    visited[start] = 1

    const componentPixels: number[] = []
    let top = height
    let left = width
    let right = -1
    let bottom = -1

    while (queueStart < queueEnd) {
      const current = queue[queueStart]
      queueStart += 1
      componentPixels.push(current)

      const y = Math.floor(current / width)
      const x = current % width
      top = Math.min(top, y)
      left = Math.min(left, x)
      right = Math.max(right, x)
      bottom = Math.max(bottom, y)

      const neighbors = [current - 1, current + 1, current - width, current + width]

      for (const neighbor of neighbors) {
        if (neighbor < 0 || neighbor >= mask.length || visited[neighbor] || !mask[neighbor]) {
          continue
        }

        const neighborY = Math.floor(neighbor / width)
        const neighborX = neighbor % width
        if (Math.abs(neighborX - x) + Math.abs(neighborY - y) !== 1) {
          continue
        }

        visited[neighbor] = 1
        queue[queueEnd] = neighbor
        queueEnd += 1
      }
    }

    const componentArea = componentPixels.length
    if (componentArea < MIN_STROKE_COMPONENT_AREA) {
      continue
    }

    const boxWidth = right - left + 1
    const boxHeight = bottom - top + 1
    const boxArea = Math.max(1, boxWidth * boxHeight)
    const fillRatio = componentArea / boxArea
    const aspectRatio = boxWidth / Math.max(1, boxHeight)
    const centerX = (left + right) / 2
    const centerY = (top + bottom) / 2
    const centerDistance = Math.hypot(centerX - width / 2, centerY - height / 2)
    const centerDistanceFromInkCore = Math.hypot(centerX - inkCoreX, centerY - inkCoreY)
    const minImageSide = Math.max(1, Math.min(width, height))
    const widthSpanRatio = boxWidth / Math.max(1, width)
    const heightSpanRatio = boxHeight / Math.max(1, height)

    if (!sourceData) {
      for (const pixel of componentPixels) {
        refined[pixel] = 1
      }

      continue
    }

    let highSpreadPixels = 0
    let darkPixels = 0
    let neutralPixels = 0
    let brightPixels = 0
    let edgeContrastPixels = 0
    let spreadSum = 0

    for (const pixel of componentPixels) {
      const pixelIndex = pixel * 4
      const r = sourceData[pixelIndex]
      const g = sourceData[pixelIndex + 1]
      const b = sourceData[pixelIndex + 2]
      const spread = Math.max(r, g, b) - Math.min(r, g, b)
      const brightness = (r + g + b) / 3
      const x = pixel % width
      const y = Math.floor(pixel / width)
      const leftBrightness =
        x > 0
          ? (sourceData[(y * width + (x - 1)) * 4] + sourceData[(y * width + (x - 1)) * 4 + 1] + sourceData[(y * width + (x - 1)) * 4 + 2]) / 3
          : brightness
      const rightBrightness =
        x < width - 1
          ? (sourceData[(y * width + (x + 1)) * 4] + sourceData[(y * width + (x + 1)) * 4 + 1] + sourceData[(y * width + (x + 1)) * 4 + 2]) / 3
          : brightness
      const upBrightness =
        y > 0
          ? (sourceData[((y - 1) * width + x) * 4] + sourceData[((y - 1) * width + x) * 4 + 1] + sourceData[((y - 1) * width + x) * 4 + 2]) / 3
          : brightness
      const downBrightness =
        y < height - 1
          ? (sourceData[((y + 1) * width + x) * 4] + sourceData[((y + 1) * width + x) * 4 + 1] + sourceData[((y + 1) * width + x) * 4 + 2]) / 3
          : brightness
      const maxContrast = Math.max(
        Math.abs(brightness - leftBrightness),
        Math.abs(brightness - rightBrightness),
        Math.abs(brightness - upBrightness),
        Math.abs(brightness - downBrightness),
      )

      spreadSum += spread
      if (spread > 44) {
        highSpreadPixels += 1
      }

      if (spread <= 64) {
        neutralPixels += 1
      }

      if (brightness >= 225) {
        brightPixels += 1
      }

      if (maxContrast >= STROKE_CONTRAST_THRESHOLD) {
        edgeContrastPixels += 1
      }

      if (brightness <= STROKE_BRIGHTNESS_THRESHOLD) {
        darkPixels += 1
      }
    }

    const highSpreadRatio = highSpreadPixels / componentArea
    const darkRatio = darkPixels / componentArea
    const neutralRatio = neutralPixels / componentArea
    const brightRatio = brightPixels / componentArea
    const edgeContrastRatio = edgeContrastPixels / componentArea
    const averageSpread = spreadSum / componentArea
    const touchesEdge = top <= 1 || left <= 1 || right >= width - 2 || bottom >= height - 2

    const isLikelyInkStroke =
      (darkRatio >= 0.7 && (neutralRatio >= 0.55 || edgeContrastRatio >= 0.52 || fillRatio <= DENSE_COMPONENT_FILL_RATIO_LIMIT)) ||
      (darkRatio >= 0.48 && neutralRatio >= 0.72 && edgeContrastRatio >= 0.4)
    const looksLikeColoredObject = highSpreadRatio > 0.28 && componentArea <= SMALL_COMPONENT_AREA
    const looksLikeColoredForeignObject =
      highSpreadRatio > 0.18 && averageSpread > 62 && neutralRatio < 0.45 && componentArea > MIN_RETAINED_NOISE_AREA
    const looksLikeSaturatedForeignObject =
      highSpreadRatio > SATURATED_OBJECT_SPREAD_RATIO &&
      averageSpread > SATURATED_OBJECT_AVERAGE_SPREAD &&
      neutralRatio < 0.62 &&
      (fillRatio > 0.12 || boxWidth > 18 || boxHeight > 18)
    const looksLikeTinyNoise = componentArea < MIN_RETAINED_NOISE_AREA && (darkRatio < 0.72 || edgeContrastRatio < 0.45)
    const looksLikeSmallBrightSpeckle = componentArea <= SMALL_COMPONENT_AREA && brightRatio > 0.35
    const looksLikeLargeShadowMass =
      componentArea > imageArea * LARGE_SHADOW_COMPONENT_AREA_RATIO && fillRatio > 0.12 && edgeContrastRatio < 0.58
    const looksLikeEdgeShadowBand =
      touchesEdge && componentArea > imageArea * EDGE_SHADOW_COMPONENT_AREA_RATIO && fillRatio > 0.1 && edgeContrastRatio < 0.62
    const looksLikeDenseForeignBlob = fillRatio > 0.72 && componentArea > 40
    const looksLikeLargeBarObject = componentArea > 220 && (aspectRatio > 2.8 || aspectRatio < 0.35) && edgeContrastRatio < 0.58
    const looksLikePaperBorderStroke =
      (widthSpanRatio >= LARGE_SPAN_STROKE_RATIO || heightSpanRatio >= LARGE_SPAN_STROKE_RATIO) &&
      fillRatio < 0.26 &&
      edgeContrastRatio < 0.78
    const looksLikeLightPaperStroke =
      brightRatio > 0.16 &&
      darkRatio < 0.52 &&
      (widthSpanRatio >= 0.2 || heightSpanRatio >= 0.2) &&
      edgeContrastRatio < 0.74
    const looksLikeFarOutlierStroke =
      (centerDistance > minImageSide * OUTLIER_STROKE_CENTER_DISTANCE_RATIO ||
        centerDistanceFromInkCore > minImageSide * OUTLIER_STROKE_DISTANCE_FROM_INK_CORE_RATIO) &&
      componentArea < imageArea * 0.05 &&
      edgeContrastRatio < 0.86
    const looksLikeFarOutlierObject =
      centerDistanceFromInkCore > minImageSide * OUTLIER_STROKE_DISTANCE_FROM_INK_CORE_RATIO &&
      componentArea < imageArea * 0.12 &&
      (highSpreadRatio > 0.09 || brightRatio > 0.08 || fillRatio > 0.16)

    if (isLikelyInkStroke) {
      if (
        looksLikePaperBorderStroke ||
        looksLikeLightPaperStroke ||
        looksLikeFarOutlierStroke ||
        looksLikeFarOutlierObject ||
        looksLikeSaturatedForeignObject
      ) {
        continue
      }

      for (const pixel of componentPixels) {
        refined[pixel] = 1
      }
      continue
    }

    if (
      looksLikeTinyNoise ||
      looksLikeSmallBrightSpeckle ||
      looksLikeColoredObject ||
      looksLikeColoredForeignObject ||
      looksLikeSaturatedForeignObject ||
      looksLikeLargeShadowMass ||
      looksLikeEdgeShadowBand ||
      looksLikeDenseForeignBlob ||
      looksLikeLargeBarObject ||
      looksLikePaperBorderStroke ||
      looksLikeLightPaperStroke ||
      looksLikeFarOutlierStroke ||
      looksLikeFarOutlierObject
    ) {
      continue
    }

    if (fillRatio > DENSE_COMPONENT_FILL_RATIO_LIMIT && edgeContrastRatio < 0.5 && componentArea > 36) {
      continue
    }

    if (averageSpread > 70 && componentArea <= SMALL_COMPONENT_AREA) {
      continue
    }

    for (const pixel of componentPixels) {
      refined[pixel] = 1
    }
  }

  return refined
}

function findBoundingBoxFromMask(mask: Uint8Array, width: number, height: number) {
  let top = height
  let left = width
  let right = -1
  let bottom = -1

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (!mask[y * width + x]) {
        continue
      }

      top = Math.min(top, y)
      left = Math.min(left, x)
      right = Math.max(right, x)
      bottom = Math.max(bottom, y)
    }
  }

  return { top, left, right, bottom }
}

function sampleBorderAverageColour(data: Uint8ClampedArray, width: number, height: number): RgbColour {
  const sampleStep = Math.max(1, Math.floor(Math.min(width, height) / 250))
  let rSum = 0
  let gSum = 0
  let bSum = 0
  let count = 0

  const samplePixel = (x: number, y: number) => {
    const pixelIndex = (y * width + x) * 4
    rSum += data[pixelIndex]
    gSum += data[pixelIndex + 1]
    bSum += data[pixelIndex + 2]
    count += 1
  }

  for (let x = 0; x < width; x += sampleStep) {
    samplePixel(x, 0)
    samplePixel(x, height - 1)
  }

  for (let y = sampleStep; y < height - sampleStep; y += sampleStep) {
    samplePixel(0, y)
    samplePixel(width - 1, y)
  }

  if (count === 0) {
    return { r: 255, g: 255, b: 255 }
  }

  return {
    r: rSum / count,
    g: gSum / count,
    b: bSum / count,
  }
}

function createForegroundMaskFromBackground(
  data: Uint8ClampedArray,
  backgroundMask: Uint8Array,
  width: number,
  height: number,
) {
  const mask = new Uint8Array(width * height)

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = y * width + x
      const pixelIndex = index * 4
      const alpha = data[pixelIndex + 3]
      mask[index] = alpha > 10 && backgroundMask[index] === 0 ? 1 : 0
    }
  }

  return mask
}

function createForegroundMaskFromColourDistance(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  background: RgbColour,
) {
  const mask = new Uint8Array(width * height)

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const pixelIndex = (y * width + x) * 4
      const r = data[pixelIndex]
      const g = data[pixelIndex + 1]
      const b = data[pixelIndex + 2]
      const a = data[pixelIndex + 3]

      mask[y * width + x] = isForegroundPixel(r, g, b, a, background) ? 1 : 0
    }
  }

  return mask
}

function createEdgeFloodBackgroundMask(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  background: RgbColour,
) {
  const backgroundMask = new Uint8Array(width * height)
  const queue = new Int32Array(width * height)
  let queueStart = 0
  let queueEnd = 0

  const tryEnqueue = (x: number, y: number) => {
    if (x < 0 || x >= width || y < 0 || y >= height) {
      return
    }

    const index = y * width + x
    if (backgroundMask[index]) {
      return
    }

    if (!isLikelyBackgroundPixel(data, index, background)) {
      return
    }

    backgroundMask[index] = 1
    queue[queueEnd] = index
    queueEnd += 1
  }

  for (let x = 0; x < width; x += 1) {
    tryEnqueue(x, 0)
    tryEnqueue(x, height - 1)
  }

  for (let y = 1; y < height - 1; y += 1) {
    tryEnqueue(0, y)
    tryEnqueue(width - 1, y)
  }

  while (queueStart < queueEnd) {
    const current = queue[queueStart]
    queueStart += 1

    const y = Math.floor(current / width)
    const x = current % width

    tryEnqueue(x - 1, y)
    tryEnqueue(x + 1, y)
    tryEnqueue(x, y - 1)
    tryEnqueue(x, y + 1)
  }

  return backgroundMask
}

function isLikelyBackgroundPixel(data: Uint8ClampedArray, index: number, background: RgbColour) {
  const pixelIndex = index * 4
  const r = data[pixelIndex]
  const g = data[pixelIndex + 1]
  const b = data[pixelIndex + 2]
  const a = data[pixelIndex + 3]

  if (a <= 10) {
    return true
  }

  const distance = Math.hypot(r - background.r, g - background.g, b - background.b)
  const brightness = (r + g + b) / 3
  const backgroundBrightness = (background.r + background.g + background.b) / 3

  if (distance <= 50) {
    return true
  }

  if (Math.abs(brightness - backgroundBrightness) <= 20 && distance <= 68) {
    return true
  }

  return r >= WHITE_THRESHOLD && g >= WHITE_THRESHOLD && b >= WHITE_THRESHOLD
}

function isForegroundPixel(r: number, g: number, b: number, a: number, background: RgbColour) {
  if (a <= 10) {
    return false
  }

  const colourDistance = Math.hypot(r - background.r, g - background.g, b - background.b)
  const brightness = (r + g + b) / 3
  const backgroundBrightness = (background.r + background.g + background.b) / 3

  if (colourDistance >= FOREGROUND_DISTANCE_THRESHOLD) {
    return true
  }

  if (brightness <= backgroundBrightness - BRIGHTNESS_DELTA_THRESHOLD) {
    return true
  }

  return r < WHITE_THRESHOLD || g < WHITE_THRESHOLD || b < WHITE_THRESHOLD
}

function findBoundingBoxByWhiteThreshold(data: Uint8ClampedArray, width: number, height: number) {
  let top = height
  let left = width
  let right = -1
  let bottom = -1

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const pixelIndex = (y * width + x) * 4
      const r = data[pixelIndex]
      const g = data[pixelIndex + 1]
      const b = data[pixelIndex + 2]
      const a = data[pixelIndex + 3]

      const hasDrawing = a > 10 && (r < WHITE_THRESHOLD || g < WHITE_THRESHOLD || b < WHITE_THRESHOLD)
      if (!hasDrawing) {
        continue
      }

      top = Math.min(top, y)
      left = Math.min(left, x)
      right = Math.max(right, x)
      bottom = Math.max(bottom, y)
    }
  }

  return { top, left, right, bottom }
}

function findLargestForegroundBoundingBox(mask: Uint8Array, width: number, height: number) {
  const visited = new Uint8Array(mask.length)
  let bestArea = 0
  let bestBounds = { top: height, left: width, right: -1, bottom: -1 }

  const queue = new Int32Array(mask.length)

  for (let index = 0; index < mask.length; index += 1) {
    if (!mask[index] || visited[index]) {
      continue
    }

    let queueStart = 0
    let queueEnd = 0
    queue[queueEnd] = index
    queueEnd += 1
    visited[index] = 1

    let area = 0
    let top = height
    let left = width
    let right = -1
    let bottom = -1

    while (queueStart < queueEnd) {
      const current = queue[queueStart]
      queueStart += 1

      const y = Math.floor(current / width)
      const x = current % width

      area += 1
      top = Math.min(top, y)
      left = Math.min(left, x)
      right = Math.max(right, x)
      bottom = Math.max(bottom, y)

      const neighbors = [
        current - 1,
        current + 1,
        current - width,
        current + width,
      ]

      for (const neighbor of neighbors) {
        if (neighbor < 0 || neighbor >= mask.length || visited[neighbor] || !mask[neighbor]) {
          continue
        }

        const neighborY = Math.floor(neighbor / width)
        const neighborX = neighbor % width
        if (Math.abs(neighborX - x) + Math.abs(neighborY - y) !== 1) {
          continue
        }

        visited[neighbor] = 1
        queue[queueEnd] = neighbor
        queueEnd += 1
      }
    }

    if (area > bestArea) {
      bestArea = area
      bestBounds = { top, left, right, bottom }
    }
  }

  return bestBounds
}

export default function UploadFlowerPopup({
  isOpen,
  onClose,
  onModeChange,
  disableCloseButton = false,
  onUploadProcessingChange,
  onSaveEdits,
  onImageUploaded,
  resetSignal = 0,
  plantAttemptErrorSignal = 0,
}: UploadFlowerPopupProps) {
  const [mode, setMode] = useState<PopupMode>('upload')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [uploadRequiredErrorShakeCount, setUploadRequiredErrorShakeCount] = useState(0)
  const [selectedColour, setSelectedColour] = useState<(typeof PALETTE_COLOURS)[number]>('#FFFFFF')
  const [croppedImageUrl, setCroppedImageUrl] = useState<string | null>(null)
  const [originalOutlineImageUrl, setOriginalOutlineImageUrl] = useState<string | null>(null)
  const [isProcessingUpload, setIsProcessingUpload] = useState(false)
  const [uploadProgressPercent, setUploadProgressPercent] = useState(0)
  const [isPhotoPickerOpening, setIsPhotoPickerOpening] = useState(false)
  const [isTipExpanded, setIsTipExpanded] = useState(false)
  const uploadProgressRef = useRef(0)
  const uploadProgressDisplayRef = useRef(0)
  const brushCursor = createBrushCursor(selectedColour)

  const fileInputRef = useRef<HTMLInputElement>(null)
  const imageFrameRef = useRef<HTMLDivElement>(null)
  const paintCanvasRef = useRef<HTMLCanvasElement>(null)
  const isPaintingRef = useRef(false)

  const sound = useSound()
  const lastPointRef = useRef<{ x: number; y: number } | null>(null)
  const uploadedBaseImageBlobRef = useRef<Blob | null>(null)

  useEffect(() => {
    preloadSectionAssets([...POPUP_UI_CRITICAL_ASSETS])
  }, [])

  useEffect(() => {
    if (!isOpen) {
      setIsPhotoPickerOpening(false)
      return
    }

    preloadSectionAssets([...POPUP_UI_CRITICAL_ASSETS])

    // Keep popup-open responsive on mobile by preloading only model assets in idle time.
    scheduleIdleTask(() => {
      void ensureBackgroundModelPreloaded()
    })
  }, [isOpen])

  useEffect(() => {
    if (!isPhotoPickerOpening) {
      return
    }

    const clearPhotoPickerOpening = () => {
      if (isProcessingUpload) {
        return
      }

      setIsPhotoPickerOpening(false)
    }

    const handleVisibilityChange = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        clearPhotoPickerOpening()
      }
    }

    const fallbackTimeoutId = globalThis.setTimeout(() => {
      clearPhotoPickerOpening()
    }, PHOTO_PICKER_CANCEL_FALLBACK_MS)

    if (typeof window !== 'undefined') {
      window.addEventListener('focus', clearPhotoPickerOpening)
      window.addEventListener('pageshow', clearPhotoPickerOpening)
    }

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange)
    }

    return () => {
      globalThis.clearTimeout(fallbackTimeoutId)

      if (typeof window !== 'undefined') {
        window.removeEventListener('focus', clearPhotoPickerOpening)
        window.removeEventListener('pageshow', clearPhotoPickerOpening)
      }

      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange)
      }
    }
  }, [isPhotoPickerOpening, isProcessingUpload])

  useEffect(() => {
    onUploadProcessingChange?.(isProcessingUpload)

    return () => {
      onUploadProcessingChange?.(false)
    }
  }, [isProcessingUpload, onUploadProcessingChange])

  useEffect(() => {
    onModeChange?.(isOpen ? mode : 'upload')
  }, [isOpen, mode, onModeChange])

  useEffect(() => {
    return () => {
      if (croppedImageUrl) {
        URL.revokeObjectURL(croppedImageUrl)
      }
    }
  }, [croppedImageUrl])

  useEffect(() => {
    return () => {
      if (originalOutlineImageUrl) {
        URL.revokeObjectURL(originalOutlineImageUrl)
      }
    }
  }, [originalOutlineImageUrl])

  useEffect(() => {
    setMode('upload')
    setErrorMessage(null)
    setSelectedColour('#FFFFFF')
    setIsProcessingUpload(false)
    setUploadProgressPercent(0)
    setIsPhotoPickerOpening(false)
    setIsTipExpanded(false)
    uploadProgressRef.current = 0
    uploadProgressDisplayRef.current = 0
    uploadedBaseImageBlobRef.current = null
    clearPaintLayer()
    setOriginalOutlineImageUrl((previousUrl) => {
      if (previousUrl) {
        URL.revokeObjectURL(previousUrl)
      }

      return null
    })
    setCroppedImageUrl((previousUrl) => {
      if (previousUrl) {
        URL.revokeObjectURL(previousUrl)
      }

      return null
    })
  }, [resetSignal])

  useEffect(() => {
    if (plantAttemptErrorSignal === 0) {
      return
    }

    showUploadRequiredError()
  }, [plantAttemptErrorSignal])

  function showUploadRequiredError() {
    setMode('upload')
    setErrorMessage('please upload a photo first')
    setUploadRequiredErrorShakeCount((previous) => previous + 1)
  }

  function syncUploadProgress(progressPercent: number, force = false) {
    const clampedProgress = Math.max(0, Math.min(100, Math.round(progressPercent)))

    if (force && clampedProgress === 0) {
      uploadProgressRef.current = 0
      uploadProgressDisplayRef.current = 0
      setUploadProgressPercent(0)
      return
    }

    const nextProgress = force ? clampedProgress : Math.max(uploadProgressRef.current, clampedProgress)
    uploadProgressRef.current = nextProgress

    if (
      force ||
      nextProgress === 0 ||
      nextProgress === 100 ||
      Math.abs(nextProgress - uploadProgressDisplayRef.current) >= 2
    ) {
      uploadProgressDisplayRef.current = nextProgress
      setUploadProgressPercent(nextProgress)
    }
  }

  function clearCurrentUploadedPreview() {
    uploadedBaseImageBlobRef.current = null

    setCroppedImageUrl((previousUrl) => {
      if (previousUrl) {
        URL.revokeObjectURL(previousUrl)
      }

      return null
    })

    setOriginalOutlineImageUrl((previousUrl) => {
      if (previousUrl) {
        URL.revokeObjectURL(previousUrl)
      }

      return null
    })

    clearPaintLayer()
  }

  const syncPaintCanvasSize = () => {
    const frame = imageFrameRef.current
    const canvas = paintCanvasRef.current
    if (!frame || !canvas) {
      return
    }

    const dpr = window.devicePixelRatio || 1
    const width = frame.clientWidth
    const height = frame.clientHeight
    const previousWidth = canvas.width
    const previousHeight = canvas.height
    let previousBitmap: HTMLCanvasElement | null = null

    if (previousWidth > 0 && previousHeight > 0) {
      previousBitmap = document.createElement('canvas')
      previousBitmap.width = previousWidth
      previousBitmap.height = previousHeight

      const previousContext = previousBitmap.getContext('2d')
      if (previousContext) {
        previousContext.drawImage(canvas, 0, 0)
      }
    }

    canvas.width = Math.max(1, Math.floor(width * dpr))
    canvas.height = Math.max(1, Math.floor(height * dpr))
    canvas.style.width = `${width}px`
    canvas.style.height = `${height}px`

    const context = canvas.getContext('2d')
    if (!context) {
      return
    }

    context.setTransform(dpr, 0, 0, dpr, 0, 0)
    context.lineCap = 'round'
    context.lineJoin = 'round'

    if (previousBitmap) {
      context.save()
      context.setTransform(1, 0, 0, 1, 0, 0)
      context.drawImage(previousBitmap, 0, 0, previousWidth, previousHeight, 0, 0, canvas.width, canvas.height)
      context.restore()
      context.setTransform(dpr, 0, 0, dpr, 0, 0)
      context.lineCap = 'round'
      context.lineJoin = 'round'
    }
  }

  const clearPaintLayer = () => {
    const canvas = paintCanvasRef.current
    const context = canvas?.getContext('2d')
    if (!canvas || !context) {
      return
    }

    context.save()
    context.setTransform(1, 0, 0, 1, 0, 0)
    context.clearRect(0, 0, canvas.width, canvas.height)
    context.restore()
  }

  useEffect(() => {
    if (!isOpen || mode !== 'edit' || !croppedImageUrl) {
      return
    }

    syncPaintCanvasSize()

    const onResize = () => {
      syncPaintCanvasSize()
    }

    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [isOpen, mode, croppedImageUrl])

  const handleClosePopup = () => {
    if (disableCloseButton || isProcessingUpload) {
      return
    }

    sound?.playSfx('closepopup')
    setErrorMessage(null)
    setMode('upload')
    clearPaintLayer()
    onClose()
  }

  const handleChoosePhotoClick = () => {
    if (isProcessingUpload || isPhotoPickerOpening) {
      return
    }

    const fileInput = fileInputRef.current
    if (!fileInput) {
      return
    }

    setIsPhotoPickerOpening(true)

    const pickerInput = fileInput as HTMLInputElement & { showPicker?: () => void }

    if (typeof pickerInput.showPicker === 'function') {
      try {
        pickerInput.showPicker()
      } catch {
        try {
          fileInput.click()
        } catch {
          setIsPhotoPickerOpening(false)
        }
      }
    } else {
      try {
        fileInput.click()
      } catch {
        setIsPhotoPickerOpening(false)
      }
    }

    // Keep model assets warm without running an eager inference pass.
    scheduleIdleTask(() => {
      void ensureBackgroundModelPreloaded()
    })
  }

  const applyProcessedUploadBlob = (processedBlob: Blob) => {
    const nextUrl = URL.createObjectURL(processedBlob)
    const outlineUrl = URL.createObjectURL(processedBlob)
    uploadedBaseImageBlobRef.current = processedBlob

    setCroppedImageUrl((previousUrl) => {
      if (previousUrl) {
        URL.revokeObjectURL(previousUrl)
      }

      return nextUrl
    })

    setOriginalOutlineImageUrl((previousUrl) => {
      if (previousUrl) {
        URL.revokeObjectURL(previousUrl)
      }

      return outlineUrl
    })

    setMode('upload')
    clearPaintLayer()
    syncUploadProgress(100, true)
    onImageUploaded?.(processedBlob)
  }

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    if (isProcessingUpload) {
      return
    }

    const file = event.target.files?.[0]
    if (!file) {
      setIsPhotoPickerOpening(false)
      return
    }

    if (isMobileLikeDevice() && file.size > MAX_MOBILE_UPLOAD_BYTES) {
      setErrorMessage(getMobileUploadTooLargeMessage())
      setIsPhotoPickerOpening(false)
      event.target.value = ''
      return
    }

    setErrorMessage(null)
    clearCurrentUploadedPreview()
    setIsPhotoPickerOpening(true)
    setIsProcessingUpload(true)
    syncUploadProgress(0, true)

    if (typeof requestAnimationFrame === 'function') {
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
          resolve()
        })
      })
    }

    const cachedProcessedBlob = getCachedProcessedUpload(file)
    if (cachedProcessedBlob) {
      if (typeof requestAnimationFrame === 'function') {
        await new Promise<void>((resolve) => {
          requestAnimationFrame(() => {
            resolve()
          })
        })
      }

      applyProcessedUploadBlob(cachedProcessedBlob)
      setIsProcessingUpload(false)
      setIsPhotoPickerOpening(false)
      event.target.value = ''
      return
    }

    const updateUploadProgress = (progressPercent: number) => {
      syncUploadProgress(progressPercent)
    }

    try {
      const croppedBlob = await cropDrawingFromWhiteBackground(file, updateUploadProgress)
      cacheProcessedUpload(file, croppedBlob)
      applyProcessedUploadBlob(croppedBlob)
    } catch {
      setErrorMessage('Unable to process this image. Please try another photo.')
      syncUploadProgress(0, true)
    } finally {
      setIsProcessingUpload(false)
      setIsPhotoPickerOpening(false)
      event.target.value = ''
    }
  }

  const handleOpenEdit = () => {
    if (!croppedImageUrl) {
      showUploadRequiredError()
      return
    }

    sound?.playSfx('button')
    setErrorMessage(null)
    setMode('edit')
  }

  const handleCancelEdit = () => {
    if (isProcessingUpload) {
      return
    }

    sound?.playSfx('button')
    clearPaintLayer()
    setMode('upload')
    setErrorMessage(null)
  }

  const handleRedo = () => {
    if (isProcessingUpload) {
      return
    }

    sound?.playSfx('button')
    clearPaintLayer()

    if (mode !== 'edit') {
      return
    }

    const originalUploadedBlob = uploadedBaseImageBlobRef.current
    if (!originalUploadedBlob) {
      return
    }

    const restoredUrl = URL.createObjectURL(originalUploadedBlob)
    setCroppedImageUrl((previousUrl) => {
      if (previousUrl) {
        URL.revokeObjectURL(previousUrl)
      }

      return restoredUrl
    })

    setErrorMessage(null)
    onSaveEdits?.(originalUploadedBlob)
  }

  const handleSaveEdit = async () => {
    if (isProcessingUpload) {
      return
    }

    if (!croppedImageUrl) {
      setErrorMessage('please upload a photo first')
      return
    }

    sound?.playSfx('button')

    const paintCanvas = paintCanvasRef.current
    if (!paintCanvas) {
      try {
        const originalBlob = await loadBlobFromUrl(croppedImageUrl)
        setMode('upload')
        setErrorMessage(null)
        onSaveEdits?.(originalBlob)
      } catch {
        setErrorMessage('Unable to save edits. Please try again.')
      }

      return
    }

    try {
      const baseImage = await loadImageFromUrl(croppedImageUrl)
      const outlineImage = originalOutlineImageUrl ? await loadImageFromUrl(originalOutlineImageUrl) : null
      const compositeCanvas = document.createElement('canvas')
      const compositeContext = compositeCanvas.getContext('2d')

      if (!compositeContext) {
        throw new Error('Canvas context is unavailable')
      }

      compositeCanvas.width = paintCanvas.width
      compositeCanvas.height = paintCanvas.height

      const dpr = window.devicePixelRatio || 1
      const containerWidth = compositeCanvas.width / dpr
      const containerHeight = compositeCanvas.height / dpr
      const fittedImage = getContainedImageRect(containerWidth, containerHeight, baseImage.width, baseImage.height)

      // Keep previous edits visible while layering new paint under the original outline.
      compositeContext.setTransform(dpr, 0, 0, dpr, 0, 0)
      compositeContext.drawImage(baseImage, fittedImage.x, fittedImage.y, fittedImage.width, fittedImage.height)
      compositeContext.setTransform(1, 0, 0, 1, 0, 0)
      compositeContext.drawImage(paintCanvas, 0, 0)

      if (outlineImage) {
        const outlineFit = getContainedImageRect(containerWidth, containerHeight, outlineImage.width, outlineImage.height)
        compositeContext.setTransform(dpr, 0, 0, dpr, 0, 0)
        compositeContext.drawImage(outlineImage, outlineFit.x, outlineFit.y, outlineFit.width, outlineFit.height)
      }

      compositeContext.setTransform(1, 0, 0, 1, 0, 0)

      const mergedBlob = await canvasToBlob(compositeCanvas, 'image/png')
      const mergedImageUrl = URL.createObjectURL(mergedBlob)

      setCroppedImageUrl((previousUrl) => {
        if (previousUrl) {
          URL.revokeObjectURL(previousUrl)
        }

        return mergedImageUrl
      })

      clearPaintLayer()
      setErrorMessage(null)
      setMode('upload')
      onSaveEdits?.(mergedBlob)
    } catch {
      setErrorMessage('Unable to save edits. Please try again.')
    }
  }

  const getPointerPoint = (event: PointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    const scaleX = rect.width > 0 ? event.currentTarget.clientWidth / rect.width : 1
    const scaleY = rect.height > 0 ? event.currentTarget.clientHeight / rect.height : 1

    return {
      x: (event.clientX - rect.left) * scaleX,
      y: (event.clientY - rect.top) * scaleY,
    }
  }

  const paintBetweenPoints = (from: { x: number; y: number }, to: { x: number; y: number }) => {
    const context = paintCanvasRef.current?.getContext('2d')
    if (!context) {
      return
    }

    context.lineCap = 'round'
    context.lineJoin = 'round'
    context.strokeStyle = selectedColour
    context.lineWidth = 12
    context.beginPath()
    context.moveTo(from.x, from.y)
    context.lineTo(to.x, to.y)
    context.stroke()
  }

  const isInsideRedoGuardZone = (point: { x: number; y: number }) => {
    const frame = imageFrameRef.current
    if (!frame || mode !== 'edit') {
      return false
    }

    const redoCenterX = frame.clientWidth - 30
    const redoCenterY = 30
    return Math.hypot(point.x - redoCenterX, point.y - redoCenterY) <= REDO_BUTTON_GUARD_RADIUS
  }

  const handlePaintStart = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!croppedImageUrl) {
      return
    }

    event.currentTarget.setPointerCapture(event.pointerId)
    const nextPoint = getPointerPoint(event)
    if (isInsideRedoGuardZone(nextPoint)) {
      return
    }

    isPaintingRef.current = true
    lastPointRef.current = nextPoint
    paintBetweenPoints(nextPoint, nextPoint)
  }

  const handlePaintMove = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!isPaintingRef.current) {
      return
    }

    const nextPoint = getPointerPoint(event)
    if (isInsideRedoGuardZone(nextPoint)) {
      lastPointRef.current = null
      return
    }

    if (!lastPointRef.current) {
      lastPointRef.current = nextPoint
      paintBetweenPoints(nextPoint, nextPoint)
      return
    }

    paintBetweenPoints(lastPointRef.current, nextPoint)
    lastPointRef.current = nextPoint
  }

  const handlePaintEnd = () => {
    isPaintingRef.current = false
    lastPointRef.current = null
  }

  if (!isOpen) {
    return null
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-112 grid place-items-center p-4">
      <section className="pointer-events-auto absolute bottom-[calc(var(--home-mobile-bottom-margin)+130px)] left-1/2 w-full max-w-76 -translate-x-1/2 scale-105 rounded-[20px] bg-[#D5E7F9] px-6 pb-6 pt-5 shadow-[0_16px_30px_rgba(68,48,20,0.25)] md:static md:max-w-105 md:translate-x-0 md:pb-9 md:pt-7">
        <div className="flex items-center justify-between">
          {mode === 'upload' ? (
            <button
              type="button"
              onClick={handleOpenEdit}
              disabled={isProcessingUpload}
              className={cn(
                'flex h-9 items-center gap-2 rounded-[10px] bg-[#A5C6E8] px-3 text-[12px] tracking-[1.5px] text-[#443014] transition-transform duration-150 md:text-[12px]',
                isProcessingUpload ? 'cursor-not-allowed opacity-40' : 'cursor-pointer',
                !isProcessingUpload && 'hover:scale-105',
              )}
            >
              <img
                src="/edit%20button.svg"
                alt=""
                aria-hidden="true"
                className="h-4.5 w-4.5 md:scale-[1.06]"
              />
              <span>colour</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleCancelEdit}
              disabled={isProcessingUpload}
              className={cn(
                'text-[12px] tracking-[1.5px] text-[#443014] md:text-[16px]',
                isProcessingUpload ? 'cursor-not-allowed opacity-40' : 'cursor-pointer hover:underline',
              )}
            >
              cancel
            </button>
          )}
        </div>

        {!disableCloseButton ? (
          <button
            type="button"
            onClick={handleClosePopup}
            disabled={isProcessingUpload}
            aria-label="close popup"
            className={cn(
              'absolute -right-2.5 -top-2.5 h-10 w-10 transition-transform duration-150',
              isProcessingUpload ? 'cursor-not-allowed opacity-40' : 'cursor-pointer hover:scale-105',
            )}
          >
            <img src="/exit_button.svg" alt="" aria-hidden="true" className="h-full w-full" />
          </button>
        ) : null}

        {errorMessage ? (
          <p
            key={errorMessage === 'please upload a photo first' ? uploadRequiredErrorShakeCount : 0}
            className={cn(
              'mt-2 text-[12px] tracking-[1.25px] text-[#E25E44]',
              errorMessage === 'please upload a photo first' && 'animate-[error-shake_320ms_ease-in-out]',
            )}
          >
            {errorMessage}
          </p>
        ) : null}

        <div
          ref={imageFrameRef}
          className={cn(
            'relative mt-3 h-54 w-full overflow-hidden rounded-[20px] bg-[#E6E6E6] md:h-62.5',
            mode === 'upload' && 'border-2 border-dashed border-[#443014]',
            mode === 'edit' && 'mx-auto h-51.25 w-[95%] md:h-62.5 md:w-full',
          )}
        >
          {croppedImageUrl ? (
            <img
              src={croppedImageUrl}
              alt="uploaded flower"
              className={cn(
                'absolute inset-0 h-full w-full object-contain object-center',
                mode === 'edit' && 'pointer-events-none z-10',
              )}
            />
          ) : null}

          {mode === 'edit' && originalOutlineImageUrl ? (
            <img
              src={originalOutlineImageUrl}
              alt=""
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-25 h-full w-full object-contain object-center"
            />
          ) : null}

          {mode === 'upload' && isProcessingUpload ? (
            <div className="absolute left-1/2 top-1/2 flex w-[min(228px,calc(100%-20px))] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-[20px] bg-[#FFFFFF] px-4 py-3">
              <div className="w-full max-w-47 text-center text-[#443014]">
                <p className="m-0 text-[11px] tracking-[1.25px]">uploading... {uploadProgressPercent}%</p>
                <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-[#E6E6E6]">
                  <div
                    className="h-full rounded-full bg-[#A5C6E8] transition-[width] duration-200"
                    style={{ width: `${uploadProgressPercent}%` }}
                    aria-hidden="true"
                  />
                </div>
                <p className="mt-2 text-left text-[9px] leading-3.5 tracking-[0.9px] text-[#E25E44] md:hidden">
                  Heads up! The image file size is pretty big so it may take a while to upload (max 30 seconds)
                </p>
              </div>
            </div>
          ) : null}

          {mode === 'upload' && !croppedImageUrl && !isProcessingUpload ? (
            <button
              type="button"
              onClick={handleChoosePhotoClick}
              disabled={isProcessingUpload || isPhotoPickerOpening}
              className={cn(
                'absolute left-1/2 top-1/2 flex h-14.5 w-57 -translate-x-1/2 -translate-y-1/2 items-center justify-center gap-2 rounded-[20px] bg-[#FFFFFF] transition-transform duration-150',
                isProcessingUpload || isPhotoPickerOpening
                  ? 'cursor-not-allowed opacity-40'
                  : 'cursor-pointer hover:scale-105',
              )}
            >
              <img
                src="/photo%20upload.svg"
                alt=""
                aria-hidden="true"
                loading="eager"
                fetchPriority="high"
                decoding="sync"
                className="h-8.5 w-8.5"
              />
              <span className="text-[12px] tracking-[1.5px] text-[#443014]">choose photo</span>
            </button>
          ) : null}

          {mode === 'edit' ? (
            <>
              <button
                type="button"
                onClick={handleRedo}
                disabled={isProcessingUpload}
                aria-label="redo colouring"
                className={cn(
                  'absolute right-3 top-3 z-30 h-9 w-9 transition-transform duration-150',
                  isProcessingUpload ? 'cursor-not-allowed opacity-40' : 'cursor-pointer hover:scale-105',
                )}
              >
                <img src="/redo%20button.svg" alt="" aria-hidden="true" className="h-full w-full" />
              </button>
              <button
                type="button"
                onClick={() => void handleSaveEdit()}
                disabled={isProcessingUpload}
                className={cn(
                  'absolute bottom-4 right-4 z-30 rounded-[10px] bg-[#F5A16F] px-4 py-2 text-[12px] tracking-[1.5px] text-[#443014] transition-transform duration-150',
                  isProcessingUpload ? 'cursor-not-allowed opacity-40' : 'cursor-pointer hover:scale-105',
                )}
              >
                save
              </button>
              <canvas
                ref={paintCanvasRef}
                className="absolute inset-0 z-20 h-full w-full"
                style={{ cursor: brushCursor }}
                onPointerDown={handlePaintStart}
                onPointerMove={handlePaintMove}
                onPointerUp={handlePaintEnd}
                onPointerLeave={handlePaintEnd}
                onPointerCancel={handlePaintEnd}
              />
            </>
          ) : null}
        </div>

        {mode === 'edit' ? (
          <div className="mt-6.25 flex items-center justify-center gap-3">
            {PALETTE_COLOURS.map((colour) => (
              <button
                key={colour}
                type="button"
                onClick={() => { sound?.playSfx('button'); setSelectedColour(colour) }}
                disabled={isProcessingUpload}
                aria-label={`pick ${colour} colour`}
                className={cn(
                  'h-9 w-9 rounded-full border-2 transition-transform',
                  isProcessingUpload ? 'cursor-not-allowed opacity-40' : 'cursor-pointer hover:scale-105',
                  selectedColour === colour ? 'border-[#443014]' : 'border-transparent',
                )}
                style={{ backgroundColor: colour }}
              />
            ))}
          </div>
        ) : null}

        {mode === 'upload' && croppedImageUrl ? (
          <button
            type="button"
            onClick={handleChoosePhotoClick}
            disabled={isProcessingUpload || isPhotoPickerOpening}
            className={cn(
              'mt-3 ml-auto block text-[12px] tracking-[1.5px] text-[#443014] underline underline-offset-3 md:text-[12px]',
              isProcessingUpload || isPhotoPickerOpening ? 'cursor-not-allowed opacity-40' : 'cursor-pointer',
            )}
          >
            switch photo
          </button>
        ) : null}

        {mode === 'upload' ? (
          <div className="mt-7 w-full">
            <button
              type="button"
              disabled={isProcessingUpload}
              onClick={() => { sound?.playSfx('button'); setIsTipExpanded((previous) => !previous) }}
              className={cn(
                'flex h-6.5 items-center justify-center gap-1 rounded-[10px] bg-[#F5D483] px-2 text-left text-[10px] leading-none tracking-[1.5px] text-[#443014]',
                isProcessingUpload ? 'cursor-not-allowed opacity-40' : 'cursor-pointer hover:scale-105',
              )}
            >
              <span className="whitespace-nowrap">read me</span>
              <img
                src="/drop_down.svg"
                alt=""
                aria-hidden="true"
                className={cn('h-1.25 w-1.75 transition-transform duration-150', isTipExpanded && 'rotate-180')}
              />
            </button>

            {isTipExpanded ? (
              <div className="mt-2 flex w-full items-center gap-3">
                <p className="m-0 text-left text-[9px] leading-4 tracking-[1.5px] text-[#443014]">
                  Hold your drawing up and take a clear, centered photo in a well lit area to limit shadows and clutter
                  :)
                </p>
                <img src="/example%20photo.jpg" alt="example photo" className="h-[101.2px] w-[101.2px] shrink-0 rounded-[10px]" />
              </div>
            ) : null}
          </div>
        ) : null}

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleFileChange}
          className="hidden"
        />
      </section>
    </div>
  )
}
