import { useEffect, useRef, useState } from 'preact/hooks'
import {
  folderItems,
  folderTree,
  getCatalogItem,
  type CatalogItem,
  type FolderNode,
} from './browser-catalog.ts'
import { PresetCard, PresetStage, getPresetOptions, setPresetOptions } from './preset-thumb.tsx'
import { defaults, placement, studio, studioPacket, type Options } from './studio.ts'
import { curves } from './math.ts'
import { action, named, num } from './core.ts'
import {
  draw,
  execute,
  go,
  load,
  native,
  open,
  ownerCandidate,
  params,
  prefs,
  recent,
  saveAs,
  state as s,
  syncContext,
  toggle,
  update,
} from './state.ts'
import { B, NumberBox, Select, Text } from './ui.tsx'
import { analyzeSelection } from './selected-audio.ts'
import { beatSamples } from './rhythm.ts'

function ownerGate(requireComp = true) {
  if (!native) return ''
  if (!ownerCandidate) return 'Apply requires the AE owner candidate build'
  if (native.writing) return 'Working…'
  if (native.state === 'Unsupported version' || native.state === 'Host unavailable') return native.message || native.state
  if (requireComp && (!native.context.token || !native.context.comp)) return native.message || 'Open a composition in After Effects'
  return ''
}

export function isPluginAvailable(item: CatalogItem): boolean {
  if (!item.pluginMatch) return true
  if (!native) return true
  const inv = native.context.effects || []
  return (studio[item.id]?.plugins ?? [item.pluginMatch]).every(id=>inv.filter(e=>e.matchName===id && e.version).length===1)
}

export async function runQuickTool(toolId: string, note: (msg: string) => void, pixelMotion = false) {
  if (toolId === 'anchor') {
    if (!native) {
      note('Anchor Point → Center (demo preview)')
      return
    }
    if (!(await syncContext(true))) {
      note(native.message || native.state)
      return
    }
    if (!native.context.comp) return note('Open a composition in After Effects')
    if (!native.context.selection.layers) return note('Select a layer in After Effects')
    await execute([action(named('Anchor point'))])
    note(native.message)
    return
  }
  if (toolId === 'ease') {
    if (!native) {
      note('Easy Ease applied (demo preview)')
      return
    }
    if (!(await syncContext(true))) {
      note(native.message || native.state)
      return
    }
    if (native.context.selection.keys) {
      const ease = action(named('Curve editor'))
      Object.assign(ease.params, { ease: 'Custom', X1: 1/3, Y1: 0, X2: 2/3, Y2: 1 })
      await execute([ease])
      note(native.message)
    } else {
      go('Graph')
      note('Select keyframes in After Effects and apply from Graph')
    }
    return
  }
  const labels: Record<string, string> = {
    velocity: 'Velocity ramp', push: 'Velocity + Zoom',
    null: 'Auto Null',
    adjust: 'Adjustment Layer',
    precomp: 'Precompose Move All',
    decompose: 'Decompose',
    camera: 'Camera',
  }
  if (!labels[toolId]) return
  if (!native) {
    note(labels[toolId] + ' · preview mode (ready for After Effects)')
    return
  }
  const preGate = ownerGate(false)
  if (preGate) {
    note(preGate)
    return
  }
  if (!(await syncContext(true))) {
    note(native.message || native.state)
    return
  }
  const gated = ownerGate(true)
  if (gated) {
    note(gated)
    return
  }
  const opMap: Record<string, { op: string; needsLayer: boolean }> = {
    velocity: { op: 'velocity|0|' + Number(pixelMotion), needsLayer: true },
    push: { op: 'velocity|1|' + Number(pixelMotion), needsLayer: true },
    null: { op: 'selection|0', needsLayer: true },
    adjust: { op: native.context.selection.layers ? 'adjust|0' : 'cursor|0', needsLayer: false },
    precomp: { op: 'move|0', needsLayer: true },
    decompose: { op: 'restore|0', needsLayer: true },
    camera: { op: 'camera|0', needsLayer: false },
  }
  const spec = opMap[toolId]
  if (spec.needsLayer && !native.context.selection.layers) {
    note('Select layer(s) in After Effects')
    return
  }
  try {
    const each = s.eachLayer && ['precomp','null','adjust','camera'].includes(toolId)
    if (each && !native.context.selection.layers) return note('Select layer(s) in After Effects')
    note(await native.service('structure', (each ? 'each|' : '') + spec.op, true))
  } catch (e) {
    note(e instanceof Error ? e.message : String(e))
  }
}

const quickToolDefs: Array<{ id: string; label: string; short: string; icon: string }> = [
  { id: 'null', label: 'Auto Null', short: 'Null', icon: 'M3 3H7M3 3V7M13 3H9M13 3V7M3 13H7M3 13V9M13 13H9M13 13V9M6 8H10M8 6V10' },
  { id: 'adjust', label: 'Adjustment Layer', short: 'Adj', icon: 'M8 2.5A5.5 5.5 0 1 0 8 13.5A5.5 5.5 0 1 0 8 2.5ZM8 2.5V13.5' },
  { id: 'precomp', label: 'Precompose Move All Attributes', short: 'Precomp', icon: 'M2.5 5.5H10.5V13.5H2.5ZM5.5 2.5H13.5V10.5' },
  { id: 'decompose', label: 'Decompose', short: 'Decomp', icon: 'M2.5 5.5H10.5V13.5H2.5ZM9 3H13.5V7.5M13.5 3L8.5 8' },
  { id: 'camera', label: 'Camera', short: 'Cam', icon: 'M2 5H10.5V11H2ZM10.5 7L14 5V11L10.5 9Z' },
  { id: 'anchor', label: 'Anchor Point (Center)', short: 'Anchor', icon: 'M8 2V5M8 11V14M2 8H5M11 8H14M11.5 8A3.5 3.5 0 1 1 4.5 8A3.5 3.5 0 1 1 11.5 8Z' },
  { id: 'ease', label: 'Easy Ease', short: 'Ease', icon: 'M2.5 13C6.5 13 9.5 3 13.5 3' },
]

