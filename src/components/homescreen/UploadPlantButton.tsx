import { useEffect } from 'react'
import { cn, preloadSectionAssets } from '../../utils'

const UPLOAD_BUTTON_SVG = '/upload%20button.svg'

interface UploadPlantButtonProps {
  planted: boolean
  onClick: () => void
  className?: string
}

export default function UploadPlantButton({ planted, onClick, className }: UploadPlantButtonProps) {
  const label = planted ? 'Plant!' : 'Upload'

  useEffect(() => {
    preloadSectionAssets([UPLOAD_BUTTON_SVG])
  }, [])

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={cn(
        'relative grid cursor-pointer place-items-center transition-transform hover:scale-105 active:scale-95',
        className,
      )}
    >
      <img
        src={UPLOAD_BUTTON_SVG}
        alt=""
        aria-hidden="true"
        loading="eager"
        fetchPriority="high"
        decoding="sync"
        className="pointer-events-none absolute h-0 w-0 opacity-0"
      />

      <span
        aria-hidden="true"
        className="absolute inset-0"
        style={{
          backgroundColor: planted ? '#AFDB57' : '#FFB9BD',
          WebkitMaskImage: `url(${UPLOAD_BUTTON_SVG})`,
          maskImage: `url(${UPLOAD_BUTTON_SVG})`,
          WebkitMaskSize: '100% 100%',
          maskSize: '100% 100%',
          WebkitMaskPosition: 'center',
          maskPosition: 'center',
          WebkitMaskRepeat: 'no-repeat',
          maskRepeat: 'no-repeat',
        }}
      />
      <span className="relative z-10 text-[12px] tracking-[1.5px] text-[#443014] md:text-[16px]">{label}</span>
    </button>
  )
}
