import type { ReactNode } from 'react'
import TabletJournalBook, { type TabletBookTab } from './TabletJournalBook'

type JournalTab = 'guide' | 'uploads' | 'badges'

interface TabletJournalWindowLayoutProps {
  activeTab: JournalTab
  onTabSelect: (tab: JournalTab) => void
  onClose: () => void
  leftPage?: ReactNode
  rightPage?: ReactNode
  centerContent?: ReactNode
  showBackButton?: boolean
  showContinueButton?: boolean
  disableBackButton?: boolean
  disableContinueButton?: boolean
  onBack?: () => void
  onContinue?: () => void
}

const TAB_THEME: Record<JournalTab, { label: string; backgroundColor: string; textColor: string }> = {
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

const TAB_ORDER: readonly JournalTab[] = ['guide', 'uploads', 'badges'] as const

export default function TabletJournalWindowLayout({
  activeTab,
  onTabSelect,
  onClose,
  leftPage,
  rightPage,
  centerContent,
  showBackButton,
  showContinueButton,
  disableBackButton,
  disableContinueButton,
  onBack,
  onContinue,
}: TabletJournalWindowLayoutProps) {
  const tabs: TabletBookTab[] = TAB_ORDER.map((tab) => ({
    id: tab,
    label: TAB_THEME[tab].label,
    backgroundColor: TAB_THEME[tab].backgroundColor,
    textColor: TAB_THEME[tab].textColor,
    isActive: tab === activeTab,
    onSelect: () => onTabSelect(tab),
  }))

  return (
    <TabletJournalBook
      leftPage={leftPage}
      rightPage={rightPage}
      centerContent={centerContent}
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
