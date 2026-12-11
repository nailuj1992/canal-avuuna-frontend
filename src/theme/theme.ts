import { Dark } from 'quasar'

export type ThemeMode = 'light' | 'dark'

// El tema por defecto es oscuro (la estetica del sitio); la eleccion se recuerda en este navegador.
const STORAGE_KEY = 'canal-avuuna.theme'

export function storedTheme(): ThemeMode {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'light' ? 'light' : 'dark'
  } catch {
    return 'dark'
  }
}

export function applyTheme(mode: ThemeMode) {
  Dark.set(mode === 'dark')
}

/** Cambia entre claro y oscuro y lo recuerda. Devuelve el modo nuevo. */
export function toggleTheme(): ThemeMode {
  const next: ThemeMode = Dark.isActive ? 'light' : 'dark'
  applyTheme(next)
  try {
    localStorage.setItem(STORAGE_KEY, next)
  } catch {
    // sin almacenamiento (modo privado): el tema solo dura mientras la pagina esta abierta
  }
  return next
}
