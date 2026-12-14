import { createReadStream, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitepress'

// Built into dist/docs after the app (`npm run build`), so it is served at <site>/docs/ on GitHub Pages.
const base = `${process.env.BASE_PATH ?? '/'}docs/`
// A full URL: VitePress treats a bare path such as /mud-wire/ as a docs page and puts the docs base in front of it.
const app = `https://carlmcateer.github.io${process.env.BASE_PATH ?? '/mud-wire/'}`
const clipsDir = fileURLToPath(new URL('../../public/help/', import.meta.url))

export default defineConfig({
  title: 'Mud Wire docs',
  description: 'How to design clay vases in Mud Wire and print them on the WASP 40100.',
  base,
  outDir: '../dist/docs',
  cleanUrls: true,
  lastUpdated: false,
  // The help clips live with the app; `npm run docs:dev` serves them from public/help/ so <Clip> plays there too.
  vite: {
    plugins: [
      {
        name: 'serve-help-clips',
        apply: 'serve',
        configureServer(server) {
          server.middlewares.use('/help/', (req, res, next) => {
            const name = decodeURIComponent((req.url ?? '').split('?')[0].replace(/^\//, ''))
            const file = clipsDir + name
            if (!/^clips\/[\w.-]+\.(mp4|jpg)$/.test(name) || !existsSync(file)) return next()
            res.setHeader('Content-Type', name.endsWith('.mp4') ? 'video/mp4' : 'image/jpeg')
            createReadStream(file).pipe(res)
          })
        },
      },
    ],
  },
  head: [['link', { rel: 'icon', href: `${base}icon.svg` }]],
  themeConfig: {
    logo: '/icon.svg',
    siteTitle: 'Mud Wire',
    nav: [
      { text: 'Guide', link: '/getting-started' },
      { text: 'Open Mud Wire', link: app, target: '_self' },
    ],
    sidebar: [
      { text: 'Start here', items: [
        { text: 'What is Mud Wire?', link: '/' },
        { text: 'Your first vase', link: '/getting-started' },
      ] },
      { text: 'Designing', items: [
        { text: 'Form: size, shape, twist', link: '/form' },
        { text: 'Texture and attractors', link: '/texture' },
      ] },
      { text: 'Printing', items: [
        { text: 'Slicing', link: '/slicing' },
        { text: 'Base', link: '/base' },
        { text: 'Review and export', link: '/review-and-export' },
        { text: 'Troubleshooting', link: '/troubleshooting' },
        { text: 'Calibration kit', link: '/calibration' },
      ] },
      { text: 'More', items: [
        { text: 'Advanced mode', link: '/advanced' },
        { text: 'Non-planar loft (experimental)', link: '/non-planar' },
        { text: 'Behind the vibes', link: '/behind-the-vibes' },
        { text: 'Changelog', link: '/changelog' },
      ] },
    ],
    search: { provider: 'local' },
    socialLinks: [{ icon: 'github', link: 'https://github.com/carlmcateer/mud-wire' }],
    footer: { message: 'Mud Wire by batchsizezero.com' },
  },
})
