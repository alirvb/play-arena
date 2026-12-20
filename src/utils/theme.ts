import { sound } from './sound'

export type VisualTheme = 'tactical' | 'anime'

const VISUAL_THEME_STORAGE_KEY = 'play.ali-rvb.cv:visual-theme'

export function loadVisualTheme(): VisualTheme {
  if (typeof window === 'undefined') return 'tactical'
  try {
    return window.localStorage.getItem(VISUAL_THEME_STORAGE_KEY) === 'anime'
      ? 'anime'
      : 'tactical'
  } catch {
    return 'tactical'
  }
}

export function saveVisualTheme(theme: VisualTheme): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(VISUAL_THEME_STORAGE_KEY, theme)
  } catch {
    // Ignore storage errors
  }
}

export function applyVisualTheme(theme: VisualTheme): void {
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = theme
    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta) {
      meta.setAttribute('content', theme === 'anime' ? '#07070C' : '#09090B')
    }
  }
  sound.setTheme(theme)
}
