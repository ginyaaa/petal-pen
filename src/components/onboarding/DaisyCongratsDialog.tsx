import { type ReactNode } from 'react'
import { MascotPopupDialog } from '../dialogue'

interface DaisyCongratsDialogProps {
  onContinue: () => void
  onBack: () => void
}

interface OnboardingDialogueStep {
  text: ReactNode
  mascotImageSrc: '/jump.svg'
  mascotImageAlt: string
  textTopClassName: string
  textClassName?: string
}

const DAISY_CONGRATS_STEP: OnboardingDialogueStep = {
  text: <>Great work on drawing your first flower!</>,
  mascotImageSrc: '/jump.svg',
  mascotImageAlt: 'jumping mascot',
  textTopClassName: 'top-39.75',
}

export default function DaisyCongratsDialog({ onContinue, onBack }: DaisyCongratsDialogProps) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center px-4 py-10">
      <MascotPopupDialog
        content={<div className={DAISY_CONGRATS_STEP.textClassName}>{DAISY_CONGRATS_STEP.text}</div>}
        mascotType="image"
        mascotImageSrc={DAISY_CONGRATS_STEP.mascotImageSrc}
        mascotImageAlt={DAISY_CONGRATS_STEP.mascotImageAlt}
        actionLayout="double"
        primaryButtonText="Continue"
        secondaryButtonText="Back"
        onPrimaryClick={onContinue}
        onSecondaryClick={onBack}
        textTopClassName={DAISY_CONGRATS_STEP.textTopClassName}
      />
    </div>
  )
}