export function QuickToolsBar({ compact = false, onMessage }: { compact?: boolean; onMessage: (msg: string) => void }) {
  return (
    <div class={'mk-qtools' + (compact ? ' is-compact' : '')} role="toolbar" aria-label="Quick Tools">
      <button type="button" class="mk-qtool-btn mk-each" aria-pressed={s.eachLayer}
        title="Create a separate Precomp, Null, Adjustment or Camera for each selected layer"
        onClick={() => { s.eachLayer = !s.eachLayer; draw() }}>
        {s.eachLayer ? 'Each layer' : 'Grouped'}
      </button>
      {quickToolDefs.map((t) => (
        <button
          type="button"
          class="mk-qtool-btn"
          title={t.label}
          aria-label={t.label}
          onClick={() => void runQuickTool(t.id, onMessage)}
        >
          <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d={t.icon} />
          </svg>
          <span>{t.short}</span>
        </button>
      ))}
    </div>
  )
}

function FolderGlyph({ icon, open }: { icon: FolderNode['icon']; open?: boolean }) {
  if (icon === 'star')
    return (
      <svg width="13" height="13" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
        <path d="M8 1.6l1.95 3.95 4.35.63-3.15 3.07.74 4.33L8 11.53 4.11 13.58l.74-4.33L1.7 6.18l4.35-.63Z" />
      </svg>
    )
  if (icon === 'recent')
    return (
      <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true">
        <circle cx="8" cy="8" r="5.5" />
        <path d="M8 4.8V8.2L10.4 9.6" stroke-linecap="round" />
      </svg>
    )
  if (icon === 'presets')
    return (
      <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.35" aria-hidden="true">
        <path d="M3 2.5H13V13.5L8 10.6L3 13.5Z" />
      </svg>
    )
  // Crisp filled Adobe/Animation Composer style folder icon
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      {open ? (
        <path d="M1.8 3.5C1.8 2.9 2.3 2.5 2.9 2.5H6.3L7.6 4H13.1C13.7 4 14.2 4.4 14.2 5V6H2.8L1.8 11.5V3.5ZM2.5 6.8H14.5L13.3 13.2C13.2 13.7 12.8 14 12.3 14H2.7C2.1 14 1.7 13.5 1.8 12.9L2.5 6.8Z" />
      ) : (
        <path d="M2.2 3.2C2.2 2.6 2.7 2.2 3.3 2.2H6.6L7.9 3.8H12.9C13.5 3.8 14 4.3 14 4.9V12.5C14 13.1 13.5 13.6 12.9 13.6H3.3C2.7 13.6 2.2 13.1 2.2 12.5V3.2Z" />
      )}
    </svg>
  )
}

export function useBeatMarkers({ onMessage }: { onMessage: (msg: string) => void }) {
  const [cfg, setCfg] = useState({
    scope: 'Composition',
    area: 'Entire layer',
    sensitivity: 75,
    spacing: 110,
    mode: 'All detected beats',
    bass: false,
    offset: 0,
    label: 9,
    prefix: 'Beat',
  })
  const [notice,setNotice]=useState('')
  const active=useRef(false)
  function message(text:string){setNotice(text);onMessage(text)}
  const [progress, report] = useState(-1)
  const cancel = useRef(false)
  useEffect(() => () => { cancel.current = true }, [])
  const busy = progress >= 0

  async function run(op: string) {
    if (!native) {
      message(`Beat markers (${op}) · select a layer in After Effects`)
      return
    }
    if (active.current || native.writing) return
    active.current=true
    cancel.current=false
    if(op==='detect'){report(0);message('Reading AE selection…')}
    let packet = op + '|' + cfg.scope
    try {
      if (ownerGate(false)) throw Error(ownerGate(false))
      if (!(await syncContext(true))) throw Error(native.message || native.state)
      if (ownerGate(true)) throw Error(ownerGate(true))
      if (op === 'detect') {
        const { token, audioPath } = native.context
        if (!audioPath) throw Error(native.context.audioIssue || 'Select one unlocked song, video or precomp with audio')
        let started=performance.now(),lastStage=''
        const job=await analyzeSelection(native.context,(percent,stage)=>{
          if(stage!==lastStage){lastStage=stage;started=performance.now()}
          const elapsed=(performance.now()-started)/1000
          const eta=percent>0 && elapsed>1 && stage==='Analyzing waveform' ? ' · ~'+Math.ceil(elapsed*(100-percent)/percent)+' s left' : ''
          report(Math.floor(percent))
          message(stage+' · '+Math.floor(percent)+'%'+eta)
        },()=>cancel.current)
        if(cancel.current)throw Error('Beat detection cancelled')
        if(token!==native.context.token)throw Error('Selection changed during analysis. Select the song and try again.')
        message('Detecting beats…')
        await new Promise(resolve=>setTimeout(resolve,20))
        if(cancel.current)throw Error('Beat detection cancelled')
        const beats = beatSamples(job, cfg.sensitivity, cfg.spacing, cfg.mode === 'Strong beats only', cfg.bass)
        if (!beats.length) {
          message('No beats found at this sensitivity')
          return
        }
        packet +=
          '|' +
          [
            cfg.area === 'Work area' ? 'work' : 'all',
            cfg.label,
            cfg.offset,
            cfg.prefix.replace(/[|\r\n]/g, ''),
            encodeURIComponent(audioPath),
            beats.join(','),
          ].join('|')
      }
      if(op==='detect'){report(101);message('Writing '+cfg.scope.toLowerCase()+' markers…')}
      message(await native.service('beats', packet, true))
    } catch (e) {
      message(e instanceof Error ? e.message : String(e))
    } finally {
      active.current=false
      report(-1)
    }
  }

  const panel = (
    <div class="mk-beat-panel">
      <div class="row">
        <B primary disabled={busy || !!ownerGate(false)} on={()=>void run('detect')}>Mark beats</B>
        <Select label="Markers" items={['Layer','Composition']} value={cfg.scope} on={scope=>setCfg({...cfg,scope})}/>
      </div>
      <small role="status">{notice || native?.context.audioIssue || 'Select a song, video or audio precomp.'}</small>
      {busy && <div class="row">
        <progress class="grow" value={progress>0 && progress<=100?progress:undefined} max={100} />
        {progress<=100 && <B on={()=>{cancel.current=true}}>Cancel</B>}
      </div>}
      <details>
      <summary>Beat options</summary>
      <div class="mk-beat-body">
        <div class="mk-edit-grid">
          <Select label="Analyze" items={['Entire layer', 'Work area']} value={cfg.area} on={(area) => setCfg({ ...cfg, area })} />
          <Select label="Peaks" items={['All detected beats', 'Strong beats only']} value={cfg.mode} on={(mode) => setCfg({ ...cfg, mode })} />
          <NumberBox f={num('Sensitivity', 75, 0, 100, 1)} value={cfg.sensitivity} on={(sensitivity) => setCfg({ ...cfg, sensitivity })} />
          <NumberBox f={num('Spacing (ms)', 110, 50, 2000, 10)} value={cfg.spacing} on={(spacing) => setCfg({ ...cfg, spacing })} />
          <NumberBox f={num('Offset (ms)', 0, -2000, 2000, 5)} value={cfg.offset} on={(offset) => setCfg({ ...cfg, offset })} />
          <NumberBox f={num('Label color', 9, 0, 16, 1)} value={cfg.label} on={(label) => setCfg({ ...cfg, label })} />
          <Text label="Marker prefix" value={cfg.prefix} max={40} on={(prefix) => setCfg({ ...cfg, prefix })} />
        </div>
        <label class="mk-check">
          <input type="checkbox" checked={cfg.bass} onChange={() => setCfg({ ...cfg, bass: !cfg.bass })} />
          Bass-focused onset detection
        </label>
        {!busy && (
          <div class="mk-action-row">
            <B disabled={!!ownerGate(false)} on={() => void run('previous')}>Prev</B>
            <B disabled={!!ownerGate(false)} on={() => void run('next')}>Next</B>
            <B disabled={!!ownerGate(false)} on={() => void run('clear')}>Clear</B>
          </div>
        )}
      </div>
      </details>
    </div>
  )
  return {panel,run,busy}
}

