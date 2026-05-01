import { cn } from '../../utils'

interface FlowerGuideCardProps {
  flowerName: string
  level: string
  imageSrc: string
  isLocked: boolean
  onClick: () => void
}

export default function FlowerGuideCard({
  flowerName,
  level,
  imageSrc,
  isLocked,
  onClick,
}: FlowerGuideCardProps) {
  return (
    <button
      type="button"
      className="group flex cursor-pointer flex-col items-center"
      onClick={onClick}
      aria-label={isLocked ? `${flowerName} is locked` : `Open ${flowerName} tutorial`}
    >
      <div
        className="relative h-[189.75px] w-[145.48px] transition-transform duration-200 group-hover:-translate-y-1"
      >
        <img
          src={imageSrc}
          alt={flowerName}
          className={cn('h-full w-full rounded-[10px] object-cover', isLocked && 'opacity-40')}
        />
        {isLocked && (
          <div className="absolute inset-0 grid place-items-center rounded-[10px]">
            <img src="/lock.svg" alt="locked" className="h-[65.78px] w-[65.78px] opacity-100" />
          </div>
        )}
      </div>

      <span className="mt-1.5 text-[12px] leading-[25px] tracking-[1.5px] text-[#443014]">{level}</span>
    </button>
  )
}
