import { type ReactNode, type Ref } from 'react'
import { cn } from '../../utils'
import NameField from './NameField'

type MascotType = 'image' | 'icon' | 'button'
type ActionLayout = 'single' | 'double' | 'none'
type ActionStyle = 'triangle' | 'text'

const DEFAULT_CONTINUE_BUTTON_IMAGE = '/continue%20button.svg'
const DEFAULT_BACK_BUTTON_IMAGE = '/back%20button.svg'

export interface MascotPopupDialogProps {
  className?: string
  title?: ReactNode
  description?: ReactNode
  content?: ReactNode
  mascotType?: MascotType
  mascotImageSrc?: string
  mascotImageAlt?: string
  mascotIcon?: ReactNode
  mascotButtonLabel?: string
  onMascotButtonClick?: () => void
  showNameField?: boolean
  nameValue?: string
  namePlaceholder?: string
  onNameChange?: (value: string) => void
  nameFieldHasError?: boolean
  nameFieldErrorText?: string
  nameFieldContainerRef?: Ref<HTMLDivElement>
  nameFieldErrorRef?: Ref<HTMLParagraphElement>
  primaryButtonText?: string
  secondaryButtonText?: string
  onPrimaryClick?: () => void
  onSecondaryClick?: () => void
  actionLayout?: ActionLayout
  actionStyle?: ActionStyle
  primaryButtonImageSrc?: string
  secondaryButtonImageSrc?: string
  textTopClassName?: string
  nameFieldTopClassName?: string
}

function mascotView({
  mascotType,
  mascotImageSrc,
  mascotImageAlt,
  mascotIcon,
  mascotButtonLabel,
  onMascotButtonClick,
}: Pick<
  MascotPopupDialogProps,
  'mascotType' | 'mascotImageSrc' | 'mascotImageAlt' | 'mascotIcon' | 'mascotButtonLabel' | 'onMascotButtonClick'
>) {
  if (mascotType === 'button') {
    return (
      <button
        type="button"
        onClick={onMascotButtonClick}
        className="grid h-22.75 w-18 place-items-center rounded-full bg-[#f7d684] p-2 shadow-[0_4px_0_rgba(127,166,49,0.35)]"
      >
        <span className="text-[10px] tracking-[1px] text-[#664926]">{mascotButtonLabel ?? 'Mascot'}</span>
      </button>
    )
  }

  if (mascotType === 'icon') {
    return <div className="grid h-22.75 w-18 place-items-center">{mascotIcon}</div>
  }

  const resolvedMascotImageSrc = mascotImageSrc ?? '/idle.svg'
  const isJumpMascot = resolvedMascotImageSrc.endsWith('/jump.svg')

  return (
    <img
      src={resolvedMascotImageSrc}
      alt={mascotImageAlt ?? 'mascot'}
      className={isJumpMascot ? 'h-26.75 w-18.75 object-contain' : 'h-22.75 w-18 object-contain'}
    />
  )
}

function TriangleButton({
  imageSrc,
  label,
  onClick,
}: {
  imageSrc: string
  label: string
  onClick?: () => void
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="h-11.25 w-11.75 cursor-pointer transition-transform hover:scale-105"
    >
      <img src={imageSrc} alt="" aria-hidden="true" className="h-11.25 w-11.75" />
    </button>
  )
}

export default function MascotPopupDialog({
  className,
  title,
  description,
  content,
  mascotType = 'image',
  mascotImageSrc,
  mascotImageAlt,
  mascotIcon,
  mascotButtonLabel,
  onMascotButtonClick,
  showNameField = false,
  nameValue = '',
  namePlaceholder = 'Enter your name',
  onNameChange,
  nameFieldHasError = false,
  nameFieldErrorText,
  nameFieldContainerRef,
  nameFieldErrorRef,
  primaryButtonText = 'Continue',
  secondaryButtonText = 'Back',
  onPrimaryClick,
  onSecondaryClick,
  actionLayout = 'single',
  actionStyle = 'triangle',
  primaryButtonImageSrc = DEFAULT_CONTINUE_BUTTON_IMAGE,
  secondaryButtonImageSrc = DEFAULT_BACK_BUTTON_IMAGE,
  textTopClassName = 'top-38.5',
}: MascotPopupDialogProps) {
  const resolvedMascotImageSrc = mascotImageSrc ?? '/idle.svg'
  const isJumpMascot = mascotType === 'image' && resolvedMascotImageSrc.endsWith('/jump.svg')

  return (
    <section className={cn('relative h-88.25 w-76.5', className)} aria-label="popup dialog">
      <div className="absolute inset-x-0 top-17.25 h-65.5 rounded-[20px] bg-[#d5e7f9]" />

      <div className={cn('absolute right-5.75 z-20', isJumpMascot ? '-top-1.75' : 'top-0')}>
        {mascotView({
          mascotType,
          mascotImageSrc: resolvedMascotImageSrc,
          mascotImageAlt,
          mascotIcon,
          mascotButtonLabel,
          onMascotButtonClick,
        })}
      </div>

      <div
        className={cn(
          'absolute left-1/2 z-10 w-65.5 -translate-x-1/2 text-center text-[12px] leading-6.25 tracking-[1.5px] text-[#443014]',
          textTopClassName,
        )}
      >
        {content ?? (
          <>
            {title ? <p className="m-0">{title}</p> : null}
            {description ? <p className="m-0">{description}</p> : null}
          </>
        )}
        {showNameField ? (
          <div className="mt-[5px]">
            <NameField
              value={nameValue}
              placeholder={namePlaceholder}
              onChange={onNameChange}
              hasError={nameFieldHasError}
              errorText={nameFieldErrorText}
              containerRef={nameFieldContainerRef}
              errorRef={nameFieldErrorRef}
            />
          </div>
        ) : null}
      </div>

      {actionLayout !== 'none' && actionStyle === 'triangle' ? (
        <div
          className={cn(
            'absolute bottom-0 right-0 z-20 flex items-center',
            actionLayout === 'double' ? 'justify-end gap-[30px]' : 'w-11.75 justify-end',
          )}
        >
          {actionLayout === 'double' ? (
            <TriangleButton imageSrc={secondaryButtonImageSrc} label={secondaryButtonText} onClick={onSecondaryClick} />
          ) : null}
          <TriangleButton imageSrc={primaryButtonImageSrc} label={primaryButtonText} onClick={onPrimaryClick} />
        </div>
      ) : null}

      {actionLayout !== 'none' && actionStyle === 'text' ? (
        <div className="absolute bottom-2 right-3 z-20 flex items-center gap-2">
          {actionLayout === 'double' ? (
            <button
              type="button"
              onClick={onSecondaryClick}
              className="rounded-full bg-[#B4C48E] px-4 py-2 text-[12px] tracking-[1.5px] text-[#443014]"
            >
              {secondaryButtonText}
            </button>
          ) : null}
          <button
            type="button"
            onClick={onPrimaryClick}
            className="rounded-full bg-[#7FA631] px-4 py-2 text-[12px] tracking-[1.5px] text-[#fef6f7]"
          >
            {primaryButtonText}
          </button>
        </div>
      ) : null}
    </section>
  )
}
