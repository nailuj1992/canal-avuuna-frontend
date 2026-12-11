import { i18n } from 'src/i18n'

/**
 * Texto para mostrar de un error del API: el `message` del sobre (el back ya lo traduce segun Accept-Language) o uno
 * generico. Sin respuesta (back caido o sin red) avisa de la conexion.
 */
export function apiErrorMessage(error: unknown): string {
  const response = (error as { response?: { data?: { message?: unknown } } }).response
  if (!response) return i18n.global.t('errors.network')
  const message = response.data?.message
  return typeof message === 'string' && message.trim() !== '' ? message : i18n.global.t('errors.generic')
}
