import { type ReactNode, type RefObject } from 'react'
import { cn } from '../../utils'

interface JournalShellProps {
  header: ReactNode
  children: ReactNode
  className?: string
  innerClassName?: string
  scrollAreaClassName?: string
  headerClassName?: string
  contentClassName?: string
  scrollContainerRef?: RefObject<HTMLDivElement | null>
}

export default function JournalShell({
  header,
  children,
  className,
  innerClassName,
  scrollAreaClassName,
  headerClassName,
  contentClassName,
  scrollContainerRef,
}: JournalShellProps) {
  return (
    <article
      className={cn(
        'h-[calc(100dvh-155px)] max-h-160 w-full max-w-87.75 rounded-[20px] bg-[#8E7046] px-4.75 pb-5.5 pt-5.5 shadow-[0_16px_30px_rgba(68,48,20,0.24)] md:h-205.25',
        className,
      )}
    >
      <div className={cn('flex h-full flex-col overflow-hidden rounded-[20px] bg-[#FFF6F3] px-3.5 pb-4.5 pt-3.5', innerClassName)}>
        <div ref={scrollContainerRef} className={cn('flex-1 overflow-y-auto pr-1', scrollAreaClassName)}>
          <div className={cn('flex justify-center text-center', headerClassName)}>
            {header}
          </div>

          <div className={contentClassName}>
            {children}
          </div>
        </div>
      </div>
    </article>
  )
}
