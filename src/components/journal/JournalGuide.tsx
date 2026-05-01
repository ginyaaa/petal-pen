import { useCallback, useEffect, useRef, useState } from 'react'
import { useSound } from '../SoundManager'
import { DaisyCongratsDialog, GardenUnlockedDialog } from '../onboarding'
import HomeScreen from '../homescreen'
import DaisyGuide from './DaisyGuide'
import GuideIntro from './GuideIntro'
import LockedFlowerPopup from './LockedFlowerPopup'
import { preloadSectionAssets } from '../../utils'

type JournalScreen =
  | 'guideIntro'
  | 'daisyGuide'
  | 'daisyCongrats'
  | 'gardenUnlocked'
  | 'gardenOnboarding'
  | 'homeScreen'

interface JournalGuideProps {
  onResetToIntro?: () => void
}

interface StoredProgress {
  plantedDates: string[]
  collectedRewards: string[]
  levelsCompleted: number
  flowersPlanted: number
}

const STORAGE_KEY = 'petal-pen-progress-v1'
const JOURNAL_SCREEN_STORAGE_KEY = 'petal-pen-journal-screen-v1'
const GARDEN_ONBOARDING_STORAGE_KEY = 'petal-pen-garden-onboarding-v1'

const GUIDE_INTRO_CRITICAL_ASSETS = ['/idle%20journal.svg', '/daisy%20card.svg', '/tulip%20card.svg', '/rose%20card.svg', '/lock.svg'] as const
const DAISY_GUIDE_CRITICAL_ASSETS = [
  '/daisy%20icon.svg',
  '/step%201%20daisy.svg',
  '/step%202%20daisy.svg',
  '/step%203%20daisy.svg',
  '/step%204%20daisy.svg',
  '/final%20daisy.svg',
] as const
const DAISY_CONGRATS_CRITICAL_ASSETS = ['/idle.svg', '/jump.svg', '/wink.svg', '/bloom.svg', '/continue%20button.svg', '/back%20button.svg'] as const
const GARDEN_UNLOCKED_CRITICAL_ASSETS = ['/idle.svg', '/jump.svg', '/wink.svg', '/bloom.svg', '/continue%20button.svg', '/back%20button.svg'] as const
const GARDEN_ONBOARDING_CRITICAL_ASSETS = [
  '/upload%20button.svg',
  '/garden.svg',
  '/journal%20button.svg',
  '/achievements%20button.svg',
  '/worry.svg',
  '/idle.svg',
  '/jump.svg',
  '/wink.svg',
  '/bloom.svg',
  '/idle%20journal.svg',
  '/daisy%20card.svg',
  '/tulip%20card.svg',
  '/rose%20card.svg',
  '/lock.svg',
  '/speech%20tail.svg',
  '/rain%20cloud.svg',
  '/photo%20upload.svg',
  '/edit%20button.svg',
  '/exit_button.svg',
  '/redo%20button.svg',
  '/example%20photo.jpg',
  '/drop_down.svg',
  '/continue%20button.svg',
  '/back%20button.svg',
] as const

const ONBOARDING_ENTRY_CRITICAL_ASSETS = [
  '/garden.svg',
  '/upload%20button.svg',
  '/journal%20button.svg',
  '/achievements%20button.svg',
  '/speech%20tail.svg',
  '/rain%20cloud.svg',
  '/exit_button.svg',
] as const

const HOME_SCREEN_ENTRY_CRITICAL_ASSETS = [
  '/garden.svg',
  '/upload%20button.svg',
  '/journal%20button.svg',
  '/achievements%20button.svg',
  '/speech%20tail.svg',
  '/rain%20cloud.svg',
  '/exit_button.svg',
  '/idle.svg',
  '/jump.svg',
  '/wink.svg',
  '/bloom.svg',
  '/worry.svg',
] as const

