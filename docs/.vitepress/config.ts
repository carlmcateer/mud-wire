import { defineConfig } from 'vitepress'

// Built into dist/docs after the app (`npm run build`), so it is served at <site>/docs/ on GitHub Pages.
const base = `${process.env.BASE_PATH ?? '/'}docs/`
const app = process.env.BASE_PATH ? process.env.BASE_PATH : 'https://carlmcateer.github.io/mud-wire/'

export default defineConfig({
  title: 'Mud Wire docs',
  description: 'How to design clay vases in Mud Wire and print them on the WASP 40100.',
  base,
  outDir: '../dist/docs',
  cleanUrls: true,
  lastUpdated: false,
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
