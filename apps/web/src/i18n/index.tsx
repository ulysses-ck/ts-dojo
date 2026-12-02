import { createContext, useContext, useMemo, type ReactNode } from 'react'
import { en, type Messages } from './en'

/**
 * Only English is shipped for now. To add a language:
 * 1. Create `es.ts` exporting an object that satisfies `Messages`.
 * 2. Register it in `messagesByLocale` and widen `Locale`.
 * 3. Optionally add a language picker that calls `setLocale`.
 */
export type Locale = 'en'

const messagesByLocale: Record<Locale, Messages> = { en }
const DEFAULT_LOCALE: Locale = 'en'
const STORAGE_KEY = 'ts-dojo:locale'

export interface I18n {
  locale: Locale
  t: Messages
}

const I18nContext = createContext<I18n>({ locale: DEFAULT_LOCALE, t: en })

function detectLocale(): Locale {
  if (typeof window === 'undefined') return DEFAULT_LOCALE

  try {
    const stored = window.localStorage.getItem(STORAGE_KEY)
    if (stored && stored in messagesByLocale) return stored as Locale

    const browserLocale = window.navigator.language.slice(0, 2)
    return browserLocale in messagesByLocale ? (browserLocale as Locale) : DEFAULT_LOCALE
  } catch {
    return DEFAULT_LOCALE
  }
}

export function setLocale(locale: Locale): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(STORAGE_KEY, locale)
  } catch {
    // Locale persistence is best effort.
  }
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const value = useMemo<I18n>(() => {
    const locale = detectLocale()
    return { locale, t: messagesByLocale[locale] }
  }, [])

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n(): I18n {
  return useContext(I18nContext)
}
