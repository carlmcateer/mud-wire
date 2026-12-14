import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { HELP } from './topics'
import { changelogAnchor, WHATS_NEW } from './whatsNew'
import { APP_VERSION } from '../core/gcode'

/** Heading ids in a docs page: explicit {#id} anchors. */
function anchors(page: string): Set<string> {
  const md = readFileSync(new URL(`../../docs/${page}.md`, import.meta.url), 'utf8')
  return new Set([...md.matchAll(/\{#([\w-]+)\}/g)].map((m) => m[1]))
}

describe('help topics', () => {
  it('every topic links to a heading that exists in the docs', () => {
    for (const [id, t] of Object.entries(HELP)) {
      const [page, anchor] = t.docs.split('#')
      expect(existsSync(new URL(`../../docs/${page}.md`, import.meta.url)), `${id}: docs/${page}.md`).toBe(true)
      if (anchor) expect(anchors(page).has(anchor), `${id}: #${anchor} in docs/${page}.md`).toBe(true)
    }
  })

  it('every topic with a clip has its video and poster', () => {
    for (const [id, t] of Object.entries(HELP)) {
      if (!('clip' in t && t.clip)) continue
      for (const ext of ['mp4', 'jpg'])
        expect(existsSync(new URL(`../../public/help/clips/${id}.${ext}`, import.meta.url)), `${id}.${ext}`).toBe(true)
    }
  })

  it('every <Clip> in the docs names a topic with a clip', () => {
    for (const page of ['getting-started', 'form', 'texture', 'slicing', 'base', 'review-and-export', 'advanced']) {
      const md = readFileSync(new URL(`../../docs/${page}.md`, import.meta.url), 'utf8')
      for (const m of md.matchAll(/<Clip id="([^"]+)"/g)) expect((HELP as Record<string, { clip?: boolean }>)[m[1]]?.clip, m[1]).toBe(true)
    }
  })

  it("the welcome screen's highlights are for this version, with a changelog entry", () => {
    expect(WHATS_NEW.version).toBe(APP_VERSION)
    expect(anchors('changelog').has(changelogAnchor(APP_VERSION))).toBe(true)
    expect(WHATS_NEW.bullets.length).toBeGreaterThan(0)
  })
})
