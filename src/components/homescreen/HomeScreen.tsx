import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react'
import { useSound } from '../SoundManager'
import { MascotPopupDialog } from '../dialogue'
import JournalWindow from '../journal/JournalWindow'
import StreakWindow from '../streaks/StreakWindow'
import { cn, preloadSectionAssets } from '../../utils'
import Certificate from '../onboarding/Certificate'
import UploadFlowerPopup from './UploadFlowerPopup'
import UploadPlantButton from './UploadPlantButton'

interface HomeScreenProps {
  onUploadClick?: () => void
  onResetToIntro?: () => void
  onOnboardingComplete?: () => void
}

interface PlantedFlower {
  id: number
  imageUrl: string
  slotIndex: number
  plantedDateKey: string | null
}

interface FlowerSlot {
  left: string
  top: string
}

interface CertificateTipStep {
  text: ReactNode
  mascotImageSrc: '/idle.svg' | '/jump.svg' | '/wink.svg'
  mascotImageAlt: string
  textTopClassName: string
  textClassName?: string
  helperIconSrc?: '/journal%20button.svg' | '/achievements%20button.svg'
  helperIconAlt?: string
  helperIconSizeClassName?: string
}

interface CompletionDialogStep {
  text: ReactNode
  mascotImageSrc: '/jump.svg'
  mascotImageAlt: string
  textTopClassName: string
  primaryButtonText: string
}

const MAX_GARDEN_FLOWERS = 10
const FLOWER_IMAGE_WIDTH_PX = 50
const FLOWER_IMAGE_HEIGHT_PX = 70
const SLOT_LAYOUT_WIDTH_PX = 550
const SLOT_LAYOUT_HEIGHT_PX = 550
const FLOWER_SLOT_WIDTH_PX = FLOWER_IMAGE_WIDTH_PX
const FLOWER_SLOT_HEIGHT_PX = FLOWER_IMAGE_HEIGHT_PX
const FLOWER_SLOT_RANDOM_SEED = 20260418

// Set this to false after you're done adjusting slot/layout placement.
const SHOW_GARDEN_SLOT_DEBUG = false
const GARDEN_SLOT_DEBUG_BOX_WIDTH_PX = FLOWER_IMAGE_WIDTH_PX
const GARDEN_SLOT_DEBUG_BOX_HEIGHT_PX = FLOWER_IMAGE_HEIGHT_PX

const GRASS_PLACEMENT_POLYGON: ReadonlyArray<{ x: number; y: number }> = [
  { x: 270, y:50 },
  { x: 540, y: 230 },
  { x: 280, y: 410 },
  { x: 10, y: 240 },
] as const

const GRASS_PLACEMENT_BOUNDS = GRASS_PLACEMENT_POLYGON.reduce(
  (bounds, point) => ({
    left: Math.min(bounds.left, point.x),
    right: Math.max(bounds.right, point.x),
    top: Math.min(bounds.top, point.y),
    bottom: Math.max(bounds.bottom, point.y),
  }),
  {
    left: Number.POSITIVE_INFINITY,
    right: Number.NEGATIVE_INFINITY,
    top: Number.POSITIVE_INFINITY,
    bottom: Number.NEGATIVE_INFINITY,
  },
) as Readonly<{ left: number; right: number; top: number; bottom: number }>

const FIXED_FLOWER_SLOTS: readonly FlowerSlot[] = [
  { left: '14.21%', top: '40.82%' },
  { left: '85.64%', top: '41.81%' },
  { left: '49.16%', top: '11.40%' },
  { left: '51.05%', top: '69.83%' },
  { left: '76.38%', top: '49.19%' },
  { left: '23.41%', top: '34.07%' },
  { left: '23.45%', top: '47.35%' },
  { left: '76.24%', top: '33.74%' },
  { left: '39.76%', top: '19.33%' },
  { left: '60.98%', top: '61.78%' },
] as const

const UPLOAD_BUTTON_SVG = '/upload%20button.svg'
const PHOTO_UPLOAD_SVG = '/photo%20upload.svg'

const JOURNAL_WINDOW_CRITICAL_ASSETS = [
  '/exit_button.svg',
  '/idle%20journal.svg',
  '/daisy%20card.svg',
  '/tulip%20card.svg',
  '/rose%20card.svg',
  '/lock.svg',
  PHOTO_UPLOAD_SVG,
  '/gold%20daisy%20icon.svg',
  '/gold%20tulip%20icon.svg',
  '/gold%20rose%20icon.svg',
] as const

const JOURNAL_WINDOW_WARM_ASSETS = [
  '/daisy%20icon.svg',
  '/tulip%20icon.svg',
  '/rose%20icon.svg',
  '/step%201%20daisy.svg',
  '/step%202%20daisy.svg',
  '/step%203%20daisy.svg',
  '/step%204%20daisy.svg',
  '/final%20daisy.svg',
  '/step%201%20tulip.svg',
  '/step%202%20tulip.svg',
  '/step%203%20tulip.svg',
  '/step%204%20tulip.svg',
  '/final%20tulip.svg',
  '/step%201%20rose.svg',
  '/step%202%20rose.svg',
  '/step%203%20rose.svg',
  '/step%204%20rose.svg',
  '/step%205%20rose.svg',
  '/rose%20final.svg',
] as const

const STREAK_WINDOW_CRITICAL_ASSETS = [
  '/exit_button.svg',
  '/streak%20icon.svg',
  '/didn%27t%20plant.svg',
  '/planted.svg',
  '/upcoming_date.svg',
  '/incomplete%20achievemebt.svg',
  '/checkmark.svg',
  '/gold%20daisy%20icon.svg',
  '/gold%20tulip%20icon.svg',
  '/gold%20rose%20icon.svg',
] as const

const GARDEN_CRITICAL_ASSETS = [
  UPLOAD_BUTTON_SVG,
  PHOTO_UPLOAD_SVG,
  '/rain%20cloud.svg',
  '/worry.svg',
  '/idle.svg',
  '/jump.svg',
  '/wink.svg',
  '/bloom.svg',
  '/garden.svg',
  '/edit%20button.svg',
  '/exit_button.svg',
  '/redo%20button.svg',
  '/example%20photo.jpg',
  '/journal%20button.svg',
  '/achievements%20button.svg',
  '/speech%20tail.svg',
  '/continue%20button.svg',
  '/back%20button.svg',
  '/drop_down.svg',
] as const

const GARDEN_WARM_ASSETS = [
  '/idle%20journal.svg',
  '/daisy%20card.svg',
  '/tulip%20card.svg',
  '/rose%20card.svg',
  '/lock.svg',
] as const

const UPLOAD_POPUP_CRITICAL_ASSETS = [
  '/edit%20button.svg',
  '/exit_button.svg',
  '/photo%20upload.svg',
  '/redo%20button.svg',
  '/example%20photo.jpg',
  '/drop_down.svg',
] as const

const CERTIFICATE_DIALOG_SEQUENCE_ASSETS = [
  '/jump.svg',
  '/bloom.svg',
  '/idle.svg',
  '/wink.svg',
  '/continue%20button.svg',
  '/back%20button.svg',
] as const

const CORE_UI_CRITICAL_ASSETS = [
  '/rain%20cloud.svg',
  UPLOAD_BUTTON_SVG,
  PHOTO_UPLOAD_SVG,
  '/exit_button.svg',
] as const

const HOME_SCREEN_INTERACTIVE_CRITICAL_ASSETS = [
  '/garden.svg',
  '/upload%20button.svg',
  PHOTO_UPLOAD_SVG,
  '/journal%20button.svg',
  '/achievements%20button.svg',
  '/speech%20tail.svg',
] as const

function uniqueAssetUrls(assetUrls: readonly string[]) {
  return Array.from(new Set(assetUrls))
}

const SECTION_WINDOW_POPUP_CRITICAL_ASSETS = uniqueAssetUrls([
  ...CORE_UI_CRITICAL_ASSETS,
  ...GARDEN_CRITICAL_ASSETS,
  ...UPLOAD_POPUP_CRITICAL_ASSETS,
  ...JOURNAL_WINDOW_CRITICAL_ASSETS,
  ...STREAK_WINDOW_CRITICAL_ASSETS,
])

const SECTION_WINDOW_POPUP_WARM_ASSETS = uniqueAssetUrls([
  ...GARDEN_WARM_ASSETS,
  ...JOURNAL_WINDOW_WARM_ASSETS,
])

interface GardenOnboardingStorage {
  hasShownPlantPrompt: boolean
  hasPlantedFlower: boolean
  hasCompletedOnboarding: boolean
  hasShownRoseCompletionDialog: boolean
  hasShownPlantFiveFlowersDialog: boolean
  hasShownThreeDayStreakDialog: boolean
}

interface PersistedGardenFlower {
  id: number
  slotIndex: number
  imageDataUrl: string
  plantedDateKey: string | null
}

interface PersistedGardenState {
  slots: FlowerSlot[]
  flowers: PersistedGardenFlower[]
  nextPlantId: number
  nextSlotIndex: number
  lastWitherCheckDate: string | null
  totalWitheredFlowers: number
}

interface StoredProgress {
  plantedDates: string[]
  collectedRewards: string[]
  levelsCompleted: number
  flowersPlanted: number
}

const GARDEN_ONBOARDING_STORAGE_KEY = 'petal-pen-garden-onboarding-v1'
const GARDEN_STATE_STORAGE_KEY = 'petal-pen-garden-state-v1'
const STORAGE_KEY = 'petal-pen-progress-v1'
const PLAYER_NAME_STORAGE_KEY = 'petal-pen-player-name'
const DATE_OVERRIDE_STORAGE_KEY = 'petal-pen-date-override-v1'
const DEFAULT_GARDEN_ONBOARDING_STORAGE: GardenOnboardingStorage = {
  hasShownPlantPrompt: false,
  hasPlantedFlower: false,
  hasCompletedOnboarding: false,
  hasShownRoseCompletionDialog: false,
  hasShownPlantFiveFlowersDialog: false,
  hasShownThreeDayStreakDialog: false,
}

function normalizeCount(value: unknown) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 0
  }

  return Math.max(0, Math.floor(value))
}

function toDateKey(date: Date) {
  const year = date.getFullYear()
  const month = `${date.getMonth() + 1}`.padStart(2, '0')
  const day = `${date.getDate()}`.padStart(2, '0')

  return `${year}-${month}-${day}`
}

function startOfDay(date: Date) {
  const value = new Date(date)
  value.setHours(0, 0, 0, 0)
  return value
}

function parseDateKey(dateKey: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey)
  if (!match) {
    return null
  }

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const parsedDate = new Date(year, month - 1, day)

  if (
    parsedDate.getFullYear() !== year ||
    parsedDate.getMonth() !== month - 1 ||
    parsedDate.getDate() !== day
  ) {
    return null
  }

  return startOfDay(parsedDate)
}

function readDateOverrideKey() {
  if (typeof window === 'undefined') {
    return null
  }

  const rawValue = window.localStorage.getItem(DATE_OVERRIDE_STORAGE_KEY)
  if (!rawValue) {
    return null
  }

  const normalized = rawValue.trim()
  return parseDateKey(normalized) ? normalized : null
}

function writeDateOverrideKey(value: string | null) {
  if (typeof window === 'undefined') {
    return
  }

  if (!value) {
    window.localStorage.removeItem(DATE_OVERRIDE_STORAGE_KEY)
    return
  }

  window.localStorage.setItem(DATE_OVERRIDE_STORAGE_KEY, value)
}

function getEffectiveDate(dateOverrideKey: string | null) {
  const parsedOverrideDate = dateOverrideKey ? parseDateKey(dateOverrideKey) : null
  return parsedOverrideDate ?? startOfDay(new Date())
}

function getCalendarDayDifference(fromDate: Date, toDate: Date) {
  const fromTime = startOfDay(fromDate).getTime()
  const toTime = startOfDay(toDate).getTime()
  return Math.floor((toTime - fromTime) / 86400000)
}

function computeMissedPlantDays(plantedDates: string[], today: Date) {
  if (plantedDates.length === 0) {
    return 0
  }

  const latestPlantedDate = parseDateKey(plantedDates[plantedDates.length - 1])
  if (!latestPlantedDate) {
    return 0
  }

  const elapsedDays = getCalendarDayDifference(latestPlantedDate, today)
  return Math.max(0, elapsedDays - 1)
}

function computeDaysSinceLastPlant(plantedDates: string[], today: Date) {
  if (plantedDates.length === 0) {
    return 0
  }

  const latestPlantedDate = parseDateKey(plantedDates[plantedDates.length - 1])
  if (!latestPlantedDate) {
    return 0
  }

  return Math.max(0, getCalendarDayDifference(latestPlantedDate, today))
}

function shouldShowWitherLossDialog(plantedDates: string[], today: Date) {
  return computeDaysSinceLastPlant(plantedDates, today) >= 3
}

function computeCurrentStreakFromDates(plantedDates: string[], date = new Date()) {
  const plantedDateSet = new Set(plantedDates)
  const cursor = startOfDay(date)

  if (!plantedDateSet.has(toDateKey(cursor))) {
    cursor.setDate(cursor.getDate() - 1)
  }

  let streak = 0
  while (plantedDateSet.has(toDateKey(cursor))) {
    streak += 1
    cursor.setDate(cursor.getDate() - 1)
  }

  return streak
}

