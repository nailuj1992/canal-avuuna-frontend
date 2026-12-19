import { describe, expect, it } from 'vitest'
import { renderPreview } from '../discord'

describe('renderPreview', () => {
  const batch = '📖 {cantidad} capítulos nuevos de **{relato}**\n- {capitulos}\n{enlace}'

  it('repite la línea de una variable de lista por cada elemento', () => {
    expect(renderPreview(batch, { cantidad: '2', relato: 'Saga', capitulos: 'Uno\nDos', enlace: 'https://x' },
      'NONE', null)).toBe('📖 2 capítulos nuevos de **Saga**\n- Uno\n- Dos\nhttps://x')
  })

  it('omite la línea de la lista si está vacía y antepone la mención', () => {
    expect(renderPreview(batch, { cantidad: '0', relato: 'Saga', capitulos: '', enlace: 'https://x' },
      'ROLE', '42')).toBe('@42 📖 0 capítulos nuevos de **Saga**\nhttps://x')
  })
})
