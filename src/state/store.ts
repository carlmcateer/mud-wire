import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { defaultProject, MAX_ATTRACTORS, normalizeProject, sanitizePrint, sanitizeTexture, sanitizeTwist } from '../core/defaults'
import type { Attractor, ControlPoint, Design, FormSource, LoftData, LoftSection, MeshData, PrintSettings, Project, SectionData, TextureSettings, TwistSettings } from '../core/types'
import type { RawMesh } from '../import/mesh'
import { defaultLoft, sanitizeLoft } from '../core/loft'
import type { PointRef } from '../core/loftEdit'
import { FLOW_RANGES, type FlowRange } from '../core/flow'

export type View = 'profile' | '3d' | 'toolpath' | 'preview'
export type SidebarTab = 'start' | 'form' | 'texture' | 'wall' | 'base' | 'review'
const SIDEBAR_TABS: SidebarTab[] = ['start', 'form', 'texture', 'wall', 'base', 'review']
const VIEWS: View[] = ['profile', '3d', 'toolpath', 'preview']
export type ThemeMode = 'system' | 'light' | 'dark'
export type UiMode = 'simple' | 'advanced'

/**
 * Simple or Advanced on load: a saved choice is kept; saved work from before the switch existed means an existing
 * user, who keeps every control (Advanced); nothing saved means a new visitor, who starts Simple.
 */
export function resolveUiMode(persisted: unknown): UiMode {
  if (!persisted || typeof persisted !== 'object') return 'simple'
  const m = (persisted as { uiMode?: unknown }).uiMode
  return m === 'simple' || m === 'advanced' ? m : 'advanced'
}

export interface Notice {
  kind: 'info' | 'error'
  text: string
}

interface State {
  project: Project
  /** A mesh waiting for the import options dialog (not persisted). */
  pendingMesh: RawMesh | null
  notice: Notice | null
  busy: string | null
  view: View
  sidebarTab: SidebarTab
  /** Height and diameter scale together. */
  aspectLock: boolean
  /** Bubble texture: width and height change together. */
  bubbleLock: boolean
  setBubbleLock: (on: boolean) => void
  /** The rotating showcase animation is playing. */
  showcase: boolean
  /** Colour the Toolpath and Preview views by flow (not persisted). */
  flowHeatmap: boolean
  /** The heatmap's colour range: fitted to the print, or a fixed ±10 / 25 / 50 %. */
  flowRange: FlowRange
  setFlowRange: (r: FlowRange) => void
  /** Toolpath view: show where the nozzle hits earlier clay, and the list of those places. */
  showCollisions: boolean
  setShowCollisions: (v: boolean) => void
  theme: ThemeMode
  /** Simple hides the expert controls (they keep their values). */
  uiMode: UiMode
  setUiMode: (m: UiMode) => void
  /** Hover cards (and ⓘ buttons on touch screens) that explain each control. */
  helpTips: boolean
  setHelpTips: (on: boolean) => void
  /** The welcome screen stays hidden until this time (epoch ms; 0 = show it on every visit). */
  welcomeSnoozeUntil: number
  setWelcomeSnoozeUntil: (t: number) => void
  /** The welcome screen is open (not persisted). */
  welcomeOpen: boolean
  setWelcomeOpen: (open: boolean) => void
  selected: number | null
  /** Id of the texture attractor being edited (not persisted). */
  selectedAttractor: string | null
  setView: (v: View) => void
  setSidebarTab: (t: SidebarTab) => void
  setAspectLock: (v: boolean) => void
  setShowcase: (v: boolean) => void
  setFlowHeatmap: (v: boolean) => void
  setTheme: (t: ThemeMode) => void
  setSelected: (i: number | null) => void
  updateDesign: (p: Partial<Design>) => void
  updatePrint: (p: Partial<PrintSettings>) => void
  updateTexture: (p: Partial<TextureSettings>) => void
  updateTwist: (p: Partial<TwistSettings>) => void
  setSelectedAttractor: (id: string | null) => void
  addAttractor: (a: Omit<Attractor, 'id'>) => void
  updateAttractor: (id: string, p: Partial<Attractor>) => void
  removeAttractor: (id: string) => void
  setPoints: (pts: ControlPoint[]) => void
  movePoint: (i: number, p: Partial<ControlPoint>) => void
  addPoint: (p: { z: number; r: number }) => void
  deletePoint: (i: number) => void
  setSource: (s: FormSource) => void
  /** Non-planar loft: the selected section and control point (in the Sections editor). */
  loftSel: number
  /** Picked control points (any sections), for dragging and the gumball. */
  loftPicks: PointRef[]
  setLoftSel: (i: number) => void
  /** Pick points; `sel` also makes that section the one shown in the Sections editor and sidebar. */
  setLoftPicks: (refs: PointRef[], sel?: number) => void
  setLoft: (l: LoftData) => void
  updateSection: (i: number, p: Partial<LoftSection>) => void
  setSection: (s: SectionData | null) => void
  setMesh: (m: MeshData | null) => void
  setPendingMesh: (m: RawMesh | null) => void
  notify: (n: Notice | null) => void
  setBusy: (b: string | null) => void
  loadProject: (p: unknown) => void
  resetProject: () => void
  /** Put back a project from the undo history (already valid), dropping selections it no longer has. */
  restoreProject: (p: Project) => void
}