export async function applyCatalogItem(
  item: CatalogItem,
  note: (msg: string) => void,
  opts?: { exit?: boolean; browse?: boolean; replace?:boolean },
) {
  function finish(message: string) { update(message); note(s.message) }
  recent(prefs.recentStudio, item.id)
  if (!item.savedRecipe) s.activeRecipe = item.id
  s.editExit = item.kind === 'text' && (opts?.exit ?? item.name === 'Smooth Tracking Exit')

  if (item.source === 'saved' && item.savedRecipe) {
    load(item.savedRecipe)
    finish('Loaded preset · ' + item.name)
    return
  }
  if (item.source === 'command' && item.commandName) {
    if (native?.writing) return finish('Working…')
    const cmd = named(item.commandName)
    if (!native) {
      finish(item.name + ' · preview only')
      return
    }
    await execute([action(cmd)])
    finish(native.message)
    return
  }
  if (item.source === 'shape' && item.shapeKind) {
    const frames = prefs.defaultDuration || item.defaultFrames
    if (!native) {
      finish(item.name + ' (' + frames + 'f Trim Paths · demo preview)')
      return
    }
    const pre = ownerGate(false)
    if (pre) {
      finish(pre)
      return
    }
    if (!(await syncContext(true))) {
      finish(native.message || native.state)
      return
    }
    const g = ownerGate(true)
    if (g) {
      finish(g)
      return
    }
    try {
      finish(await native.service('structure', 'shape|' + frames + '|' + item.shapeKind, true))
    } catch (e) {
      finish(e instanceof Error ? e.message : String(e))
    }
    return
  }
  if (item.source === 'studio' && item.studioName) {
    const base = getPresetOptions(item.studioName, s.editExit)
    const isHit = item.kind === 'one-framer'
    const appliedOpts: Options = {
      ...base,
      frames: isHit || studio[item.studioName].group==='Color Correction' ? base.frames : opts?.browse && prefs.defaultDuration ? prefs.defaultDuration : base.frames,
      gain: opts?.browse ? +(base.gain * (prefs.defaultStrength / 100)).toFixed(3) : base.gain,
      reverse: opts?.exit !== undefined ? opts.exit : base.reverse,
    }
    const anchor = placement.includes(prefs.placement) ? prefs.placement : placement[0]
    if (!native) {
      finish(`Preview only · ${item.name} · ${appliedOpts.frames}f · ${anchor}`)
      return
    }
    const pre = ownerGate(false)
    if (pre) {
      finish(pre)
      return
    }
    if (!(await syncContext(true))) {
      finish(native.message || native.state)
      return
    }
    const g = ownerGate(true) || (!native.context.selection.layers ? 'Select a layer in After Effects' : '')
    if (g) {
      finish(g)
      return
    }
    if (!isPluginAvailable(item)) {
      finish((studio[item.id]?.plugins ?? [item.pluginMatch]).join(' + ') + ' · missing or incompatible in AE')
      return
    }
    try {
      finish(await native.service('studio', (opts?.replace?'replace|':'')+studioPacket(item.studioName, appliedOpts, anchor, native.context.comp!.width/native.context.comp!.height), true))
    } catch (e) {
      finish(e instanceof Error ? e.message : String(e))
    }
  }
}

