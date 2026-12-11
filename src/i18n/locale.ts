import { Quasar } from 'quasar'
import { AppLocale, i18n, LOCALE_STORAGE_KEY } from './index'

/** Aplica el idioma a la interfaz, a los componentes de Quasar y a la etiqueta <html lang>. */
export async function applyLocale(locale: AppLocale) {
  i18n.global.locale.value = locale
  try {
    const pack = locale === 'es' ? await import('quasar/lang/es') : await import('quasar/lang/en-US')
    Quasar.lang.set(pack.default)
  } catch {
    // los textos propios ya cambiaron; solo los de Quasar quedan en el idioma anterior
  }
  // Despues del paquete de Quasar: este tambien escribe <html lang> y pisaria el nuestro.
  document.documentElement.lang = locale
}

/** Idioma elegido con el selector: se recuerda en este navegador. */
export async function chooseLocale(locale: AppLocale) {
  try {
    localStorage.setItem(LOCALE_STORAGE_KEY, locale)
  } catch {
    // sin almacenamiento (modo privado): el idioma solo dura mientras la pagina esta abierta
  }
  await applyLocale(locale)
}
