import { useEffect, useMemo, useRef, useState } from 'react'
import HTMLFlipBook from 'react-pageflip'
import { preloadSectionAssets } from '../../utils'
import Certificate from '../onboarding/Certificate'
import { GuideIntroContent } from './GuideIntro'
import JournalActiveTab from './JournalActiveTab'
import JournalInactiveTab from './JournalInactiveTab'
import JournalShell from './JournalShell'
import LockedFlowerPopup from './LockedFlowerPopup'
import TabletGuideIntro from './tablet/TabletGuideIntro'
import TabletJournalWindowLayout from './tablet/TabletJournalWindowLayout'
import TabletTutorialFlipBook from './tablet/TabletTutorialFlipBook'
import { useSound } from '../SoundManager'

type JournalTab = 'guide' | 'uploads' | 'badges'
type FlowerGuideType = 'daisy' | 'tulip' | 'rose'
type QuestId = 'finishAllLevels' | 'plantFiveFlowers' | 'getThreeDayStreak'
type UploadSortOrder = 'newest' | 'oldest'

interface JournalWindowProps {
  onClose: () => void
  onOpenDaisyGuide?: () => void
  onOpenTulipGuide?: () => void
  onRoseTutorialFinished?: () => void
  shouldShowRoseCompletionDialog?: boolean
}

const GARDEN_ONBOARDING_STORAGE_KEY = 'petal-pen-garden-onboarding-v1'
const GARDEN_STATE_STORAGE_KEY = 'petal-pen-garden-state-v1'
const STORAGE_KEY = 'petal-pen-progress-v1'
const PLAYER_NAME_STORAGE_KEY = 'petal-pen-player-name'
const UPLOAD_HISTORY_STORAGE_KEY = 'petal-pen-upload-history-v1'
const TABS: readonly JournalTab[] = ['guide', 'uploads', 'badges'] as const
const JOURNAL_TAB_THEME: Record<JournalTab, { label: string; backgroundColor: string; textColor: string }> = {
  guide: {
    label: 'Guide',
    backgroundColor: '#B0D36B',
    textColor: '#4A650F',
  },
  uploads: {
    label: 'Uploads',
    backgroundColor: '#C2D9EF',
    textColor: '#4479A6',
  },
  badges: {
    label: 'Badges',
    backgroundColor: '#F7D684',
    textColor: '#B98B0C',
  },
}

const FLOWER_TUTORIALS: Record<FlowerGuideType, { iconSrc: string; iconAlt: string; levelText: string; steps: readonly string[]; finalAlt: string }> = {
  daisy: {
    iconSrc: '/daisy%20icon.svg',
    iconAlt: 'daisy icon',
    levelText: 'Lvl. 1',
    steps: ['/step%201%20daisy.svg', '/step%202%20daisy.svg', '/step%203%20daisy.svg', '/step%204%20daisy.svg', '/final%20daisy.svg'] as const,
    finalAlt: 'final daisy step',
  },
  tulip: {
    iconSrc: '/tulip%20icon.svg',
    iconAlt: 'tulip icon',
    levelText: 'Lvl. 2',
    steps: ['/step%201%20tulip.svg', '/step%202%20tulip.svg', '/step%203%20tulip.svg', '/step%204%20tulip.svg', '/final%20tulip.svg'] as const,
    finalAlt: 'final tulip step',
  },
  rose: {
    iconSrc: '/rose%20icon.svg',
    iconAlt: 'rose icon',
    levelText: 'Lvl. 3',
    steps: ['/step%201%20rose.svg', '/step%202%20rose.svg', '/step%203%20rose.svg', '/step%204%20rose.svg', '/step%205%20rose.svg', '/rose%20final.svg'] as const,
    finalAlt: 'final rose step',
  },
}

const FLOWER_GUIDE_CARD_ASSETS: Record<FlowerGuideType, string> = {
  daisy: '/daisy%20card.svg',
  tulip: '/tulip%20card.svg',
  rose: '/rose%20card.svg',
}

const GUIDE_INTRO_ASSETS = [
  '/idle%20journal.svg',
  '/tablet%20journal.svg',
  '/daisy%20card.svg',
  '/tulip%20card.svg',
  '/rose%20card.svg',
  '/lock.svg',
] as const

const FLOWER_TUTORIAL_ASSET_GROUPS: Record<FlowerGuideType, readonly string[]> = {
  daisy: [FLOWER_TUTORIALS.daisy.iconSrc, ...FLOWER_TUTORIALS.daisy.steps],
  tulip: [FLOWER_TUTORIALS.tulip.iconSrc, ...FLOWER_TUTORIALS.tulip.steps],
  rose: [FLOWER_TUTORIALS.rose.iconSrc, ...FLOWER_TUTORIALS.rose.steps],
} as const

const ALL_FLOWER_TUTORIAL_ASSETS = Array.from(
  new Set(
    Object.values(FLOWER_TUTORIAL_ASSET_GROUPS).reduce<string[]>((allAssets, assetGroup) => {
      allAssets.push(...assetGroup)
      return allAssets
    }, []),
  ),
)

const guideAssetDecodePromiseCache = new Map<string, Promise<void>>()

function decodeGuideAsset(assetUrl: string, priority: 'high' | 'auto') {
  const cachedPromise = guideAssetDecodePromiseCache.get(assetUrl)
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
          // Ignore decode failures; onload/onerror still gate readiness.
        }).finally(finish)
        return
      }

      finish()
    }

    image.onload = decodeImage
    image.onerror = finish
    image.src = assetUrl

    if (image.complete) {
      decodeImage()
    }
  })

  guideAssetDecodePromiseCache.set(assetUrl, decodePromise)
  return decodePromise
}

function ensureGuideAssetsDecoded(assetUrls: readonly string[], priority: 'high' | 'auto' = 'auto') {
  const uniqueAssetUrls = Array.from(new Set(assetUrls))
  return Promise.all(uniqueAssetUrls.map((assetUrl) => decodeGuideAsset(assetUrl, priority))).then(
    () => undefined,
  )
}

