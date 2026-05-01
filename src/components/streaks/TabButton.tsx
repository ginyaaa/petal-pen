import { type ButtonHTMLAttributes } from 'react'
import { cn } from '../../utils'
import { type StreakTab } from '../../types'

export interface TabButtonProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick' | 'role' | 'aria-selected'> {
  tab: StreakTab
  label: string
  isActive: boolean
  onTabSelect: (tab: StreakTab) => void
}

export default function TabButton({
  tab,
  label,
  isActive,
  onTabSelect,
  className,
  ...buttonProps
}: TabButtonProps) {
  const variantClasses =
    tab === 'streaks'
      ? 'border-[#c98d31] bg-[#EBAE57] text-[#A26510]'
      : 'border-[#d3b15d] bg-[#F7D684] text-[#B98B0C]'

  return (
    <button
      type="button"
      role="tab"
      aria-selected={isActive}
      aria-controls={`streak-window-panel-${tab}`}
      id={`streak-window-tab-${tab}`}
      className={cn(
        'relative z-0 cursor-pointer rounded-t-[20px] px-5 py-[9px] mb-[-3px] text-[16px] font-bold leading-[1.55] tracking-[1.5px] shadow-[0_-1px_0_rgba(255,255,255,0.28)_inset] transition-[transform,filter,box-shadow] duration-200 ease-out hover:scale-105 max-[480px]:px-[14px] max-[480px]:text-[14px]',
        variantClasses,
        className,
      )}
      onClick={() => onTabSelect(tab)}
      {...buttonProps}
    >
      {label}
    </button>
  )
}
