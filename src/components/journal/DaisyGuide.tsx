import { useEffect, useState } from 'react'
import JournalShell from './JournalShell'
import TabletTutorialFlipBook from './tablet/TabletTutorialFlipBook'

interface DaisyGuideProps {
  onFinishTutorial: () => void
  onBackToGuideIntro?: () => void
}

const DAISY_STEPS = [
  '/step%201%20daisy.svg',
  '/step%202%20daisy.svg',
  '/step%203%20daisy.svg',
  '/step%204%20daisy.svg',
  '/final%20daisy.svg',
] as const

export default function DaisyGuide({ onFinishTutorial, onBackToGuideIntro }: DaisyGuideProps) {
  const [isTabletLayout, setIsTabletLayout] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(min-width: 750px)').matches,
  )

  useEffect(() => {
    if (typeof window === 'undefined') {
      return
    }

    const mediaQuery = window.matchMedia('(min-width: 750px)')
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

  if (isTabletLayout) {
    return (
      <div className="flex justify-center">
        <TabletTutorialFlipBook
          flowerName="daisy"
          levelText="Lvl. 1"
          flowerCardSrc="/daisy%20card.svg"
          steps={DAISY_STEPS}
          finalAlt="final daisy step"
          onFinishTutorial={onFinishTutorial}
          onBackFromStart={onBackToGuideIntro}
        />
      </div>
    )
  }

  return (
    <JournalShell
      className="mx-auto w-full max-w-[310px]"
      innerClassName="px-2.5 pb-4.5 pt-3.5"
      scrollAreaClassName="pr-0"
      header={
        <div className="mx-auto flex flex-col items-center justify-center gap-0.5">
          <img src="/daisy%20icon.svg" alt="daisy icon" className="h-[44.85px] w-[44.85px]" />
          <span className="text-[12px] leading-6.25 tracking-[1.5px] text-[#443014]">Lvl. 1</span>
        </div>
      }
      headerClassName="pt-7.75"
      contentClassName="mt-15.25 pb-2"
    >
      <div className="mt-10 space-y-10">
        {DAISY_STEPS.map((stepSrc, index) => (
          <img
            key={stepSrc}
            src={stepSrc}
            alt={index === DAISY_STEPS.length - 1 ? 'final daisy step' : `daisy step ${index + 1}`}
            className="mx-auto w-full max-w-[310px] rounded-[14px]"
          />
        ))}

        <button
          type="button"
          className="mx-auto block h-12.75 w-44.5 cursor-pointer rounded-[20px] bg-[#B0CA7C] px-4 text-[10px] leading-6.25 tracking-[1.5px] text-[#443014] transition-colors duration-200 hover:bg-[#a0bb6f]"
          onClick={onFinishTutorial}
        >
          Finish Tutorial
        </button>
      </div>
    </JournalShell>
  )
}
