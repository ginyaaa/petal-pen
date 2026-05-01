import { type ReactNode } from 'react'
import { MascotPopupDialog } from '../dialogue'

interface GardenUnlockedDialogProps {
  onContinue: () => void
  onBack: () => void
}

interface OnboardingDialogueStep {
  text: ReactNode
  mascotImageSrc: '/idle.svg'
  mascotImageAlt: string
  textTopClassName: string
  textClassName?: string
}

const GARDEN_UNLOCKED_STEP: OnboardingDialogueStep = {
  text: <>With that, you&apos;ve unlocked your own personal <span className="text-[#E25E44]">garden</span> where you can upload photos of your finished flowers! Let’s try it!</>,
  mascotImageSrc: '/idle.svg',
  mascotImageAlt: 'idle mascot',
  textTopClassName: 'top-38.5',
}

export default function GardenUnlockedDialog({ onContinue, onBack }: GardenUnlockedDialogProps) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center px-4 py-10">
      <MascotPopupDialog
        content={<div className={GARDEN_UNLOCKED_STEP.textClassName}>{GARDEN_UNLOCKED_STEP.text}</div>}
        mascotType="image"
        mascotImageSrc={GARDEN_UNLOCKED_STEP.mascotImageSrc}
        mascotImageAlt={GARDEN_UNLOCKED_STEP.mascotImageAlt}
        actionLayout="double"
        primaryButtonText="Continue"
        secondaryButtonText="Back"
        onPrimaryClick={onContinue}
        onSecondaryClick={onBack}
        textTopClassName={GARDEN_UNLOCKED_STEP.textTopClassName}
      />
    </div>
  )
}
