import HomeScreen from '../homescreen/HomeScreen'

interface GardenOnboardingProps {
  onUploadClick?: () => void
  onResetToIntro?: () => void
  onOnboardingComplete?: () => void
}

export default function GardenOnboarding({
  onUploadClick,
  onResetToIntro,
  onOnboardingComplete,
}: GardenOnboardingProps) {
  return (
    <HomeScreen
      onUploadClick={onUploadClick}
      onResetToIntro={onResetToIntro}
      onOnboardingComplete={onOnboardingComplete}
    />
  )
}
