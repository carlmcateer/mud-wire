import { Box, Cylinder, Download, FolderOpen, Info, Monitor, Moon, Route, Save, Spline, Sun } from 'lucide-react'
import { useState } from 'react'
import { About } from './About'
import { useStore, type ThemeMode, type View } from '../state/store'
import { Button, Segmented } from './controls'
import { ACCEPT, pickFile, saveSession } from './files'

const THEME_NEXT: Record<ThemeMode, ThemeMode> = { system: 'light', light: 'dark', dark: 'system' }

export function TopBar({ onExport, canExport }: { onExport: () => void; canExport: boolean }) {
  const view = useStore((s) => s.view)
  const theme = useStore((s) => s.theme)
  const name = useStore((s) => s.project.design.name)
  const { setView, setTheme, updateDesign } = useStore.getState()
  const [about, setAbout] = useState(false)
  return (
    <header className="flex h-14 shrink-0 items-center gap-3 border-b border-line bg-panel px-3">
      <div className="flex w-[276px] items-center gap-2.5">
        <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" className="h-8 w-8 rounded-lg" />
        <div className="min-w-0 flex-1">
          <div className="text-[13px] font-semibold leading-tight tracking-tight">Mud Wire</div>
          <input
            value={name}
            onChange={(e) => updateDesign({ name: e.target.value })}
            aria-label="Project name"
            className="w-full truncate rounded bg-transparent text-xs text-muted outline-none hover:text-fg focus:text-fg"
          />
        </div>
      </div>

      <div className="flex flex-1 justify-center">
        <Segmented<View>
          value={view}
          onChange={setView}
          options={[
            { value: 'profile', label: <><Spline size={15} /> Profile</> },
            { value: '3d', label: <><Box size={15} /> 3D</> },
            { value: 'toolpath', label: <><Route size={15} /> Toolpath</> },
            { value: 'preview', label: <><Cylinder size={15} /> Preview</> },
          ]}
        />
      </div>

      <div className="flex items-center gap-1.5">
        <Button variant="ghost" title="Open session (.mudwire)" onClick={() => pickFile(ACCEPT.session)}>
          <FolderOpen size={16} />
        </Button>
        <Button variant="ghost" title="Save session (.mudwire)" onClick={saveSession}>
          <Save size={16} />
        </Button>
        <Button variant="ghost" title={`Theme: ${theme}`} onClick={() => setTheme(THEME_NEXT[theme])}>
          {theme === 'system' ? <Monitor size={16} /> : theme === 'light' ? <Sun size={16} /> : <Moon size={16} />}
        </Button>
        <Button variant="ghost" title="About Mud Wire" onClick={() => setAbout(true)}>
          <Info size={16} />
        </Button>
        <Button variant="primary" onClick={onExport} disabled={!canExport} className="ml-1">
          <Download size={15} /> Export G-code
        </Button>
      </div>
      {about && <About onClose={() => setAbout(false)} />}
    </header>
  )
}
