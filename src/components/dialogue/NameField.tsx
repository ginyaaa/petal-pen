import { type ChangeEventHandler, type Ref } from 'react'
import { cn } from '../../utils'

export interface NameFieldProps {
  value: string
  placeholder: string
  onChange?: (value: string) => void
  hasError?: boolean
  errorText?: string
  containerRef?: Ref<HTMLDivElement>
  errorRef?: Ref<HTMLParagraphElement>
}

export default function NameField({
  value,
  placeholder,
  onChange,
  hasError = false,
  errorText,
  containerRef,
  errorRef,
}: NameFieldProps) {
  const handleChange: ChangeEventHandler<HTMLInputElement> = (event) => {
    onChange?.(event.target.value)
  }

  return (
    <div className="mt-0 w-64.25">
      <div
        ref={containerRef}
        className={cn(
          'rounded-[20px] bg-[#c2d9ef] px-5 py-3 transition-shadow',
          hasError && 'shadow-[0_0_0_2px_#E25E44_inset]',
        )}
      >
        <input
          value={value}
          onChange={handleChange}
          placeholder={placeholder}
          className="w-full border-0 bg-transparent text-center text-[12px] tracking-[1.5px] text-[#443014] outline-none placeholder:text-[#7f8a92]"
        />
      </div>
      <p
        ref={errorRef}
        className={cn(
          'mt-1 min-h-[18px] text-center text-[12px] leading-[16px] tracking-[1px] text-[#E25E44] transition-opacity',
          hasError ? 'opacity-100' : 'opacity-0',
        )}
      >
        {hasError ? errorText : ''}
      </p>
    </div>
  )
}
