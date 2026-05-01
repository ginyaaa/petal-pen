import { forwardRef, useMemo, useRef, useState } from 'react'
import HTMLFlipBook from 'react-pageflip'
import TabletJournalBook from './TabletJournalBook'
import TabletJournalWindowLayout from './TabletJournalWindowLayout'

type JournalTab = 'guide' | 'uploads' | 'badges'

interface TabletTutorialFlipBookProps {
  flowerName: string
  levelText: string
  flowerCardSrc: string
  steps: readonly string[]
  finalAlt: string
  onFinishTutorial: () => void
  onBackFromStart?: () => void
  showWindowChrome?: boolean
  activeTab?: JournalTab
  onTabSelect?: (tab: JournalTab) => void
  onClose?: () => void
}

interface TutorialPage {
  id: string
  kind: 'cover' | 'step' | 'blank'
  imageSrc?: string
  alt?: string
  isLastStep?: boolean
}

interface FlipPageProps {
  side: 'left' | 'right'
  children: React.ReactNode
}

const FlipPage = forwardRef<HTMLDivElement, FlipPageProps>(function FlipPage({ side, children }, ref) {
  return (
    <div ref={ref} className="h-[508px] w-[354.5px] bg-[#FFF6F3]">
      <div className="flex h-full w-full">
        <div
          className={`h-full w-[329px] overflow-hidden px-6 py-7 ${
            side === 'left' ? 'mr-auto rounded-l-[20px]' : 'ml-auto rounded-r-[20px]'
          }`}
        >
          {children}
        </div>
      </div>
    </div>
  )
})

const FlipBook = HTMLFlipBook as unknown as React.ComponentType<any>

export default function TabletTutorialFlipBook({
  flowerName,
  levelText,
  flowerCardSrc,
  steps,
  finalAlt,
  onFinishTutorial,
  onBackFromStart,
  showWindowChrome = false,
  activeTab = 'guide',
  onTabSelect,
  onClose,
}: TabletTutorialFlipBookProps) {
  const bookRef = useRef<any>(null)
  const [spreadIndex, setSpreadIndex] = useState(0)

  const pages = useMemo(() => {
    const tutorialPages: TutorialPage[] = [
      {
        id: 'cover',
        kind: 'cover',
      },
      ...steps.map((stepSrc, index) => ({
        id: stepSrc,
        kind: 'step' as const,
        imageSrc: stepSrc,
        alt: index === steps.length - 1 ? finalAlt : `${flowerName} step ${index + 1}`,
        isLastStep: index === steps.length - 1,
      })),
    ]

    if (tutorialPages.length % 2 !== 0) {
      tutorialPages.push({ id: 'blank', kind: 'blank' })
    }

    return tutorialPages
  }, [steps, flowerName, finalAlt])

  const spreadCount = Math.max(1, Math.ceil(pages.length / 2))
  const canGoBack = spreadIndex > 0
  const canGoForward = spreadIndex < spreadCount - 1

  const firstPageOfSpread = pages[spreadIndex * 2]
  const secondPageOfSpread = pages[spreadIndex * 2 + 1]
  const isFinishSpread = Boolean(firstPageOfSpread?.isLastStep || secondPageOfSpread?.isLastStep)

  const goToSpread = (nextSpread: number) => {
    const clampedSpread = Math.max(0, Math.min(nextSpread, spreadCount - 1))
    const api = bookRef.current?.pageFlip?.()

    if (clampedSpread > spreadIndex) {
      api?.flipNext()
      return
    }

    if (clampedSpread < spreadIndex) {
      api?.flipPrev()
    }
  }

  const centerContent = (
    <FlipBook
      ref={bookRef}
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
        setSpreadIndex(Math.floor((event?.data ?? 0) / 2))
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
      {pages.map((page, index) => {
        const side = index % 2 === 0 ? 'left' : 'right'
        const isRoseFinalStep = flowerName === 'rose' && page.kind === 'step' && page.isLastStep
        const isRoseFinalMessagePage =
          flowerName === 'rose' &&
          page.kind === 'blank' &&
          side === 'right' &&
          pages[index - 1]?.kind === 'step' &&
          pages[index - 1]?.isLastStep

        return (
          <FlipPage key={page.id} side={side}>
            {page.kind === 'cover' ? (
              <div className="flex h-full flex-col items-center justify-center gap-4">
                <img src={flowerCardSrc} alt={`${flowerName} card`} className="h-[125.24px] w-[96.02px] rounded-[10px]" />
                <p className="text-center text-[12px] leading-[25px] tracking-[1.5px] text-[#443014]">{levelText}</p>
              </div>
            ) : null}

            {page.kind === 'step' ? (
              <div className="flex h-full -translate-y-5 items-center justify-center">
                <div className="relative flex w-[219.65px] items-center justify-center">
                  <img src={page.imageSrc} alt={page.alt} className="max-h-[360px] w-[219.65px] rounded-[14px] object-contain" />

                  {page.isLastStep && !isRoseFinalStep ? (
                    <button
                      type="button"
                      className="absolute left-1/2 top-full mt-5 h-[51px] w-[178px] -translate-x-1/2 cursor-pointer rounded-[20px] bg-[#B0CA7C] text-[10px] leading-[25px] tracking-[1.5px] text-[#443014] transition-colors hover:bg-[#a0bb6f]"
                      onClick={onFinishTutorial}
                    >
                      Finish Tutorial
                    </button>
                  ) : null}
                </div>
              </div>
            ) : null}

            {isRoseFinalMessagePage ? (
              <div className="relative h-full w-full text-[#443014]">
                <img
                  src="/rose%20last.svg"
                  alt="rose level icons"
                  className="mx-auto mt-4 h-8 w-[145px] object-contain"
                />

                <p className="mx-auto mt-34 max-w-[210px] text-center text-[12px] leading-6.25 tracking-[1.5px]">
                  You've reached the end of the tutorials!
                  <br />
                  :)
                </p>

                <button
                  type="button"
                  className="absolute bottom-6 left-1/2 h-[51px] w-[178px] -translate-x-1/2 cursor-pointer rounded-[20px] bg-[#B0CA7C] text-[10px] leading-6.25 tracking-[1.5px] transition-colors hover:bg-[#a0bb6f]"
                  onClick={onFinishTutorial}
                >
                  Finish Tutorial
                </button>
              </div>
            ) : null}
          </FlipPage>
        )
      })}
    </FlipBook>
  )

  if (showWindowChrome && onTabSelect && onClose) {
    return (
      <TabletJournalWindowLayout
        activeTab={activeTab}
        onTabSelect={onTabSelect}
        onClose={onClose}
        centerContent={centerContent}
        showBackButton={canGoBack}
        showContinueButton={!isFinishSpread}
        disableBackButton={!canGoBack}
        disableContinueButton={!canGoForward}
        onBack={() => {
          if (canGoBack) {
            goToSpread(spreadIndex - 1)
            return
          }

          onBackFromStart?.()
        }}
        onContinue={() => goToSpread(spreadIndex + 1)}
      />
    )
  }

  return (
    <TabletJournalBook
      centerContent={centerContent}
      showBackButton={canGoBack}
      showContinueButton={!isFinishSpread}
      disableBackButton={!canGoBack}
      disableContinueButton={!canGoForward}
      onBack={() => {
        if (canGoBack) {
          goToSpread(spreadIndex - 1)
          return
        }

        onBackFromStart?.()
      }}
      onContinue={() => goToSpread(spreadIndex + 1)}
    />
  )
}
