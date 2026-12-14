/**
 * The highlights of the latest version, shown on the welcome screen. Keep `version` equal to APP_VERSION and the
 * bullets short; the full list is in docs/changelog.md (help.test.ts checks both).
 */
export const WHATS_NEW = {
  version: '0.12.0',
  bullets: [
    'A welcome screen: carry on with your last design or start a new one, with an overview of the whole process.',
    'Your first vase guide now has a short clip for every step.',
    'Non-planar loft (experimental): layers that tilt and wave, edited with a gumball.',
    'Undo and redo for every design and print change.',
  ],
}

/** The changelog anchor for a version, e.g. 0.12.0 → v0-12-0. */
export const changelogAnchor = (v: string) => `v${v.replace(/\./g, '-')}`