const decodedAssetPromiseCache = new Map<string, Promise<void>>()

function decodeAssetImage(src: string, priority: 'high' | 'auto') {
  const cachedPromise = decodedAssetPromiseCache.get(src)
  if (cachedPromise) {
    return cachedPromise
  }

  const decodePromise = new Promise<void>((resolve) => {
    const image = new Image()
    image.decoding = 'async'
    if ('fetchPriority' in image) {
      ;(image as HTMLImageElement & { fetchPriority?: string }).fetchPriority = priority
    }
    const finish = () => resolve()

    const decodeImage = () => {
      if (typeof image.decode === 'function') {
        void image.decode().catch(() => {
          // Ignore decode failures; onload/onerror readiness gates still apply.
        }).finally(finish)
        return
      }

      finish()
    }

    image.onload = decodeImage
    image.onerror = finish
    image.src = src

    if (image.complete) {
      decodeImage()
    }
  })

  decodedAssetPromiseCache.set(src, decodePromise)
  return decodePromise
}

function decodeAssetImages(assetUrls: readonly string[], priority: 'high' | 'auto' = 'auto') {
  const uniqueAssetUrls = Array.from(new Set(assetUrls))
  return Promise.all(uniqueAssetUrls.map((src) => decodeAssetImage(src, priority))).then(() => undefined)
}

function scheduleIdleTask(callback: () => void, timeout = 1200) {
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

  globalThis.setTimeout(callback, 120)
}

function readStoredProgress(): StoredProgress {
  if (typeof window === 'undefined') {
    return {
      plantedDates: [],
      collectedRewards: [],
      levelsCompleted: 0,
      flowersPlanted: 0,
    }
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) {
      return {
        plantedDates: [],
        collectedRewards: [],
        levelsCompleted: 0,
        flowersPlanted: 0,
      }
    }

    const parsed = JSON.parse(raw) as Partial<StoredProgress>

    return {
      plantedDates: Array.isArray(parsed.plantedDates)
        ? Array.from(new Set(parsed.plantedDates.filter((value): value is string => typeof value === 'string'))).sort()
        : [],
      collectedRewards: Array.isArray(parsed.collectedRewards)
        ? Array.from(new Set(parsed.collectedRewards.filter((value): value is string => typeof value === 'string')))
        : [],
      levelsCompleted: normalizeCount(parsed.levelsCompleted),
      flowersPlanted: normalizeCount(parsed.flowersPlanted),
    }
  } catch {
    return {
      plantedDates: [],
      collectedRewards: [],
      levelsCompleted: 0,
      flowersPlanted: 0,
    }
  }
}

function writeStoredProgress(progress: StoredProgress) {
  if (typeof window === 'undefined') {
    return
  }

  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress))
}

function ensureOnboardingBaselineProgress() {
  const latest = readStoredProgress()
  const next: StoredProgress = {
    ...latest,
    levelsCompleted: Math.max(latest.levelsCompleted, 1),
    flowersPlanted: Math.max(latest.flowersPlanted, 1),
  }

  const isUnchanged =
    latest.levelsCompleted === next.levelsCompleted &&
    latest.flowersPlanted === next.flowersPlanted

  if (isUnchanged) {
    return
  }

  writeStoredProgress(next)
}

const CERTIFICATE_TIP_STEPS: readonly CertificateTipStep[] = [
  {
    text: (
      <>
        Be sure to draw and plant at least <span className="text-[#E25E44]">1 flower a day</span> to summon the rain
        cloud for a healthy and hydrated garden (or the flowers will miss you and wither)!
      </>
    ),
    mascotImageSrc: '/idle.svg',
    mascotImageAlt: 'idle mascot',
    textTopClassName: 'top-39',
    textClassName: 'leading-[20px]',
  },
  {
    text: (
      <>
        Planting flowers will count towards your daily streak! You can keep track of achievements and streaks
        progress by clicking the <span className="text-[#E25E44]">"Progress"</span> icon
      </>
    ),
    mascotImageSrc: '/jump.svg',
    mascotImageAlt: 'jump mascot',
    textTopClassName: 'top-34',
    textClassName: 'leading-[20px]',
    helperIconSrc: '/achievements%20button.svg',
    helperIconAlt: 'achievement button icon',
    helperIconSizeClassName: 'h-12.5 w-[46.25px]',
  },
  {
    text: (
      <>
        You can also always revisit tutorials, look back on your upload history,
        and view awarded badges by clicking your
        <br />
        <span className="text-[#E25E44]">"Journal"</span> icon
      </>
    ),
    mascotImageSrc: '/idle.svg',
    mascotImageAlt: 'idle mascot',
    textTopClassName: 'top-32',
    textClassName: 'leading-[20px]',
    helperIconSrc: '/journal%20button.svg',
    helperIconAlt: 'journal button icon',
    helperIconSizeClassName: 'h-[65px] w-[46.25px]',
  },
  {
    text: <>To unlock more flowers, complete the other levels! That's all from me for now, see you soon!</>,
    mascotImageSrc: '/wink.svg',
    mascotImageAlt: 'wink mascot',
    textTopClassName: 'top-44',
    textClassName: 'leading-[20px]',
  },
] as const

const WITHER_LOSS_DIALOG_STEPS = [
  {
    text: <>While you were away, some flowers wilted...</>,
    mascotImageSrc: '/worry.svg' as const,
    mascotImageAlt: 'worry mascot',
    textTopClassName: 'top-38',
    primaryButtonText: 'Continue',
  },
  {
    text: <>Don&apos;t worry though! You can always plant new flowers!</>,
    mascotImageSrc: '/idle.svg' as const,
    mascotImageAlt: 'idle mascot',
    textTopClassName: 'top-38',
    primaryButtonText: 'Yeh! Let\'s get planting!',
  },
] as const

const ROSE_COMPLETION_DIALOG_STEP: CompletionDialogStep = {
  text: (
    <>
      Congratulations on completing all levels! You&apos;ve earned the{' '}
      <span className="text-[#E25E44]">Golden Daisy</span>
      {' '}badge! Collect it in the "Progress" section.
    </>
  ),
  mascotImageSrc: '/jump.svg',
  mascotImageAlt: 'jump mascot',
  textTopClassName: 'top-38',
  primaryButtonText: 'Continue',
}

const FIVE_FLOWERS_COMPLETION_DIALOG_STEP: CompletionDialogStep = {
  text: (
    <>
      Congratulations on planting 5 flowers! You&apos;ve earned the{' '}
      <span className="text-[#E25E44]">Golden Tulip</span>
      {' '}badge! Collect it in the "Progress" section.
    </>
  ),
  mascotImageSrc: '/jump.svg',
  mascotImageAlt: 'jump mascot',
  textTopClassName: 'top-38',
  primaryButtonText: 'Continue',
}

const THREE_DAY_STREAK_COMPLETION_DIALOG_STEP: CompletionDialogStep = {
  text: (
    <>
      The flowers have been so happy with their new friends! Your dedication earns you a well deserved <span className="text-[#E25E44]">Golden Rose</span> badge! Collect it in the
      "Progress" section.
    </>
  ),
  mascotImageSrc: '/jump.svg',
  mascotImageAlt: 'jump mascot',
  textTopClassName: 'top-38',
  primaryButtonText: 'Continue',
}

function readPlayerName() {
  if (typeof window === 'undefined') {
    return 'Name'
  }

  const value = window.localStorage.getItem(PLAYER_NAME_STORAGE_KEY)
  const trimmedValue = value?.trim() ?? ''
  return trimmedValue || 'Name'
}

function readGardenOnboardingStorage(): GardenOnboardingStorage {
  if (typeof window === 'undefined') {
    return DEFAULT_GARDEN_ONBOARDING_STORAGE
  }

  try {
    const raw = window.localStorage.getItem(GARDEN_ONBOARDING_STORAGE_KEY)
    if (!raw) {
      return DEFAULT_GARDEN_ONBOARDING_STORAGE
    }

    const parsed = JSON.parse(raw) as Partial<GardenOnboardingStorage>
    return {
      hasShownPlantPrompt: parsed.hasShownPlantPrompt === true,
      hasPlantedFlower: parsed.hasPlantedFlower === true,
      hasCompletedOnboarding: parsed.hasCompletedOnboarding === true,
      hasShownRoseCompletionDialog: parsed.hasShownRoseCompletionDialog === true,
      hasShownPlantFiveFlowersDialog: parsed.hasShownPlantFiveFlowersDialog === true,
      hasShownThreeDayStreakDialog: parsed.hasShownThreeDayStreakDialog === true,
    }
  } catch {
    return DEFAULT_GARDEN_ONBOARDING_STORAGE
  }
}

function writeGardenOnboardingStorage(value: GardenOnboardingStorage) {
  if (typeof window === 'undefined') {
    return
  }

  window.localStorage.setItem(GARDEN_ONBOARDING_STORAGE_KEY, JSON.stringify(value))
}

function isFlowerSlot(value: unknown): value is FlowerSlot {
  if (!value || typeof value !== 'object') {
    return false
  }

  const candidate = value as Partial<FlowerSlot>
  return typeof candidate.left === 'string' && typeof candidate.top === 'string'
}

function readPersistedGardenState(): PersistedGardenState | null {
  if (typeof window === 'undefined') {
    return null
  }

  try {
    const raw = window.localStorage.getItem(GARDEN_STATE_STORAGE_KEY)
    if (!raw) {
      return null
    }

    const parsed = JSON.parse(raw) as Partial<PersistedGardenState>
    if (!Array.isArray(parsed.slots) || !Array.isArray(parsed.flowers)) {
      return null
    }

    const fallbackSlots = generateFlowerSlots()
    const persistedSlots = parsed.slots.filter(isFlowerSlot).slice(0, MAX_GARDEN_FLOWERS)
    const hasFullValidPersistedSlots =
      persistedSlots.length === MAX_GARDEN_FLOWERS &&
      areFlowerSlotsValid(persistedSlots) &&
      persistedSlots.every(
        (slot, index) =>
          slot.left === fallbackSlots[index]?.left && slot.top === fallbackSlots[index]?.top,
      )
    const slots = hasFullValidPersistedSlots ? persistedSlots : fallbackSlots

    if (slots.length === 0) {
      return null
    }

    const flowers = parsed.flowers
      .filter((flower): flower is PersistedGardenFlower => {
        if (!flower || typeof flower !== 'object') {
          return false
        }

        const candidate = flower as Partial<PersistedGardenFlower>
        return (
          typeof candidate.id === 'number' &&
          Number.isFinite(candidate.id) &&
          typeof candidate.slotIndex === 'number' &&
          Number.isFinite(candidate.slotIndex) &&
          candidate.slotIndex >= 0 &&
          candidate.slotIndex < slots.length &&
          typeof candidate.imageDataUrl === 'string' &&
          candidate.imageDataUrl.length > 0
        )
      })
      .map((flower) => ({
        id: Math.max(1, Math.floor(flower.id)),
        slotIndex: Math.max(0, Math.min(slots.length - 1, Math.floor(flower.slotIndex))),
        imageDataUrl: flower.imageDataUrl,
        plantedDateKey:
          typeof flower.plantedDateKey === 'string' && parseDateKey(flower.plantedDateKey)
            ? flower.plantedDateKey
            : null,
      }))

    const totalWitheredFlowers =
      typeof parsed.totalWitheredFlowers === 'number' && Number.isFinite(parsed.totalWitheredFlowers)
        ? Math.max(0, Math.floor(parsed.totalWitheredFlowers))
        : 0

    return {
      slots,
      flowers,
      nextPlantId:
        typeof parsed.nextPlantId === 'number' && Number.isFinite(parsed.nextPlantId)
          ? Math.max(1, Math.floor(parsed.nextPlantId))
          : flowers.length + 1,
      nextSlotIndex:
        typeof parsed.nextSlotIndex === 'number' && Number.isFinite(parsed.nextSlotIndex)
          ? Math.max(0, Math.min(slots.length, Math.floor(parsed.nextSlotIndex)))
          : flowers.length,
      lastWitherCheckDate:
        typeof parsed.lastWitherCheckDate === 'string' && parseDateKey(parsed.lastWitherCheckDate)
          ? parsed.lastWitherCheckDate
          : null,
      totalWitheredFlowers,
    }
  } catch {
    return null
  }
}

function writePersistedGardenState(value: PersistedGardenState) {
  if (typeof window === 'undefined') {
    return
  }

  window.localStorage.setItem(GARDEN_STATE_STORAGE_KEY, JSON.stringify(value))
}

function normalizeFlowersByPlantOrder(flowers: PersistedGardenFlower[]) {
  return [...flowers]
    .sort((left, right) => left.id - right.id)
    .map((flower, index) => ({
      ...flower,
      slotIndex: index,
    }))
}

