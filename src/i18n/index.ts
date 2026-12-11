import { createI18n } from 'vue-i18n'
import en from './en'
import es from './es'

export type AppLocale = 'es' | 'en'
export const SUPPORTED_LOCALES: AppLocale[] = ['es', 'en']
// El idioma por defecto es español (el del canal y los relatos), sin importar el del navegador.
export const DEFAULT_LOCALE: AppLocale = 'es'

export const isSupportedLocale = (value: unknown): value is AppLocale =>
  typeof value === 'string' && (SUPPORTED_LOCALES as string[]).includes(value)

export const LOCALE_STORAGE_KEY = 'canal-avuuna.locale'

function storedLocale(): AppLocale {
  try {
    const value = localStorage.getItem(LOCALE_STORAGE_KEY)
    return isSupportedLocale(value) ? value : DEFAULT_LOCALE
  } catch {
    return DEFAULT_LOCALE
  }
}

export const i18n = createI18n({
  legacy: false,
  locale: storedLocale(),
  fallbackLocale: DEFAULT_LOCALE,
  messages: { es, en },
})

/** Idioma activo (para formatear fechas, cabeceras, etc.). */
export const currentLocale = (): AppLocale => i18n.global.locale.value as AppLocale
