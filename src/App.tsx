import { useEffect, useState } from 'react'
import Intro from './components/dialogue'
import JournalGuide from './components/journal'
import { MusicToggleButton } from './components/SoundManager.tsx'
import { preloadSectionAssets } from './utils'

type AppScreen = 'intro' | 'guide'

const APP_SCREEN_STORAGE_KEY = 'petal-pen-app-screen-v1'
const GARDEN_ONBOARDING_STORAGE_KEY = 'petal-pen-garden-onboarding-v1'

const INTRO_SECTION_CRITICAL_ASSETS = [
  '/petal%20pen..svg',
  '/idle.svg',
  '/wink.svg',
  '/continue%20button.svg',
  '/back%20button.svg',
] as const

const GUIDE_SECTION_CRITICAL_ASSETS = [
  '/idle%20journal.svg',
  '/daisy%20card.svg',
  '/tulip%20card.svg',
  '/rose%20card.svg',
  '/lock.svg',
] as const

function readStoredAppScreen(): AppScreen {
  if (typeof window === 'undefined') {
    return 'intro'
  }

  const onboardingRaw = window.localStorage.getItem(GARDEN_ONBOARDING_STORAGE_KEY)
  const storedScreen = window.localStorage.getItem(APP_SCREEN_STORAGE_KEY)

  try {
    if (onboardingRaw) {
      const parsedOnboarding = JSON.parse(onboardingRaw) as { hasCompletedOnboarding?: unknown }

      // Completed onboarding should always return to the guide flow (JournalGuide resolves homescreen).
      if (parsedOnboarding.hasCompletedOnboarding === true) {
        return 'guide'
      }

      // If onboarding storage exists but is incomplete, resume in guide flow.
      return 'guide'
    }
  } catch {
    // Fall back to stored app screen below.
  }

  if (storedScreen === 'intro' || storedScreen === 'guide') {
    return storedScreen
  }

  return 'intro'
}

function writeStoredAppScreen(screen: AppScreen) {
  if (typeof window === 'undefined') {
    return
  }

  window.localStorage.setItem(APP_SCREEN_STORAGE_KEY, screen)
}

function App() {
  const [screen, setScreen] = useState<AppScreen>(() => readStoredAppScreen())

  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    return () => {
      document.body.style.overflow = previousOverflow
    }
  }, [])

  useEffect(() => {
    writeStoredAppScreen(screen)
  }, [screen])

  useEffect(() => {
    if (screen === 'intro') {
      preloadSectionAssets([...INTRO_SECTION_CRITICAL_ASSETS], [...GUIDE_SECTION_CRITICAL_ASSETS])
      return
    }

    preloadSectionAssets([...GUIDE_SECTION_CRITICAL_ASSETS], ['/step%201%20daisy.svg', '/step%202%20daisy.svg'])
  }, [screen])

  const handleFinishIntro = () => {
    preloadSectionAssets([...GUIDE_SECTION_CRITICAL_ASSETS], ['/step%201%20daisy.svg', '/step%202%20daisy.svg'])
    setScreen('guide')
  }

  const handleResetToIntro = () => {
    setScreen('intro')
  }

  return (
    <main
      className={
        screen === 'intro'
          ? 'flex h-screen items-center justify-center overflow-hidden bg-[#FFF6F3] px-4 py-4'
          : 'relative flex h-screen items-start justify-center overflow-hidden bg-[#FFF6F3] px-4 pb-10 pt-28.75 md:items-center md:py-4'
      }
    >
      <img
        src="/petal%20pen..svg"
        alt="petal pen logo"
        className="pointer-events-none fixed left-[30px] top-[30px] z-[60] h-11.25 w-14.25 select-none"
      />

      <MusicToggleButton />

      {screen === 'intro' ? <Intro onFinish={handleFinishIntro} /> : <JournalGuide onResetToIntro={handleResetToIntro} />}
    </main>
  )
}

export default App
