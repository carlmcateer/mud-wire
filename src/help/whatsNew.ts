/**
 * The highlights of the latest version, shown on the welcome screen. Keep `version` equal to APP_VERSION and the
 * bullets short; the full list is in docs/changelog.md (help.test.ts checks both).
 */
export const WHATS_NEW = {
  version: '0.14.0',
  bullets: [
    'Non-planar loft: the thinnest and thickest layer, live in the stats panel while you edit the sections.',
    'Layer warnings at 25 % and 200 % of the layer height, set under Slicing → Advanced; thicker than the nozzle is an error.',
  ],
}

/** The changelog anchor for a version, e.g. 0.12.0 → v0-12-0. */
export const changelogAnchor = (v: string) => `v${v.replace(/\./g, '-')}`
