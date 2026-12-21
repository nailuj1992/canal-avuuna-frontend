import { describe, expect, it } from 'vitest'
import es from 'src/i18n/es/part_adaptation.json'
import en from 'src/i18n/en/part_adaptation.json'
import { ADAPTATION_STATUS_COLOR, formatCost } from '../adaptation'

function keys(value: unknown, prefix = ''): string[] {
  if (typeof value !== 'object' || value === null) return [prefix]
  return Object.entries(value).flatMap(([k, v]) => keys(v, prefix ? `${prefix}.${k}` : k))
}

describe('adaptation helpers', () => {
  it('formats small costs with enough decimals', () => {
    expect(formatCost(0)).toBe('$0.00')
    expect(formatCost(0.0052)).toBe('$0.0052')
    expect(formatCost(1.5)).toBe('$1.50')
    expect(formatCost(null)).toBe('—')
  })

  it('has the same texts in Spanish and English, including every status', () => {
    expect(keys(en).sort()).toEqual(keys(es).sort())
    for (const status of Object.keys(ADAPTATION_STATUS_COLOR)) {
      expect(keys(es)).toContain(`adaptation.status.${status}`)
    }
  })
})
