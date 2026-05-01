import type { ReactNode } from 'react'
import { cn } from '../../../utils'
import JournalActiveTab from '../JournalActiveTab'
import JournalInactiveTab from '../JournalInactiveTab'
import { useSound } from '../../SoundManager'

export interface TabletBookTab {
  id: string
  label: string
  backgroundColor: string
  textColor: string
  isActive: boolean
  onSelect: () => void
}

interface TabletJournalBookProps {
  leftPage?: ReactNode
  rightPage?: ReactNode
  centerContent?: ReactNode
  tabs?: TabletBookTab[]
  onClose?: () => void
  showBackButton?: boolean
  showContinueButton?: boolean
  disableBackButton?: boolean
  disableContinueButton?: boolean
  onBack?: () => void
  onContinue?: () => void
  className?: string
}

export default function TabletJournalBook({
  leftPage,
  rightPage,
  centerContent,
  tabs,
  onClose,
  showBackButton = false,
  showContinueButton = false,
  disableBackButton = false,
  disableContinueButton = false,
  onBack,
  onContinue,
  className,
}: TabletJournalBookProps) {
  const sound = useSound()

  const handleBack = () => {
    sound?.playSfx('pageflip')
    onBack?.()
  }

  const handleClose = () => {
    sound?.playSfx('closepopup')
    onClose?.()
  }

  const handleContinue = () => {
    sound?.playSfx('pageflip')
    onContinue?.()
  }
  return (
    <div className={cn('relative w-fit', className)}>
      <article
        className="relative h-[551px] w-[749px] rounded-[20px] bg-[#8E7046]"
        aria-label="tablet journal"
      >
        <div className="pointer-events-none absolute left-1/2 top-1/2 z-50 h-[570px] w-[51px] -translate-x-1/2 -translate-y-1/2 rounded-[20px] bg-[#8E7046]" />

        <section className="absolute left-[20px] top-[21px] z-10 h-[508px] w-[329px] overflow-hidden rounded-l-[20px] bg-[#FFF6F3] px-5 py-6">
          {leftPage}
        </section>

        <section className="absolute right-[20px] top-[21px] z-10 h-[508px] w-[329px] overflow-hidden rounded-r-[20px] bg-[#FFF6F3] px-5 py-6">
          {rightPage}
        </section>

        {centerContent ? (
          <div className="absolute left-[20px] top-[21px] z-20 h-[508px] w-[709px] overflow-hidden rounded-[20px]">
            {centerContent}
          </div>
        ) : null}

        {showBackButton ? (
          <button
            type="button"
            onClick={handleBack}
            disabled={disableBackButton}
            className="absolute bottom-8 left-[10px] z-40 h-[39px] w-[87px] cursor-pointer transition-transform hover:scale-[1.03] disabled:cursor-default disabled:opacity-40"
            aria-label="previous tutorial spread"
          >
            <img src="/back%20button.svg" alt="" aria-hidden="true" className="h-full w-full" />
          </button>
        ) : null}

        {showContinueButton ? (
          <button
            type="button"
            onClick={handleContinue}
            disabled={disableContinueButton}
            className="absolute bottom-8 right-[10px] z-40 h-[39px] w-[87px] cursor-pointer transition-transform hover:scale-[1.03] disabled:cursor-default disabled:opacity-40"
            aria-label="next tutorial spread"
          >
            <img src="/continue%20button.svg" alt="" aria-hidden="true" className="h-full w-full" />
          </button>
        ) : null}
      </article>

      {onClose ? (
        <button
          type="button"
          onClick={handleClose}
          aria-label="close journal"
          className="absolute -right-[12px] -top-[14px] z-40 h-[43px] w-[36px] cursor-pointer transition-transform hover:scale-105"
        >
          <img src="/exit_button.svg" alt="" aria-hidden="true" className="h-full w-full" />
        </button>
      ) : null}

      {tabs?.length ? (
        <div
          className="pointer-events-none absolute left-full top-[122px] z-40 flex flex-col items-start"
          role="tablist"
          aria-label="journal sections"
        >
          {tabs.map((tab) => {
            const tabId = `tablet-journal-tab-${tab.id}`
            const panelId = `tablet-journal-panel-${tab.id}`

            return (
              <div
                key={tab.id}
                className={cn('pointer-events-auto transition-transform', tab.isActive ? '-translate-x-5' : 'translate-x-0')}
              >
                {tab.isActive ? (
                  <JournalActiveTab
                    label={tab.label}
                    backgroundColor={tab.backgroundColor}
                    textColor={tab.textColor}
                    tabId={tabId}
                    panelId={panelId}
                    onTabSelect={tab.onSelect}
                  />
                ) : (
                  <JournalInactiveTab
                    label={tab.label}
                    backgroundColor={tab.backgroundColor}
                    textColor={tab.textColor}
                    tabId={tabId}
                    panelId={panelId}
                    onTabSelect={tab.onSelect}
                  />
                )}
              </div>
            )
          })}
        </div>
      ) : null}
    </div>
  )
}
