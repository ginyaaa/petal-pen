import { cn } from '../../utils'

interface CertificateProps {
  playerName: string
  firstFlowerImageUrl: string | null
  onContinue: () => void
  className?: string
  showContinueButton?: boolean
}

export default function Certificate({
  playerName,
  firstFlowerImageUrl,
  onContinue,
  className,
  showContinueButton = true,
}: CertificateProps) {
  return (
    <section className={cn('relative h-118 w-76.5', className)} aria-label="certificate">
      <div className="absolute inset-x-0 top-17 h-102.5 rounded-[20px] bg-[#FFE5A3]" />

      <img
        src="/bloom.svg"
        alt="bloom mascot"
        className="absolute right-5.5 top-2.5 h-19.75 w-18.75 object-contain"
      />

      <p className="absolute left-1/2 top-29.5 z-10 w-65.5 -translate-x-1/2 text-center text-[12px] leading-6.25 tracking-[1.5px] text-[#443014]">
        Congratulations {playerName} on planting your first flower!
      </p>

      <div className="absolute left-1/2 top-43.5 z-10 h-53.5 w-65.5 -translate-x-1/2 overflow-hidden rounded-[20px] bg-[#FEF6F7]">
        {firstFlowerImageUrl ? (
          <img
            src={firstFlowerImageUrl}
            alt="first planted flower"
            className="h-full w-full object-contain"
          />
        ) : null}
      </div>

      <p className="absolute left-1/2 top-99.5 z-10 w-65.5 -translate-x-1/2 text-center text-[10px] leading-7.5 tracking-[1.75px] text-[#443014]">
        This is one of the prettiest,
        <br />
        happiest little flowers ever!
      </p>

      {showContinueButton ? (
        <button
          type="button"
          onClick={onContinue}
          aria-label="continue"
          className="absolute right-0 top-113.75 h-11.25 w-11.75 cursor-pointer transition-transform hover:scale-105"
        >
          <img src="/continue%20button.svg" alt="" aria-hidden="true" className="h-full w-full" />
        </button>
      ) : null}
    </section>
  )
}