export function BrowseView({ onMessage, status }: { onMessage: (msg: string) => void; status: string }) {
  const [pixelMotion,setPixelMotion] = useState(false)
  const beats = useBeatMarkers({onMessage})
  const [hoveredId, setHoveredId] = useState<string>('')
  const splitRef = useRef<HTMLDivElement>(null)
  const treeRef = useRef<HTMLDivElement>(null)
  const dragging = useRef(false)
  const dragStart = useRef([0, prefs.sidebarWidth])

  // A parked pointer should not keep the GPU animating.
  useEffect(() => {
    if (!hoveredId) return
    const timeout = setTimeout(() => setHoveredId(''), prefs.performance === 'Eco' ? 4000 : 10000)
    return () => clearTimeout(timeout)
  }, [hoveredId])

  // Clear hover immediately on tab/visibility change or folder switch
  useEffect(() => {
    const clear = () => setHoveredId('')
    document.addEventListener('visibilitychange', clear)
    window.addEventListener('blur', clear)
    return () => {
      document.removeEventListener('visibilitychange', clear)
      window.removeEventListener('blur', clear)
    }
  }, [])

  const items = folderItems(
    s.folderId,
    prefs.favPresets,
    prefs.recentStudio,
    prefs.saved,
    s.browserSearch,
    s.favOnly,
  )

  if (s.folderId === 'my-presets' && !s.browserSearch) {
    for (const name of new Set(Object.keys(prefs.studioOptions).map(k => k.replace(/\/out$/, '')))) {
      const saved = getCatalogItem(name)
      if (saved && (!s.favOnly || prefs.favPresets.includes(saved.id))) items.push(saved)
    }
  }

  function toggleFolder(id: string) {
    const idx = prefs.openFolders.indexOf(id)
    if (idx >= 0) prefs.openFolders.splice(idx, 1)
    else prefs.openFolders.push(id)
    update()
  }

  function selectFolder(id: string) {
    splitRef.current?.querySelector('.mk-grid-pane')?.scrollTo(0,0)
    s.folderId = id
    s.browserSearch = ''
    s.sidebarOpen = false
    setHoveredId('')
    draw()
  }

  function handleTreeKeyDown(e: KeyboardEvent) {
    const container = treeRef.current
    if (!container) return
    const rows = Array.from(container.querySelectorAll<HTMLButtonElement>('[data-folder-row]'))
    const idx = rows.indexOf(document.activeElement as HTMLButtonElement)
    if (idx < 0) return
    const id = rows[idx].dataset.folderId || ''
    const hasChildren = rows[idx].dataset.hasChildren === '1'
    const isOpen = rows[idx].getAttribute('aria-expanded') === 'true'
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      rows[(idx + 1) % rows.length]?.focus()
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      rows[(idx - 1 + rows.length) % rows.length]?.focus()
    } else if (e.key === 'ArrowRight' && hasChildren && !isOpen) {
      e.preventDefault()
      toggleFolder(id)
    } else if (e.key === 'ArrowLeft' && hasChildren && isOpen) {
      e.preventDefault()
      toggleFolder(id)
    }
  }

  function onDividerDown(e: PointerEvent) {
    e.preventDefault()
    dragging.current = true
    dragStart.current = [e.clientX, prefs.sidebarWidth]
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  }
  function onDividerMove(e: PointerEvent) {
    if (!dragging.current || !splitRef.current) return
    const next = Math.max(140, Math.min(320, Math.round(dragStart.current[1] + (e.clientX - dragStart.current[0]))))
    splitRef.current.style.setProperty('--sidebar-w', next + 'px')
    prefs.sidebarWidth = next
  }
  function onDividerUp() {
    if (!dragging.current) return
    dragging.current = false
    update()
  }

  const favSet = new Set(prefs.favPresets)

  return (
    <div class="mk-browse-shell">
      <div
        ref={splitRef}
        class={'mk-workspace' + (s.sidebarOpen ? ' is-drawer-open' : '')}
        style={{ '--sidebar-w': prefs.sidebarWidth + 'px', '--thumb-min': prefs.thumbSize + 'px' } as Record<string, string>}
      >
        {s.sidebarOpen && (
          <div class="mk-drawer-backdrop" onClick={() => { s.sidebarOpen = false; draw() }} />
        )}
        <aside class="mk-sidebar" aria-label="Preset folders">
          <div class="mk-search-row">
            <button
              type="button"
              class={'mk-fav-filter' + (s.favOnly ? ' is-active' : '')}
              aria-label="Filter favorites only"
              aria-pressed={s.favOnly}
              title="Show favorites only"
              onClick={() => {
                s.favOnly = !s.favOnly
                draw()
              }}
            >
              <svg width="13" height="13" viewBox="0 0 16 16" fill={s.favOnly ? 'currentColor' : 'none'} stroke="currentColor" stroke-width="1.35" aria-hidden="true">
                <path d="M8 1.6l1.95 3.95 4.35.63-3.15 3.07.74 4.33L8 11.53 4.11 13.58l.74-4.33L1.7 6.18l4.35-.63Z" />
              </svg>
            </button>
            <div class="mk-search-box">
              <svg class="mk-search-ic" width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
                <circle cx="7" cy="7" r="4.6" />
                <path d="M10.6 10.6L14 14" stroke-linecap="round" />
              </svg>
              <input
                type="search"
                aria-label="Search presets"
                placeholder="Search…"
                value={s.browserSearch}
                onInput={(e) => {
                  s.browserSearch = e.currentTarget.value
                  setHoveredId('')
                  draw()
                }}
              />
              {s.browserSearch && (
                <button
                  type="button"
                  class="mk-search-clear"
                  aria-label="Clear search"
                  onClick={() => {
                    s.browserSearch = ''
                    draw()
                  }}
                >
                  ×
                </button>
              )}
            </div>
          </div>

          <div ref={treeRef} class="mk-tree" role="tree" onKeyDown={handleTreeKeyDown}>
            {folderTree.map((node) => {
              const hasKids = !!node.children?.length
              const isOpen = hasKids && prefs.openFolders.includes(node.id)
              const active = !s.browserSearch && s.folderId === node.id
              return (
                <div class="mk-tree-group" key={node.id}>
                  <button
                    type="button"
                    role="treeitem"
                    data-folder-row="1"
                    data-folder-id={node.id}
                    data-has-children={hasKids ? '1' : '0'}
                    aria-selected={active}
                    aria-expanded={hasKids ? isOpen : undefined}
                    class={'mk-folder-row' + (active ? ' is-selected' : '') + (hasKids ? ' is-parent' : '')}
                    onClick={() => selectFolder(node.id)}
                  >
                    <span
                      class="mk-chevron"
                      onClick={(e) => {
                        if (!hasKids) return
                        e.stopPropagation()
                        toggleFolder(node.id)
                      }}
                    >
                      {hasKids ? (
                        <svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                          <path d={isOpen ? 'M2.5 4.2L6 7.8L9.5 4.2' : 'M4.2 2.5L7.8 6L4.2 9.5'} />
                        </svg>
                      ) : null}
                    </span>
                    <span class={'mk-ficon' + (node.icon === 'star' ? ' is-star' : '')}>
                      <FolderGlyph icon={node.icon} open={isOpen} />
                    </span>
                    <span class="mk-flabel">{node.label}</span>
                  </button>
                  {isOpen && node.children && (
                    <div class="mk-tree-children" role="group">
                      {node.children.map((child) => {
                        const childActive = !s.browserSearch && s.folderId === child.id
                        return (
                          <button
                            key={child.id}
                            type="button"
                            role="treeitem"
                            data-folder-row="1"
                            data-folder-id={child.id}
                            data-has-children="0"
                            aria-selected={childActive}
                            class={'mk-folder-row is-child' + (childActive ? ' is-selected' : '')}
                            onClick={() => selectFolder(child.id)}
                          >
                            <span class="mk-chevron" />
                            <span class="mk-ficon">
                              <FolderGlyph icon="folder" />
                            </span>
                            <span class="mk-flabel">{child.label}</span>
                          </button>
                        )
                      })}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </aside>

        <div
          class="mk-divider"
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize folder sidebar"
          tabIndex={0}
          onPointerDown={onDividerDown}
          onPointerMove={onDividerMove}
          onPointerUp={onDividerUp}
          onPointerCancel={onDividerUp}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
              e.preventDefault()
              prefs.sidebarWidth = Math.max(140, Math.min(320, prefs.sidebarWidth + (e.key === 'ArrowRight' ? 12 : -12)))
              update()
            }
          }}
        >
          <span class="mk-grip-dots" aria-hidden="true">⋮</span>
        </div>

        <section class="mk-grid-pane" aria-label="Preset grid">
          {s.folderId === 'transitions' && !s.browserSearch && !s.favOnly && !s.replaceMode && (
            <div class="mk-ramp">
              <div class="wrap">
                <small>Native Time Remap · 600% → 40% → 600%</small>
                <label title="Enables frame blending for the composition and Pixel Motion on these layers. Slower to render.">
                  <input type="checkbox" checked={pixelMotion} onChange={() => setPixelMotion(!pixelMotion)} /> Pixel Motion
                </label>
              </div>
              {pixelMotion && <small>Also enables comp frame blending.</small>}
              <small>Retime video and its audio. Keep music on a separate layer.</small>
              <div class="wrap">
                <B primary on={() => void runQuickTool('push',onMessage,pixelMotion)} t="Time Remap and 100–143% relative scale on each selected video">Velocity + Zoom</B>
                <B on={() => void runQuickTool('velocity',onMessage,pixelMotion)} t="Time Remap only on each selected video">Ramp only</B>
              </div>
            </div>
          )}
          <small>AE stills for default grades and impacts · other previews simulated</small>
          {(beats.busy || items.some(item=>item.beatOp)) && beats.panel}
          {s.replaceMode && (
            <div class="mk-replace-bar">
              <span>Choose a preset to edit</span>
            <B on={() => { s.replaceMode = false; go('Edit') }}>Cancel</B>
            </div>
          )}

          {items.length > 0 ? (
            <div class="mk-grid">
              {items.map((item) => (
                <PresetCard
                  key={item.id}
                  item={item}
                  playing={hoveredId === item.id}
                  selected={s.activeRecipe === item.id}
                  fav={favSet.has(item.id)}
                  unavailable={!isPluginAvailable(item)}
                  durationOverride={item.defaultFrames===1 ? undefined : prefs.defaultDuration || undefined}
                  strengthOverride={prefs.defaultStrength === 100 ? undefined : prefs.defaultStrength}
                  onHover={() => setHoveredId(item.id)}
                  onLeave={() => setHoveredId((prev) => (prev === item.id ? '' : prev))}
                  onApply={() => {
                    if (item.beatOp) {
                      recent(prefs.recentStudio, item.id)
                      update()
                      void beats.run(item.beatOp)
                      return
                    }
                    if (s.replaceMode) {
                      s.editExit = item.name === 'Smooth Tracking Exit'
                      s.activeRecipe = item.id
                      s.replaceMode = false
                      go('Edit')
                      onMessage('Selected ' + item.name)
                      return
                    }
                    void applyCatalogItem(item, onMessage, { browse: true })
                  }}
                  onEdit={() => {
                    if (item.beatOp) {
                      const panel = splitRef.current?.querySelector<HTMLDetailsElement>('.mk-beat-panel details')
                      if (panel) { panel.open = true; panel.scrollIntoView({block:'nearest'}) }
                      return
                    }
                    if (item.savedRecipe) { load(item.savedRecipe); return }
                    s.editExit = item.name === 'Smooth Tracking Exit'
                    s.activeRecipe = item.id
                    s.replaceMode = false
                    go('Edit')
                  }}
                  onFav={() => {
                    toggle(prefs.favPresets, item.id)
                  }}
                />
              ))}
            </div>
          ) : (
            <div class="mk-empty">
              <strong>
                {s.browserSearch
                  ? 'No presets matching "' + s.browserSearch + '"'
                  : s.folderId === 'favorites'
                    ? 'No favorite presets yet'
                    : s.folderId === 'recent'
                      ? 'No recently used presets'
                      : 'No saved presets yet'}
              </strong>
              <small>
                {s.browserSearch
                  ? 'Try a shorter term like zoom, shake, glitch, blur or fade.'
                  : s.folderId === 'favorites'
                    ? 'Click the star on any preset thumbnail to keep it here.'
                    : s.folderId === 'recent'
                      ? 'Click any preset to apply it and build your recent list.'
                      : 'Customize a preset in Edit or Graph and save it locally.'}
              </small>
              {s.browserSearch && (
                <B on={() => { s.browserSearch = ''; draw() }}>Clear search</B>
              )}
              {s.folderId === 'my-presets' && (
                <B on={() => go('Edit')}>Open Edit Inspector</B>
              )}
            </div>
          )}

        </section>
      </div>

      <footer class="mk-bottom-bar">
        <label class="mk-grid-slider" title="Thumbnail grid size">
          <span>Grid Size</span>
          <input
            type="range"
            aria-label="Grid Size"
            min={112}
            max={264}
            step={4}
            value={prefs.thumbSize}
            onInput={(e) => {
              const v = +e.currentTarget.value
              prefs.thumbSize = v
              splitRef.current?.style.setProperty('--thumb-min', v + 'px')
            }}
            onChange={() => update()}
          />
        </label>

        <div class="mk-bar-controls">
          <label class="mk-mini-field" title="Default animation duration in frames">
            <span>Duration</span>
            <input
              type="number"
              aria-label="Duration frames"
              min={1}
              max={600}
              placeholder="Auto"
              value={prefs.defaultDuration || ''}
              onInput={(e) => {
                const n = e.currentTarget.value ? Math.max(1, Math.min(600, Math.round(+e.currentTarget.value))) : 0
                prefs.defaultDuration = n
                update()
              }}
            />
            <em>f</em>
          </label>
          <label class="mk-mini-field" title="Global effect strength percentage">
            <span>Strength</span>
            <input
              type="number"
              aria-label="Strength percent"
              min={10}
              max={200}
              step={5}
              value={prefs.defaultStrength}
              onInput={(e) => {
                const n = Math.max(10, Math.min(200, Math.round(+e.currentTarget.value || 100)))
                prefs.defaultStrength = n
                update()
              }}
            />
            <em>%</em>
          </label>
          <Select
            label="Placement"
            items={placement}
            value={placement.includes(prefs.placement) ? prefs.placement : placement[0]}
            on={(v) => {
              prefs.placement = v
              update()
            }}
          />
        </div>

        <span class="mk-status-line" role="status" title={status}>
          {status}
        </span>
      </footer>
    </div>
  )
}

const trackLabels: Record<string, string> = {
  dots:'Dots Frequency',colorDots:'Dots Frequency',rings:'Rings Frequency',tone:'Tint %',
  bccBlur: 'Blur', bccGlow: 'Glow mix',
  x: 'Pos X',
  y: 'Pos Y',
  z: 'Zoom %',
  sx: 'Scale X %',
  sy: 'Scale Y %',
  turn: 'Rotation °',
  rotate: 'Rotation °',
  angle: 'Rotation °',
  opacity: 'Opacity %',
  blur: 'Dir Blur',
  radial: 'Radial Blur',
  spin: 'Spin Blur',
  soft: 'Text Blur',
  softness: 'Softness',
  shutter: 'Shutter',
  glow: 'Glow Intensity',
  brightness: 'Glow Brightness',
  width: 'Glow Width',
  radius: 'Glow Radius',
  light: 'Exposure',
  exposure: 'Exposure',
  rays: 'Rays Brightness',
  length: 'Rays Length',
  shake: 'Amplitude',
  frequency: 'Frequency',
  distance: 'Zoom Δ %',
  shift: 'Shift X',
  rgb: 'RGB Distort',
  redWarp: 'Red Warp',
  blueWarp: 'Blue Warp',
  chroma: 'Chroma Warp',
  toZ: 'To Z Dist',
  flicker: 'Flicker',
  red: 'Red Blur',
  blue: 'Blue Blur',
  green: 'Green Blur',
  lens: 'Lens FOV',
  twirl: 'Twirl °',
  wave: 'Wave Height',
  warp: 'Displacement',
  white: 'White Opacity',
  black: 'Black Opacity',
  rise: 'Position Y',
  slide: 'Position X',
  size: 'Scale %',
  wide: 'Width Scale %',
  tracking: 'Tracking',
  scramble: 'Char Offset',
  volume: 'Audio Level (dB)',
  wet: 'Reverb Wet %',
  dry: 'Reverb Dry %',
  decay: 'Reverb Decay',
  low: 'Low Pass Hz',
  high: 'High Pass Hz',
  bass: 'Bass dB',
  contrast: 'Contrast',
  sharp: 'Sharpen',
  poster: 'Posterize',
  lines: 'Scanlines',
  mosaic: 'Mosaic Blocks',
  stretch: 'Stretch',
}

export function EditView({ onMessage, status }: { onMessage: (msg: string) => void; status: string }) {
  const [playing, setPlaying] = useState(false)
  useEffect(() => {
    const stop = () => setPlaying(false)
    document.addEventListener('visibilitychange', stop)
    window.addEventListener('blur', stop)
    return () => {
      document.removeEventListener('visibilitychange', stop)
      window.removeEventListener('blur', stop)
    }
  }, [])
  const item = getCatalogItem(s.activeRecipe) || getCatalogItem('Smooth Zoom In')!
  const isStudio = item.source === 'studio' && !!item.studioName
  const isText = item.kind === 'text' && isStudio
  const isHit = item.kind === 'one-framer'
  const isAudio = item.kind === 'audio' && isStudio
  const isPlugin = !!item.pluginMatch
  const grade = studio[item.id]?.group==='Color Correction'
  const settings: Options = isStudio ? getPresetOptions(item.studioName!, isText && s.editExit) : defaults('Smooth Zoom In')

  function change(patch: Partial<Options>) {
    if (!item.studioName) return
    setPresetOptions(item.studioName, { ...settings, ...patch }, isText && s.editExit)
    draw()
  }

  function copyFromGraph() {
    const p = params('Curve editor')
    if (['Spring', 'Elastic', 'Bounce'].includes(String(p.ease))) {
      onMessage('Choose cubic handles in Graph for recipe easing')
      return
    }
    change({ curve: [+p.X1, +p.Y1, +p.X2, +p.Y2] })
    onMessage('Copied handles from Graph editor')
  }

  async function removeAnimation() {
    if (!native) {
      onMessage('Remove MotionKit animation · preview mode (ready for After Effects)')
      return
    }
    const pre = ownerGate(false)
    if (pre) {
      onMessage(pre)
      return
    }
    if (!(await syncContext(true))) {
      onMessage(native.message || native.state)
      return
    }
    const g = ownerGate(true)
    if (g) {
      onMessage(g)
      return
    }
    try {
      onMessage(await native.service('structure', 'remove|0', true))
    } catch (e) {
      onMessage(e instanceof Error ? e.message : String(e))
    }
  }

  const variantName = Object.keys(curves).find((k) => curves[k].every((v, i) => v === settings.curve[i])) || 'Custom'
  const trackKeys = Object.keys(settings.tracks)
  const profile = studio[item.id]
  const hasGain = trackKeys.some((k) => !['opacity', 'dry', 'decay', 'low', 'high', 'poster', 'mosaic', 'stretch', 'invert'].includes(k))
  const hasDirection = trackKeys.some((k) => /^(x|y|shift|turn|rotate|angle|slide|rise|twirl)$/.test(k))
  const hasBlur = settings.motionBlur || trackKeys.some((k) => /^(focus|blur|bccBlur|spin|radial|soft|shutter|softness)$/.test(k))
  const available = isPluginAvailable(item)
  const anchor = placement.includes(prefs.placement) ? prefs.placement : placement[0]
  const inv = native?.context.effects || []

  return (
    <div class="mk-edit-shell">
      <div class="mk-edit-layout">
        <div class="mk-edit-left">
          <div
            class="mk-edit-preview-box"
            onPointerEnter={() => setPlaying(true)}
            onPointerLeave={() => setPlaying(false)}
          >
            <PresetStage item={item} playing={playing} settings={settings} durationOverride={item.source === 'shape' ? prefs.defaultDuration || undefined : undefined} />
          </div>
          <div class="mk-edit-meta">
            <div class="row">
              <strong class="grow">{item.name}</strong>
              {item.provider && <span class="mk-provider">{item.provider === 'S' ? 'Sapphire' : item.provider === 'BCC' ? 'Continuum' : 'Deep Glow'}</span>}
              <button
                type="button"
                class={'mk-star' + (prefs.favPresets.includes(item.id) ? ' is-fav' : '')}
                aria-label="Toggle favorite"
                onClick={() => toggle(prefs.favPresets, item.id)}
              >
                ★
              </button>
            </div>
            <small>Simulated preview · hover to play · {item.kind.replace('-', ' ')}</small>
            {trackKeys.some(k => ['red','green','blue'].includes(k)) && <small>Uses per-channel blur to approximate color separation.</small>}
            {item.id === 'Smooth Twixtor-style Motion Accent' && <small>Zoom and radial blur only. Source speed stays unchanged.</small>}
            {profile?.cut && <small>{settings.tracks.fade ? 'Overlap both shots for the full dissolve. Only the upper layer fades.' : 'For adjacent shots, place the playhead at the cut and choose Center on Playhead.'}</small>}
            {isAudio && <small>Levels are relative to the current stereo pair. Allow room for tails inside the layer.</small>}
          </div>

          <div class="mk-edit-actions">
            <B
              primary
              disabled={!!native && (!!ownerGate(false) || !available)}
              on={() => void applyCatalogItem(item, onMessage, { exit: isText ? s.editExit : settings.reverse })}
            >
              {isText ? (s.editExit ? 'Apply Exit' : 'Apply Entrance') : 'Apply'}
            </B>
            {isText && <B disabled={!!native && !!ownerGate(false)} on={() => void applyCatalogItem(item,onMessage,{exit:!s.editExit})}>
              {s.editExit?'Animate In':'Animate Out'}
            </B>}
            {(grade || isHit) && <B disabled={!!native && !available} on={()=>void applyCatalogItem(item,onMessage,{replace:true})}
              t="Overwrite only static controls of this MotionKit stack on selected layers">Update stack</B>}
            <B on={() => { s.replaceMode = true; go('Browse') }}>Replace</B>
            {isStudio && (
              <B on={() => { setPresetOptions(item.studioName!, { ...defaults(item.studioName!), reverse: isText && s.editExit }, isText && s.editExit); onMessage('Reset ' + item.name); draw() }}>
                Reset
              </B>
            )}
            {item.commandName && <B on={() => saveAs(item.commandName!)}>Save</B>}
            {isStudio && <B on={() => {
              prefs.studioOptions[item.studioName! + (isText && s.editExit ? '/out' : '')] = settings
              update('Saved ' + item.name)
              onMessage(s.message)
            }}>Save</B>}
            <B cls="mk-danger-btn" on={() => void removeAnimation()}>
              Remove MK effects &amp; animators
            </B>
          </div>
        </div>

        <div class="mk-edit-right">
          {isStudio ? (
            <>
              <div class="mk-inspector-group">
                <div class="mk-inspector-title">Timing &amp; Placement</div>
                <div class="mk-edit-grid">
                  {!grade && (
                    <Select
                      label="Placement"
                      items={placement}
                      value={anchor}
                      on={(v) => {
                        prefs.placement = v
                        update()
                      }}
                    />
                  )}
                  {!grade && (
                    <NumberBox
                      f={num('Duration', settings.frames, 1, isHit?3:600, 1, 'f')}
                      value={settings.frames}
                      on={(frames) => change({ frames })}
                    />
                  )}
                  {isText && (
                    <Select
                      label="Phase"
                      items={['Animate In', 'Animate Out']}
                      value={s.editExit ? 'Animate Out' : 'Animate In'}
                      on={(v) => {
                        s.editExit = v === 'Animate Out'
                        draw()
                      }}
                    />
                  )}
                  {!grade && !isText && !isHit && !isAudio && (
                    <Select
                      label="Phase"
                      items={['Animate In', 'Animate Out']}
                      value={settings.reverse ? 'Animate Out' : 'Animate In'}
                      on={(v) => change({ reverse: v === 'Animate Out' })}
                    />
                  )}
                  {profile?.shake && <>
                    <NumberBox f={num('Frequency · cycles',3,.25,10,.25)} value={settings.frequency} on={frequency=>change({frequency})}/>
                    <NumberBox f={num('Decay',3,0,12,.25)} value={settings.decay} on={decay=>change({decay})}/>
                    <NumberBox f={num('Axis °',0,-180,180,1)} value={settings.axis} on={axis=>change({axis})}/>
                    <NumberBox f={num('Roll °',2,0,30,.5)} value={settings.roll} on={roll=>change({roll})}/>
                    <NumberBox f={num('Seed',73,0,65535,1)} value={settings.seed} on={seed=>change({seed})}/>
                  </>}
                  {profile?.typography && <>
                    <Select label="Grouping" value={settings.grouping} items={['Characters','Words','Lines','Layer']} on={grouping=>change({grouping})}/>
                    <NumberBox f={num('Stagger %',42,0,90,1)} value={Math.round(settings.stagger*100)} on={v=>change({stagger:v/100})}/>
                    <NumberBox f={num('Softness %',100,0,100,1)} value={settings.softness} on={softness=>change({softness})}/>
                    {Object.values(settings.tracks).some(t=>t.length>2) && <NumberBox f={num('Rebound',1,0,2,.1)} value={settings.bounce} on={bounce=>change({bounce})}/>}
                  </>}
                  {settings.tracks.z && (settings.tracks.x||settings.tracks.y||settings.tracks.turn) &&
                    <label class="mk-check"><input type="checkbox" checked={settings.edge} onChange={()=>change({edge:!settings.edge})}/>Protect edges</label>}
                  {hasGain && (
                    <NumberBox
                      f={num(profile?.shake?'Amplitude':'Intensity', 100, 10, 200, 5, '%')}
                      value={Math.round(settings.gain * 100)}
                      on={(pct) => change({ gain: +(pct / 100).toFixed(2) })}
                    />
                  )}
                  {hasDirection && (
                    <Select
                      label="Direction"
                      items={['Forward', 'Reverse']}
                      value={settings.direction === 1 ? 'Forward' : 'Reverse'}
                      on={(v) => change({ direction: v === 'Forward' ? 1 : -1 })}
                    />
                  )}
                </div>
              </div>

              {!grade && !isHit && (
                <div class="mk-inspector-group">
                  <div class="mk-inspector-title">Easing &amp; Motion</div>
                  <div class="mk-edit-grid">
                    <Select
                      label={isAudio ? 'Fade Curve' : 'Easing'}
                      items={[...Object.keys(curves), 'Custom']}
                      value={variantName}
                      on={(v) => (v === 'Custom' ? copyFromGraph() : change({ curve: curves[v] }))}
                    />
                    {!isText && !isAudio && (!isPlugin || settings.tracks.distance) && (
                      <NumberBox
                        f={num('Rotation', 0, -360, 360, 1, '°')}
                        value={settings.rotation}
                        on={(rotation) => change({ rotation })}
                      />
                    )}
                    {hasBlur && (
                      <NumberBox
                        f={num('Blur', 1, 0, 3, 0.05)}
                        value={settings.blur}
                        on={(blur) => change({ blur })}
                      />
                    )}
                  </div>
                  <div class="mk-action-row">
                    {!isText && !isAudio && !isPlugin && (
                      <label class="mk-check">
                        <input
                          type="checkbox"
                          checked={settings.motionBlur}
                          onChange={() => change({ motionBlur: !settings.motionBlur })}
                        />
                        Motion Blur
                      </label>
                    )}
                    <B on={() => {
                      const [X1,Y1,X2,Y2]=settings.curve
                      Object.assign(params('Curve editor'),{X1,Y1,X2,Y2,ease:variantName,reverse:'Off'})
                      go('Graph')
                    }}>Edit in Graph</B>
                    <B on={copyFromGraph}>Use Graph Curve</B>
                  </div>
                </div>
              )}

              <div class="mk-inspector-group">
                <div class="mk-inspector-title">{isPlugin ? 'Plugin Parameters' : 'Animation Parameters'}</div>
                <div class="mk-edit-grid">
                  {Object.entries(settings.tracks)
                    .filter(([k]) => k !== 'invert' && !(profile?.shake && ['x','y','z','turn'].includes(k)))
                    .map(([k, list]) =>
                      list.map((val, idx) => {
                        const suffix = list.length === 1 ? '' : idx === 0 ? ' · Start' : idx === list.length - 1 ? ' · End' : ' · ' + idx
                        const min = k === 'volume' ? -96 : ['low', 'high', 'decay', 'poster', 'mosaic', 'stretch'].includes(k) ? 1 : -360
                        const max = k === 'volume' ? 0 : 20000
                        return (
                          <NumberBox
                            key={k + '-' + idx}
                            f={num((trackLabels[k] || k) + suffix, val, min, max, 0.1)}
                            value={val}
                            on={(v) => {
                              const next = list.slice()
                              next[idx] = v
                              change({ tracks: { ...settings.tracks, [k]: next } })
                            }}
                          />
                        )
                      }),
                    )}
                </div>
                {isPlugin && (
                  <small>
                    Requires compatible licensed English controls · {(studio[item.id]?.plugins ?? [item.pluginMatch]).join(' + ')} ·{' '}
                    {native
                      ? inv.find((e) => e.matchName === item.pluginMatch)?.version || 'not detected in After Effects'
                      : 'preview only · not checked'}
                  </small>
                )}
                {isHit && <small>Creates a 1–3 frame adjustment per selected visual layer. Existing adjustments must match the duration.</small>}
              </div>
            </>
          ) : (
            <div class="mk-inspector-group">
              <div class="mk-inspector-title">Preset Details</div>
              {item.source === 'shape' && (
                <div class="mk-edit-grid">
                  <NumberBox
                    f={num('Draw Duration', prefs.defaultDuration || item.defaultFrames, 1, 600, 1, 'f')}
                    value={prefs.defaultDuration || item.defaultFrames}
                    on={(v) => {
                      prefs.defaultDuration = v
                      update()
                    }}
                  />
                </div>
              )}
              <small>
                {item.source === 'shape'
                  ? 'Creates a native After Effects Shape Layer with Trim Paths animated at the playhead.'
                  : item.source === 'command'
                    ? 'Uses MotionKit native composition command. Click Apply or open its full editor below.'
                    : 'Click Apply to execute directly on the active After Effects composition.'}
              </small>
              {item.commandName && (
                <B on={() => open(item.commandName!)}>Open Full Command Editor</B>
              )}
            </div>
          )}
        </div>
      </div>

      <footer class="mk-bottom-bar">
        <span class="mk-status-line" role="status">{status || 'Adjust parameters and click Apply'}</span>
      </footer>
    </div>
  )
}
