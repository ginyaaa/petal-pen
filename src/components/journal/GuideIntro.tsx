import { useEffect, useState } from 'react'
import JournalShell from './JournalShell'
import FlowerGuideCard from './FlowerGuideCard'
import TabletGuideIntro from './tablet/TabletGuideIntro'

interface GuideIntroProps {
  onOpenDaisyGuide: () => void
  onOpenTulipGuide: () => void
  onOpenRoseGuide?: () => void
  isTulipUnlocked: boolean
  isRoseUnlocked?: boolean
  onOpenLockedFlower: (flowerName: string) => void
}

interface GuideIntroContentProps extends GuideIntroProps {
  showLevelLeadIn?: boolean
}

export function GuideIntroContent({
  onOpenDaisyGuide,
  onOpenTulipGuide,
  onOpenRoseGuide,
  isTulipUnlocked,
  isRoseUnlocked = false,
  onOpenLockedFlower,
  showLevelLeadIn = true,
}: GuideIntroContentProps) {
  return (
    <>
      <div className="mx-auto flex w-full max-w-72.5 flex-col items-center gap-2.5">
        <img src="/idle%20journal.svg" alt="journal mascot" className="mt-7.5 h-12 w-[38px]" />
        <p className="text-center text-[12px] leading-6.25 tracking-[1.5px] text-[#443014]">
          {showLevelLeadIn
            ? 'Lets begin with level 1! Don\'t forget to connect your lines when drawing and grab a pencil and paper to follow along!'
            : 'Once you get the hang of the tutorials, try to draw the flowers without them!'}
        </p>
      </div>

      <div className="mx-auto mt-19 flex w-full flex-col items-center gap-8.5 pb-2">
        <FlowerGuideCard
          flowerName="Daisy"
          level="Lvl. 1"
          imageSrc="/daisy%20card.svg"
          isLocked={false}
          onClick={onOpenDaisyGuide}
        />
        <FlowerGuideCard
          flowerName="Tulip"
          level="Lvl. 2"
          imageSrc="/tulip%20card.svg"
          isLocked={!isTulipUnlocked}
          onClick={isTulipUnlocked ? onOpenTulipGuide : () => onOpenLockedFlower('Tulip')}
        />
        <FlowerGuideCard
          flowerName="Rose"
          level="Lvl. 3"
          imageSrc="/rose%20card.svg"
          isLocked={!isRoseUnlocked}
          onClick={isRoseUnlocked ? (onOpenRoseGuide ?? (() => onOpenLockedFlower('Rose'))) : () => onOpenLockedFlower('Rose')}
        />
      </div>
    </>
  )
}

export default function GuideIntro({
  onOpenDaisyGuide,
  onOpenTulipGuide,
  onOpenRoseGuide,
  isTulipUnlocked,
  isRoseUnlocked = false,
  onOpenLockedFlower,
}: GuideIntroProps) {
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
        <TabletGuideIntro
          onOpenDaisyGuide={onOpenDaisyGuide}
          onOpenTulipGuide={onOpenTulipGuide}
          onOpenRoseGuide={onOpenRoseGuide}
          isTulipUnlocked={isTulipUnlocked}
          isRoseUnlocked={isRoseUnlocked}
          onOpenLockedFlower={onOpenLockedFlower}
          showBackButton={false}
          showContinueButton={false}
        />
      </div>
    )
  }

  return (
    <JournalShell
      className="mx-auto w-full max-w-72.5"
      innerClassName="px-2.5 pb-4.5 pt-3.5"
      scrollAreaClassName="pr-0"
      header={<h2 className="text-[20px] leading-6.25 tracking-[1.5px] text-[#5A4220]">Guide</h2>}
      headerClassName="pt-7.75"
      contentClassName="mt-15.25 pb-2"
    >
      <GuideIntroContent
        onOpenDaisyGuide={onOpenDaisyGuide}
        onOpenTulipGuide={onOpenTulipGuide}
        onOpenRoseGuide={onOpenRoseGuide}
        isTulipUnlocked={isTulipUnlocked}
        isRoseUnlocked={isRoseUnlocked}
        onOpenLockedFlower={onOpenLockedFlower}
      />
    </JournalShell>
  )
}
