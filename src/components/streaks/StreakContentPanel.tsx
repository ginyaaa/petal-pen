import { type ReactNode } from 'react'
import { cn } from '../../utils'
import { type StreakTab } from '../../types'

export interface StreakContentPanelProps {
  activeTab: StreakTab
  streaksContent: ReactNode
  achievementsContent: ReactNode
}

export default function StreakContentPanel({
  activeTab,
  streaksContent,
  achievementsContent,
}: StreakContentPanelProps) {
  return (
    <div
      className={cn(
        'relative z-10 -mt-0.5 rounded-b-[20px] p-3.5',
        activeTab === 'streaks' ? 'bg-[#ebae57]' : 'bg-[#f7d684]',
      )}
    >
      <section
        id={`streak-window-panel-${activeTab}`}
        role="tabpanel"
        aria-labelledby={`streak-window-tab-${activeTab}`}
        className="relative min-h-90.5 rounded-[20px] bg-[#fef6f7] px-4 pb-4 max-[480px]:min-h-82.5"
      >
        {activeTab === 'streaks' ? streaksContent : achievementsContent}
      </section>
    </div>
  )
}
