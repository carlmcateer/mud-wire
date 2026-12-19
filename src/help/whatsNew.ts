/**
 * The highlights of the latest version, shown on the welcome screen. Keep `version` equal to APP_VERSION and the
 * bullets short; the full list is in docs/changelog.md (help.test.ts checks both).
 */
export const WHATS_NEW = {
  version: '0.16.1',
  bullets: [
    'Nozzle collision check: Mud Wire models your nozzle and warns where steep laps would make it drag through clay.',
    'The Toolpath view marks those places in red and lists them: click one to jump there.',
    'Set your nozzle’s measurements under Slicing → Advanced → Nozzle shape.',
    'The Preview view can show the collisions too, in red on the clay.',
  ],
}

/** The changelog anchor for a version, e.g. 0.12.0 → v0-12-0. */
export const changelogAnchor = (v: string) => `v${v.replace(/\./g, '-')}`
