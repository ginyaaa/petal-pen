interface JournalActiveTabProps {
  label: string
  backgroundColor: string
  textColor: string
  tabId: string
  panelId: string
  onTabSelect: () => void
}

export default function JournalActiveTab({
  label,
  backgroundColor,
  textColor,
  tabId,
  panelId,
  onTabSelect,
}: JournalActiveTabProps) {
  return (
    <button
      type="button"
      role="tab"
      id={tabId}
      aria-controls={panelId}
      aria-selected={true}
      onClick={onTabSelect}
      className="relative h-29.25 w-12.25 cursor-pointer rounded-r-[20px]"
      style={{ backgroundColor }}
    >
      <span
        className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rotate-90 whitespace-nowrap text-[16px] leading-6.25 tracking-[1.5px]"
        style={{ color: textColor }}
      >
        {label}
      </span>
    </button>
  )
}