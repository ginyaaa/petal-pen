import TabletJournalBook, { type TabletBookTab } from './TabletJournalBook'

interface TabletGuideIntroProps {
  onOpenDaisyGuide: () => void
  onOpenTulipGuide: () => void
  onOpenRoseGuide?: () => void
  isTulipUnlocked: boolean
  isRoseUnlocked?: boolean
  onOpenLockedFlower: (flowerName: string) => void
  showLevelLeadIn?: boolean
  tabs?: TabletBookTab[]
  onClose?: () => void
  loadingLabel?: string
  showBackButton?: boolean
  showContinueButton?: boolean
  disableBackButton?: boolean
  disableContinueButton?: boolean
  onBack?: () => void
  onContinue?: () => void
}

interface GuideCardTileProps {
  level: string
  flowerName: 'Daisy' | 'Tulip' | 'Rose'
  imageSrc: string
  isLocked: boolean
  onClick: () => void
}

function GuideCardTile({ level, flowerName, imageSrc, isLocked, onClick }: GuideCardTileProps) {
  return (
    <button
      type="button"
      className="group flex w-fit cursor-pointer flex-col items-center px-1 py-1 text-center"
      onClick={onClick}
      aria-label={isLocked ? `${flowerName} is locked` : `Open ${flowerName} tutorial`}
    >
      <span className="relative h-[125.24px] w-[96.02px] transition-transform duration-200 group-hover:-translate-y-0.5">
        <img
          src={imageSrc}
          alt={flowerName}
          className={`h-full w-full rounded-[10px] object-cover ${isLocked ? 'opacity-45' : ''}`}
        />
        {isLocked ? (
          <span className="absolute inset-0 grid place-items-center rounded-[10px]">
            <img src="/lock.svg" alt="locked" className="h-[43.42px] w-[43.42px]" />
          </span>
        ) : null}
      </span>

      <span className="mt-1 text-[12px] leading-[25px] tracking-[1.5px] text-[#443014]">{level}</span>
    </button>
  )
}

export default function TabletGuideIntro({
  onOpenDaisyGuide,
  onOpenTulipGuide,
  onOpenRoseGuide,
  isTulipUnlocked,
  isRoseUnlocked = false,
  onOpenLockedFlower,
  showLevelLeadIn = true,
  tabs,
  onClose,
  loadingLabel,
  showBackButton = false,
  showContinueButton = false,
  disableBackButton = true,
  disableContinueButton = false,
  onBack,
  onContinue,
}: TabletGuideIntroProps) {
  const leftPage = (
    <div className="flex h-full flex-col items-center justify-center gap-5 px-3">
      <img src="/tablet%20journal.svg" alt="journal mascot" className="h-[62px] w-[48px]" />
      <p className="text-center text-[12px] leading-[25px] tracking-[1.5px] text-[#443014]">
        {loadingLabel
          ? loadingLabel
          : showLevelLeadIn
            ? "Lets begin with level 1! Don't forget to connect your lines when drawing and grab a pencil and paper to follow along!"
            : "Once you get the hang of the tutorials, try to draw the flowers without them!"}
      </p>
    </div>
  )

  const rightPage = loadingLabel ? null : (
    <div className="flex h-full flex-col items-center">
      <h2 className="mt-[26px] text-center text-[18px] leading-[25px] tracking-[1.5px] text-[#443014]">Guide</h2>

      <div className="mt-[30px] flex flex-1 flex-col items-center justify-start">
        <GuideCardTile
          level="Lvl. 1"
          flowerName="Daisy"
          imageSrc="/daisy%20card.svg"
          isLocked={false}
          onClick={onOpenDaisyGuide}
        />

        <div className="mt-1.5 flex items-start justify-center gap-2">
          <GuideCardTile
            level="Lvl. 2"
            flowerName="Tulip"
            imageSrc="/tulip%20card.svg"
            isLocked={!isTulipUnlocked}
            onClick={isTulipUnlocked ? onOpenTulipGuide : () => onOpenLockedFlower('Tulip')}
          />
          <GuideCardTile
            level="Lvl. 3"
            flowerName="Rose"
            imageSrc="/rose%20card.svg"
            isLocked={!isRoseUnlocked}
            onClick={
              isRoseUnlocked
                ? (onOpenRoseGuide ?? (() => onOpenLockedFlower('Rose')))
                : () => onOpenLockedFlower('Rose')
            }
          />
        </div>
      </div>
    </div>
  )

  return (
    <TabletJournalBook
      leftPage={leftPage}
      rightPage={rightPage}
      tabs={tabs}
      onClose={onClose}
      showBackButton={showBackButton}
      showContinueButton={showContinueButton}
      disableBackButton={disableBackButton}
      disableContinueButton={disableContinueButton}
      onBack={onBack}
      onContinue={onContinue}
    />
  )
}