const STREAK_WARM_ASSETS = [
  '/streak%20icon.svg',
  '/didn%27t%20plant.svg',
  '/planted.svg',
  '/upcoming_date.svg',
  '/incomplete%20achievemebt.svg',
  '/completed%20achievement%20button.svg',
  '/checkmark.svg',
  '/gold%20daisy%20icon.svg',
  '/gold%20tulip%20icon.svg',
  '/gold%20rose%20icon.svg',
] as const

const SCREEN_CRITICAL_ASSETS: Record<JournalScreen, readonly string[]> = {
  guideIntro: GUIDE_INTRO_CRITICAL_ASSETS,
  daisyGuide: DAISY_GUIDE_CRITICAL_ASSETS,
  daisyCongrats: DAISY_CONGRATS_CRITICAL_ASSETS,
  gardenUnlocked: GARDEN_UNLOCKED_CRITICAL_ASSETS,
  gardenOnboarding: ONBOARDING_ENTRY_CRITICAL_ASSETS,
  homeScreen: HOME_SCREEN_ENTRY_CRITICAL_ASSETS,
}

const SCREEN_WARM_ASSETS: Record<JournalScreen, readonly string[]> = {
  guideIntro: DAISY_GUIDE_CRITICAL_ASSETS,
  daisyGuide: DAISY_CONGRATS_CRITICAL_ASSETS,
  daisyCongrats: GARDEN_UNLOCKED_CRITICAL_ASSETS,
  gardenUnlocked: GARDEN_ONBOARDING_CRITICAL_ASSETS,
  gardenOnboarding: [...GARDEN_ONBOARDING_CRITICAL_ASSETS, ...STREAK_WARM_ASSETS],
  homeScreen: STREAK_WARM_ASSETS,
}

function isJournalScreen(value: unknown): value is JournalScreen {
  return (
    value === 'guideIntro' ||
    value === 'daisyGuide' ||
    value === 'daisyCongrats' ||
    value === 'gardenUnlocked' ||
    value === 'gardenOnboarding' ||
    value === 'homeScreen'
  )
}

function readStoredJournalScreen(): JournalScreen {
  if (typeof window === 'undefined') {
    return 'guideIntro'
  }

  const hasCompletedOnboarding = readOnboardingCompletionStatus()
  if (hasCompletedOnboarding) {
    return 'homeScreen'
  }

  const raw = window.localStorage.getItem(JOURNAL_SCREEN_STORAGE_KEY)

  // If the user reloads while onboarding is active, restart at the onboarding home start frame.
  if (raw === 'gardenOnboarding' || raw === 'homeScreen') {
    return 'gardenOnboarding'
  }

  // Resume Daisy guide directly when refreshed on that tutorial.
  if (raw === 'daisyGuide') {
    return 'daisyGuide'
  }

  // Keep post-Daisy dialogue steps stable across refresh.
  if (raw === 'daisyCongrats' || raw === 'gardenUnlocked') {
    return raw
  }

  if (raw === 'guideIntro') {
    return 'guideIntro'
  }

  return 'guideIntro'
}

function writeStoredJournalScreen(screen: JournalScreen) {
  if (typeof window === 'undefined') {
    return
  }

  window.localStorage.setItem(JOURNAL_SCREEN_STORAGE_KEY, screen)
}

function normalizeCount(value: unknown) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 0
  }

  return Math.max(0, Math.floor(value))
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
        ? parsed.plantedDates.filter((value): value is string => typeof value === 'string')
        : [],
      collectedRewards: Array.isArray(parsed.collectedRewards)
        ? parsed.collectedRewards.filter((value): value is string => typeof value === 'string')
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

