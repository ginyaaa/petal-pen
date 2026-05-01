type PreloadPriority = 'high' | 'low'

const preloadedAssetUrls = new Set<string>()
const queuedWarmAssetUrls = new Set<string>()
const warmAssetQueue: string[] = []
let isWarmQueueDrainScheduled = false

function normalizeAssetUrl(assetUrl: string) {
  const trimmedAssetUrl = assetUrl.trim()
  if (!trimmedAssetUrl) {
    return ''
  }

  try {
    return encodeURI(decodeURI(trimmedAssetUrl))
  } catch {
    return trimmedAssetUrl
  }
}

function scheduleWhenIdle(callback: () => void) {
  if (typeof globalThis === 'undefined') {
    callback()
    return
  }

  const idleCallbackHost = globalThis as typeof globalThis & {
    requestIdleCallback?: (cb: () => void, options?: { timeout: number }) => number
  }

  if (typeof idleCallbackHost.requestIdleCallback === 'function') {
    idleCallbackHost.requestIdleCallback(
      callback,
      { timeout: 1200 },
    )
    return
  }

  globalThis.setTimeout(callback, 140)
}

function appendImagePreloadLink(assetUrl: string, priority: PreloadPriority) {
  if (typeof document === 'undefined') {
    return
  }

  const existing = document.querySelector<HTMLLinkElement>(`link[rel="preload"][as="image"][href="${assetUrl}"]`)
  if (existing) {
    return
  }

  const link = document.createElement('link')
  link.rel = 'preload'
  link.as = 'image'
  link.href = assetUrl

  if ('fetchPriority' in link) {
    ;(link as HTMLLinkElement & { fetchPriority?: string }).fetchPriority = priority
  }

  document.head.appendChild(link)
}

function preloadAssetNow(assetUrl: string, priority: PreloadPriority) {
  const normalizedUrl = normalizeAssetUrl(assetUrl)
  if (!normalizedUrl || preloadedAssetUrls.has(normalizedUrl)) {
    return
  }

  preloadedAssetUrls.add(normalizedUrl)
  appendImagePreloadLink(normalizedUrl, priority)

  if (typeof Image === 'undefined') {
    return
  }

  const image = new Image()
  image.decoding = 'async'
  image.src = normalizedUrl
}

function preloadWarmAsset(assetUrl: string) {
  const normalizedUrl = normalizeAssetUrl(assetUrl)
  if (!normalizedUrl || preloadedAssetUrls.has(normalizedUrl) || queuedWarmAssetUrls.has(normalizedUrl)) {
    return
  }

  queuedWarmAssetUrls.add(normalizedUrl)

  warmAssetQueue.push(normalizedUrl)
  scheduleWarmQueueDrain()
}

function scheduleWarmQueueDrain() {
  if (isWarmQueueDrainScheduled) {
    return
  }

  isWarmQueueDrainScheduled = true

  scheduleWhenIdle(() => {
    isWarmQueueDrainScheduled = false

    const warmBatch = warmAssetQueue.splice(0, 2)
    for (const assetUrl of warmBatch) {
      queuedWarmAssetUrls.delete(assetUrl)
      preloadAssetNow(assetUrl, 'low')
    }

    if (warmAssetQueue.length > 0) {
      scheduleWarmQueueDrain()
    }
  })
}

export function preloadSectionAssets(criticalAssetUrls: string[], warmAssetUrls: string[] = []) {
  for (const assetUrl of criticalAssetUrls) {
    preloadAssetNow(assetUrl, 'high')
  }

  for (const assetUrl of warmAssetUrls) {
    preloadWarmAsset(assetUrl)
  }
}