function applyMissedDayDecayToPersistedGarden(
  persistedGarden: PersistedGardenState,
  plantedDates: string[],
  effectiveDate: Date,
) {
  const effectiveDateKey = toDateKey(effectiveDate)
  if (persistedGarden.lastWitherCheckDate === effectiveDateKey) {
    return {
      nextGarden: persistedGarden,
      removedCount: 0,
      crossedLossMilestone: false,
      becameEmpty: false,
    }
  }

  const totalMissedDays = computeMissedPlantDays(plantedDates, effectiveDate)
  const previousCheckDate = persistedGarden.lastWitherCheckDate
    ? parseDateKey(persistedGarden.lastWitherCheckDate)
    : null
  const previouslyAppliedMissedDays = previousCheckDate
    ? computeMissedPlantDays(plantedDates, previousCheckDate)
    : 0
  const newMissedDays = Math.max(0, totalMissedDays - previouslyAppliedMissedDays)

  if (newMissedDays <= 0 || persistedGarden.flowers.length === 0) {
    const nextGarden: PersistedGardenState = {
      ...persistedGarden,
      lastWitherCheckDate: effectiveDateKey,
    }

    return {
      nextGarden,
      removedCount: 0,
      crossedLossMilestone: false,
      becameEmpty: false,
    }
  }

  const normalizedByAge = normalizeFlowersByPlantOrder(persistedGarden.flowers)
  const removeCount = Math.min(newMissedDays, normalizedByAge.length)
  const remainingFlowers = normalizedByAge.slice(removeCount)
  const previousTotalWitheredFlowers = persistedGarden.totalWitheredFlowers
  const nextTotalWitheredFlowers = previousTotalWitheredFlowers + removeCount
  const crossedLossMilestone =
    Math.floor(nextTotalWitheredFlowers / 3) > Math.floor(previousTotalWitheredFlowers / 3)
  const becameEmpty = normalizedByAge.length > 0 && remainingFlowers.length === 0

  const nextGarden: PersistedGardenState = {
    ...persistedGarden,
    flowers: remainingFlowers,
    nextSlotIndex: remainingFlowers.length,
    lastWitherCheckDate: effectiveDateKey,
    totalWitheredFlowers: nextTotalWitheredFlowers,
  }

  return {
    nextGarden,
    removedCount: removeCount,
    crossedLossMilestone,
    becameEmpty,
  }
}

function applyMissedDayDecayToPlantedFlowers(
  plantedFlowers: PlantedFlower[],
  lastWitherCheckDate: string | null,
  plantedDates: string[],
  effectiveDate: Date,
) {
  const effectiveDateKey = toDateKey(effectiveDate)
  if (lastWitherCheckDate === effectiveDateKey) {
    return {
      nextFlowers: plantedFlowers,
      nextSlotIndex: plantedFlowers.length,
      nextWitherCheckDate: lastWitherCheckDate,
      removedFlowers: [] as PlantedFlower[],
      hasChanges: false,
    }
  }

  const totalMissedDays = computeMissedPlantDays(plantedDates, effectiveDate)
  const previousCheckDate = lastWitherCheckDate ? parseDateKey(lastWitherCheckDate) : null
  const previouslyAppliedMissedDays = previousCheckDate
    ? computeMissedPlantDays(plantedDates, previousCheckDate)
    : 0
  const newMissedDays = Math.max(0, totalMissedDays - previouslyAppliedMissedDays)

  const normalizedByAge = [...plantedFlowers]
    .sort((left, right) => left.id - right.id)
    .map((flower, index) => ({
      ...flower,
      slotIndex: index,
    }))

  if (newMissedDays <= 0 || normalizedByAge.length === 0) {
    return {
      nextFlowers: normalizedByAge,
      nextSlotIndex: normalizedByAge.length,
      nextWitherCheckDate: effectiveDateKey,
      removedFlowers: [] as PlantedFlower[],
      hasChanges:
        lastWitherCheckDate !== effectiveDateKey || normalizedByAge.some((flower, index) => flower.slotIndex !== index),
    }
  }

  const removeCount = Math.min(newMissedDays, normalizedByAge.length)
  const removedFlowers = normalizedByAge.slice(0, removeCount)
  const nextFlowers = normalizedByAge.slice(removeCount)

  return {
    nextFlowers,
    nextSlotIndex: nextFlowers.length,
    nextWitherCheckDate: effectiveDateKey,
    removedFlowers,
    hasChanges: true,
  }
}

function clearPersistedGardenState() {
  if (typeof window === 'undefined') {
    return
  }

  window.localStorage.removeItem(GARDEN_STATE_STORAGE_KEY)
}

function revokeObjectUrlIfNeeded(url: string) {
  if (!url.startsWith('blob:')) {
    return
  }

  URL.revokeObjectURL(url)
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result)
        return
      }

      reject(new Error('Unable to read blob as data URL'))
    }
    reader.onerror = () => reject(new Error('Unable to read blob as data URL'))
    reader.readAsDataURL(blob)
  })
}

async function toPersistableImageUrl(imageUrl: string) {
  if (!imageUrl.startsWith('blob:')) {
    return imageUrl
  }

  try {
    const response = await fetch(imageUrl)
    if (!response.ok) {
      return imageUrl
    }

    const blob = await response.blob()
    return await blobToDataUrl(blob)
  } catch {
    return imageUrl
  }
}

function toSlotPercent(value: number) {
  return `${value.toFixed(2)}%`
}

function fromSlotPercent(percent: string, layoutSizePx: number) {
  const parsedPercent = Number.parseFloat(percent)
  if (!Number.isFinite(parsedPercent)) {
    return null
  }

  return (parsedPercent / 100) * layoutSizePx
}

function percentToLayoutPixels(percent: string, layoutSizePx: number) {
  const parsedPercent = Number.parseFloat(percent)
  if (!Number.isFinite(parsedPercent)) {
    return 0
  }

  return (parsedPercent / 100) * layoutSizePx
}

function toSvgPolygonPath(points: ReadonlyArray<{ x: number; y: number }>) {
  if (points.length === 0) {
    return ''
  }

  const [firstPoint, ...remainingPoints] = points
  return [
    `M ${firstPoint.x} ${firstPoint.y}`,
    ...remainingPoints.map((point) => `L ${point.x} ${point.y}`),
    'Z',
  ].join(' ')
}

const GRASS_PLACEMENT_POLYGON_PATH = toSvgPolygonPath(GRASS_PLACEMENT_POLYGON)

function isPointInsidePolygon(point: { x: number; y: number }, polygon: ReadonlyArray<{ x: number; y: number }>) {
  let isInside = false

  for (let current = 0, previous = polygon.length - 1; current < polygon.length; previous = current, current += 1) {
    const currentPoint = polygon[current]
    const previousPoint = polygon[previous]

    const intersectsEdge =
      currentPoint.y > point.y !== previousPoint.y > point.y &&
      point.x <
        ((previousPoint.x - currentPoint.x) * (point.y - currentPoint.y)) /
          (previousPoint.y - currentPoint.y || Number.EPSILON) +
          currentPoint.x

    if (intersectsEdge) {
      isInside = !isInside
    }
  }

  return isInside
}

function isFlowerFootprintInsideGrassPolygon(
  centerPoint: { x: number; y: number },
  footprintWidthPx: number,
  footprintHeightPx: number,
) {
  const halfWidth = footprintWidthPx / 2
  const halfHeight = footprintHeightPx / 2
  const footprintCorners = [
    { x: centerPoint.x - halfWidth, y: centerPoint.y - halfHeight },
    { x: centerPoint.x + halfWidth, y: centerPoint.y - halfHeight },
    { x: centerPoint.x + halfWidth, y: centerPoint.y + halfHeight },
    { x: centerPoint.x - halfWidth, y: centerPoint.y + halfHeight },
  ]

  return footprintCorners.every((cornerPoint) => isPointInsidePolygon(cornerPoint, GRASS_PLACEMENT_POLYGON))
}

function toLayoutPoint(slot: FlowerSlot): { x: number; y: number } | null {
  const x = fromSlotPercent(slot.left, SLOT_LAYOUT_WIDTH_PX)
  const y = fromSlotPercent(slot.top, SLOT_LAYOUT_HEIGHT_PX)

  if (x === null || y === null) {
    return null
  }

  return { x, y }
}

function createSeededRandom(seed: number) {
  let state = seed >>> 0

  return () => {
    state = (1664525 * state + 1013904223) >>> 0
    return state / 0x100000000
  }
}

function generateRandomPointInsideGrassArea(random: () => number) {
  return {
    x: GRASS_PLACEMENT_BOUNDS.left + random() * (GRASS_PLACEMENT_BOUNDS.right - GRASS_PLACEMENT_BOUNDS.left),
    y: GRASS_PLACEMENT_BOUNDS.top + random() * (GRASS_PLACEMENT_BOUNDS.bottom - GRASS_PLACEMENT_BOUNDS.top),
  }
}

function hasSlotFootprintOverlap(
  slots: Array<{ x: number; y: number }>,
  candidate: { x: number; y: number },
  footprintWidthPx: number,
  footprintHeightPx: number,
) {
  return slots.some((slot) => {
    const xOverlap = Math.abs(slot.x - candidate.x) < footprintWidthPx
    const yOverlap = Math.abs(slot.y - candidate.y) < footprintHeightPx
    return xOverlap && yOverlap
  })
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

function getPolygonCentroid(polygon: ReadonlyArray<{ x: number; y: number }>) {
  const total = polygon.reduce(
    (sum, point) => ({
      x: sum.x + point.x,
      y: sum.y + point.y,
    }),
    { x: 0, y: 0 },
  )

  return {
    x: total.x / polygon.length,
    y: total.y / polygon.length,
  }
}

const GRASS_PLACEMENT_CENTROID = getPolygonCentroid(GRASS_PLACEMENT_POLYGON)

type CandidateGenerationMode =
  | 'scatter'
  | 'edge'
  | 'diagonal-down'
  | 'diagonal-up'
  | 'horizontal'
  | 'vertical'

const CANDIDATE_GENERATION_MODES: readonly CandidateGenerationMode[] = [
  'scatter',
  'edge',
  'diagonal-down',
  'diagonal-up',
  'horizontal',
  'vertical',
] as const

function shuffleInPlace<T>(items: T[], random: () => number) {
  for (let index = items.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1))
    const value = items[index]
    items[index] = items[swapIndex]
    items[swapIndex] = value
  }

  return items
}

function generateEdgeBiasedCandidate(random: () => number) {
  const edgeIndex = Math.floor(random() * GRASS_PLACEMENT_POLYGON.length)
  const start = GRASS_PLACEMENT_POLYGON[edgeIndex]
  const end = GRASS_PLACEMENT_POLYGON[(edgeIndex + 1) % GRASS_PLACEMENT_POLYGON.length]
  const progress = random()

  const edgePoint = {
    x: start.x + (end.x - start.x) * progress,
    y: start.y + (end.y - start.y) * progress,
  }

  const edgeVector = {
    x: end.x - start.x,
    y: end.y - start.y,
  }
  const edgeLength = Math.hypot(edgeVector.x, edgeVector.y) || 1
  const tangent = {
    x: edgeVector.x / edgeLength,
    y: edgeVector.y / edgeLength,
  }

  const inwardVector = {
    x: GRASS_PLACEMENT_CENTROID.x - edgePoint.x,
    y: GRASS_PLACEMENT_CENTROID.y - edgePoint.y,
  }
  const inwardLength = Math.hypot(inwardVector.x, inwardVector.y) || 1
  const inward = {
    x: inwardVector.x / inwardLength,
    y: inwardVector.y / inwardLength,
  }

  const inwardDepth = FLOWER_SLOT_HEIGHT_PX * (0.4 + random() * 0.85)
  const tangentJitter = (random() - 0.5) * FLOWER_SLOT_WIDTH_PX

  return {
    x: clamp(
      edgePoint.x + inward.x * inwardDepth + tangent.x * tangentJitter,
      GRASS_PLACEMENT_BOUNDS.left,
      GRASS_PLACEMENT_BOUNDS.right,
    ),
    y: clamp(
      edgePoint.y + inward.y * inwardDepth + tangent.y * tangentJitter,
      GRASS_PLACEMENT_BOUNDS.top,
      GRASS_PLACEMENT_BOUNDS.bottom,
    ),
  }
}

