import { boot } from 'quasar/wrappers'
import { applyTheme, storedTheme } from 'src/theme/theme'

export default boot(() => {
  applyTheme(storedTheme())
})