interface StoredProgress {
  plantedDates: string[]
  collectedRewards: QuestId[]
  levelsCompleted: number
  flowersPlanted: number
}

interface PersistedGardenFlower {
  id: number
  imageDataUrl: string
  plantedDateKey: string | null
}

interface PersistedGardenState {
  flowers: PersistedGardenFlower[]
}

interface UploadHistoryItem {
  id: string
  imageDataUrl: string
  plantedDateKey: string
  createdAt: number
  sourceFingerprint: string
}

interface BadgeDescriptor {
  id: QuestId
  icon: string
  goalText: string
}

const BADGE_DESCRIPTORS: readonly BadgeDescriptor[] = [
  {
    id: 'finishAllLevels',
    icon: '/gold%20daisy%20icon.svg',
    goalText: 'Finishing all levels',
  },
  {
    id: 'plantFiveFlowers',
    icon: '/gold%20tulip%20icon.svg',
    goalText: 'Planting 5 flowers',
  },
  {
    id: 'getThreeDayStreak',
    icon: '/gold%20rose%20icon.svg',
    goalText: 'Getting a 3 day streak',
  },
]

const TABLET_JOURNAL_UI_ASSETS = [
  '/tablet%20journal.svg',
  '/back%20button.svg',
  '/continue%20button.svg',
  '/exit_button.svg',
  '/pin.svg',
  '/uploads.svg',
  '/drop%20arrow.svg',
  '/gold%20daisy%20icon.svg',
  '/gold%20tulip%20icon.svg',
  '/gold%20rose%20icon.svg',
] as const

const JournalFlipBook = HTMLFlipBook as unknown as React.ComponentType<any>

interface TabletUploadCertificatePreviewProps {
  playerName: string
  firstFlowerImageUrl: string | null
}

function TabletUploadCertificatePreview({
  playerName,
  firstFlowerImageUrl,
}: TabletUploadCertificatePreviewProps) {
  return (
    <section className="relative h-[369px] w-[239px]" aria-label="certificate">
      <div className="absolute inset-x-0 top-[53px] h-[320px] rounded-[16px] bg-[#FFE5A3]" />

      <img
        src="/bloom.svg"
        alt="bloom mascot"
        className="absolute right-[17px] top-2 h-[62px] w-[59px] object-contain"
      />

      <p className="absolute left-1/2 top-[92px] z-10 w-[205px] -translate-x-1/2 text-center text-[10px] leading-[19px] tracking-[1.2px] text-[#443014]">
        Congratulations {playerName} on planting your first flower!
      </p>

      <div className="absolute left-1/2 top-[136px] z-10 h-[167px] w-[205px] -translate-x-1/2 overflow-hidden rounded-[16px] bg-[#FEF6F7]">
        {firstFlowerImageUrl ? (
          <img src={firstFlowerImageUrl} alt="first planted flower" className="h-full w-full object-contain" />
        ) : null}
      </div>

      <p className="absolute left-1/2 top-[311px] z-10 w-[205px] -translate-x-1/2 text-center text-[8px] leading-[23px] tracking-[1.25px] text-[#443014]">
        This is one of the prettiest,
        <br />
        happiest little flowers ever!
      </p>
    </section>
  )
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

  return parsedDate
}

function getOrdinalSuffix(day: number) {
  if (day >= 11 && day <= 13) {
    return 'th'
  }

  const lastDigit = day % 10
  if (lastDigit === 1) {
    return 'st'
  }

  if (lastDigit === 2) {
    return 'nd'
  }

  if (lastDigit === 3) {
    return 'rd'
  }

  return 'th'
}

function formatPlantedDateLabel(dateKey: string) {
  const parsedDate = parseDateKey(dateKey)
  if (!parsedDate) {
    return ''
  }

  const month = parsedDate.toLocaleString('en-US', { month: 'long' })
  const day = parsedDate.getDate()
  const suffix = getOrdinalSuffix(day)
  const year = parsedDate.getFullYear()

  return `${month} ${day}${suffix}, ${year}`
}

function readPersistedGardenState() {
  if (typeof window === 'undefined') {
    return null
  }

  try {
    const raw = window.localStorage.getItem(GARDEN_STATE_STORAGE_KEY)
    if (!raw) {
      return null
    }

    const parsed = JSON.parse(raw) as Partial<PersistedGardenState>
    if (!Array.isArray(parsed.flowers)) {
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
          typeof candidate.imageDataUrl === 'string' &&
          candidate.imageDataUrl.length > 0 &&
          (candidate.plantedDateKey === null ||
            candidate.plantedDateKey === undefined ||
            (typeof candidate.plantedDateKey === 'string' && parseDateKey(candidate.plantedDateKey) !== null))
        )
      })
      .map((flower) => ({
        id: Math.max(1, Math.floor(flower.id)),
        imageDataUrl: flower.imageDataUrl,
        plantedDateKey:
          typeof flower.plantedDateKey === 'string' && parseDateKey(flower.plantedDateKey)
            ? flower.plantedDateKey
            : null,
      }))

    return { flowers }
  } catch {
    return null
  }
}

function readUploadHistory() {
  if (typeof window === 'undefined') {
    return [] as UploadHistoryItem[]
  }

  try {
    const raw = window.localStorage.getItem(UPLOAD_HISTORY_STORAGE_KEY)
    if (!raw) {
      return [] as UploadHistoryItem[]
    }

    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) {
      return [] as UploadHistoryItem[]
    }

    return parsed
      .filter((item): item is UploadHistoryItem => {
        if (!item || typeof item !== 'object') {
          return false
        }

        const candidate = item as Partial<UploadHistoryItem>
        return (
          typeof candidate.id === 'string' &&
          candidate.id.length > 0 &&
          typeof candidate.imageDataUrl === 'string' &&
          candidate.imageDataUrl.length > 0 &&
          typeof candidate.plantedDateKey === 'string' &&
          typeof candidate.createdAt === 'number' &&
          Number.isFinite(candidate.createdAt) &&
          typeof candidate.sourceFingerprint === 'string' &&
          candidate.sourceFingerprint.length > 0
        )
      })
      .sort((left, right) => left.createdAt - right.createdAt)
  } catch {
    return [] as UploadHistoryItem[]
  }
}