// Autosave at most every 600 ms (imported meshes make the saved state ~1 MB), and always on page hide.
let pending: [string, string] | null = null
let timer: ReturnType<typeof setTimeout> | undefined
function flush() {
  clearTimeout(timer)
  if (!pending) return
  const [k, v] = pending
  pending = null
  try {
    localStorage.setItem(k, v)
  } catch {
    console.warn('Mud Wire: could not autosave (storage full). Use Save session to keep your work.')
  }
}
if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', flush)
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && flush())
}
const debouncedStorage = {
  getItem: (k: string) => localStorage.getItem(k),
  setItem: (k: string, v: string) => {
    pending = [k, v]
    clearTimeout(timer)
    timer = setTimeout(flush, 600)
  },
  removeItem: (k: string) => localStorage.removeItem(k),
}

const clampPoint = (i: number, p: ControlPoint): ControlPoint => ({
  z: i === 0 ? 0 : Math.max(0, Math.round(p.z * 10) / 10),
  r: Math.max(0.5, Math.round(p.r * 10) / 10),
  w: Math.min(Math.max(p.w, 0.05), 20),
})

/** Where the app autosaves. The preview build keeps its own copy, so trying it never changes the live app's design. */
export const STORAGE_KEY = typeof __PREVIEW__ !== 'undefined' && __PREVIEW__ ? 'mud-wire-preview-v1' : 'mud-wire-v1'

// The app was called Mud Path before v0.3: carry autosaved work over to the new storage key once.
// The preview starts from a copy of the live app's design.
try {
  if (typeof localStorage !== 'undefined' && !localStorage.getItem(STORAGE_KEY)) {
    const old = localStorage.getItem(STORAGE_KEY === 'mud-wire-v1' ? 'mud-path-v1' : 'mud-wire-v1') ?? localStorage.getItem('mud-path-v1')
    if (old) localStorage.setItem(STORAGE_KEY, old)
  }
} catch {
  /* storage unavailable */
}

/** Whether this browser had saved work when the page loaded (a first visit has none). */
export const HAD_SAVED_WORK = (() => {
  try {
    return typeof localStorage !== 'undefined' && !!localStorage.getItem(STORAGE_KEY)
  } catch {
    return false
  }
})()

export const DAY_MS = 24 * 60 * 60 * 1000
/** The welcome snooze: a time no more than a day ahead, or 0. */
export function sanitizeSnooze(t: unknown, now = Date.now()): number {
  return typeof t === 'number' && Number.isFinite(t) && t > now ? Math.min(t, now + DAY_MS) : 0
}
/** `?nowelcome` in the address skips the welcome screen (for testing and screenshots). */
const NO_WELCOME = typeof location !== 'undefined' && new URLSearchParams(location.search).has('nowelcome')

