/** Sobre uniforme de todas las respuestas del back: { code, message, data }. */
export interface ApiEnvelope<T = unknown> {
  code: string
  message: string
  data: T
}
