/**
 * The highlights of the latest version, shown on the welcome screen. Keep `version` equal to APP_VERSION and the
 * bullets short; the full list is in docs/changelog.md (help.test.ts checks both).
 */
export const WHATS_NEW = {
  version: '0.13.0',
  bullets: [
    'A calibration kit: flow and feed towers, a line matrix and a weigh test to calibrate the other nozzles.',
    'Results go into a log, and the kit suggests each nozzle’s preset from them.',
    'A welcome screen with an overview of the whole process, and a clip for every step of Your first vase.',
  ],
}

/** The changelog anchor for a version, e.g. 0.12.0 → v0-12-0. */
export const changelogAnchor = (v: string) => `v${v.replace(/\./g, '-')}`