function writeUploadHistory(history: UploadHistoryItem[]) {
  if (typeof window === 'undefined') {
    return
  }

  window.localStorage.setItem(UPLOAD_HISTORY_STORAGE_KEY, JSON.stringify(history))
}

function sanitizeQuestId(value: unknown): value is QuestId {
  return value === 'finishAllLevels' || value === 'plantFiveFlowers' || value === 'getThreeDayStreak'
}

function readStoredProgress(): StoredProgress {
  if (typeof window === 'undefined') {
    return { plantedDates: [], collectedRewards: [], levelsCompleted: 0, flowersPlanted: 0 }
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) {
      return { plantedDates: [], collectedRewards: [], levelsCompleted: 0, flowersPlanted: 0 }
    }

    const parsed = JSON.parse(raw) as Partial<StoredProgress>
    const plantedDates = Array.isArray(parsed.plantedDates)
      ? Array.from(new Set(parsed.plantedDates.filter((value): value is string => typeof value === 'string'))).sort()
      : []
    const collectedRewards = Array.isArray(parsed.collectedRewards)
      ? Array.from(new Set(parsed.collectedRewards.filter(sanitizeQuestId)))
      : []

    return {
      plantedDates,
      collectedRewards,
      levelsCompleted: normalizeCount(parsed.levelsCompleted),
      flowersPlanted: normalizeCount(parsed.flowersPlanted),
    }
  } catch {
    return { plantedDates: [], collectedRewards: [], levelsCompleted: 0, flowersPlanted: 0 }
  }
}

function writeStoredProgress(progress: StoredProgress) {
  if (typeof window === 'undefined') {
    return
  }

  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress))
}

function readOnboardingCompletionStatus() {
  if (typeof window === 'undefined') {
    return false
  }

  try {
    const raw = window.localStorage.getItem(GARDEN_ONBOARDING_STORAGE_KEY)
    if (!raw) {
      return false
    }

    const parsed = JSON.parse(raw) as { hasCompletedOnboarding?: unknown }
    return parsed.hasCompletedOnboarding === true
  } catch {
    return false
  }
}

function readPlayerName() {
  if (typeof window === 'undefined') {
    return 'Name'
  }

  const value = window.localStorage.getItem(PLAYER_NAME_STORAGE_KEY)
  const trimmedValue = value?.trim() ?? ''
  return trimmedValue || 'Name'
}

