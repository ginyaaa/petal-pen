/**
 * SoundManager.tsx
 *
 * Central audio system for Petal Pen.
 *
 * Background music
 * ─────────────────
 * • Starts muted on page load (mute.svg button shown).
 * • User toggles it on/off with the MusicToggleButton.
 * • Toggling ON always restarts bg.mp3 from the beginning.
 * • Adjust BG_MUSIC_VOLUME (0.0 – 1.0) below to change the volume.
 *
 * Sound effects (playSfx)
 * ────────────────────────
 * • Always active — unaffected by the bg-music toggle.
 * • Each call creates a fresh Audio instance so sounds can overlap.
 *
 * NOTE: Add /mute.svg to the public/ folder (the "music off" icon).
 *       /on.svg is already present and used for the "music on" state.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'

// ── Background music volume (0.0 – 1.0) — feel free to change this ──────────
export const BG_MUSIC_VOLUME = 0.35

// ── Sound-effect names ───────────────────────────────────────────────────────
export type SfxName =
  | 'button'
  | 'pageflip'
  | 'closepopup'
  | 'journal'
  | 'achievements'
  | 'checkmark'
  | 'rain'

const SFX_PATHS: Record<SfxName, string> = {
  button: '/sound/button.mp3',
  pageflip: '/sound/pageflip.mp3',
  closepopup: '/sound/closepopup.mp3',
  journal: '/sound/journal.mp3',
  achievements: '/sound/achievements.mp3',
  checkmark: '/sound/checkmark.mp3',
  rain: '/sound/rain.mp3',
}

const SFX_VOLUMES: Partial<Record<SfxName, number>> = {
  closepopup: 0.7,
}

const BG_MUSIC_PATH = '/sound/bg.mp3'

// ── Context ──────────────────────────────────────────────────────────────────
interface SoundContextValue {
  /** Whether the background music is currently playing. */
  isBgMusicPlaying: boolean
  /** Toggle background music on/off. */
  toggleBgMusic: () => void
  /**
   * Play a one-shot sound effect.
   * Always works regardless of the bg-music toggle state.
   * Returns the HTMLAudioElement so the caller can stop it if needed.
   */
  playSfx: (sfx: SfxName) => HTMLAudioElement | null
}

const SoundContext = createContext<SoundContextValue | null>(null)

// ── Provider ─────────────────────────────────────────────────────────────────
export function SoundProvider({ children }: { children: ReactNode }) {
  const [isBgMusicPlaying, setIsBgMusicPlaying] = useState(false)
  const bgAudioRef = useRef<HTMLAudioElement | null>(null)

  // Create the background-music element once on mount.
  // Also preload all SFX so the first click plays instantly (no network delay).
  useEffect(() => {
    const audio = new Audio(BG_MUSIC_PATH)
    audio.loop = true
    audio.volume = BG_MUSIC_VOLUME
    bgAudioRef.current = audio

    // Preload every SFX path into browser cache.
    for (const path of Object.values(SFX_PATHS)) {
      const preloader = new Audio()
      preloader.preload = 'auto'
      preloader.src = path
      preloader.load()
    }

    return () => {
      audio.pause()
      // Detach source so the browser can GC the resource.
      audio.src = ''
      bgAudioRef.current = null
    }
  }, [])

  const toggleBgMusic = useCallback(() => {
    const audio = bgAudioRef.current
    if (!audio) return

    if (isBgMusicPlaying) {
      // Turn OFF — stop and reset to the beginning.
      audio.pause()
      audio.currentTime = 0
      setIsBgMusicPlaying(false)
    } else {
      // Turn ON — always restart from the beginning.
      audio.currentTime = 0
      const playPromise = audio.play()

      if (playPromise !== undefined) {
        playPromise.catch(() => {
          // Autoplay was blocked (common on mobile before first interaction).
          // The user tapped the button, so autoplay should be allowed here,
          // but handle gracefully just in case.
          audio.currentTime = 0
          setIsBgMusicPlaying(false)
        })
      }

      setIsBgMusicPlaying(true)
    }
  }, [isBgMusicPlaying])

  const playSfx = useCallback((sfx: SfxName): HTMLAudioElement | null => {
    const path = SFX_PATHS[sfx]
    if (!path) return null

    // Create a fresh instance each time so effects can overlap freely.
    try {
      const audio = new Audio(path)
      audio.volume = SFX_VOLUMES[sfx] ?? 1
      void audio.play().catch(() => {
        // Swallow autoplay errors — e.g. on some mobile browsers before
        // the first interaction. Effects triggered by user gestures (button
        // clicks) should always succeed.
      })
      return audio
    } catch {
      // Ignore any Audio constructor errors in restricted environments.
      return null
    }
  }, [])

  return (
    <SoundContext.Provider value={{ isBgMusicPlaying, toggleBgMusic, playSfx }}>
      {children}
    </SoundContext.Provider>
  )
}

// ── Hook ─────────────────────────────────────────────────────────────────────
/**
 * Access the sound system from any component inside <SoundProvider>.
 * Returns `null` if called outside the provider.
 */
export function useSound() {
  return useContext(SoundContext)
}

// ── Music toggle button ───────────────────────────────────────────────────────
/**
 * A fixed-position button that toggles the background music.
 * • Shows /on.svg  when music is playing.
 * • Shows /mute.svg when music is muted/stopped.
 *
 * Place this once in App.tsx (or any layout root component).
 * You can override positioning via the `className` prop.
 */
export function MusicToggleButton({ className }: { className?: string }) {
  const sound = useSound()

  if (!sound) return null

  return (
    <button
      type="button"
      aria-label={sound.isBgMusicPlaying ? 'Mute background music' : 'Play background music'}
      onClick={sound.toggleBgMusic}
      className={
        className ??
        'fixed left-7.5 bottom-7.5 z-60 h-9 w-9 cursor-pointer select-none transition-transform hover:scale-110 active:scale-95'
      }
    >
      <img
        src={sound.isBgMusicPlaying ? '/on.svg' : '/mute.svg'}
        alt={sound.isBgMusicPlaying ? 'music on' : 'music muted'}
        className="h-full w-full"
      />
    </button>
  )
}