function generatePatternedCandidate(random: () => number, mode: CandidateGenerationMode) {
  const boundsWidth = GRASS_PLACEMENT_BOUNDS.right - GRASS_PLACEMENT_BOUNDS.left
  const boundsHeight = GRASS_PLACEMENT_BOUNDS.bottom - GRASS_PLACEMENT_BOUNDS.top

  if (mode === 'scatter') {
    return generateRandomPointInsideGrassArea(random)
  }

  if (mode === 'edge') {
    return generateEdgeBiasedCandidate(random)
  }

  if (mode === 'diagonal-down') {
    const diagonalProgress = random()
    const jitterX = (random() - 0.5) * 0.2 * boundsWidth
    const jitterY = (random() - 0.5) * 0.2 * boundsHeight

    return {
      x: clamp(
        GRASS_PLACEMENT_BOUNDS.left + diagonalProgress * boundsWidth + jitterX,
        GRASS_PLACEMENT_BOUNDS.left,
        GRASS_PLACEMENT_BOUNDS.right,
      ),
      y: clamp(
        GRASS_PLACEMENT_BOUNDS.top + diagonalProgress * boundsHeight + jitterY,
        GRASS_PLACEMENT_BOUNDS.top,
        GRASS_PLACEMENT_BOUNDS.bottom,
      ),
    }
  }

  if (mode === 'diagonal-up') {
    const diagonalProgress = random()
    const jitterX = (random() - 0.5) * 0.2 * boundsWidth
    const jitterY = (random() - 0.5) * 0.2 * boundsHeight

    return {
      x: clamp(
        GRASS_PLACEMENT_BOUNDS.right - diagonalProgress * boundsWidth + jitterX,
        GRASS_PLACEMENT_BOUNDS.left,
        GRASS_PLACEMENT_BOUNDS.right,
      ),
      y: clamp(
        GRASS_PLACEMENT_BOUNDS.top + diagonalProgress * boundsHeight + jitterY,
        GRASS_PLACEMENT_BOUNDS.top,
        GRASS_PLACEMENT_BOUNDS.bottom,
      ),
    }
  }

  if (mode === 'horizontal') {
    const horizontalBands = 9
    const selectedBand = Math.floor(random() * horizontalBands)
    const baseY = GRASS_PLACEMENT_BOUNDS.top + ((selectedBand + random()) / horizontalBands) * boundsHeight
    const jitterY = (random() - 0.5) * 0.08 * boundsHeight

    return {
      x: GRASS_PLACEMENT_BOUNDS.left + random() * boundsWidth,
      y: clamp(baseY + jitterY, GRASS_PLACEMENT_BOUNDS.top, GRASS_PLACEMENT_BOUNDS.bottom),
    }
  }

  const verticalBands = 9
  const selectedBand = Math.floor(random() * verticalBands)
  const baseX = GRASS_PLACEMENT_BOUNDS.left + ((selectedBand + random()) / verticalBands) * boundsWidth
  const jitterX = (random() - 0.5) * 0.08 * boundsWidth

  return {
    x: clamp(baseX + jitterX, GRASS_PLACEMENT_BOUNDS.left, GRASS_PLACEMENT_BOUNDS.right),
    y: GRASS_PLACEMENT_BOUNDS.top + random() * boundsHeight,
  }
}

function generateDenseFallbackCandidate(attempt: number, random: () => number) {
  const boundsWidth = GRASS_PLACEMENT_BOUNDS.right - GRASS_PLACEMENT_BOUNDS.left
  const boundsHeight = GRASS_PLACEMENT_BOUNDS.bottom - GRASS_PLACEMENT_BOUNDS.top
  const columns = Math.max(10, Math.floor(boundsWidth / (FLOWER_SLOT_WIDTH_PX * 0.7)))
  const rows = Math.max(8, Math.floor(boundsHeight / (FLOWER_SLOT_HEIGHT_PX * 0.55)))
  const column = attempt % columns
  const row = Math.floor(attempt / columns) % rows
  const rowOffset = row % 2 === 0 ? 0 : 0.5
  const jitterX = (random() - 0.5) * 0.28
  const jitterY = (random() - 0.5) * 0.28
  const xProgress = clamp((column + 0.5 + rowOffset + jitterX) / columns, 0, 1)
  const yProgress = clamp((row + 0.5 + jitterY) / rows, 0, 1)

  return {
    x: GRASS_PLACEMENT_BOUNDS.left + xProgress * boundsWidth,
    y: GRASS_PLACEMENT_BOUNDS.top + yProgress * boundsHeight,
  }
}

function areFlowerSlotsValid(slots: FlowerSlot[]) {
  const acceptedPoints: Array<{ x: number; y: number }> = []

  for (const slot of slots) {
    const candidatePoint = toLayoutPoint(slot)
    if (!candidatePoint) {
      return false
    }

    if (
      !isFlowerFootprintInsideGrassPolygon(
        candidatePoint,
        FLOWER_SLOT_WIDTH_PX,
        FLOWER_SLOT_HEIGHT_PX,
      )
    ) {
      return false
    }

    if (
      hasSlotFootprintOverlap(
        acceptedPoints,
        candidatePoint,
        FLOWER_SLOT_WIDTH_PX,
        FLOWER_SLOT_HEIGHT_PX,
      )
    ) {
      return false
    }

    acceptedPoints.push(candidatePoint)
  }

  return true
}

function generateFlowerSlots(): FlowerSlot[] {
  const fixedSlots = FIXED_FLOWER_SLOTS.map((slot) => ({ ...slot }))

  if (fixedSlots.length === MAX_GARDEN_FLOWERS && areFlowerSlotsValid(fixedSlots)) {
    return fixedSlots
  }

  const slots: Array<{ x: number; y: number }> = []
  const random = createSeededRandom(FLOWER_SLOT_RANDOM_SEED)
  let attempts = 0
  const maxPatternAttempts = 160000
  const maxFallbackAttempts = 50000
  const edgeTarget = Math.min(MAX_GARDEN_FLOWERS, Math.ceil(MAX_GARDEN_FLOWERS * 0.45))

  const tryAddCandidate = (candidate: { x: number; y: number }) => {
    if (!isFlowerFootprintInsideGrassPolygon(candidate, FLOWER_SLOT_WIDTH_PX, FLOWER_SLOT_HEIGHT_PX)) {
      return false
    }

    if (hasSlotFootprintOverlap(slots, candidate, FLOWER_SLOT_WIDTH_PX, FLOWER_SLOT_HEIGHT_PX)) {
      return false
    }

    slots.push(candidate)
    return true
  }

  while (slots.length < edgeTarget && attempts < maxPatternAttempts) {
    attempts += 1
    const candidate = generatePatternedCandidate(random, 'edge')
    tryAddCandidate(candidate)
  }

  let mixedModes: CandidateGenerationMode[] = []

  while (slots.length < MAX_GARDEN_FLOWERS && attempts < maxPatternAttempts) {
    attempts += 1
    if (mixedModes.length === 0) {
      mixedModes = shuffleInPlace([...CANDIDATE_GENERATION_MODES], random)
    }

    const mode = mixedModes.pop()
    if (!mode) {
      continue
    }

    const candidate = generatePatternedCandidate(random, mode)

    tryAddCandidate(candidate)
  }

  let fallbackAttempt = 0

  while (slots.length < MAX_GARDEN_FLOWERS && fallbackAttempt < maxFallbackAttempts) {
    const candidate = generateDenseFallbackCandidate(fallbackAttempt, random)
    fallbackAttempt += 1

    tryAddCandidate(candidate)
  }

  if (slots.length < MAX_GARDEN_FLOWERS) {
    const centroid = { x: GRASS_PLACEMENT_CENTROID.x, y: GRASS_PLACEMENT_CENTROID.y }

    for (let index = slots.length; index < MAX_GARDEN_FLOWERS; index += 1) {
      const angle = (index / MAX_GARDEN_FLOWERS) * Math.PI * 2
      const radius = 12 + (index % 4) * 10
      const fallbackCandidate = {
        x: clamp(
          centroid.x + Math.cos(angle) * radius,
          GRASS_PLACEMENT_BOUNDS.left,
          GRASS_PLACEMENT_BOUNDS.right,
        ),
        y: clamp(
          centroid.y + Math.sin(angle) * radius,
          GRASS_PLACEMENT_BOUNDS.top,
          GRASS_PLACEMENT_BOUNDS.bottom,
        ),
      }

      slots.push(
        isPointInsidePolygon(fallbackCandidate, GRASS_PLACEMENT_POLYGON)
          ? fallbackCandidate
          : centroid,
      )
    }
  }

  return slots.slice(0, MAX_GARDEN_FLOWERS).map((slot) => ({
    left: toSlotPercent((slot.x / SLOT_LAYOUT_WIDTH_PX) * 100),
    top: toSlotPercent((slot.y / SLOT_LAYOUT_HEIGHT_PX) * 100),
  }))
}