export default function JournalWindow({
  onClose,
  onOpenDaisyGuide,
  onOpenTulipGuide,
  onRoseTutorialFinished,
  shouldShowRoseCompletionDialog = true,
}: JournalWindowProps) {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null)
  const tabletUploadsBookRef = useRef<any>(null)
  const [activeTab, setActiveTab] = useState<JournalTab>('guide')
  const [lockedMessage, setLockedMessage] = useState<string | null>(null)
  const [activeGuide, setActiveGuide] = useState<FlowerGuideType | null>(null)
  const sound = useSound()
  const [isTabletLayout, setIsTabletLayout] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(min-width: 768px)').matches,
  )
  const [isGuideTransitionLoading, setIsGuideTransitionLoading] = useState(false)
  const isTulipUnlocked = useMemo(() => readOnboardingCompletionStatus(), [])
  const [storedProgress, setStoredProgress] = useState<StoredProgress>(() => readStoredProgress())
  const [uploadHistory, setUploadHistory] = useState<UploadHistoryItem[]>(() => readUploadHistory())
  const [uploadSortOrder, setUploadSortOrder] = useState<UploadSortOrder>('newest')
  const [isUploadSortMenuOpen, setIsUploadSortMenuOpen] = useState(false)
  const [tabletUploadsSpreadIndex, setTabletUploadsSpreadIndex] = useState(0)
  const isRoseUnlocked = storedProgress.levelsCompleted >= 2
  const playerName = useMemo(() => readPlayerName(), [])
  const collectedRewardSet = useMemo(() => new Set(storedProgress.collectedRewards), [storedProgress.collectedRewards])

  const panelId = `journal-window-panel-${activeTab}`

  const activeTutorial = activeGuide ? FLOWER_TUTORIALS[activeGuide] : null
  const scrollJournalToTop = () => {
    if (!scrollContainerRef.current) {
      return
    }

    scrollContainerRef.current.scrollTop = 0
  }

  useEffect(() => {
    if (typeof window === 'undefined') {
      return
    }

    const mediaQuery = window.matchMedia('(min-width: 768px)')
    const syncLayoutMode = () => {
      setIsTabletLayout(mediaQuery.matches)
    }

    syncLayoutMode()

    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', syncLayoutMode)
      return () => mediaQuery.removeEventListener('change', syncLayoutMode)
    }

    mediaQuery.addListener(syncLayoutMode)
    return () => mediaQuery.removeListener(syncLayoutMode)
  }, [])

  useEffect(() => {
    scrollJournalToTop()
  }, [activeTab, activeGuide])

  useEffect(() => {
    if (activeTab !== 'guide' || activeGuide !== null) {
      return
    }

    preloadSectionAssets([...ALL_FLOWER_TUTORIAL_ASSETS], [...GUIDE_INTRO_ASSETS])
    void ensureGuideAssetsDecoded(ALL_FLOWER_TUTORIAL_ASSETS, 'auto')
  }, [activeTab, activeGuide])

  useEffect(() => {
    const tabletJournalAssets = Array.from(
      new Set([...GUIDE_INTRO_ASSETS, ...ALL_FLOWER_TUTORIAL_ASSETS, ...TABLET_JOURNAL_UI_ASSETS]),
    )

    preloadSectionAssets([...tabletJournalAssets])
    void ensureGuideAssetsDecoded(tabletJournalAssets, 'high')
  }, [])

  useEffect(() => {
    const persistedGardenState = readPersistedGardenState()
    const persistedFlowers = persistedGardenState?.flowers ?? []

    const existingHistory = readUploadHistory()
    const existingHistoryByFingerprint = new Map(
      existingHistory.map((historyItem) => [historyItem.sourceFingerprint, historyItem]),
    )
    const latestPlantDateKey =
      storedProgress.plantedDates[storedProgress.plantedDates.length - 1] ?? toDateKey(new Date())

    let didChangeHistoryItems = false
    const nextHistory = [...existingHistory]

    for (const flower of persistedFlowers) {
      const sourceFingerprint = `${flower.id}:${flower.imageDataUrl.slice(0, 220)}:${flower.imageDataUrl.length}`
      const resolvedPlantedDateKey = flower.plantedDateKey ?? latestPlantDateKey
      const existingHistoryItem = existingHistoryByFingerprint.get(sourceFingerprint)

      if (existingHistoryItem) {
        if (existingHistoryItem.plantedDateKey !== resolvedPlantedDateKey) {
          existingHistoryItem.plantedDateKey = resolvedPlantedDateKey
          didChangeHistoryItems = true
        }
        continue
      }

      nextHistory.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        imageDataUrl: flower.imageDataUrl,
        plantedDateKey: resolvedPlantedDateKey,
        createdAt: Date.now(),
        sourceFingerprint,
      })
      didChangeHistoryItems = true
    }

    if (didChangeHistoryItems) {
      writeUploadHistory(nextHistory)
      setUploadHistory(nextHistory)
      return
    }

    setUploadHistory(existingHistory)
  }, [storedProgress.plantedDates, activeTab])

  const sortedUploadHistory = useMemo(() => {
    const historyItems = [...uploadHistory]

    historyItems.sort((left, right) => {
      const leftDate = parseDateKey(left.plantedDateKey)?.getTime() ?? 0
      const rightDate = parseDateKey(right.plantedDateKey)?.getTime() ?? 0

      if (leftDate !== rightDate) {
        return uploadSortOrder === 'newest' ? rightDate - leftDate : leftDate - rightDate
      }

      return uploadSortOrder === 'newest'
        ? right.createdAt - left.createdAt
        : left.createdAt - right.createdAt
    })

    return historyItems
  }, [uploadHistory, uploadSortOrder])

  const firstCertificateImageUrl = useMemo(() => {
    if (uploadHistory.length === 0) {
      return null
    }

    const oldestUpload = [...uploadHistory].sort((left, right) => left.createdAt - right.createdAt)[0]
    return oldestUpload?.imageDataUrl ?? null
  }, [uploadHistory])

  const tabletUploadPages = useMemo(() => {
    const pages: UploadHistoryItem[][] = []

    for (let index = 0; index < sortedUploadHistory.length; index += 4) {
      pages.push(sortedUploadHistory.slice(index, index + 4))
    }

    if (pages.length === 0) {
      pages.push([])
    }

    return pages
  }, [sortedUploadHistory])

  useEffect(() => {
    setTabletUploadsSpreadIndex(0)
  }, [activeTab])

  const handleTabSelect = (tab: JournalTab) => {
    sound?.playSfx('button')
    setActiveTab(tab)
    setIsGuideTransitionLoading(false)
    setIsUploadSortMenuOpen(false)

    if (tab === 'guide') {
      setActiveGuide(null)
    }

    scrollJournalToTop()
  }

  const handleFinishGuide = () => {
    sound?.playSfx('button')
    if (activeGuide === 'daisy') {
      setStoredProgress((previous) => {
        const next = {
          ...previous,
          levelsCompleted: Math.max(previous.levelsCompleted, 1),
        }
        writeStoredProgress(next)
        return next
      })
      setActiveGuide(null)
      return
    }

    if (activeGuide === 'tulip') {
      setStoredProgress((previous) => {
        const next = {
          ...previous,
          levelsCompleted: Math.max(previous.levelsCompleted, 2),
        }
        writeStoredProgress(next)
        return next
      })
      setActiveGuide(null)
      return
    }

    if (activeGuide === 'rose') {
      const hasAlreadyCompletedRose = storedProgress.levelsCompleted >= 3

      if (!hasAlreadyCompletedRose) {
        scrollJournalToTop()
        if (shouldShowRoseCompletionDialog && onRoseTutorialFinished) {
          onRoseTutorialFinished()
          return
        }

        setStoredProgress((previous) => {
          const next = {
            ...previous,
            levelsCompleted: Math.max(previous.levelsCompleted, 3),
          }
          writeStoredProgress(next)
          return next
        })
      }

      setActiveGuide(null)
      return
    }

    setActiveGuide(null)
  }

  const openDaisyTutorial = () => {
    sound?.playSfx('button')
    if (onOpenDaisyGuide) {
      onOpenDaisyGuide()
      return
    }

    const tutorialAssetGroup = FLOWER_TUTORIAL_ASSET_GROUPS.daisy
    preloadSectionAssets([...tutorialAssetGroup])
    setActiveGuide('daisy')
    scrollJournalToTop()
    void ensureGuideAssetsDecoded(tutorialAssetGroup, 'high')
  }

  const openTulipTutorial = () => {
    sound?.playSfx('button')
    if (onOpenTulipGuide) {
      onOpenTulipGuide()
      return
    }

    const tutorialAssetGroup = FLOWER_TUTORIAL_ASSET_GROUPS.tulip
    preloadSectionAssets([...tutorialAssetGroup])
    setActiveGuide('tulip')
    scrollJournalToTop()
    void ensureGuideAssetsDecoded(tutorialAssetGroup, 'high')
  }

  const openRoseTutorial = () => {
    sound?.playSfx('button')
    const tutorialAssetGroup = FLOWER_TUTORIAL_ASSET_GROUPS.rose
    preloadSectionAssets([...tutorialAssetGroup])
    setActiveGuide('rose')
    scrollJournalToTop()
    void ensureGuideAssetsDecoded(tutorialAssetGroup, 'high')
  }

  const handleLockedFlowerClose = () => {
    sound?.playSfx('button')
    setLockedMessage(null)
  }

  const tabletUploadFlipPages = useMemo(() => {
    const pages: Array<
      | { id: string; kind: 'certificate' }
      | { id: string; kind: 'uploads'; uploadPageIndex: number }
      | { id: string; kind: 'blank' }
    > = [
      { id: 'certificate', kind: 'certificate' },
      { id: 'uploads-0', kind: 'uploads', uploadPageIndex: 0 },
    ]

    for (let index = 1; index < tabletUploadPages.length; index += 1) {
      pages.push({
        id: `uploads-${index}`,
        kind: 'uploads',
        uploadPageIndex: index,
      })
    }

    if (pages.length % 2 !== 0) {
      pages.push({ id: 'uploads-blank', kind: 'blank' })
    }

    return pages
  }, [tabletUploadPages])

  const tabletUploadsFlipSpreadCount = Math.max(1, Math.ceil(tabletUploadFlipPages.length / 2))
  const tabletUploadsCanGoBack = tabletUploadsSpreadIndex > 0
  const tabletUploadsCanGoForward = tabletUploadsSpreadIndex < tabletUploadsFlipSpreadCount - 1

  useEffect(() => {
    setTabletUploadsSpreadIndex((previous) => {
      const maxSpreadIndex = Math.max(0, tabletUploadsFlipSpreadCount - 1)
      return Math.min(previous, maxSpreadIndex)
    })
  }, [tabletUploadsFlipSpreadCount])

  useEffect(() => {
    if (activeTab !== 'uploads') {
      return
    }

    const flipApi = tabletUploadsBookRef.current?.pageFlip?.()
    if (flipApi?.turnToPage) {
      flipApi.turnToPage(0)
    }
  }, [activeTab])

  if (isTabletLayout) {
    if (activeTab === 'guide') {
      if (activeTutorial && activeGuide) {
        return (
          <>
            <div className="flex justify-center">
              <TabletTutorialFlipBook
                flowerName={activeGuide}
                levelText={activeTutorial.levelText}
                flowerCardSrc={FLOWER_GUIDE_CARD_ASSETS[activeGuide]}
                steps={activeTutorial.steps}
                finalAlt={activeTutorial.finalAlt}
                onFinishTutorial={handleFinishGuide}
                showWindowChrome={true}
                activeTab={activeTab}
                onTabSelect={handleTabSelect}
                onClose={onClose}
              />
            </div>

            {lockedMessage ? (
              <LockedFlowerPopup message={lockedMessage} onClose={handleLockedFlowerClose} />
            ) : null}
          </>
        )
      }

      return (
        <>
          <div className="flex justify-center">
            <TabletGuideIntro
              onOpenDaisyGuide={openDaisyTutorial}
              onOpenTulipGuide={openTulipTutorial}
              onOpenRoseGuide={openRoseTutorial}
              isTulipUnlocked={isTulipUnlocked}
              isRoseUnlocked={isRoseUnlocked}
              onOpenLockedFlower={() => setLockedMessage('Complete the previous levels to unlock this tutorial!')}
              showLevelLeadIn={false}
              onClose={onClose}
              showBackButton={false}
              showContinueButton={false}
              disableContinueButton={isGuideTransitionLoading}
              tabs={[
                {
                  id: 'guide',
                  label: 'Guide',
                  backgroundColor: '#B0D36B',
                  textColor: '#4A650F',
                  isActive: true,
                  onSelect: () => handleTabSelect('guide'),
                },
                {
                  id: 'uploads',
                  label: 'Uploads',
                  backgroundColor: '#C2D9EF',
                  textColor: '#4479A6',
                  isActive: false,
                  onSelect: () => handleTabSelect('uploads'),
                },
                {
                  id: 'badges',
                  label: 'Badges',
                  backgroundColor: '#F7D684',
                  textColor: '#B98B0C',
                  isActive: false,
                  onSelect: () => handleTabSelect('badges'),
                },
              ]}
              loadingLabel={isGuideTransitionLoading ? 'Loading tutorial...' : undefined}
            />
          </div>

          {lockedMessage ? (
            <LockedFlowerPopup message={lockedMessage} onClose={handleLockedFlowerClose} />
          ) : null}
        </>
      )
    }

    if (activeTab === 'uploads') {
      const tabletUploadsCenterContent = (
        <JournalFlipBook
          ref={tabletUploadsBookRef}
          width={354.5}
          height={508}
          size="fixed"
          minWidth={354.5}
          maxWidth={354.5}
          minHeight={508}
          maxHeight={508}
          drawShadow={false}
          maxShadowOpacity={0}
          showCover={false}
          mobileScrollSupport={false}
          useMouseEvents={false}
          disableFlipByClick={true}
          onFlip={(event: { data?: number }) => {
            setTabletUploadsSpreadIndex(Math.floor((event?.data ?? 0) / 2))
          }}
          className="mx-auto"
          style={{}}
          startPage={0}
          usePortrait={false}
          flippingTime={500}
          autoSize={false}
          clickEventForward={false}
          swipeDistance={0}
          showPageCorners={false}
        >
          {tabletUploadFlipPages.map((page, pageIndex) => {
            const side = pageIndex % 2 === 0 ? 'left' : 'right'

            return (
              <div key={page.id} className="h-[508px] w-[354.5px] bg-[#FFF6F3]">
                <div className="flex h-full w-full">
                  <div
                    className={`h-full w-[329px] overflow-hidden px-6 py-7 ${
                      side === 'left' ? 'mr-auto rounded-l-[20px]' : 'ml-auto rounded-r-[20px]'
                    }`}
                  >
                    {page.kind === 'certificate' ? (
                      <div className="relative mx-auto h-[370px] w-full">
                        <div className="absolute left-1/2 top-0 h-[369px] w-[239px] -translate-x-1/2">
                          <TabletUploadCertificatePreview
                            playerName={`\"${playerName}\"`}
                            firstFlowerImageUrl={firstCertificateImageUrl}
                          />
                        </div>

                        <img
                          src="/pin.svg"
                          alt="pin"
                          className="pointer-events-none absolute left-1/2 top-9 h-9 w-6 -translate-x-1/2"
                        />
                      </div>
                    ) : null}

                    {page.kind === 'uploads' ? (
                      <>
                        {side === 'left' && page.uploadPageIndex > 0 ? (
                          <button
                            type="button"
                            onClick={() => {
                              sound?.playSfx('button')
                              const flipApi = tabletUploadsBookRef.current?.pageFlip?.()
                              if (flipApi?.turnToPage) {
                                flipApi.turnToPage(0)
                              }
                              setTabletUploadsSpreadIndex(0)
                            }}
                            className="rounded-[20px] bg-[#DBB47C] px-3 py-1 text-[10px] leading-6.25 tracking-[1.5px] text-[#443014]"
                          >
                            back to start
                          </button>
                        ) : null}

                        {side === 'right' && page.uploadPageIndex === 0 ? (
                          <>
                            <div className="mt-[-5px] flex justify-end">
                              <div className="inline-flex items-center rounded-[10px] bg-[#E3E3E3] p-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    sound?.playSfx('button')
                                    setUploadSortOrder('newest')
                                  }}
                                  className={`cursor-pointer rounded-[8px] px-2.5 py-0.5 text-[11px] leading-[18px] tracking-[0.1px] transition-all duration-150 hover:scale-[1.03] ${
                                    uploadSortOrder === 'newest' ? 'bg-[#ffffff] text-[#443014]' : 'text-[#6B5A3B]'
                                  }`}
                                >
                                  newest
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    sound?.playSfx('button')
                                    setUploadSortOrder('oldest')
                                  }}
                                  className={`cursor-pointer rounded-[8px] px-2.5 py-0.5 text-[11px] leading-[18px] tracking-[0.1px] transition-all duration-150 hover:scale-[1.03] ${
                                    uploadSortOrder === 'oldest' ? 'bg-[#ffffff] text-[#443014]' : 'text-[#6B5A3B]'
                                  }`}
                                >
                                  oldest
                                </button>
                              </div>
                            </div>

                            <h3 className="mb-[15px] mt-[15px] text-center text-[18px] leading-6.25 tracking-[1.5px] text-[#443014]">Uploads</h3>
                          </>
                        ) : null}

                        {(() => {
                          const pageItems = tabletUploadPages[page.uploadPageIndex] ?? []

                          if (pageItems.length === 0) {
                            return (
                              <p className="mt-14 text-center text-[10px] leading-6.25 tracking-[1.5px] text-[#4479A5]">
                                Planted history will appear here after you place flowers.
                              </p>
                            )
                          }

                          return (
                            <div
                              className={`mx-auto w-[299px] ${
                                side === 'left' && page.uploadPageIndex > 0 ? 'mt-[20px]' : ''
                              } ${
                                side === 'right' ? '-translate-x-[8px]' : ''
                              }`}
                            >
                              <div className="grid grid-cols-2 gap-x-[10px] gap-y-[10px]">
                                {pageItems.map((historyItem) => (
                                  <div key={historyItem.id} className="w-[144.5px]">
                                    <div className="relative h-[144.5px] w-[144.5px] overflow-hidden rounded-[20px]">
                                      <img
                                        src="/uploads.svg"
                                        alt=""
                                        aria-hidden="true"
                                        className="absolute inset-0 h-full w-full"
                                      />

                                      <img
                                        src={historyItem.imageDataUrl}
                                        alt="uploaded flower"
                                        className="absolute inset-[13px] h-[118.5px] w-[118.5px] object-contain"
                                      />
                                    </div>

                                    <p className="mt-[3px] w-full text-center text-[9px] leading-[25px] tracking-[1.5px] text-[#4479A5]">
                                      {formatPlantedDateLabel(historyItem.plantedDateKey)}
                                    </p>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )
                        })()}
                      </>
                    ) : null}
                  </div>
                </div>
              </div>
            )
          })}
        </JournalFlipBook>
      )

      return (
        <>
          <div className="flex justify-center">
            <TabletJournalWindowLayout
              activeTab={activeTab}
              onTabSelect={handleTabSelect}
              onClose={onClose}
              showBackButton={tabletUploadsCanGoBack}
              showContinueButton={tabletUploadsCanGoForward}
              disableBackButton={!tabletUploadsCanGoBack}
              disableContinueButton={!tabletUploadsCanGoForward}
              onBack={() => {
                const flipApi = tabletUploadsBookRef.current?.pageFlip?.()
                flipApi?.flipPrev?.()
              }}
              onContinue={() => {
                const flipApi = tabletUploadsBookRef.current?.pageFlip?.()
                flipApi?.flipNext?.()
              }}
              centerContent={tabletUploadsCenterContent}
            />
          </div>

          {lockedMessage ? (
            <LockedFlowerPopup message={lockedMessage} onClose={handleLockedFlowerClose} />
          ) : null}
        </>
      )
    }

    return (
      <>
        <div className="flex justify-center">
          <TabletJournalWindowLayout
            activeTab={activeTab}
            onTabSelect={handleTabSelect}
            onClose={onClose}
            showBackButton={false}
            showContinueButton={false}
            leftPage={
              <div className="flex h-full flex-col items-center text-center text-[10px] leading-6.25 tracking-[1.5px] text-[#443014]">
                <h3 className="mt-8 text-[18px] leading-6.25 tracking-[1.5px]">Awards</h3>

                <div className="mt-10 space-y-12">
                  {BADGE_DESCRIPTORS.slice(0, 2).map((badge) => {
                    const isCollected = collectedRewardSet.has(badge.id)

                    return (
                      <div key={badge.id} className={`flex flex-col items-center gap-7 ${isCollected ? '' : 'opacity-60'}`}>
                        <img src={badge.icon} alt="badge" className="h-13.75 w-13.75" />
                        <p className="m-0">
                          {isCollected ? (
                            <>
                              Awarded to "{playerName}" for:
                              <br />
                              {badge.goalText}
                            </>
                          ) : (
                            badge.goalText
                          )}
                        </p>
                      </div>
                    )
                  })}
                </div>
              </div>
            }
            rightPage={
              <div className="flex h-full flex-col items-center pt-20 text-center text-[10px] leading-6.25 tracking-[1.5px] text-[#443014]">
                {BADGE_DESCRIPTORS.slice(2, 3).map((badge) => {
                  const isCollected = collectedRewardSet.has(badge.id)

                  return (
                    <div key={badge.id} className={`flex flex-col items-center gap-7 ${isCollected ? '' : 'opacity-60'}`}>
                      <img src={badge.icon} alt="badge" className="h-13.75 w-13.75" />
                      <p className="m-0">
                        {isCollected ? (
                          <>
                            Awarded to "{playerName}" for:
                            <br />
                            {badge.goalText}
                          </>
                        ) : (
                          badge.goalText
                        )}
                      </p>
                    </div>
                  )
                })}
              </div>
            }
          />
        </div>

        {lockedMessage ? (
          <LockedFlowerPopup message={lockedMessage} onClose={handleLockedFlowerClose} />
        ) : null}
      </>
    )
  }

  return (
    <article className="relative mx-auto mb-[calc(env(safe-area-inset-bottom,0px)+8px)] w-full max-w-[310px] md:mb-0 md:max-w-100" aria-label="journal window">
      <button
        type="button"
        onClick={onClose}
        aria-label="close journal"
        className="absolute -right-3.5 -top-4 z-40 h-10.75 w-9 cursor-pointer transition-transform hover:scale-105"
      >
        <img src="/exit_button.svg" alt="" aria-hidden="true" className="h-full w-full" />
      </button>

      <div
        className="pointer-events-none absolute -right-7.5 top-10 z-30 flex flex-col items-end gap-0"
        role="tablist"
        aria-label="journal sections"
      >
        {TABS.map((tab) => {
          const theme = JOURNAL_TAB_THEME[tab]
          const tabId = `journal-window-tab-${tab}`
          const tabPanelId = `journal-window-panel-${tab}`

          return (
            <div key={tab} className="pointer-events-auto">
              {activeTab === tab ? (
                <JournalActiveTab
                  label={theme.label}
                  backgroundColor={theme.backgroundColor}
                  textColor={theme.textColor}
                  tabId={tabId}
                  panelId={tabPanelId}
                  onTabSelect={() => handleTabSelect(tab)}
                />
              ) : (
                <JournalInactiveTab
                  label={theme.label}
                  backgroundColor={theme.backgroundColor}
                  textColor={theme.textColor}
                  tabId={tabId}
                  panelId={tabPanelId}
                  onTabSelect={() => handleTabSelect(tab)}
                />
              )}
            </div>
          )
        })}
      </div>

      <JournalShell
        className={activeTab === 'uploads' ? 'w-full pb-16' : 'w-full'}
        scrollContainerRef={scrollContainerRef}
        scrollAreaClassName={activeTab === 'uploads' ? 'overflow-x-hidden pr-0' : undefined}
        header={
          activeTab === 'uploads'
            ? null
            : <h2 className="text-[20px] leading-6.25 tracking-[1.5px] text-[#443014]">{JOURNAL_TAB_THEME[activeTab].label}</h2>
        }
        headerClassName={activeTab === 'uploads' ? 'pt-0' : 'pt-7.75'}
        contentClassName={
          activeTab === 'guide'
            ? 'mt-11 pb-2'
            : activeTab === 'uploads'
              ? 'mt-[50px] pb-2'
              : 'mt-18 pb-2'
        }
      >
        <section
          id={panelId}
          role="tabpanel"
          aria-labelledby={`journal-window-tab-${activeTab}`}
          className="mx-auto w-full"
        >
          {activeTab === 'guide' ? (
            activeTutorial ? (
              <>
                <div className="mx-auto flex flex-col items-center justify-center gap-0.5">
                  <img src={activeTutorial.iconSrc} alt={activeTutorial.iconAlt} className="h-[44.85px] w-[44.85px]" />
                  <span className="text-[12px] leading-6.25 tracking-[1.5px] text-[#443014]">{activeTutorial.levelText}</span>
                </div>

                <div className="mt-10 space-y-10 pb-2">
                  {activeTutorial.steps.map((stepSrc, index) => (
                    <img
                      key={stepSrc}
                      src={stepSrc}
                      alt={index === activeTutorial.steps.length - 1 ? activeTutorial.finalAlt : `${activeGuide} step ${index + 1}`}
                      className={`mx-auto w-full rounded-[14px] ${activeGuide === 'daisy' ? 'max-w-[310px]' : 'max-w-[219.65px]'}`}
                    />
                  ))}

                  <button
                    type="button"
                    className="mx-auto block h-12.75 w-44.5 cursor-pointer rounded-[20px] bg-[#B0CA7C] px-4 text-[10px] leading-6.25 tracking-[1.5px] text-[#443014] transition-colors duration-200 hover:bg-[#a0bb6f]"
                    onClick={handleFinishGuide}
                  >
                    Finish Tutorial
                  </button>
                </div>
              </>
            ) : isGuideTransitionLoading ? (
              <div className="mx-auto flex w-full max-w-55 flex-col items-center justify-center gap-3 pt-24 text-center text-[12px] leading-6.25 tracking-[1.5px] text-[#443014]">
                <img src="/idle%20journal.svg" alt="journal mascot" className="h-12 w-[38px]" />
                <p className="m-0">Loading tutorial...</p>
              </div>
            ) : (
              <GuideIntroContent
                onOpenDaisyGuide={openDaisyTutorial}
                onOpenTulipGuide={openTulipTutorial}
                onOpenRoseGuide={openRoseTutorial}
                isTulipUnlocked={isTulipUnlocked}
                isRoseUnlocked={isRoseUnlocked}
                onOpenLockedFlower={() => setLockedMessage("Complete the previous levels to unlock this tutorial!")}
                showLevelLeadIn={false}
              />
            )
          ) : null}

          {activeTab === 'uploads' ? (
            <div className="mx-auto w-full max-w-full overflow-x-hidden pb-2 text-[#443014]">
              <div className="relative mx-auto h-[370px] w-full">
                <div className="absolute left-1/2 top-0 origin-top -translate-x-1/2 scale-[0.782]">
                  <Certificate
                    playerName={`\"${playerName}\"`}
                    firstFlowerImageUrl={firstCertificateImageUrl}
                    onContinue={() => {
                      // Upload tab certificate preview is static and does not navigate.
                    }}
                    showContinueButton={false}
                  />
                </div>

                <img
                  src="/pin.svg"
                  alt="pin"
                  className="pointer-events-none absolute left-1/2 top-9 h-9 w-6 -translate-x-1/2"
                />
              </div>

              <h3 className="mt-[100px] text-center text-[20px] leading-6.25 tracking-[1.5px]">Uploads</h3>

              <div className="mt-[20px] flex w-full justify-end px-1 py-[15px]">
                <div className="relative z-30 origin-right scale-[1.15]">
                  <button
                    type="button"
                    onClick={() => {
                      sound?.playSfx('button')
                      setIsUploadSortMenuOpen((previous) => !previous)
                    }}
                    className="group flex h-[30px] w-[120px] cursor-pointer items-center justify-between rounded-[10px] bg-[#E3E3E3] px-3 text-[9px] leading-[1.5] tracking-[0.1px] text-[#443014] transition-transform hover:scale-[1.03]"
                  >
                    <span className="whitespace-nowrap">Sort by {uploadSortOrder}</span>
                    <img
                      src="/drop%20arrow.svg"
                      alt=""
                      aria-hidden="true"
                      className={`h-2.5 w-2.5 transition-transform duration-200 ${
                        isUploadSortMenuOpen ? 'rotate-180' : 'group-hover:-translate-y-[1px] group-hover:rotate-12'
                      }`}
                    />
                  </button>

                  {isUploadSortMenuOpen ? (
                    <div className="absolute right-0 top-8 z-40 w-[120px] rounded-[10px] bg-[#FFFFFF] p-1.5 shadow-[0_6px_18px_rgba(68,48,20,0.2)]">
                      <button
                        type="button"
                        onClick={() => {
                          sound?.playSfx('button')
                          setUploadSortOrder('newest')
                          setIsUploadSortMenuOpen(false)
                        }}
                        className="block w-full rounded-[8px] px-2 py-1 text-left text-[9px] tracking-[0.1px] text-[#443014] transition-colors hover:bg-[#EDF3FA]"
                      >
                        Sort by newest
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          sound?.playSfx('button')
                          setUploadSortOrder('oldest')
                          setIsUploadSortMenuOpen(false)
                        }}
                        className="mt-1 block w-full rounded-[8px] px-2 py-1 text-left text-[9px] tracking-[0.1px] text-[#443014] transition-colors hover:bg-[#EDF3FA]"
                      >
                        Sort by oldest
                      </button>
                    </div>
                  ) : null}
                </div>
              </div>

              <div className="mt-10 grid grid-cols-2 gap-x-2.5 gap-y-2.5">
                {sortedUploadHistory.map((historyItem) => (
                  <div key={historyItem.id} className="min-w-0 w-full">
                    <div className="relative aspect-square w-full overflow-hidden rounded-[20px]">
                      <img
                        src="/uploads.svg"
                        alt=""
                        aria-hidden="true"
                        className="absolute inset-0 h-full w-full"
                      />

                      <img
                        src={historyItem.imageDataUrl}
                        alt="uploaded flower"
                        className="absolute inset-[9%] h-[82%] w-[82%] object-contain"
                      />
                    </div>

                    <p className="mt-2 w-full text-center text-[9px] leading-[25px] tracking-[1.5px] text-[#4479A5]">
                      {formatPlantedDateLabel(historyItem.plantedDateKey)}
                    </p>
                  </div>
                ))}
              </div>

              {sortedUploadHistory.length === 0 ? (
                <p className="mt-8 text-center text-[10px] leading-6.25 tracking-[1.5px] text-[#4479A5]">
                  Planted history will appear here after you place flowers.
                </p>
              ) : null}
            </div>
          ) : null}

          {activeTab === 'badges' ? (
            <div className="mx-auto w-full max-w-55 pb-2 pt-1.5 text-center text-[10px] leading-6.25 tracking-[1.5px] text-[#443014]">
              <div className="space-y-12">
                {BADGE_DESCRIPTORS.map((badge) => {
                  const isCollected = collectedRewardSet.has(badge.id)

                  return (
                    <div key={badge.id} className={`flex flex-col items-center gap-7 ${isCollected ? '' : 'opacity-60'}`}>
                      <img src={badge.icon} alt="badge" className="h-13.75 w-13.75" />
                      <p className="m-0">
                        {isCollected ? (
                          <>
                            Awarded to "{playerName}" for:
                            <br />
                            {badge.goalText}
                          </>
                        ) : (
                          badge.goalText
                        )}
                      </p>
                    </div>
                  )
                })}
              </div>
            </div>
          ) : null}
        </section>
      </JournalShell>

      {activeTab === 'uploads' ? (
        <button
          type="button"
          onClick={() => { sound?.playSfx('button'); scrollJournalToTop() }}
          className="absolute bottom-5 left-5 z-35 rounded-[20px] bg-[#DBB47C] px-4 py-1.5 text-[10px] leading-6.25 tracking-[1.5px] text-[#443014] transition-transform hover:scale-105"
        >
          back to top
        </button>
      ) : null}

      {lockedMessage ? (
        <LockedFlowerPopup message={lockedMessage} onClose={handleLockedFlowerClose} />
      ) : null}
    </article>
  )
}
