import { normalizeProject } from '../core/defaults'
import { APP_VERSION, safeFileName } from '../core/gcode'
import type { Project } from '../core/types'

export const SESSION_EXT = '.mudwire'

export interface SessionFile {
  app: 'mud-wire'
  format: 'session'
  version: 2
  appVersion: string
  savedAt: string
  view?: string
  project: Project
}

export function serializeSession(project: Project, view?: string): string {
  const file: SessionFile = {
    app: 'mud-wire',
    format: 'session',
    version: 2,
    appVersion: APP_VERSION,
    savedAt: new Date().toISOString(),
    view,
    project,
  }
  return JSON.stringify(file, null, 1)
}

export function sessionFileName(project: Project): string {
  return `${safeFileName(project.design.name)}${SESSION_EXT}`
}

/** Read a .mudwire session (also older .mudpath files and v0.1 .json design files, from before the rename). */
export function parseSession(text: string): { project: Project; view?: string } {
  let data: any
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error('This is not a Mud Wire session file.')
  }
  if (!data || typeof data !== 'object') throw new Error('This is not a Mud Wire session file.')
  const raw = data.project ?? (data.design ? data : null)
  if (!raw || !raw.design) throw new Error('This is not a Mud Wire session file.')
  const view = ['profile', '3d', 'toolpath'].includes(data.view) ? data.view : undefined
  return { project: normalizeProject(raw), view }
}