export const useStore = create<State>()(
  persist(
    (set, get) => ({
      project: defaultProject(),
      view: 'profile',
      sidebarTab: 'start',
      aspectLock: false,
      bubbleLock: false,
      setBubbleLock: (bubbleLock) => set({ bubbleLock }),
      showcase: false,
      flowHeatmap: false,
      flowRange: 'auto',
      setFlowRange: (flowRange) => set({ flowRange }),
      showCollisions: true,
      setShowCollisions: (showCollisions) => set({ showCollisions }),
      theme: 'system',
      uiMode: 'simple',
      setUiMode: (uiMode) => set({ uiMode }),
      helpTips: true,
      setHelpTips: (helpTips) => set({ helpTips }),
      welcomeSnoozeUntil: 0,
      setWelcomeSnoozeUntil: (t) => set({ welcomeSnoozeUntil: sanitizeSnooze(t) }),
      welcomeOpen: !NO_WELCOME,
      setWelcomeOpen: (welcomeOpen) => set({ welcomeOpen }),
      selected: null,
      selectedAttractor: null,
      pendingMesh: null,
      notice: null,
      busy: null,
      setView: (view) => set({ view }),
      setSidebarTab: (sidebarTab) => set({ sidebarTab }),
      setAspectLock: (aspectLock) => set({ aspectLock }),
      setShowcase: (showcase) => set({ showcase }),
      // The heatmap only shows on the Toolpath and Preview views, so switch to Preview from the others.
      setFlowHeatmap: (flowHeatmap) => set((s) => ({ flowHeatmap, view: flowHeatmap && s.view !== 'toolpath' && s.view !== 'preview' ? 'preview' : s.view })),
      setTheme: (theme) => set({ theme }),
      setSelected: (selected) => set({ selected, ...(selected !== null ? { selectedAttractor: null } : {}) }),
      updateDesign: (p) =>
        set((s) => {
          const design = { ...s.project.design, ...p }
          if (p.shrinkage !== undefined) design.shrinkage = Math.min(Math.max(Number(p.shrinkage) || 0, 0), 40)
          return { project: { ...s.project, design } }
        }),
      updatePrint: (p) => set((s) => ({ project: { ...s.project, print: sanitizePrint({ ...s.project.print, ...p }) } })),
      updateTexture: (p) =>
        set((s) => ({
          project: { ...s.project, design: { ...s.project.design, texture: sanitizeTexture({ ...s.project.design.texture, ...p }) } },
        })),
      updateTwist: (p) =>
        set((s) => ({ project: { ...s.project, design: { ...s.project.design, twist: sanitizeTwist({ ...s.project.design.twist, ...p }) } } })),
      setSelectedAttractor: (selectedAttractor) => set({ selectedAttractor, ...(selectedAttractor ? { selected: null } : {}) }),
      addAttractor: (a) =>
        set((s) => {
          const t = s.project.design.texture
          if (t.attractors.length >= MAX_ATTRACTORS) return {}
          const id = `a${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`
          const texture = sanitizeTexture({ ...t, attractors: [...t.attractors, { ...a, id }] })
          return { selectedAttractor: id, selected: null, project: { ...s.project, design: { ...s.project.design, texture } } }
        }),
      updateAttractor: (id, p) =>
        set((s) => {
          const t = s.project.design.texture
          const attractors = t.attractors.map((a) => (a.id === id ? { ...a, ...p, id } : a))
          return { project: { ...s.project, design: { ...s.project.design, texture: sanitizeTexture({ ...t, attractors }) } } }
        }),
      removeAttractor: (id) =>
        set((s) => {
          const t = s.project.design.texture
          const texture = sanitizeTexture({ ...t, attractors: t.attractors.filter((a) => a.id !== id) })
          return {
            selectedAttractor: s.selectedAttractor === id ? null : s.selectedAttractor,
            project: { ...s.project, design: { ...s.project.design, texture } },
          }
        }),
      setPoints: (pts) =>
        set((s) => ({
          selected: null,
          project: { ...s.project, design: { ...s.project.design, points: pts.map((p, i) => clampPoint(i, p)) } },
        })),
      movePoint: (i, p) =>
        set((s) => {
          const points = s.project.design.points.slice()
          points[i] = clampPoint(i, { ...points[i], ...p })
          return { project: { ...s.project, design: { ...s.project.design, points } } }
        }),
      addPoint: ({ z, r }) =>
        set((s) => {
          const points = s.project.design.points.slice()
          let idx = points.findIndex((q) => q.z > z)
          if (idx === -1) idx = points.length
          if (idx === 0) idx = 1
          points.splice(idx, 0, clampPoint(idx, { z, r, w: 1 }))
          return { selected: idx, project: { ...s.project, design: { ...s.project.design, points } } }
        }),
      deletePoint: (i) =>
        set((s) => {
          const points = s.project.design.points
          if (points.length <= 2) return {}
          const next = points.filter((_, j) => j !== i)
          next[0] = { ...next[0], z: 0 }
          return { selected: null, project: { ...s.project, design: { ...s.project.design, points: next } } }
        }),
      setSource: (source) =>
        set((s) => {
          const d = s.project.design
          if ((source === 'section' && !d.section) || (source === 'mesh' && !d.mesh)) return {}
          const loft = source === 'loft' && !d.loft ? defaultLoft() : d.loft
          return { project: { ...s.project, design: { ...d, source, loft } } }
        }),
      loftSel: 0,
      loftPicks: [],
      setLoftSel: (loftSel) => set((s) => (s.loftSel === loftSel ? {} : { loftSel, loftPicks: [] })),
      setLoftPicks: (loftPicks, sel) => set(sel === undefined ? { loftPicks } : { loftPicks, loftSel: sel }),
      setLoft: (l) =>
        set((s) => {
          const loft = sanitizeLoft(l)
          if (!loft) return {}
          return {
            project: { ...s.project, design: { ...s.project.design, loft } },
            loftSel: Math.min(s.loftSel, loft.sections.length - 1),
            // Picks of points that no longer exist are dropped.
            loftPicks: s.loftPicks.filter((r) => !!loft.sections[r.s]?.points[r.i]),
          }
        }),
      updateSection: (i, p) => {
        const loft = get().project.design.loft
        if (!loft || !loft.sections[i]) return
        get().setLoft({ ...loft, sections: loft.sections.map((sec, j) => (j === i ? { ...sec, ...p } : sec)) })
      },
      setSection: (section) =>
        set((s) => {
          const d = s.project.design
          const source: FormSource = section ? 'section' : d.source === 'section' ? 'revolve' : d.source
          return { project: { ...s.project, design: { ...d, section, source } } }
        }),
      setMesh: (mesh) =>
        set((s) => {
          const d = s.project.design
          const source: FormSource = mesh ? 'mesh' : d.source === 'mesh' ? (d.section ? 'section' : 'revolve') : d.source
          return { selected: null, project: { ...s.project, design: { ...d, mesh, source } } }
        }),
      setPendingMesh: (pendingMesh) => set({ pendingMesh }),
      notify: (notice) => set({ notice }),
      setBusy: (busy) => set({ busy }),
      loadProject: (p) => set({ project: normalizeProject(p), selected: null, selectedAttractor: null }),
      resetProject: () => set({ project: defaultProject(), selected: null, selectedAttractor: null }),
      restoreProject: (project) =>
        set((s) => {
          const d = project.design
          const loft = d.loft
          return {
            project,
            selected: s.selected !== null && s.selected < d.points.length ? s.selected : null,
            selectedAttractor: d.texture.attractors.some((a) => a.id === s.selectedAttractor) ? s.selectedAttractor : null,
            loftSel: loft ? Math.min(s.loftSel, loft.sections.length - 1) : 0,
            loftPicks: loft ? s.loftPicks.filter((r) => !!loft.sections[r.s]?.points[r.i]) : [],
          }
        }),
    }),
    {
      name: STORAGE_KEY,
      // Large imported meshes can exceed the browser's storage quota; never let that break the app.
      storage: createJSONStorage(() => debouncedStorage),
      partialize: (s) => ({ project: s.project, theme: s.theme, view: s.view, sidebarTab: s.sidebarTab, aspectLock: s.aspectLock, bubbleLock: s.bubbleLock, uiMode: s.uiMode, helpTips: s.helpTips, flowRange: s.flowRange, showCollisions: s.showCollisions, welcomeSnoozeUntil: s.welcomeSnoozeUntil }),
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<State>
        const sidebarTab = SIDEBAR_TABS.includes(p.sidebarTab as SidebarTab) ? (p.sidebarTab as SidebarTab) : current.sidebarTab
        const view = VIEWS.includes(p.view as View) ? (p.view as View) : current.view
        return { ...current, ...p, sidebarTab, view, aspectLock: p.aspectLock === true, bubbleLock: p.bubbleLock === true, uiMode: resolveUiMode(persisted), helpTips: p.helpTips !== false, showCollisions: p.showCollisions !== false, welcomeSnoozeUntil: sanitizeSnooze(p.welcomeSnoozeUntil), welcomeOpen: !NO_WELCOME && sanitizeSnooze(p.welcomeSnoozeUntil) === 0, flowRange: FLOW_RANGES.includes(p.flowRange as FlowRange) ? (p.flowRange as FlowRange) : 'auto', project: normalizeProject(p.project) }
      },
    },
  ),
)
