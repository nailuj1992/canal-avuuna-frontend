<template>
  <q-page>
    <section class="ca-hero">
      <img src="/logo-320.webp" :alt="t('home.logoAlt')" class="ca-hero__logo" width="128" height="128" />
      <h1 class="ca-hero__name">{{ t('site.name') }}</h1>
      <div class="ca-hero__kicker">{{ t('home.kicker') }}</div>
      <blockquote class="ca-hero__quote">«{{ t('home.title') }}»</blockquote>
    </section>

    <!-- Los enlaces van directamente en la portada: es lo primero que se busca. -->
    <section class="ca-page home-links" :aria-labelledby="'home-links-title'">
      <h2 id="home-links-title" class="home-section-title">{{ t('links.title') }}</h2>
      <LinksList />
    </section>

    <section class="ca-page home-more">
      <div class="row q-col-gutter-lg">
        <div v-for="card in cards" :key="card.to" class="col-12 col-sm-4">
          <router-link :to="card.to" class="ca-card ca-section-card">
            <q-icon :name="card.icon" size="34px" class="text-gold" />
            <div class="text-h6 q-mt-md">{{ t(card.title) }}</div>
            <p class="text-muted q-mt-sm q-mb-md">{{ t(card.text) }}</p>
            <span class="text-weight-bold" :style="{ color: 'var(--ca-primary)' }">
              {{ t('home.explore') }} →
            </span>
          </router-link>
        </div>
      </div>
    </section>
  </q-page>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { fabTwitch } from '@quasar/extras/fontawesome-v6'
import LinksList from 'components/links/LinksList.vue'

const { t } = useI18n()

const cards = [
  { to: '/videos', icon: 'smart_display', title: 'nav.videos', text: 'home.cards.videos' },
  { to: '/clips', icon: fabTwitch, title: 'nav.clips', text: 'home.cards.clips' },
  { to: '/relatos', icon: 'auto_stories', title: 'nav.stories', text: 'home.cards.stories' },
]
</script>

<style lang="scss">
.home-links {
  max-width: 620px;
  padding-top: 8px;
  padding-bottom: 16px;
}

.home-more {
  max-width: 1000px;
  padding-top: 8px;
}

.home-section-title {
  font-size: 0.85rem;
  font-weight: 700;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  text-align: center;
  color: var(--ca-muted);
  margin: 0 0 16px;
}
</style>
