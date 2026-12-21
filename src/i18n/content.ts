import { computed } from 'vue'
import { i18n, type AppLocale } from './index'

/**
 * Idioma en que se pide el contenido publico (relatos, libros, capitulos): el del selector de idioma de arriba y
 * ningun otro. Lo que no este traducido llega en el original español.
 */
export const contentLocale = computed(() => i18n.global.locale.value as AppLocale)

/** Parametros de la API para ese idioma (el español, sin parametro: las mismas URL que siempre). */
export const contentParams = (locale: AppLocale): Record<string, string> => (locale === 'es' ? {} : { locale })
