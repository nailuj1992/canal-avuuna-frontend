import js from '@eslint/js'
import globals from 'globals'
import pluginVue from 'eslint-plugin-vue'
import tseslint from 'typescript-eslint'
import { defineConfig } from 'eslint/config'

// Lint de Vue 3 + TypeScript. Se usan las reglas "essential" de Vue (errores reales); el formato lo dejamos al editor.
export default defineConfig(
  { ignores: ['dist/**', '.quasar/**', 'node_modules/**', 'src-*/**', '.postcssrc.cjs'] },

  js.configs.recommended,
  tseslint.configs.recommended,
  pluginVue.configs['flat/essential'],

  {
    files: ['**/*.vue'],
    languageOptions: { parserOptions: { parser: tseslint.parser } },
  },
  {
    files: ['src/**/*.{ts,vue}'],
    languageOptions: { globals: { ...globals.browser, process: 'readonly' } },
    rules: {
      // Las paginas se nombran por su ruta (IndexPage, LoginPage...) y los componentes de un solo uso son validos.
      'vue/multi-word-component-names': 'off',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    },
  },
  {
    files: ['quasar.config.js', 'eslint.config.js'],
    languageOptions: { globals: globals.node },
  },
)
