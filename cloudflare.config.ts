import { bindings, defineConfig } from 'cf/config'

export default defineConfig({
  worker: {
    name: 'countryhistory',
    entrypoint: './worker.mjs',
    env: { ASSETS: bindings.assets() },
    compatibilityDate: '2026-12-22',
    domains: ['countryhistory.org'],
    workersDev: false,
    previewUrls: false,
  },
})