export default function HomeScreen({ onUploadClick, onResetToIntro, onOnboardingComplete }: HomeScreenProps) {
  const sound = useSound()
  const [dateOverrideKey, setDateOverrideKey] = useState<string | null>(() => readDateOverrideKey())
  const [dateInputValue, setDateInputValue] = useState<string>(() => readDateOverrideKey() ?? toDateKey(new Date()))
  const [hasOpenedUploadPopup, setHasOpenedUploadPopup] = useState(false)
  const [isUploadPopupOpen, setIsUploadPopupOpen] = useState(false)
  const [showPlantPrompt, setShowPlantPrompt] = useState(false)
  const [gardenOnboardingStorage, setGardenOnboardingStorage] = useState<GardenOnboardingStorage>(() =>
    readGardenOnboardingStorage(),
  )
  const [pendingPlantedImageBlob, setPendingPlantedImageBlob] = useState<Blob | null>(null)
  const [isUploadProcessing, setIsUploadProcessing] = useState(false)
  const [plantedFlowers, setPlantedFlowers] = useState<PlantedFlower[]>([])
  const [nextPlantId, setNextPlantId] = useState(1)
  const [nextSlotIndex, setNextSlotIndex] = useState(0)
  const [lastWitherCheckDate, setLastWitherCheckDate] = useState<string | null>(null)
  const [totalWitheredFlowers, setTotalWitheredFlowers] = useState(0)
  const [witherLossDialogStepIndex, setWitherLossDialogStepIndex] = useState<number | null>(null)
  const [popupResetSignal, setPopupResetSignal] = useState(0)
  const [plantAttemptErrorSignal, setPlantAttemptErrorSignal] = useState(0)
  const [showMaxFlowersDialog, setShowMaxFlowersDialog] = useState(false)
  const [showRainCloud, setShowRainCloud] = useState(false)
  const [rainCloudPhase, setRainCloudPhase] = useState<'center' | 'offLeft'>('offLeft')
  const [isRainCloudReady, setIsRainCloudReady] = useState(false)
  const [isRainCloudAnimationPending, setIsRainCloudAnimationPending] = useState(false)
  const [showCertificateAfterPendingRainCloud, setShowCertificateAfterPendingRainCloud] = useState(false)
  const [isJumpMascotReady, setIsJumpMascotReady] = useState(false)
  const [isBloomMascotReady, setIsBloomMascotReady] = useState(false)
  const [isCertificateDialogueAssetsReady, setIsCertificateDialogueAssetsReady] = useState(false)
  const [showFirstPlantCertificatePrompt, setShowFirstPlantCertificatePrompt] = useState(false)
  const [showCertificate, setShowCertificate] = useState(false)
  const [certificateTipStepIndex, setCertificateTipStepIndex] = useState<number | null>(null)
  const [isJournalWindowOpen, setIsJournalWindowOpen] = useState(false)
  const [isStreakWindowOpen, setIsStreakWindowOpen] = useState(false)
  const [showRoseCompletionDialog, setShowRoseCompletionDialog] = useState(false)
  const [showFiveFlowersCompletionDialog, setShowFiveFlowersCompletionDialog] = useState(false)
  const [showThreeDayStreakCompletionDialog, setShowThreeDayStreakCompletionDialog] = useState(false)
  const [uploadPopupMode, setUploadPopupMode] = useState<'upload' | 'edit'>('upload')
  const [areGardenAssetsReady, setAreGardenAssetsReady] = useState(false)
  const [firstPlantedFlowerImageUrl, setFirstPlantedFlowerImageUrl] = useState<string | null>(null)
  const plantedFlowersRef = useRef<PlantedFlower[]>([])
  const [flowerSlots, setFlowerSlots] = useState<FlowerSlot[]>(() => generateFlowerSlots())
  const celebrationTimersRef = useRef<number[]>([])
  const rainAudioRef = useRef<HTMLAudioElement | null>(null)
  const journalAssetsPreloadPromiseRef = useRef<Promise<void> | null>(null)
  const streakAssetsPreloadPromiseRef = useRef<Promise<void> | null>(null)
  const uploadPopupAssetsPreloadPromiseRef = useRef<Promise<void> | null>(null)
  const certificateDialogueAssetsPreloadPromiseRef = useRef<Promise<void> | null>(null)

  const mobileBottomMarginClass = 'bottom-[var(--home-mobile-bottom-margin)]'

  const introSpeechBubbleMobileClasses =
    'absolute bottom-[calc(var(--home-mobile-bottom-margin)+0px)] left-[calc(50%+52px)] w-[min(194px,calc(50vw-64px))] rounded-[20px] bg-[#FFDEE0] px-2 pb-2.5 pt-3 text-center'
  const introSpeechBubbleTabletDesktopClasses =
    'md:bottom-24 md:left-auto md:right-43.5 md:top-auto md:w-58.25 md:translate-x-0'

  // Edit these two class strings to move/resize ONLY the post-save "Click here to plant your flower!" bubble.
  const plantPromptSpeechBubbleMobileClasses =
    'absolute bottom-[calc(var(--home-mobile-bottom-margin)+9px)] left-[calc(50%+52px)] w-[min(194px,calc(50vw-64px))] rounded-[20px] bg-[#D8E5BC] px-2 pb-2.5 pt-3 text-center'
  const plantPromptSpeechBubbleTabletDesktopClasses =
    'md:bottom-24 md:left-auto md:right-43.5 md:top-auto md:w-58.25 md:translate-x-0'

  const speechTailMobileClasses =
    'hidden'
  const speechTailTabletDesktopClasses =
    'md:block md:absolute md:-right-4.25 md:bottom-auto md:left-auto md:top-1/2 md:h-5.5 md:w-12.25 md:translate-x-1/3 md:-translate-y-1/2 md:rotate-270'

  const activeSpeechBubbleClasses = showPlantPrompt
    ? `${plantPromptSpeechBubbleMobileClasses} ${plantPromptSpeechBubbleTabletDesktopClasses}`
    : `${introSpeechBubbleMobileClasses} ${introSpeechBubbleTabletDesktopClasses}`
  const activeSpeechTailFill = showPlantPrompt ? '#D8E5BC' : '#FFDEE0'

  const uploadButtonMobileClasses =
    `!absolute z-80 left-1/2 ${mobileBottomMarginClass} h-19.75 w-22.75 -translate-x-1/2 max-[250px]:!fixed max-[250px]:bottom-24 max-[250px]:left-auto max-[250px]:right-10 max-[250px]:top-auto max-[250px]:translate-x-0 cursor-pointer transition-transform hover:scale-105 active:scale-95`
  const uploadButtonTabletDesktopClasses =
    'md:!fixed md:bottom-24 md:left-auto md:right-10 md:top-auto md:h-20.75 md:w-[95.5px] md:translate-x-0'
  const gardenFrameClasses =
    `absolute left-1/2 bottom-[calc(var(--home-mobile-bottom-margin)+92px)] h-auto w-[calc(100vw-40px)] max-w-113.75 -translate-x-1/2 aspect-[910/715] origin-bottom scale-[0.8] select-none transition-opacity md:top-auto md:bottom-24 md:h-[464.75px] md:w-[591.5px] md:aspect-auto md:scale-100`

  const effectiveDate = getEffectiveDate(dateOverrideKey)
  const effectiveDateKey = toDateKey(effectiveDate)

  const shouldShowSpeechBubble = !hasOpenedUploadPopup || showPlantPrompt
  const speechBubbleZIndexClass = isUploadPopupOpen ? 'z-113' : 'z-90'
  const shouldDimForSpeechBubble = shouldShowSpeechBubble
  const isWitherLossDialogVisible = witherLossDialogStepIndex !== null
  const isCertificateFlowVisible =
    showFirstPlantCertificatePrompt || showCertificate || certificateTipStepIndex !== null
  const maxGardenFlowers = flowerSlots.length
  const isOnboardingActive = !gardenOnboardingStorage.hasCompletedOnboarding
  const shouldDimUtilityButtons =
    shouldDimForSpeechBubble ||
    isUploadPopupOpen ||
    isJournalWindowOpen ||
    isStreakWindowOpen ||
    isCertificateFlowVisible ||
    showMaxFlowersDialog ||
    isWitherLossDialogVisible ||
    showRainCloud ||
    showRoseCompletionDialog ||
    showFiveFlowersCompletionDialog ||
    showThreeDayStreakCompletionDialog
  const canPlantFromUploadButton = isUploadPopupOpen
  const isUploadPlantButtonLockedUntilImageUpload =
    isUploadPopupOpen && (!pendingPlantedImageBlob || uploadPopupMode === 'edit')
  const isJournalButtonDisabled =
    isOnboardingActive ||
    isUploadProcessing ||
    isUploadPopupOpen ||
    isWitherLossDialogVisible ||
    showRainCloud ||
    isCertificateFlowVisible ||
    showMaxFlowersDialog ||
    isStreakWindowOpen ||
    showRoseCompletionDialog ||
    showFiveFlowersCompletionDialog ||
    showThreeDayStreakCompletionDialog
  const isAchievementButtonDisabled =
    isOnboardingActive ||
    isUploadProcessing ||
    isUploadPopupOpen ||
    isWitherLossDialogVisible ||
    showRainCloud ||
    isCertificateFlowVisible ||
    showMaxFlowersDialog ||
    isJournalWindowOpen ||
    showRoseCompletionDialog ||
    showFiveFlowersCompletionDialog ||
    showThreeDayStreakCompletionDialog
  const isDateOverridePanelDisabled =
    isOnboardingActive ||
    isUploadProcessing ||
    isUploadPopupOpen ||
    isJournalWindowOpen ||
    isStreakWindowOpen ||
    isCertificateFlowVisible ||
    showMaxFlowersDialog ||
    isWitherLossDialogVisible ||
    showRainCloud ||
    showRoseCompletionDialog ||
    showFiveFlowersCompletionDialog ||
    showThreeDayStreakCompletionDialog

  useEffect(() => {
    setDateInputValue(dateOverrideKey ?? toDateKey(new Date()))
  }, [dateOverrideKey])

  const ensureJournalAssetsReady = () => {
    if (journalAssetsPreloadPromiseRef.current) {
      return journalAssetsPreloadPromiseRef.current
    }

    journalAssetsPreloadPromiseRef.current = Promise.all([
      decodeAssetImages(JOURNAL_WINDOW_CRITICAL_ASSETS, 'high'),
      decodeAssetImages(JOURNAL_WINDOW_WARM_ASSETS, 'high'),
    ]).then(() => undefined)

    return journalAssetsPreloadPromiseRef.current
  }

  const ensureStreakAssetsReady = () => {
    if (streakAssetsPreloadPromiseRef.current) {
      return streakAssetsPreloadPromiseRef.current
    }

    streakAssetsPreloadPromiseRef.current = decodeAssetImages(STREAK_WINDOW_CRITICAL_ASSETS, 'high')

    return streakAssetsPreloadPromiseRef.current
  }

  const ensureUploadPopupAssetsReady = () => {
    if (uploadPopupAssetsPreloadPromiseRef.current) {
      return uploadPopupAssetsPreloadPromiseRef.current
    }

    uploadPopupAssetsPreloadPromiseRef.current = decodeAssetImages(UPLOAD_POPUP_CRITICAL_ASSETS, 'high')

    return uploadPopupAssetsPreloadPromiseRef.current
  }

  const ensureCertificateDialogueAssetsReady = () => {
    if (certificateDialogueAssetsPreloadPromiseRef.current) {
      return certificateDialogueAssetsPreloadPromiseRef.current
    }

    certificateDialogueAssetsPreloadPromiseRef.current = decodeAssetImages(
      CERTIFICATE_DIALOG_SEQUENCE_ASSETS,
      'high',
    ).then(() => {
      setIsJumpMascotReady(true)
      setIsBloomMascotReady(true)
      setIsCertificateDialogueAssetsReady(true)
    })

    return certificateDialogueAssetsPreloadPromiseRef.current
  }

  useEffect(() => {
    plantedFlowersRef.current = plantedFlowers
  }, [plantedFlowers])

  useEffect(() => {
    if (!gardenOnboardingStorage.hasCompletedOnboarding) {
      return
    }

    const runtimeEffectiveDate = getEffectiveDate(dateOverrideKey)
    const latestProgress = readStoredProgress()
    const decayResult = applyMissedDayDecayToPlantedFlowers(
      plantedFlowers,
      lastWitherCheckDate,
      latestProgress.plantedDates,
      runtimeEffectiveDate,
    )
    const isWitherLossDialogEligible = shouldShowWitherLossDialog(
      latestProgress.plantedDates,
      runtimeEffectiveDate,
    )

    if (!decayResult.hasChanges) {
      return
    }

    for (const removedFlower of decayResult.removedFlowers) {
      revokeObjectUrlIfNeeded(removedFlower.imageUrl)
    }

    const removedCount = decayResult.removedFlowers.length
    if (removedCount > 0) {
      const previousWitheredTotal = totalWitheredFlowers
      const nextWitheredTotal = previousWitheredTotal + removedCount

      setTotalWitheredFlowers(nextWitheredTotal)

      if (isWitherLossDialogEligible || decayResult.nextFlowers.length === 0) {
        setWitherLossDialogStepIndex((previousStepIndex) => previousStepIndex ?? 0)
      }
    } else if (decayResult.nextFlowers.length === 0 && lastWitherCheckDate !== null) {
      setWitherLossDialogStepIndex((previousStepIndex) => previousStepIndex ?? 0)
    }

    setPlantedFlowers(decayResult.nextFlowers)
    setNextSlotIndex(decayResult.nextSlotIndex)
    setLastWitherCheckDate(decayResult.nextWitherCheckDate)
    setFirstPlantedFlowerImageUrl(decayResult.nextFlowers[0]?.imageUrl ?? null)
  }, [
    gardenOnboardingStorage.hasCompletedOnboarding,
    plantedFlowers,
    lastWitherCheckDate,
    totalWitheredFlowers,
    effectiveDateKey,
    dateOverrideKey,
  ])

  useEffect(() => {
    const storedOnboarding = readGardenOnboardingStorage()

    if (storedOnboarding.hasCompletedOnboarding) {
      ensureOnboardingBaselineProgress()

      const effectiveDate = parseDateKey(effectiveDateKey) ?? startOfDay(new Date())

      const persistedGardenState = readPersistedGardenState()
      if (persistedGardenState) {
        const latestProgress = readStoredProgress()
        const decayedGardenState = applyMissedDayDecayToPersistedGarden(
          persistedGardenState,
          latestProgress.plantedDates,
          effectiveDate,
        )
        const { nextGarden, removedCount } = decayedGardenState
        const isWitherLossDialogEligible = shouldShowWitherLossDialog(
          latestProgress.plantedDates,
          effectiveDate,
        )
        const nextSlotIndex = Math.min(nextGarden.flowers.length, nextGarden.slots.length)

        setFlowerSlots(nextGarden.slots)
        setPlantedFlowers(
          nextGarden.flowers.map((flower) => ({
            id: flower.id,
            imageUrl: flower.imageDataUrl,
            slotIndex: flower.slotIndex,
            plantedDateKey: flower.plantedDateKey,
          })),
        )
        setNextPlantId(Math.max(nextGarden.nextPlantId, nextSlotIndex + 1))
        setNextSlotIndex(nextSlotIndex)
        setLastWitherCheckDate(nextGarden.lastWitherCheckDate ?? effectiveDateKey)
        setTotalWitheredFlowers(nextGarden.totalWitheredFlowers)
        setFirstPlantedFlowerImageUrl(nextGarden.flowers[0]?.imageDataUrl ?? null)

        const isFirstCheckToday = persistedGardenState.lastWitherCheckDate !== effectiveDateKey
        if (isFirstCheckToday && (
          (isWitherLossDialogEligible && removedCount > 0) ||
          nextGarden.flowers.length === 0
        )) {
          setWitherLossDialogStepIndex((previousStepIndex) => previousStepIndex ?? 0)
        }
      } else {
        setLastWitherCheckDate(effectiveDateKey)
        setTotalWitheredFlowers(0)
      }

      setGardenOnboardingStorage(storedOnboarding)
      setHasOpenedUploadPopup(true)
      setShowPlantPrompt(false)
      setIsUploadPopupOpen(false)
      setIsStreakWindowOpen(false)
      setShowRoseCompletionDialog(false)
      setShowFiveFlowersCompletionDialog(false)
      setShowThreeDayStreakCompletionDialog(false)
      setPendingPlantedImageBlob(null)
      return
    }

    const resetOnboardingStorage: GardenOnboardingStorage = {
      hasShownPlantPrompt: false,
      hasPlantedFlower: false,
      hasCompletedOnboarding: false,
      hasShownRoseCompletionDialog: false,
      hasShownPlantFiveFlowersDialog: false,
      hasShownThreeDayStreakDialog: false,
    }

    if (
      storedOnboarding.hasShownPlantPrompt ||
      storedOnboarding.hasPlantedFlower ||
      storedOnboarding.hasCompletedOnboarding ||
      storedOnboarding.hasShownPlantFiveFlowersDialog ||
      storedOnboarding.hasShownThreeDayStreakDialog
    ) {
      writeGardenOnboardingStorage(resetOnboardingStorage)
    }

    // Reloading during onboarding should always restart as a first-time onboarding run.
    writeStoredProgress({
      plantedDates: [],
      collectedRewards: [],
      levelsCompleted: 0,
      flowersPlanted: 0,
    })

    setGardenOnboardingStorage(resetOnboardingStorage)
    clearPersistedGardenState()
    setPlantedFlowers([])
    setNextPlantId(1)
    setNextSlotIndex(0)
    setFirstPlantedFlowerImageUrl(null)
    setHasOpenedUploadPopup(false)
    setShowPlantPrompt(false)
    setIsUploadPopupOpen(false)
    setIsStreakWindowOpen(false)
    setShowRoseCompletionDialog(false)
    setShowFiveFlowersCompletionDialog(false)
    setShowThreeDayStreakCompletionDialog(false)
    setPendingPlantedImageBlob(null)
    setLastWitherCheckDate(null)
    setTotalWitheredFlowers(0)
    setWitherLossDialogStepIndex(null)
  }, [effectiveDateKey])

  const completeOnboardingFlow = () => {
    ensureOnboardingBaselineProgress()

    setGardenOnboardingStorage((previous) => {
      if (previous.hasCompletedOnboarding) {
        return previous
      }

      const next = {
        ...previous,
        hasCompletedOnboarding: true,
      }
      writeGardenOnboardingStorage(next)
      return next
    })
  }

  useEffect(() => {
    if (!gardenOnboardingStorage.hasCompletedOnboarding) {
      return
    }

    onOnboardingComplete?.()
  }, [gardenOnboardingStorage.hasCompletedOnboarding, onOnboardingComplete])

  useEffect(() => {
    if (!gardenOnboardingStorage.hasCompletedOnboarding) {
      return
    }

    let isCancelled = false

    void (async () => {
      const persistedFlowers = await Promise.all(
        plantedFlowers.map(async (flower) => ({
          id: flower.id,
          slotIndex: flower.slotIndex,
          imageDataUrl: await toPersistableImageUrl(flower.imageUrl),
          plantedDateKey: flower.plantedDateKey,
        })),
      )

      if (isCancelled) {
        return
      }

      writePersistedGardenState({
        slots: [...flowerSlots],
        flowers: persistedFlowers,
        nextPlantId,
        nextSlotIndex,
        lastWitherCheckDate,
        totalWitheredFlowers,
      })
    })()

    return () => {
      isCancelled = true
    }
  }, [
    gardenOnboardingStorage.hasCompletedOnboarding,
    plantedFlowers,
    nextPlantId,
    nextSlotIndex,
    lastWitherCheckDate,
    totalWitheredFlowers,
    flowerSlots,
  ])

  useEffect(() => {
    let isDisposed = false

    preloadSectionAssets(
      [...SECTION_WINDOW_POPUP_CRITICAL_ASSETS],
      [...SECTION_WINDOW_POPUP_WARM_ASSETS],
    )

    // Prioritize first-paint interactivity; decode larger popup/window assets in parallel below.
    void decodeAssetImages(HOME_SCREEN_INTERACTIVE_CRITICAL_ASSETS, 'high').finally(() => {
      setAreGardenAssetsReady(true)
    })

    // Keep upload controls hot, then defer heavier section/window decode work to idle.
    void ensureUploadPopupAssetsReady()

    scheduleIdleTask(() => {
      if (isDisposed) {
        return
      }

      void decodeAssetImages(GARDEN_CRITICAL_ASSETS, 'auto')
      void decodeAssetImages(SECTION_WINDOW_POPUP_CRITICAL_ASSETS, 'auto')
      void ensureJournalAssetsReady()
      void ensureStreakAssetsReady()
      void ensureCertificateDialogueAssetsReady()
    }, 1600)

    const rainCloudImage = new Image()
    const markRainCloudReady = () => {
      setIsRainCloudReady(true)
    }
    const decodeRainCloud = () => {
      if (typeof rainCloudImage.decode === 'function') {
        void rainCloudImage.decode().catch(() => {
          // Ignore decode failures; onload/onerror readiness gates still apply.
        }).finally(markRainCloudReady)
        return
      }

      markRainCloudReady()
    }

    rainCloudImage.onload = () => {
      decodeRainCloud()
    }
    rainCloudImage.onerror = () => {
      markRainCloudReady()
    }
    rainCloudImage.src = '/rain%20cloud.svg'

    if (rainCloudImage.complete) {
      decodeRainCloud()
    }

    return () => {
      isDisposed = true
    }
  }, [])

  useEffect(() => {
    return () => {
      for (const flower of plantedFlowersRef.current) {
        revokeObjectUrlIfNeeded(flower.imageUrl)
      }

      for (const timerId of celebrationTimersRef.current) {
        window.clearTimeout(timerId)
      }
    }
  }, [])

  const clearCelebrationTimers = () => {
    for (const timerId of celebrationTimersRef.current) {
      window.clearTimeout(timerId)
    }

    celebrationTimersRef.current = []

    const rainAudio = rainAudioRef.current
    if (rainAudio) {
      rainAudio.pause()
      rainAudio.currentTime = 0
      rainAudioRef.current = null
    }
  }

  const runRainCloudCelebration = useCallback((
    {
      shouldShowCertificatePrompt,
    }: {
      shouldShowCertificatePrompt: boolean
    },
  ) => {
    if (!isRainCloudReady) {
      setIsRainCloudAnimationPending(true)
      if (shouldShowCertificatePrompt) {
        setShowCertificateAfterPendingRainCloud(true)
      }
      return
    }

    // Preload the certificate dialogue sequence while the rain cloud animation is running.
    void ensureCertificateDialogueAssetsReady()

    clearCelebrationTimers()
    setShowRainCloud(true)
    setRainCloudPhase('offLeft')

    window.requestAnimationFrame(() => {
      const rainAudio = sound?.playSfx('rain') ?? null
      rainAudioRef.current = rainAudio
      setRainCloudPhase('center')
    })

    const exitTimerId = window.setTimeout(() => {
      const rainAudio = rainAudioRef.current
      if (rainAudio) {
        rainAudio.pause()
        rainAudio.currentTime = 0
        rainAudioRef.current = null
      }
      setRainCloudPhase('offLeft')
    }, 2600)

    const revealDialogTimerId = window.setTimeout(() => {
      setShowRainCloud(false)
      if (shouldShowCertificatePrompt) {
        setShowFirstPlantCertificatePrompt(true)
      }
    }, 3200)

    celebrationTimersRef.current = [exitTimerId, revealDialogTimerId]
  }, [isRainCloudReady, sound])

  useEffect(() => {
    if (!isRainCloudReady || !isRainCloudAnimationPending) {
      return
    }

    setIsRainCloudAnimationPending(false)
    runRainCloudCelebration({
      shouldShowCertificatePrompt: showCertificateAfterPendingRainCloud,
    })
    setShowCertificateAfterPendingRainCloud(false)
  }, [isRainCloudReady, isRainCloudAnimationPending, showCertificateAfterPendingRainCloud, runRainCloudCelebration])

  const plantPendingFlowerOnGarden = (resetGarden = false): string | null => {
    if (!pendingPlantedImageBlob) {
      return null
    }

    const newFlowerUrl = URL.createObjectURL(pendingPlantedImageBlob)
    const targetSlotIndex = resetGarden ? 0 : nextSlotIndex

    if (targetSlotIndex >= flowerSlots.length) {
      revokeObjectUrlIfNeeded(newFlowerUrl)
      return null
    }

    setPlantedFlowers((previousFlowers) => {
      if (resetGarden) {
        for (const flower of previousFlowers) {
          revokeObjectUrlIfNeeded(flower.imageUrl)
        }

        return [
          {
            id: nextPlantId,
            imageUrl: newFlowerUrl,
            slotIndex: targetSlotIndex,
            plantedDateKey: effectiveDateKey,
          },
        ]
      }

      return [
        ...previousFlowers,
        {
          id: nextPlantId,
          imageUrl: newFlowerUrl,
          slotIndex: targetSlotIndex,
          plantedDateKey: effectiveDateKey,
        },
      ]
    })

    setNextPlantId((previous) => previous + 1)
    setNextSlotIndex(resetGarden ? 1 : nextSlotIndex + 1)
    setPendingPlantedImageBlob(null)
    return newFlowerUrl
  }

  const clearPlantedFlowers = () => {
    setPlantedFlowers((previousFlowers) => {
      for (const flower of previousFlowers) {
        revokeObjectUrlIfNeeded(flower.imageUrl)
      }

      return []
    })
  }

  const recordFlowerPlantedProgress = (plantDate: Date) => {
    const latest = readStoredProgress()
    const todayKey = toDateKey(plantDate)
    const didPlantNewDay = !latest.plantedDates.includes(todayKey)
    const previousCurrentStreak = computeCurrentStreakFromDates(latest.plantedDates, plantDate)

    const next: StoredProgress = {
      ...latest,
      flowersPlanted: latest.flowersPlanted + 1,
      plantedDates: Array.from(new Set([...latest.plantedDates, todayKey])).sort(),
    }
    const nextCurrentStreak = computeCurrentStreakFromDates(next.plantedDates, plantDate)

    writeStoredProgress(next)

    return {
      previousFlowersPlanted: latest.flowersPlanted,
      nextFlowersPlanted: next.flowersPlanted,
      previousCurrentStreak,
      nextCurrentStreak,
      didPlantNewDay,
    }
  }

  const maybeShowFiveFlowersCompletionDialog = ({
    previousFlowersPlanted,
    nextFlowersPlanted,
  }: {
    previousFlowersPlanted: number
    nextFlowersPlanted: number
    previousCurrentStreak: number
    nextCurrentStreak: number
  }) => {
    if (previousFlowersPlanted >= 5 || nextFlowersPlanted < 5) {
      return
    }

    setGardenOnboardingStorage((previous) => {
      if (previous.hasShownPlantFiveFlowersDialog) {
        return previous
      }

      const next = {
        ...previous,
        hasShownPlantFiveFlowersDialog: true,
      }
      writeGardenOnboardingStorage(next)
      setShowFiveFlowersCompletionDialog(true)
      return next
    })
  }

  const maybeShowThreeDayStreakCompletionDialog = ({
    previousCurrentStreak,
    nextCurrentStreak,
  }: {
    previousFlowersPlanted: number
    nextFlowersPlanted: number
    previousCurrentStreak: number
    nextCurrentStreak: number
  }) => {
    if (previousCurrentStreak >= 3 || nextCurrentStreak < 3) {
      return
    }

    setGardenOnboardingStorage((previous) => {
      if (previous.hasShownThreeDayStreakDialog) {
        return previous
      }

      const next = {
        ...previous,
        hasShownThreeDayStreakDialog: true,
      }
      writeGardenOnboardingStorage(next)
      setShowThreeDayStreakCompletionDialog(true)
      return next
    })
  }

  const handleUploadButtonClick = () => {
    if (
      isUploadProcessing ||
      isUploadPlantButtonLockedUntilImageUpload ||
      showMaxFlowersDialog ||
      isCertificateFlowVisible ||
      isWitherLossDialogVisible ||
      showRainCloud ||
      isJournalWindowOpen ||
      isStreakWindowOpen ||
      showRoseCompletionDialog ||
      showFiveFlowersCompletionDialog ||
      showThreeDayStreakCompletionDialog
    ) {
      return
    }

    sound?.playSfx('button')

    if (isUploadPopupOpen) {
      if (!pendingPlantedImageBlob) {
        setShowPlantPrompt(false)
        setPlantAttemptErrorSignal((previous) => previous + 1)
        return
      }

      if (plantedFlowers.length >= maxGardenFlowers) {
        setShowMaxFlowersDialog(true)
        return
      }

      const plantedFlowerImageUrl = plantPendingFlowerOnGarden()
      const plantedSuccessfully = Boolean(plantedFlowerImageUrl)
      const isFirstPlant = plantedSuccessfully && !gardenOnboardingStorage.hasPlantedFlower

      if (!plantedSuccessfully) {
        return
      }

      setShowPlantPrompt(false)
      setIsUploadPopupOpen(false)
      setPopupResetSignal((previous) => previous + 1)
      const plantedProgressDelta = recordFlowerPlantedProgress(effectiveDate)
      setLastWitherCheckDate(effectiveDateKey)
      maybeShowFiveFlowersCompletionDialog(plantedProgressDelta)
      maybeShowThreeDayStreakCompletionDialog(plantedProgressDelta)

      if (plantedProgressDelta.didPlantNewDay || isFirstPlant) {
        runRainCloudCelebration({
          shouldShowCertificatePrompt: isFirstPlant && Boolean(plantedFlowerImageUrl),
        })
      }

      if (isFirstPlant && plantedFlowerImageUrl) {
        setFirstPlantedFlowerImageUrl(plantedFlowerImageUrl)
      }

      setGardenOnboardingStorage((previous) => {
        if (previous.hasPlantedFlower) {
          return previous
        }

        const next = {
          ...previous,
          hasPlantedFlower: true,
          hasShownPlantPrompt: true,
        }
        writeGardenOnboardingStorage(next)
        return next
      })

      onUploadClick?.()
      return
    }

    setShowPlantPrompt(false)
    setHasOpenedUploadPopup(true)
    void ensureUploadPopupAssetsReady()
    setIsUploadPopupOpen(true)
    onUploadClick?.()
  }

  const handleCloseUploadPopup = () => {
    sound?.playSfx('closepopup')
    setIsUploadPopupOpen(false)
    setShowPlantPrompt(false)
    setUploadPopupMode('upload')
  }

  const handleOpenJournalWindow = () => {
    if (isJournalButtonDisabled) {
      return
    }

    sound?.playSfx('journal')
    void ensureJournalAssetsReady()
    setIsJournalWindowOpen(true)
  }

  const handleCloseJournalWindow = () => {
    sound?.playSfx('closepopup')
    setIsJournalWindowOpen(false)
  }

  const handleOpenStreakWindow = () => {
    if (isOnboardingActive || isAchievementButtonDisabled) {
      return
    }

    sound?.playSfx('achievements')
    void ensureStreakAssetsReady()
    setIsStreakWindowOpen(true)
  }

  const handleCloseStreakWindow = () => {
    sound?.playSfx('closepopup')
    setIsStreakWindowOpen(false)
  }

  const handleConfirmMaxFlowersReset = () => {
    sound?.playSfx('button')
    const plantedFlowerImageUrl = plantPendingFlowerOnGarden(true)
    const plantedSuccessfully = Boolean(plantedFlowerImageUrl)

    if (!plantedSuccessfully) {
      setShowMaxFlowersDialog(false)
      return
    }

    setShowMaxFlowersDialog(false)
    setShowPlantPrompt(false)
    setIsUploadPopupOpen(false)
    setPopupResetSignal((previous) => previous + 1)
    const plantedProgressDelta = recordFlowerPlantedProgress(effectiveDate)
    setLastWitherCheckDate(effectiveDateKey)
    maybeShowFiveFlowersCompletionDialog(plantedProgressDelta)
    maybeShowThreeDayStreakCompletionDialog(plantedProgressDelta)

    setGardenOnboardingStorage((previous) => {
      if (previous.hasPlantedFlower) {
        return previous
      }

      const next = {
        ...previous,
        hasPlantedFlower: true,
        hasShownPlantPrompt: true,
      }
      writeGardenOnboardingStorage(next)
      return next
    })

    onUploadClick?.()
  }

  const handleCancelMaxFlowersReset = () => {
    sound?.playSfx('button')
    setShowMaxFlowersDialog(false)
    setShowPlantPrompt(false)
    setIsUploadPopupOpen(false)
    setPopupResetSignal((previous) => previous + 1)
    setPendingPlantedImageBlob(null)
    onUploadClick?.()
  }

  const handleViewCertificate = () => {
    sound?.playSfx('button')
    setShowFirstPlantCertificatePrompt(false)
    setShowCertificate(true)
  }

  const handleCloseCertificate = () => {
    sound?.playSfx('button')
    setShowCertificate(false)
    setCertificateTipStepIndex(0)
  }

  const handleRoseTutorialFinished = () => {
    setIsJournalWindowOpen(false)
    setShowRoseCompletionDialog(true)

    setGardenOnboardingStorage((previous) => {
      if (previous.hasShownRoseCompletionDialog) {
        return previous
      }

      const next = {
        ...previous,
        hasShownRoseCompletionDialog: true,
      }
      writeGardenOnboardingStorage(next)
      return next
    })
  }

  const handleCloseRoseCompletionDialog = () => {
    sound?.playSfx('button')
    const latest = readStoredProgress()
    if (latest.levelsCompleted < 3) {
      writeStoredProgress({
        ...latest,
        levelsCompleted: 3,
      })
    }

    setShowRoseCompletionDialog(false)
  }

  const handleCloseFiveFlowersCompletionDialog = () => {
    sound?.playSfx('button')
    setShowFiveFlowersCompletionDialog(false)
  }

  const handleCloseThreeDayStreakCompletionDialog = () => {
    sound?.playSfx('button')
    setShowThreeDayStreakCompletionDialog(false)
  }

  const handleWitherLossDialogPrimaryClick = () => {
    if (witherLossDialogStepIndex === null) {
      return
    }

    sound?.playSfx('button')

    if (witherLossDialogStepIndex >= WITHER_LOSS_DIALOG_STEPS.length - 1) {
      setWitherLossDialogStepIndex(null)
      return
    }

    setWitherLossDialogStepIndex((previous) => {
      if (previous === null) {
        return previous
      }

      return previous + 1
    })
  }

  const handleCertificateTipBack = () => {
    if (certificateTipStepIndex === null) {
      return
    }

    sound?.playSfx('button')

    if (certificateTipStepIndex === 0) {
      setCertificateTipStepIndex(null)
      setShowCertificate(true)
      return
    }

    setCertificateTipStepIndex((previous) => {
      if (previous === null) {
        return previous
      }

      return previous - 1
    })
  }

  const handleCertificateTipContinue = () => {
    if (certificateTipStepIndex === null) {
      return
    }

    sound?.playSfx('button')

    if (certificateTipStepIndex >= CERTIFICATE_TIP_STEPS.length - 1) {
      setCertificateTipStepIndex(null)
      completeOnboardingFlow()
      return
    }

    setCertificateTipStepIndex((previous) => {
      if (previous === null) {
        return previous
      }

      return previous + 1
    })
  }

  const handleResetOnboardingStorage = () => {
    if (isUploadProcessing) {
      return
    }

    if (typeof window !== 'undefined') {
      window.localStorage.clear()
      window.location.reload()
      return
    }

    clearPlantedFlowers()
    clearCelebrationTimers()
    setGardenOnboardingStorage(DEFAULT_GARDEN_ONBOARDING_STORAGE)
    setHasOpenedUploadPopup(false)
    setIsUploadPopupOpen(false)
    setShowPlantPrompt(false)
    setShowRainCloud(false)
    setRainCloudPhase('offLeft')
    setIsRainCloudAnimationPending(false)
    setShowCertificateAfterPendingRainCloud(false)
    setShowFirstPlantCertificatePrompt(false)
    setShowCertificate(false)
    setCertificateTipStepIndex(null)
    setIsJournalWindowOpen(false)
    setIsStreakWindowOpen(false)
    setShowRoseCompletionDialog(false)
    setShowFiveFlowersCompletionDialog(false)
    setShowThreeDayStreakCompletionDialog(false)
    setFirstPlantedFlowerImageUrl(null)
    setPendingPlantedImageBlob(null)
    setNextPlantId(1)
    setNextSlotIndex(0)
    setLastWitherCheckDate(null)
    setTotalWitheredFlowers(0)
    setWitherLossDialogStepIndex(null)
    setPopupResetSignal((previous) => previous + 1)

    onResetToIntro?.()
  }

  const handleApplyDateOverride = () => {
    const nextDateKey = dateInputValue.trim()
    if (!parseDateKey(nextDateKey)) {
      setDateInputValue(dateOverrideKey ?? toDateKey(new Date()))
      return
    }

    writeDateOverrideKey(nextDateKey)
    setDateOverrideKey(nextDateKey)
  }

  const handleUseRealDate = () => {
    writeDateOverrideKey(null)
    setDateOverrideKey(null)
  }

  const playerName = readPlayerName()
  const activeCertificateTip =
    certificateTipStepIndex === null ? null : CERTIFICATE_TIP_STEPS[certificateTipStepIndex] ?? null
  const activeWitherLossStep =
    witherLossDialogStepIndex === null ? null : WITHER_LOSS_DIALOG_STEPS[witherLossDialogStepIndex] ?? null
  const isWitherRecoveryStep = witherLossDialogStepIndex === 1

  if (!areGardenAssetsReady) {
    return <section className="fixed inset-0 z-30 bg-[#FFF6F3]" aria-hidden="true" />
  }

  return (
    <section
      className="fixed inset-0 z-30 bg-[#FFF6F3]"
      style={{ '--home-mobile-bottom-margin': 'calc(env(safe-area-inset-bottom, 0px) + 40px)' } as React.CSSProperties}
      aria-label="home screen"
    >
      <div className="relative h-full w-full overflow-hidden">
        <button
          type="button"
          onClick={handleResetOnboardingStorage}
          disabled={isUploadProcessing || isOnboardingActive}
          className={cn(
            'absolute right-3 hidden top-25 z-100 rounded-[10px] bg-[#FFFFFF]/90 px-3 py-1.5 text-[10px] tracking-[1.25px] text-[#443014] shadow-[0_4px_10px_rgba(68,48,20,0.15)] transition-transform',
            isUploadProcessing || isOnboardingActive ? 'cursor-not-allowed opacity-40' : 'hover:scale-105',
          )}
        >
          reset storage
        </button>

        <div
          className={cn(
            'absolute right-3 top-3 z-90 w-56 rounded-[10px] bg-[#FFFFFF]/92 px-2.5 py-2 text-[#443014] shadow-[0_4px_10px_rgba(68,48,20,0.15)] transition-opacity',
            isDateOverridePanelDisabled && 'pointer-events-none opacity-40',
          )}
        >
          <p className="m-0 text-[9px] leading-3.5 tracking-[0.8px]">Set date</p>
          <p className="m-0 mt-0.5 text-[8px] leading-3 tracking-[0.7px] opacity-75">
            System: {effectiveDateKey}
          </p>
          <div className="mt-1.5 flex items-center gap-1.5">
            <input
              type="date"
              value={dateInputValue}
              onChange={(event) => setDateInputValue(event.target.value)}
              disabled={isDateOverridePanelDisabled}
              className="h-7 flex-1 rounded-[7px] border border-[#CDB9A2] bg-[#FFFDFB] px-2 text-[9px] tracking-[0.7px] text-[#443014] outline-none"
            />
            <button
              type="button"
              onClick={handleApplyDateOverride}
              disabled={isDateOverridePanelDisabled}
              className={cn(
                'h-7 rounded-[7px] bg-[#F7D684] px-2 text-[8px] tracking-[0.7px] transition-transform',
                isDateOverridePanelDisabled ? 'cursor-not-allowed opacity-40' : 'cursor-pointer hover:scale-105',
              )}
            >
              set
            </button>
            <button
              type="button"
              onClick={handleUseRealDate}
              disabled={isDateOverridePanelDisabled}
              className={cn(
                'h-7 rounded-[7px] bg-[#D5E7F9] px-2 text-[8px] tracking-[0.7px] transition-transform',
                isDateOverridePanelDisabled ? 'cursor-not-allowed opacity-40' : 'cursor-pointer hover:scale-105',
              )}
            >
              real
            </button>
          </div>
        </div>

        <div
          className={cn(
            'absolute right-7.5 top-45.5 z-90 flex flex-col items-end gap-4.5 select-none transition-opacity md:gap-8',
            shouldDimUtilityButtons && 'opacity-40',
          )}
        >
          <button
            type="button"
            onClick={handleOpenJournalWindow}
            disabled={isJournalButtonDisabled}
            aria-label="open journal"
            className={cn(
              'h-[55.25px] w-[39.25px] transition-transform md:h-16.25 md:w-[46.25px]',
              isJournalButtonDisabled
                ? shouldDimUtilityButtons
                  ? 'cursor-not-allowed'
                  : 'cursor-not-allowed opacity-40'
                : 'cursor-pointer hover:scale-105',
            )}
          >
            <img src="/journal%20button.svg" alt="journal button" className="h-full w-full" />
          </button>
          <button
            type="button"
            onClick={handleOpenStreakWindow}
            disabled={isAchievementButtonDisabled}
            aria-label="open achievements"
            className={cn(
              'h-[42.5px] w-[39.25px] transition-transform md:h-12.5 md:w-[46.25px]',
              isAchievementButtonDisabled
                ? shouldDimUtilityButtons
                  ? 'cursor-not-allowed'
                  : 'cursor-not-allowed opacity-40'
                : 'cursor-pointer hover:scale-105',
            )}
          >
            <img src="/achievements%20button.svg" alt="achievements button" className="h-full w-full" />
          </button>
        </div>

        <div
          className={cn(
            'pointer-events-none z-50',
            gardenFrameClasses,
            isUploadPopupOpen && 'opacity-40',
          )}
        >
          <img src="/garden.svg" alt="garden" className="h-full w-full" />

          {plantedFlowers.map((flower) => {
            const slot = flowerSlots[flower.slotIndex]

            return (
              <img
                key={flower.id}
                src={flower.imageUrl}
                alt="planted flower"
                className="absolute -translate-x-1/2 -translate-y-1/2 object-contain"
                style={{ left: slot.left, top: slot.top, width: `${FLOWER_IMAGE_WIDTH_PX}px`, height: `${FLOWER_IMAGE_HEIGHT_PX}px` }}
              />
            )
          })}

          {SHOW_GARDEN_SLOT_DEBUG ? (
            <div className="absolute inset-0" aria-hidden="true">
              <svg
                viewBox={`0 0 ${SLOT_LAYOUT_WIDTH_PX} ${SLOT_LAYOUT_HEIGHT_PX}`}
                preserveAspectRatio="none"
                className="h-full w-full"
              >
                <rect
                  x="0"
                  y="0"
                  width={SLOT_LAYOUT_WIDTH_PX}
                  height={SLOT_LAYOUT_HEIGHT_PX}
                  fill="none"
                  stroke="#0B5FFF"
                  strokeWidth="2"
                  strokeDasharray="10 8"
                />
                <path d={GRASS_PLACEMENT_POLYGON_PATH} fill="none" stroke="#E25E44" strokeWidth="2" />

                {flowerSlots.map((slot, index) => {
                  const x = percentToLayoutPixels(slot.left, SLOT_LAYOUT_WIDTH_PX)
                  const y = percentToLayoutPixels(slot.top, SLOT_LAYOUT_HEIGHT_PX)
                  const slotWidth = GARDEN_SLOT_DEBUG_BOX_WIDTH_PX
                  const slotHeight = GARDEN_SLOT_DEBUG_BOX_HEIGHT_PX
                  const halfSlotWidth = slotWidth / 2
                  const halfSlotHeight = slotHeight / 2

                  return (
                    <g key={`slot-debug-${index}`} transform={`translate(${x} ${y})`}>
                      <rect
                        x={-halfSlotWidth}
                        y={-halfSlotHeight}
                        width={slotWidth}
                        height={slotHeight}
                        fill="none"
                        stroke="#1A1A1A"
                        strokeWidth="1.5"
                      />
                      <text
                        x="0"
                        y={halfSlotHeight + 11}
                        textAnchor="middle"
                        fontSize="9"
                        fill="#1A1A1A"
                      >
                        {index + 1}
                      </text>
                    </g>
                  )
                })}
              </svg>
            </div>
          ) : null}
        </div>

        {shouldDimForSpeechBubble ? (
          <div className="pointer-events-none absolute inset-0 z-60 bg-[#443014]/35" aria-hidden="true" />
        ) : null}

        {showMaxFlowersDialog ? (
          <>
            <div className="absolute inset-0 z-115 bg-[#443014]/45" aria-hidden="true" />
            <div className="absolute left-1/2 top-1/2 z-116 w-72 -translate-x-1/2 -translate-y-1/2 rounded-[20px] bg-[#D5E7F9] px-7.75 py-7.75 text-center md:w-93">
              <p className="text-[12px] leading-5 tracking-[1.25px] text-[#443014]">
                The max amount of flowers that can be planted on the garden is {maxGardenFlowers}. When you plant this flower, your garden will be reset. Are you sure you want to proceed?
              </p>
              <div className="mt-7.5 flex justify-center gap-3">
                <button
                  type="button"
                  onClick={handleCancelMaxFlowersReset}
                  className="rounded-[20px] bg-[#FFFFFF] px-3 py-1.5 text-[12px] tracking-[1.25px] text-[#443014] transition-transform hover:scale-105"
                >
                  No, go back
                </button>
                <button
                  type="button"
                  onClick={handleConfirmMaxFlowersReset}
                  className="rounded-[20px] bg-[#F5A16F] px-3 py-1.5 text-[12px] tracking-[1.25px] text-[#443014] transition-transform hover:scale-105"
                >
                  Yes, reset my garden
                </button>
              </div>
            </div>
          </>
        ) : null}

        {isRainCloudReady ? (
          <img
            src="/rain%20cloud.svg"
            alt="rain cloud"
            loading="eager"
            fetchPriority="high"
            decoding="sync"
            className={cn(
              'pointer-events-none absolute left-1/2 top-40 z-105 h-auto w-[calc(40vw-40px)] max-w-98 transition-transform duration-600 ease-in-out md:h-61.5 md:w-98',
              showRainCloud
                ? rainCloudPhase === 'center'
                  ? '-translate-x-1/2 translate-y-0 opacity-100'
                  : '-translate-x-[140vw] translate-y-0 opacity-100'
                : '-translate-x-[140vw] translate-y-0 opacity-0',
            )}
          />
        ) : null}

        {isCertificateFlowVisible ? (
          <div className="absolute inset-0 z-108 bg-[#FFF6F3]/40" aria-hidden="true" />
        ) : null}

        {showFirstPlantCertificatePrompt && isJumpMascotReady && isCertificateDialogueAssetsReady ? (
          <div className="absolute inset-0 z-110 grid place-items-center p-4">
            <section className="relative h-88.25 w-76.5" aria-label="first flower certificate prompt">
              <div className="absolute inset-x-0 top-17.25 h-65.5 rounded-[20px] bg-[#D5E7F9]" />
              <img
                src="/jump.svg"
                alt="jump mascot"
                className="absolute -top-1.75 right-5.75 z-20 h-26.75 w-18.75 object-contain"
              />

              <div className="absolute left-1/2 top-39.5 z-10 w-65.5 -translate-x-1/2 text-center text-[12px] leading-6.25 tracking-[1.5px] text-[#443014]">
                <p className="m-0">
                  Yippee! Your first flower has been planted and watered! Here is a certificate to celebrate this
                  milestone!
                </p>

                <button
                  type="button"
                  onClick={handleViewCertificate}
                  className="mt-5 cursor-pointer whitespace-nowrap rounded-[20px] bg-[#F7D684] px-6 py-2 text-[10px] tracking-[1.5px] text-[#443014] transition-transform hover:scale-105"
                >
                  view Certificate
                </button>
              </div>
            </section>
          </div>
        ) : null}

        {showCertificate && isBloomMascotReady && isCertificateDialogueAssetsReady ? (
          <div className="absolute inset-0 z-110 grid place-items-center p-4">
            <Certificate
              playerName={playerName}
              firstFlowerImageUrl={firstPlantedFlowerImageUrl}
              onContinue={handleCloseCertificate}
            />
          </div>
        ) : null}

        {activeCertificateTip && isCertificateDialogueAssetsReady ? (
          <div className="absolute inset-0 z-110 grid place-items-center p-4">
            <div className="relative h-88.25 w-76.5">
              <MascotPopupDialog
                content={
                  <div className={cn('flex flex-col items-center text-center', activeCertificateTip.textClassName)}>
                    <p className="m-0">{activeCertificateTip.text}</p>
                    {activeCertificateTip.helperIconSrc ? (
                      <img
                        src={activeCertificateTip.helperIconSrc}
                        alt={activeCertificateTip.helperIconAlt ?? ''}
                        className={cn('pointer-events-none mt-3.75 shrink-0', activeCertificateTip.helperIconSizeClassName)}
                      />
                    ) : null}
                  </div>
                }
                mascotType="image"
                mascotImageSrc={activeCertificateTip.mascotImageSrc}
                mascotImageAlt={activeCertificateTip.mascotImageAlt}
                actionLayout="double"
                primaryButtonText="Continue"
                secondaryButtonText="Back"
                onPrimaryClick={handleCertificateTipContinue}
                onSecondaryClick={handleCertificateTipBack}
                textTopClassName={activeCertificateTip.textTopClassName}
              />
            </div>
          </div>
        ) : null}

        {isJournalWindowOpen ? (
          <>
            <div className="absolute inset-0 z-112 bg-[#FFF6F3]/45" aria-hidden="true" />
            <div className="absolute inset-x-0 bottom-[calc(env(safe-area-inset-bottom,0px)+10px)] top-28.75 z-113 grid place-items-center px-4 md:inset-0 md:p-4">
              <JournalWindow
                onClose={handleCloseJournalWindow}
                onRoseTutorialFinished={handleRoseTutorialFinished}
                shouldShowRoseCompletionDialog={!gardenOnboardingStorage.hasShownRoseCompletionDialog}
              />
            </div>
          </>
        ) : null}

        {isStreakWindowOpen ? (
          <>
            <div className="absolute inset-0 z-112 bg-[#FFF6F3]/45" aria-hidden="true" />
            <div className="absolute inset-0 z-113 grid place-items-center p-4">
              <StreakWindow onClose={handleCloseStreakWindow} />
            </div>
          </>
        ) : null}

        {showRoseCompletionDialog ? (
          <div className="absolute inset-0 z-114 grid place-items-center p-4">
            <div className="relative h-88.25 w-76.5">
              <MascotPopupDialog
                content={<p className="m-0">{ROSE_COMPLETION_DIALOG_STEP.text}</p>}
                mascotType="image"
                mascotImageSrc={ROSE_COMPLETION_DIALOG_STEP.mascotImageSrc}
                mascotImageAlt={ROSE_COMPLETION_DIALOG_STEP.mascotImageAlt}
                actionLayout="single"
                primaryButtonText={ROSE_COMPLETION_DIALOG_STEP.primaryButtonText}
                onPrimaryClick={handleCloseRoseCompletionDialog}
                textTopClassName={ROSE_COMPLETION_DIALOG_STEP.textTopClassName}
              />
            </div>
          </div>
        ) : null}

        {/* Mobile and tablet/pc speech bubble classes are intentionally separated for easier editing. */}
        {shouldShowSpeechBubble ? (
          <div className={`${speechBubbleZIndexClass} ${activeSpeechBubbleClasses}`}>
            <p className="text-[10px] leading-6.25 tracking-[1.5px] text-[#443014]">
              {showPlantPrompt ? (
                <>
                  When you're ready, click the <span className="text-[#E25E44]"> "Plant!" </span> button to plant your flowery friend!
                </>
              ) : (
                <>
                  The garden is looking a little barren...upload a photo of your flower by clicking the <span className="text-[#E25E44]"> "Upload"</span>{' '}
                  button!
                </>
              )}
            </p>
            <svg
              width="37"
              height="34"
              viewBox="0 0 37 34"
              fill="none"
              aria-hidden="true"
              className={`${speechTailMobileClasses} ${speechTailTabletDesktopClasses}`}
            >
              <path
                d="M16.3473 32.0835C17.1082 33.4601 19.0871 33.4601 19.848 32.0835L35.9428 2.96757C36.6797 1.63458 35.7155 0 34.1924 0H2.00287C0.479783 0 -0.484345 1.63459 0.252507 2.96757L16.3473 32.0835Z"
                fill={activeSpeechTailFill}
              />
            </svg>
          </div>
        ) : null}

        {/* Mobile and tablet/pc upload button classes are intentionally separated for easier editing. */}
        <UploadPlantButton
          planted={canPlantFromUploadButton}
          onClick={handleUploadButtonClick}
          className={cn(
            `z-90 ${uploadButtonMobileClasses} ${uploadButtonTabletDesktopClasses}`,
            (isUploadProcessing ||
              isUploadPlantButtonLockedUntilImageUpload ||
              showMaxFlowersDialog ||
              isWitherLossDialogVisible ||
              showRainCloud ||
              isJournalWindowOpen ||
              isStreakWindowOpen ||
              showRoseCompletionDialog ||
              showFiveFlowersCompletionDialog ||
              showThreeDayStreakCompletionDialog) &&
              'cursor-not-allowed opacity-40 pointer-events-none',
          )}
        />

        {showFiveFlowersCompletionDialog ? (
          <div className="absolute inset-0 z-114 grid place-items-center p-4">
            <div className="relative h-88.25 w-76.5">
              <MascotPopupDialog
                content={<p className="m-0">{FIVE_FLOWERS_COMPLETION_DIALOG_STEP.text}</p>}
                mascotType="image"
                mascotImageSrc={FIVE_FLOWERS_COMPLETION_DIALOG_STEP.mascotImageSrc}
                mascotImageAlt={FIVE_FLOWERS_COMPLETION_DIALOG_STEP.mascotImageAlt}
                actionLayout="single"
                primaryButtonText={FIVE_FLOWERS_COMPLETION_DIALOG_STEP.primaryButtonText}
                onPrimaryClick={handleCloseFiveFlowersCompletionDialog}
                textTopClassName={FIVE_FLOWERS_COMPLETION_DIALOG_STEP.textTopClassName}
              />
            </div>
          </div>
        ) : null}

        {showThreeDayStreakCompletionDialog ? (
          <div className="absolute inset-0 z-114 grid place-items-center p-4">
            <div className="relative h-88.25 w-76.5">
              <MascotPopupDialog
                content={<p className="m-0 text-center">{THREE_DAY_STREAK_COMPLETION_DIALOG_STEP.text}</p>}
                mascotType="image"
                mascotImageSrc={THREE_DAY_STREAK_COMPLETION_DIALOG_STEP.mascotImageSrc}
                mascotImageAlt={THREE_DAY_STREAK_COMPLETION_DIALOG_STEP.mascotImageAlt}
                actionLayout="single"
                primaryButtonText={THREE_DAY_STREAK_COMPLETION_DIALOG_STEP.primaryButtonText}
                onPrimaryClick={handleCloseThreeDayStreakCompletionDialog}
                textTopClassName={THREE_DAY_STREAK_COMPLETION_DIALOG_STEP.textTopClassName}
              />
            </div>
          </div>
        ) : null}

        {activeWitherLossStep ? (
          <div className="absolute inset-0 z-114 grid place-items-center p-4">
            <div className="relative h-88.25 w-76.5">
              <MascotPopupDialog
                content={
                  isWitherRecoveryStep ? (
                    <div className="flex flex-col items-center">
                      <p className="m-0">{activeWitherLossStep.text}</p>
                      <button
                        type="button"
                        onClick={handleWitherLossDialogPrimaryClick}
                        className="mt-8.75 cursor-pointer rounded-[20px] bg-[#ACC972] px-5 py-2 text-[10px] tracking-[1.5px] text-[#443014] transition-transform hover:scale-105"
                      >
                        Yeh! Let&apos;s get planting!
                      </button>
                    </div>
                  ) : (
                    <p className="m-0">{activeWitherLossStep.text}</p>
                  )
                }
                mascotType="image"
                mascotImageSrc={activeWitherLossStep.mascotImageSrc}
                mascotImageAlt={activeWitherLossStep.mascotImageAlt}
                actionLayout={isWitherRecoveryStep ? 'none' : 'single'}
                primaryButtonText={activeWitherLossStep.primaryButtonText}
                onPrimaryClick={handleWitherLossDialogPrimaryClick}
                textTopClassName={activeWitherLossStep.textTopClassName}
              />
            </div>
          </div>
        ) : null}

        <UploadFlowerPopup
          isOpen={isUploadPopupOpen}
          onClose={handleCloseUploadPopup}
          onModeChange={setUploadPopupMode}
          disableCloseButton={!gardenOnboardingStorage.hasCompletedOnboarding}
          onUploadProcessingChange={setIsUploadProcessing}
          resetSignal={popupResetSignal}
          plantAttemptErrorSignal={plantAttemptErrorSignal}
          onImageUploaded={(uploadedImageBlob) => {
            setPendingPlantedImageBlob(uploadedImageBlob)

            if (gardenOnboardingStorage.hasShownPlantPrompt || gardenOnboardingStorage.hasPlantedFlower) {
              return
            }

            setShowPlantPrompt(true)
            setGardenOnboardingStorage((previous) => {
              if (previous.hasShownPlantPrompt || previous.hasPlantedFlower) {
                return previous
              }

              const next = {
                ...previous,
                hasShownPlantPrompt: true,
              }
              writeGardenOnboardingStorage(next)
              return next
            })
          }}
          onSaveEdits={(editedImageBlob) => {
            setPendingPlantedImageBlob(editedImageBlob)
            setHasOpenedUploadPopup(true)
          }}
        />
      </div>
    </section>
  )
}
