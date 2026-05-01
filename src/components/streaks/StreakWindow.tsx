import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { cn } from '../../utils'
import { type StreakTab } from '../../types'
import StreakContentPanel from './StreakContentPanel'
import TabButton from './TabButton'
import { useSound } from '../SoundManager'

export interface StreakWindowProps {
  className?: string
  activeTab?: StreakTab
  initialTab?: StreakTab
  streaksLabel?: string
  achievementsLabel?: string
  streaksContent?: ReactNode
  achievementsContent?: ReactNode
  onTabChange?: (tab: StreakTab) => void
  onClose?: () => void
}

type DayStatus = 'didntPlant' | 'planted' | 'upcoming'
type QuestId = 'finishAllLevels' | 'plantFiveFlowers' | 'getThreeDayStreak'

interface WeekMarker {
  day: string
  dateKey: string
  status: DayStatus
  isToday: boolean
}

interface StoredProgress {
  plantedDates: string[]
  collectedRewards: QuestId[]
  levelsCompleted: number
  flowersPlanted: number
}

interface Quest {
  id: QuestId
  title: string
  target: number
  progress: number
  icon: string
  collected: boolean
}

const STORAGE_KEY = 'petal-pen-progress-v1'
const DATE_OVERRIDE_STORAGE_KEY = 'petal-pen-date-override-v1'

const EXIT_BUTTON_SVG = '/exit_button.svg'
const STREAK_ICON_SVG = '/streak%20icon.svg'
const DIDNT_PLANT_SVG = '/didn%27t%20plant.svg'
const PLANTED_SVG = '/planted.svg'
const UPCOMING_DATE_SVG = '/upcoming_date.svg'
const INCOMPLETE_ACHIEVEMENT_SVG = '/incomplete%20achievemebt.svg'

const CHECKMARK_SVG = '/checkmark.svg'

const GOLD_DAISY_ICON_SVG = '/gold%20daisy%20icon.svg'
const GOLD_TULIP_ICON_SVG = '/gold%20tulip%20icon.svg'
const GOLD_ROSE_ICON_SVG = '/gold%20rose%20icon.svg'

const DAY_LABELS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'] as const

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

function getEffectiveToday(dateOverrideKey: string | null) {
  const parsedOverride = dateOverrideKey ? parseDateKey(dateOverrideKey) : null
  return parsedOverride ?? startOfDay(new Date())
}

function startOfWeekSunday(date: Date) {
  const value = startOfDay(date)
  value.setDate(value.getDate() - value.getDay())
  return value
}

function normalizeCount(value: unknown) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 0
  }

  return Math.max(0, Math.floor(value))
}

function sanitizeQuestId(value: unknown): value is QuestId {
  return value === 'finishAllLevels' || value === 'plantFiveFlowers' || value === 'getThreeDayStreak'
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
    const plantedDates = Array.isArray(parsed.plantedDates)
      ? Array.from(
          new Set(parsed.plantedDates.filter((value): value is string => typeof value === 'string')),
        ).sort()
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
    return {
      plantedDates: [],
      collectedRewards: [],
      levelsCompleted: 0,
      flowersPlanted: 0,
    }
  }
}

function writeStoredProgress(progress: StoredProgress) {
  if (typeof window === 'undefined') return
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress))
}

function isSameProgress(left: StoredProgress, right: StoredProgress) {
  if (left.levelsCompleted !== right.levelsCompleted || left.flowersPlanted !== right.flowersPlanted) {
    return false
  }

  if (left.plantedDates.length !== right.plantedDates.length) {
    return false
  }

  if (left.collectedRewards.length !== right.collectedRewards.length) {
    return false
  }

  const samePlantedDates = left.plantedDates.every((value, index) => value === right.plantedDates[index])
  if (!samePlantedDates) {
    return false
  }

  const sameCollectedRewards = left.collectedRewards.every(
    (value, index) => value === right.collectedRewards[index],
  )

  return sameCollectedRewards
}

function markerIcon(status: DayStatus) {
  if (status === 'planted') return PLANTED_SVG
  if (status === 'didntPlant') return DIDNT_PLANT_SVG
  return UPCOMING_DATE_SVG
}

