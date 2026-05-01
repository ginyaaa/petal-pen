import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { gsap } from 'gsap'
import { animate } from 'animejs'
import MascotPopupDialog from './MascotPopupDialog'
import { useSound } from '../SoundManager'

interface IntroDialogueProps {
  onFinish: () => void
}

interface IntroDialogueStep {
  text: ReactNode
  mascotImageSrc: '/idle.svg' | '/wink.svg'
  mascotImageAlt: string
  textTopClassName: string
  textClassName?: string
}

const NAME_STORAGE_KEY = 'petal-pen-player-name'
const INTRO_DIALOGUE_STEP_STORAGE_KEY = 'petal-pen-intro-dialogue-step-v1'

function readSavedName() {
  if (typeof window === 'undefined') {
    return ''
  }

  const value = window.localStorage.getItem(NAME_STORAGE_KEY)
  return value?.trim() ?? ''
}

function saveName(value: string) {
  if (typeof window === 'undefined') {
    return
  }

  window.localStorage.setItem(NAME_STORAGE_KEY, value)
}

function readSavedIntroStep() {
  if (typeof window === 'undefined') {
    return 0
  }

  const rawValue = window.localStorage.getItem(INTRO_DIALOGUE_STEP_STORAGE_KEY)
  if (!rawValue) {
    return 0
  }

  const parsedValue = Number.parseInt(rawValue, 10)
  if (!Number.isFinite(parsedValue)) {
    return 0
  }

  return Math.min(2, Math.max(0, parsedValue))
}

function writeSavedIntroStep(step: number) {
  if (typeof window === 'undefined') {
    return
  }

  window.localStorage.setItem(INTRO_DIALOGUE_STEP_STORAGE_KEY, `${Math.min(2, Math.max(0, step))}`)
}

function clearSavedIntroStep() {
  if (typeof window === 'undefined') {
    return
  }

  window.localStorage.removeItem(INTRO_DIALOGUE_STEP_STORAGE_KEY)
}

function capitalizeFirstCharacter(value: string) {
  if (!value) {
    return value
  }

  return value.charAt(0).toUpperCase() + value.slice(1)
}

const INTRO_WELCOME_STEP: IntroDialogueStep = {
  text: (
    <>
      <p className="m-0">Welcome to Petal Pen!</p>
      <p className="m-0 mt-1">A guidebook designed to introduce drawing to beginners by drawing simple flowers!</p>
    </>
  ),
  mascotImageSrc: '/idle.svg',
  mascotImageAlt: 'petal pen mascot',
  textTopClassName: 'top-36',
}

const INTRO_NAME_STEP: IntroDialogueStep = {
  text: <>By the end of this introductory guide you will receive a certificate! What name would you like on your certificate?</>,
  mascotImageSrc: '/idle.svg',
  mascotImageAlt: 'petal pen mascot',
  textTopClassName: 'top-30',
}

function createIntroGreetingStep(displayName: string): IntroDialogueStep {
  return {
    text: <>Nice to meet you {displayName}! My name is Sprout and I&apos;ll be guiding you through each tutorial! Get your pencil and paper out and lets get sketchin&apos;!</>,
    mascotImageSrc: '/wink.svg',
    mascotImageAlt: 'petal pen mascot',
    textTopClassName: 'top-36',
  }
}

export default function IntroDialogue({ onFinish }: IntroDialogueProps) {
  const [step, setStep] = useState(() => readSavedIntroStep())
  const [name, setName] = useState(() => readSavedName())
  const [nameError, setNameError] = useState(false)
  const sound = useSound()

  const nameFieldContainerRef = useRef<HTMLDivElement>(null)
  const nameFieldErrorRef = useRef<HTMLParagraphElement>(null)

  const displayName = useMemo(() => name.trim() || 'Name', [name])

  useEffect(() => {
    writeSavedIntroStep(step)
  }, [step])

  const runMissingNameAnimation = () => {
    if (nameFieldContainerRef.current) {
      gsap.killTweensOf(nameFieldContainerRef.current)
      gsap.fromTo(
        nameFieldContainerRef.current,
        { x: 0 },
        {
          x: -6,
          duration: 0.055,
          repeat: 5,
          yoyo: true,
          ease: 'power1.inOut',
          onComplete: () => {
            if (nameFieldContainerRef.current) {
              gsap.set(nameFieldContainerRef.current, { x: 0 })
            }
          },
        },
      )
    }

    if (nameFieldErrorRef.current) {
      animate(nameFieldErrorRef.current, {
        opacity: [0.35, 1],
        translateY: [-3, 0],
        duration: 240,
        easing: 'easeOutQuad',
      })
    }
  }

  const nextStep = () => {
    sound?.playSfx('button')
    if (step === 0) {
      setStep(1)
      return
    }

    if (step === 1) {
      const trimmedName = name.trim()
      if (!trimmedName) {
        setNameError(true)
        runMissingNameAnimation()
        return
      }

      const normalizedName = capitalizeFirstCharacter(trimmedName)

      setName(normalizedName)
      saveName(normalizedName)
      setNameError(false)
      setStep(2)
      return
    }

    clearSavedIntroStep()
    onFinish()
  }

  const prevStep = () => {
    sound?.playSfx('button')
    if (step > 0) {
      setStep(step - 1)
    }
  }

  const handleNameChange = (value: string) => {
    setName(capitalizeFirstCharacter(value))
    if (nameError && value.trim()) {
      setNameError(false)
    }
  }

  if (step === 0) {
    const dialogueStep = INTRO_WELCOME_STEP

    return (
      <MascotPopupDialog
        content={<div className={dialogueStep.textClassName}>{dialogueStep.text}</div>}
        mascotType="image"
        mascotImageSrc={dialogueStep.mascotImageSrc}
        mascotImageAlt={dialogueStep.mascotImageAlt}
        actionLayout="single"
        primaryButtonText="Continue"
        onPrimaryClick={nextStep}
        textTopClassName={dialogueStep.textTopClassName}
      />
    )
  }

  if (step === 1) {
    const dialogueStep = INTRO_NAME_STEP

    return (
      <MascotPopupDialog
        content={<div className={dialogueStep.textClassName}>{dialogueStep.text}</div>}
        mascotType="image"
        mascotImageSrc={dialogueStep.mascotImageSrc}
        mascotImageAlt={dialogueStep.mascotImageAlt}
        actionLayout="double"
        showNameField
        nameValue={name}
        namePlaceholder="Type your name"
        onNameChange={handleNameChange}
        nameFieldHasError={nameError}
        nameFieldErrorText="please enter a name!"
        nameFieldContainerRef={nameFieldContainerRef}
        nameFieldErrorRef={nameFieldErrorRef}
        primaryButtonText="Continue"
        secondaryButtonText="Back"
        onPrimaryClick={nextStep}
        onSecondaryClick={prevStep}
        textTopClassName={dialogueStep.textTopClassName}
      />
    )
  }

  const dialogueStep = createIntroGreetingStep(displayName)

  return (
    <MascotPopupDialog
      content={<div className={dialogueStep.textClassName}>{dialogueStep.text}</div>}
      mascotType="image"
      mascotImageSrc={dialogueStep.mascotImageSrc}
      mascotImageAlt={dialogueStep.mascotImageAlt}
      actionLayout="double"
      primaryButtonText="Continue"
      secondaryButtonText="Back"
      onPrimaryClick={nextStep}
      onSecondaryClick={prevStep}
      textTopClassName={dialogueStep.textTopClassName}
    />
  )
}
