import { watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'

/** Mantiene `document.title` al dia con la pagina y el idioma. */
export function usePageTitle() {
  const { t, locale } = useI18n()
  const route = useRoute()

  watch(
    [() => route.fullPath, locale],
    () => {
      const key = [...route.matched].reverse().find((r) => r.meta.titleKey)?.meta.titleKey
      const site = t('site.name')
      document.title = key ? `${t(key)} · ${site}` : site
    },
    { immediate: true },
  )
}