function buildWeekMarkers(plantedDates: Set<string>, today: Date): WeekMarker[] {
  const todayKey = toDateKey(today)
  const weekStart = startOfWeekSunday(today)

  return DAY_LABELS.map((day, index) => {
    const value = new Date(weekStart)
    value.setDate(weekStart.getDate() + index)

    const key = toDateKey(value)
    const isToday = key === todayKey
    const isPastDay = value.getTime() < today.getTime()

    let status: DayStatus = 'upcoming'
    if (plantedDates.has(key)) {
      status = 'planted'
    } else if (isPastDay) {
      status = 'didntPlant'
    }

    return {
      day,
      dateKey: key,
      status,
      isToday,
    }
  })
}

function computeCurrentStreak(plantedDates: Set<string>, today: Date) {
  const cursor = new Date(today)
  if (!plantedDates.has(toDateKey(cursor))) {
    cursor.setDate(cursor.getDate() - 1)
  }

  let streak = 0
  while (plantedDates.has(toDateKey(cursor))) {
    streak += 1
    cursor.setDate(cursor.getDate() - 1)
  }

  return streak
}

function WeekRow({ markers }: { markers: WeekMarker[] }) {
  return (
    <div className="mt-5.5 w-57.75">
      <div className="flex items-center justify-between">
        {markers.map((marker) => (
          <img
            key={marker.dateKey}
            src={markerIcon(marker.status)}
            alt={`${marker.day} ${marker.status}`}
            className="h-6.5 w-6.5"
          />
        ))}
      </div>
      <div className="mt-1.25 flex items-center justify-between px-0.5">
        {markers.map((marker) => (
          <span key={`day-${marker.dateKey}`} className="text-[10px] leading-2.5 tracking-[1.5px] text-[#443014]">
            {marker.day}
          </span>
        ))}
      </div>
    </div>
  )
}

function StreakPanel({
  currentStreak,
  markers,
}: {
  currentStreak: number
  markers: WeekMarker[]
}) {
  return (
    <div className="mx-auto flex w-full max-w-57.75 flex-col items-start pt-14">
      <div className="flex items-center gap-2.25">
        <img src={STREAK_ICON_SVG} alt="streak icon" className="h-12.5 w-10.25" />
        <div className="text-left text-[#443014]">
          <p className="m-0 text-[18px] leading-4 tracking-[1.5px]">{currentStreak}</p>
          <p className="m-0 mt-0.75 text-[10px] leading-2.5 tracking-[1.5px]">
            {currentStreak === 1 ? 'day streak' : 'day streak'}
          </p>
        </div>
      </div>

      <WeekRow markers={markers} />

      <p className="m-0 mt-10.5 w-full text-center text-[12px] leading-6.25 tracking-[1.5px] text-[#443014]">
        Continue to draw and plant at least <span className="text-[#E25E44]">1 flower a day</span> to
        maintain a healthy garden!
      </p>
    </div>
  )
}

