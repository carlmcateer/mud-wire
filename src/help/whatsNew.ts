/**
 * The highlights of the latest version, shown on the welcome screen. Keep `version` equal to APP_VERSION and the
 * bullets short; the full list is in docs/changelog.md (help.test.ts checks both).
 */
export const WHATS_NEW = {
  version: '0.15.0',
  bullets: [
    'Non-planar loft: Fit limits lap spacing balances each lap’s thin and thick sides.',
    'Steady clay flow: the head speeds up over thin layers and slows over thick ones, so the extruder runs evenly.',
    'The stats panel shows the layer height and feed range live while you edit the sections.',
  ],
}

/** The changelog anchor for a version, e.g. 0.12.0 → v0-12-0. */
export const changelogAnchor = (v: string) => `v${v.replace(/\./g, '-')}`
