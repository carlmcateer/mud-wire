import { Box, Cylinder, Download, FolderOpen, Info, Monitor, Moon, Redo2, Route, Save, SlidersHorizontal, Spline, Sun, Undo2 } from 'lucide-react'
import { useState } from 'react'
import { About } from './About'
import { useStore, type ThemeMode, type View } from '../state/store'
import { Button, Segmented } from './controls'
import { ACCEPT, pickFile, saveSession } from './files'
import { redo, undo, useHistory } from '../state/history'

const THEME_NEXT: Record<ThemeMode, ThemeMode> = { system: 'light', light: 'dark', dark: 'system' }

export function TopBar({ onExport, canExport }: { onExport: () => void; canExport: boolean }) {
  const view = useStore((s) => s.view)
  const theme = useStore((s) => s.theme)
  const uiMode = useStore((s) => s.uiMode)
  const setUiMode = useStore((s) => s.setUiMode)
  const name = useStore((s) => s.project.design.name)
  const { setView, setTheme, updateDesign } = useStore.getState()
  const [about, setAbout] = useState(false)
  const { canUndo, canRedo } = useHistory()
  return (
    <header className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-line bg-panel px-3 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))] md:h-14 md:flex-nowrap md:py-0">
      <div className="flex min-w-0 flex-1 items-center gap-2.5 md:w-[276px] md:flex-none">
        <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" className="h-8 w-8 rounded-lg" />
        <div className="min-w-0 flex-1">
          <div className="text-[13px] font-semibold leading-tight tracking-tight">
            Mud Wire
            {__PREVIEW__ && <span className="ml-1.5 rounded bg-orange-600 px-1 py-px align-middle text-[9px] font-semibold uppercase tracking-wide text-white" title="Preview of the next version: your design here is saved separately from the live app">Preview</span>}
          </div>
          <input
            value={name}
            onChange={(e) => updateDesign({ name: e.target.value })}
            aria-label="Project name"
            className="w-full truncate rounded bg-transparent text-xs text-muted outline-none hover:text-fg focus:text-fg"
          />
        </div>
      </div>

      {/* Phones: the view switcher gets its own full-width row under the title. */}
      <div className="order-last flex w-full justify-center md:order-none md:w-auto md:flex-1">
        <Segmented<View>
          value={view}
          onChange={setView}
          options={[
            { value: 'profile', help: 'view.profile', label: <><Spline size={15} /> Profile</>, title: 'Profile' },
            { value: '3d', help: 'view.3d', label: <><Box size={15} /> 3D</>, title: '3D' },
            { value: 'toolpath', help: 'view.toolpath', label: <><Route size={15} /> Toolpath</>, title: 'Toolpath' },
            { value: 'preview', help: 'view.preview', label: <><Cylinder size={15} /> Preview</>, title: 'Preview' },
          ]}
        />
      </div>

      <div className="flex items-center gap-0.5 md:gap-1.5">
        {/* Open / save are also in the Start tab, so phones drop them here to make room. */}
        <div className="hidden items-center gap-1.5 sm:flex">
          <Button variant="ghost" title="Undo (⌘Z / Ctrl+Z)" onClick={undo} disabled={!canUndo}>
            <Undo2 size={16} />
          </Button>
          <Button variant="ghost" title="Redo (⇧⌘Z / Ctrl+Y)" onClick={redo} disabled={!canRedo}>
            <Redo2 size={16} />
          </Button>
          <Button variant="ghost" title="Open session (.mudwire)" onClick={() => pickFile(ACCEPT.session)}>
            <FolderOpen size={16} />
          </Button>
          <Button variant="ghost" title="Save session (.mudwire)" onClick={saveSession}>
            <Save size={16} />
          </Button>
        </div>
        {/* Simple hides the expert controls; phones get one button that flips between the two. */}
        <div className="hidden lg:block">
          <Segmented
            size="sm"
            value={uiMode}
            onChange={setUiMode}
            options={[
              { value: 'simple', label: 'Simple', help: 'ui.mode' },
              { value: 'advanced', label: 'Advanced', help: 'ui.mode' },
            ]}
          />
        </div>
        <Button
          variant={uiMode === 'advanced' ? 'default' : 'ghost'}
          className={`lg:hidden ${uiMode === 'advanced' ? '!border-accent !text-accent' : ''}`}
          title={uiMode === 'advanced' ? 'Advanced mode — switch to Simple' : 'Simple mode — switch to Advanced'}
          onClick={() => setUiMode(uiMode === 'advanced' ? 'simple' : 'advanced')}
        >
          <SlidersHorizontal size={16} />
        </Button>
        <Button variant="ghost" title={`Theme: ${theme}`} onClick={() => setTheme(THEME_NEXT[theme])}>
          {theme === 'system' ? <Monitor size={16} /> : theme === 'light' ? <Sun size={16} /> : <Moon size={16} />}
        </Button>
        <Button variant="ghost" title="About Mud Wire" onClick={() => setAbout(true)}>
          <Info size={16} />
        </Button>
        <Button variant="primary" onClick={onExport} disabled={!canExport} className="ml-1" help="export.gcode">
          <Download size={15} /> <span className="hidden sm:inline">Export </span>G-code
        </Button>
      </div>
      {about && <About onClose={() => setAbout(false)} />}
    </header>
  )
}
