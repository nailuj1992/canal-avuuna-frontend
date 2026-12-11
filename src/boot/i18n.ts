import { boot } from 'quasar/wrappers'
import { i18n, currentLocale } from 'src/i18n'
import { applyLocale } from 'src/i18n/locale'

export default boot(async ({ app }) => {
  app.use(i18n)
  await applyLocale(currentLocale())
})