export default function JournalGuide({ onResetToIntro }: JournalGuideProps) {
  const [screen, setScreen] = useState<JournalScreen>(() => readStoredJournalScreen())
  const [, setProgress] = useState<StoredProgress>(() => readStoredProgress())
  const [isTulipUnlocked, setIsTulipUnlocked] = useState(() => readOnboardingCompletionStatus())
  const [lockedMessage, setLockedMessage] = useState<string | null>(null)
  const [isActiveScreenReady, setIsActiveScreenReady] = useState(true)
  const previousScreenRef = useRef<JournalScreen | null>(null)

  const handleResetToIntro = useCallback(() => {
    if (typeof window !== 'undefined') {
      window.history.replaceState({ journalSection: 'guideIntro' }, '')
    }

    setLockedMessage(null)
    setScreen('guideIntro')
    onResetToIntro?.()
  }, [onResetToIntro])

  const openHomeScreen = useCallback(() => {
    preloadSectionAssets([...GARDEN_ONBOARDING_CRITICAL_ASSETS], [...STREAK_WARM_ASSETS])

    if (typeof window !== 'undefined') {
      window.history.replaceState({ journalSection: 'homeScreen' }, '')
    }

    setScreen('homeScreen')
  }, [])


  useEffect(() => {
    if (typeof window === 'undefined') {
      return
    }

    window.history.replaceState({ journalSection: screen }, '')

    const syncFromStorage = () => {
      setProgress(readStoredProgress())

      const hasCompletedOnboarding = readOnboardingCompletionStatus()
      setIsTulipUnlocked(hasCompletedOnboarding)
      if (hasCompletedOnboarding) {
        setScreen('homeScreen')
      }
    }

    const onPopState = () => {
      setLockedMessage(null)
      const nextScreen = window.history.state?.journalSection
      setScreen(isJournalScreen(nextScreen) ? nextScreen : readStoredJournalScreen())
    }

    const onStorage = (event: StorageEvent) => {
      if (event.key && event.key !== STORAGE_KEY && event.key !== GARDEN_ONBOARDING_STORAGE_KEY) {
        return
      }

      syncFromStorage()
    }

    window.addEventListener('popstate', onPopState)
    window.addEventListener('storage', onStorage)

    return () => {
      window.removeEventListener('popstate', onPopState)
      window.removeEventListener('storage', onStorage)
    }
  }, [])

  useEffect(() => {
    writeStoredJournalScreen(screen)
  }, [screen])

  useEffect(() => {
    if (screen !== 'guideIntro') {
      return
    }

    setIsTulipUnlocked(readOnboardingCompletionStatus())
  }, [screen])

  useEffect(() => {
    const previousScreen = previousScreenRef.current
    previousScreenRef.current = screen

    const isHomeGardenTransition =
      (previousScreen === 'gardenOnboarding' && screen === 'homeScreen') ||
      (previousScreen === 'homeScreen' && screen === 'gardenOnboarding')

    const criticalAssets = SCREEN_CRITICAL_ASSETS[screen]
    const warmAssets = SCREEN_WARM_ASSETS[screen]

    preloadSectionAssets([...criticalAssets], [...warmAssets])

    if (!isHomeGardenTransition) {
      setIsActiveScreenReady(true)
    }
  }, [screen])

  const sound = useSound()

  const openDaisyGuide = () => {
    sound?.playSfx('button')
    preloadSectionAssets([...DAISY_GUIDE_CRITICAL_ASSETS], [...DAISY_CONGRATS_CRITICAL_ASSETS])

    if (typeof window !== 'undefined') {
      window.history.replaceState({ journalSection: 'daisyGuide' }, '')
    }

    setScreen('daisyGuide')
  }

  const backToGuideIntro = () => {
    sound?.playSfx('button')
    preloadSectionAssets([...GUIDE_INTRO_CRITICAL_ASSETS], [...DAISY_GUIDE_CRITICAL_ASSETS])

    if (typeof window !== 'undefined') {
      window.history.replaceState({ journalSection: 'guideIntro' }, '')
    }

    setScreen('guideIntro')
  }

  const completeDaisyTutorial = () => {
    sound?.playSfx('button')
    preloadSectionAssets([...DAISY_CONGRATS_CRITICAL_ASSETS], [...GARDEN_UNLOCKED_CRITICAL_ASSETS])

    setProgress((previous) => {
      const latest = readStoredProgress()
      const next: StoredProgress = {
        ...latest,
        levelsCompleted: Math.max(latest.levelsCompleted, previous.levelsCompleted, 1),
      }

      writeStoredProgress(next)
      return next
    })

    if (typeof window !== 'undefined') {
      window.history.replaceState({ journalSection: 'daisyCongrats' }, '')
    }

    setScreen('daisyCongrats')
  }

  const openTulipGuide = () => {
    sound?.playSfx('button')
    setLockedMessage(null)
  }

  const backToDaisyGuide = () => {
    sound?.playSfx('button')
    preloadSectionAssets([...DAISY_GUIDE_CRITICAL_ASSETS], [...DAISY_CONGRATS_CRITICAL_ASSETS])

    if (typeof window !== 'undefined') {
      window.history.replaceState({ journalSection: 'daisyGuide' }, '')
    }

    setScreen('daisyGuide')
  }

  const openGardenUnlockedDialog = () => {
    sound?.playSfx('button')
    preloadSectionAssets([...GARDEN_UNLOCKED_CRITICAL_ASSETS], [...GARDEN_ONBOARDING_CRITICAL_ASSETS])

    if (typeof window !== 'undefined') {
      window.history.replaceState({ journalSection: 'gardenUnlocked' }, '')
    }

    setScreen('gardenUnlocked')
  }

  const backToDaisyCongratsDialog = () => {
    sound?.playSfx('button')
    preloadSectionAssets([...DAISY_CONGRATS_CRITICAL_ASSETS], [...GARDEN_UNLOCKED_CRITICAL_ASSETS])

    if (typeof window !== 'undefined') {
      window.history.replaceState({ journalSection: 'daisyCongrats' }, '')
    }

    setScreen('daisyCongrats')
  }

  const openGardenOnboarding = () => {
    sound?.playSfx('button')
    preloadSectionAssets([...GARDEN_ONBOARDING_CRITICAL_ASSETS], [...STREAK_WARM_ASSETS])

    if (typeof window !== 'undefined') {
      window.history.replaceState({ journalSection: 'gardenOnboarding' }, '')
    }

    setScreen('gardenOnboarding')
  }

  if (!isActiveScreenReady) {
    return <div className="h-full w-full" aria-hidden="true" />
  }

  return (
    <>
      {screen === 'guideIntro' ? (
        <GuideIntro
          onOpenDaisyGuide={openDaisyGuide}
          onOpenTulipGuide={openTulipGuide}
          isTulipUnlocked={isTulipUnlocked}
          onOpenLockedFlower={() =>
            setLockedMessage("Don't worry! You'll be able to access this tutorial soon!")
          }
        />
      ) : null}

      {screen === 'daisyGuide' ? (
        <DaisyGuide onFinishTutorial={completeDaisyTutorial} onBackToGuideIntro={backToGuideIntro} />
      ) : null}

      {screen === 'daisyCongrats' ? (
        <DaisyCongratsDialog onContinue={openGardenUnlockedDialog} onBack={backToDaisyGuide} />
      ) : null}

      {screen === 'gardenUnlocked' ? (
        <GardenUnlockedDialog onContinue={openGardenOnboarding} onBack={backToDaisyCongratsDialog} />
      ) : null}

      {screen === 'gardenOnboarding' || screen === 'homeScreen' ? (
        <HomeScreen
          onResetToIntro={handleResetToIntro}
          onOnboardingComplete={screen === 'gardenOnboarding' ? openHomeScreen : undefined}
        />
      ) : null}

      {lockedMessage && (
        <LockedFlowerPopup
          message={lockedMessage}
          onClose={() => { sound?.playSfx('closepopup'); setLockedMessage(null) }}
        />
      )}
    </>
  )
}