function AchievementRewardButton({
  icon,
  isComplete,
  isCollected,
  animateCollection,
  onCollect,
  title,
}: {
  icon: string
  isComplete: boolean
  isCollected: boolean
  animateCollection: boolean
  onCollect: () => void
  title: string
}) {
  const [isCollectAnimationActive, setIsCollectAnimationActive] = useState(false)

  useEffect(() => {
    if (!animateCollection) {
      return
    }

    setIsCollectAnimationActive(true)
    const timeoutId = window.setTimeout(() => {
      setIsCollectAnimationActive(false)
    }, 220)

    return () => {
      window.clearTimeout(timeoutId)
    }
  }, [animateCollection])

  const completeButtonClassName = 'relative grid h-10.75 w-18.75 place-items-center rounded-[20px] border-2 border-[#749A2D] bg-[#A4D347]'

  if (isCollected) {
    return (
      <div className={completeButtonClassName}>
        <img
          src={icon}
          alt=""
          aria-hidden="true"
          className="absolute left-1/2 top-1/2 h-7.75 w-9.25 -translate-x-1/2 -translate-y-1/2"
        />
        <img
          src={CHECKMARK_SVG}
          alt={`${title} reward collected`}
          className={cn(
            'absolute h-4.75 w-5.75 transition-transform duration-200',
            isCollectAnimationActive ? 'scale-110' : 'scale-100',
          )}
        />
      </div>
    )
  }

  return (
    <button
      type="button"
      className={cn(
        'relative h-10.75 w-18.75 rounded-[20px]',
        isComplete
          ? 'cursor-pointer border-2 border-[#749A2D] bg-[#A4D347] transition-transform hover:scale-105'
          : 'cursor-default',
      )}
      onClick={onCollect}
      disabled={!isComplete}
      aria-label={isComplete ? `Collect ${title} reward` : `${title} reward locked`}
    >
      {!isComplete ? (
        <>
          <img src={INCOMPLETE_ACHIEVEMENT_SVG} alt="" aria-hidden="true" className="h-10.75 w-18.75" />
          <span aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-[20px] border-2 border-[#9E9E9E]" />
        </>
      ) : null}

      <img
        src={icon}
        alt=""
        aria-hidden="true"
        className="absolute left-1/2 top-1/2 h-7.75 w-9.25 -translate-x-1/2 -translate-y-1/2"
      />
    </button>
  )
}

function AchievementRow({
  quest,
  recentlyCollectedReward,
  onCollectReward,
}: {
  quest: Quest
  recentlyCollectedReward: QuestId | null
  onCollectReward: (questId: QuestId) => void
}) {
  const boundedProgress = Math.max(0, Math.min(quest.progress, quest.target))
  const progressPct = Math.round((boundedProgress / quest.target) * 100)
  const isComplete = boundedProgress >= quest.target

  return (
    <div className="flex items-center rounded-[20px] bg-[#d5e7f9] px-3.5 py-2.5">
      <div className="min-w-0 flex-1 pr-3">
        <p className="m-0 text-[10px] leading-6.25 tracking-[1.5px] text-[#443014]">{quest.title}</p>
        <div className="relative mt-1 h-5.75 w-full max-w-31 overflow-hidden rounded-[20px] bg-[#b1d0ef]">
          <div className="absolute inset-y-0 left-0 rounded-[20px] bg-[#86b4e0]" style={{ width: `${progressPct}%` }} />
          <span className="absolute inset-0 grid place-items-center text-[10px] leading-6.25 tracking-[1.5px] text-white">
            {boundedProgress}/{quest.target}
          </span>
        </div>
      </div>

      <AchievementRewardButton
        icon={quest.icon}
        isComplete={isComplete}
        isCollected={quest.collected}
        animateCollection={recentlyCollectedReward === quest.id}
        onCollect={() => onCollectReward(quest.id)}
        title={quest.title}
      />
    </div>
  )
}

function AchievementsPanel({
  quests,
  recentlyCollectedReward,
  onCollectReward,
}: {
  quests: Quest[]
  recentlyCollectedReward: QuestId | null
  onCollectReward: (questId: QuestId) => void
}) {
  return (
    <div className="mx-auto w-full max-w-59.75 pt-5">
      <div className="space-y-4.5">
        {quests.map((quest) => (
          <AchievementRow
            key={quest.id}
            quest={quest}
            recentlyCollectedReward={recentlyCollectedReward}
            onCollectReward={onCollectReward}
          />
        ))}
      </div>

      <p className="m-0 mt-5 text-center text-[12px] leading-6.25 tracking-[1.5px] text-[#443014]">
        Find your awarded badges in your Journal!
      </p>
    </div>
  )
}

export default function StreakWindow({
  className,
  activeTab: controlledTab,
  initialTab = 'streaks',
  streaksLabel = 'Streaks',
  achievementsLabel = 'Achievements',
  streaksContent,
  achievementsContent,
  onTabChange,
  onClose,
}: StreakWindowProps) {
  const [internalTab, setInternalTab] = useState<StreakTab>(initialTab)
  const [storedProgress, setStoredProgress] = useState<StoredProgress>(() => readStoredProgress())
  const [dateOverrideKey, setDateOverrideKey] = useState<string | null>(() => readDateOverrideKey())
  const sound = useSound()
  const [recentlyCollectedReward, setRecentlyCollectedReward] = useState<QuestId | null>(null)

  const activeTab = controlledTab ?? internalTab
  const today = useMemo(() => getEffectiveToday(dateOverrideKey), [dateOverrideKey])

  useEffect(() => {
    if (typeof window === 'undefined') return

    const syncFromStorage = () => {
      const latest = readStoredProgress()
      const latestDateOverride = readDateOverrideKey()
      setStoredProgress((previous) => (isSameProgress(previous, latest) ? previous : latest))
      setDateOverrideKey((previous) => (previous === latestDateOverride ? previous : latestDateOverride))
    }

    const onStorage = (event: StorageEvent) => {
      if (event.key && event.key !== STORAGE_KEY && event.key !== DATE_OVERRIDE_STORAGE_KEY) {
        return
      }

      syncFromStorage()
    }

    syncFromStorage()

    window.addEventListener('storage', onStorage)
    const syncIntervalId = window.setInterval(syncFromStorage, 1000)

    return () => {
      window.removeEventListener('storage', onStorage)
      window.clearInterval(syncIntervalId)
    }
  }, [])

  const plantedDateSet = useMemo(() => new Set(storedProgress.plantedDates), [storedProgress.plantedDates])

  const weekMarkers = useMemo(() => buildWeekMarkers(plantedDateSet, today), [plantedDateSet, today])

  const currentStreak = useMemo(() => computeCurrentStreak(plantedDateSet, today), [plantedDateSet, today])

  const quests = useMemo<Quest[]>(
    () => [
      {
        id: 'finishAllLevels',
        title: 'Finish all levels',
        target: 3,
        progress: Math.min(storedProgress.levelsCompleted, 3),
        icon: GOLD_DAISY_ICON_SVG,
        collected: storedProgress.collectedRewards.includes('finishAllLevels'),
      },
      {
        id: 'plantFiveFlowers',
        title: 'Plant 5 flowers',
        target: 5,
        progress: Math.min(storedProgress.flowersPlanted, 5),
        icon: GOLD_TULIP_ICON_SVG,
        collected: storedProgress.collectedRewards.includes('plantFiveFlowers'),
      },
      {
        id: 'getThreeDayStreak',
        title: 'Get a 3 day streak',
        target: 3,
        progress: Math.min(currentStreak, 3),
        icon: GOLD_ROSE_ICON_SVG,
        collected: storedProgress.collectedRewards.includes('getThreeDayStreak'),
      },
    ],
    [currentStreak, storedProgress.collectedRewards, storedProgress.flowersPlanted, storedProgress.levelsCompleted],
  )

  const handleTabSelect = (nextTab: StreakTab) => {
    sound?.playSfx('button')
    if (controlledTab === undefined) {
      setInternalTab(nextTab)
    }

    onTabChange?.(nextTab)
  }

  const handleCollectReward = (questId: QuestId) => {
    const quest = quests.find((entry) => entry.id === questId)
    if (!quest || quest.progress < quest.target || quest.collected) {
      return
    }

    sound?.playSfx('checkmark')

    setStoredProgress((previous) => {
      const latest = readStoredProgress()
      const base = isSameProgress(previous, latest) ? previous : latest
      const next: StoredProgress = {
        ...base,
        collectedRewards: [...new Set([...base.collectedRewards, questId])],
      }

      writeStoredProgress(next)
      return next
    })

    setRecentlyCollectedReward(questId)
  }

  useEffect(() => {
    if (!recentlyCollectedReward) {
      return
    }

    const timeoutId = window.setTimeout(() => {
      setRecentlyCollectedReward(null)
    }, 260)

    return () => {
      window.clearTimeout(timeoutId)
    }
  }, [recentlyCollectedReward])

  const resolvedStreaksContent = streaksContent ?? <StreakPanel currentStreak={currentStreak} markers={weekMarkers} />

  const resolvedAchievementsContent = achievementsContent ?? (
    <AchievementsPanel
      quests={quests}
      recentlyCollectedReward={recentlyCollectedReward}
      onCollectReward={handleCollectReward}
    />
  )

  return (
    <article
      className={cn(
        'relative mx-auto w-full max-w-76 overflow-visible rounded-[20px]',
        className,
      )}
      data-tab-state={activeTab}
      aria-label="Streak and achievements"
    >
      <div className="relative z-0 flex items-end" role="tablist" aria-label="Toggle progress section">
        <TabButton
          tab="streaks"
          label={streaksLabel}
          isActive={activeTab === 'streaks'}
          onTabSelect={handleTabSelect}
        />
        <TabButton
          tab="achievements"
          label={achievementsLabel}
          isActive={activeTab === 'achievements'}
          onTabSelect={handleTabSelect}
        />
      </div>

      <button
        type="button"
        aria-label="Close streak popup"
        className="absolute -right-1.75 top-6.75 z-30 h-8.75 w-8.75 cursor-pointer transition-transform hover:scale-105"
        onClick={() => { sound?.playSfx('closepopup'); onClose?.() }}
      >
        <img src={EXIT_BUTTON_SVG} alt="" className="h-8.75 w-8.75" aria-hidden="true" />
      </button>

      <StreakContentPanel
        activeTab={activeTab}
        streaksContent={resolvedStreaksContent}
        achievementsContent={resolvedAchievementsContent}
      />
    </article>
  )
}
