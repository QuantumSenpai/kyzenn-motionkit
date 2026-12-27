import { useState } from 'preact/hooks'
import { byId, parsePreset, recipe } from './core.ts'
import type { PresetRecipe } from './contracts.ts'
import { draw, load, prefs, saveAs, state as s, stock, toggle, update } from './state.ts'
import { B, Select, Tabs, Text } from './ui.tsx'
import { PinnedEffects } from './effects.tsx'
import { Thumb } from './thumb.tsx'
const all = () => [...prefs.saved, ...stock]
function store(p: PresetRecipe) {
  const valid = parsePreset(JSON.stringify(p))
  if (all().some((x) => x.name === valid.name)) throw Error('Choose a unique name')
  prefs.saved.unshift(valid)
  s.modal = ''
  update('Saved ' + p.name)
}
export function Save() {
  const [error, set] = useState('')
  return (
    <>
      <Text
        label="Preset name"
        value={s.saveName}
        on={(v) => {
          s.saveName = v
          draw()
        }}
      />
      <Text
        label="Tags separated by commas"
        value={s.tags}
        on={(v) => {
          s.tags = v
          draw()
        }}
      />
      <Select
        label="Folder"
        items={['', ...prefs.folders]}
        value={s.folder}
        on={(v) => {
          s.folder = v
          draw()
        }}
      />
      {error && <p class="error">{error}</p>}
      <B
        primary
        on={() => {
          try {
            store({
              ...recipe(s.saveName.trim(), s.saveActions),
              tags: s.tags
                .split(',')
                .map((t) => t.trim())
                .filter(Boolean),
              folder: s.folder,
            })
          } catch (e) {
            set(String(e))
          }
        }}
      >
        Save locally
      </B>
    </>
  )
}
export function exportJson(
  p: PresetRecipe | { name: string; version: 1; preferences: unknown; conversionPresets: unknown },
) {
  const a = document.createElement('a')
  a.download = p.name.replace(/[^\p{L}\p{N} _-]/gu, '_') + '.json'
  a.href = URL.createObjectURL(new Blob([JSON.stringify(p, null, 2)], { type: 'application/json' }))
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
export function Library() {
  const f = s.library
  const [edit, set] = useState<PresetRecipe | null>(null),
    [folder, newFolder] = useState('')
  const list = all().filter((p) => {
    const names = p.actions.map((a) => byId(a.id))
    return (
      (f.scope === 'All' || (f.scope === 'Pinned' ? prefs.pins : prefs.recentPresets).includes(p.name)) &&
      (!f.folder || p.folder === f.folder) &&
      (f.category === 'All' || names.some((c) => c.category === f.category)) &&
      [p.name, p.folder, ...p.tags, ...names.map((c) => c.name)]
        .join(' ')
        .toLowerCase()
        .includes(f.q.toLowerCase())
    )
  })
  if (f.scope === 'Recent')
    list.sort((a, b) => prefs.recentPresets.indexOf(a.name) - prefs.recentPresets.indexOf(b.name))
  return (
    <div class="pad stack">
      <div class="row">
        <h1>Library</h1>
        <B i="Save" on={() => saveAs(s.last)}>
          Save current
        </B>
        <B
          i={f.view === 'Grid' ? 'List' : 'Library'}
          t="Toggle view"
          on={() => {
            f.view = f.view === 'Grid' ? 'List' : 'Grid'
            draw()
          }}
        />
      </div>
      <Text
        label="Search presets"
        placeholder="Search names, tags or commands"
        value={f.q}
        on={(v) => {
          f.q = v
          draw()
        }}
      />
      <div class="wrap">
        <Tabs
          items={['All', 'Pinned', 'Recent']}
          value={f.scope}
          on={(v) => {
            f.scope = v
            draw()
          }}
        />
        <Select
          label="Category"
          value={f.category}
          items={['All', 'Curve', 'Motion', 'Figma', 'Reels', 'Typography', 'Shape', 'Speaker']}
          on={(v) => {
            f.category = v
            draw()
          }}
        />
        <Select
          label="Folder"
          value={f.folder}
          items={['', ...prefs.folders]}
          on={(v) => {
            f.folder = v
            draw()
          }}
        />
      </div>
      <details>
        <summary>Folders & import</summary>
        <div class="stack pad">
          <div class="row">
            <Text label="New collection" value={folder} on={newFolder} />
            <B
              i="Add"
              t="Create folder"
              disabled={!folder.trim() || prefs.folders.includes(folder.trim())}
              on={() => {
                prefs.folders.push(folder.trim())
                newFolder('')
                update('Folder created')
              }}
            />
          </div>
          <label>
            Import v1 JSON
            <input
              type="file"
              accept=".json"
              onChange={async (e) => {
                const file = e.currentTarget.files?.[0]
                e.currentTarget.value = ''
                if (!file) return
                try {
                  if (file.size > 200000) throw Error('Limit 200 KB')
                  const p = parsePreset(await file.text())
                  store(p)
                  if (p.folder && !prefs.folders.includes(p.folder)) {
                    prefs.folders.push(p.folder)
                    update('Imported preset')
                  }
                } catch (err) {
                  update('Import rejected · ' + String(err).slice(0, 75))
                }
              }}
            />
          </label>
        </div>
      </details>
      {f.scope!=='Recent' && <PinnedEffects query={f.q}/>}
      {edit && (
        <div class="stack job">
          <Text label="Rename" value={edit.name} on={(v) => set({ ...edit, name: v })} />
          <Text label="Tags" value={edit.tags.join(',')} on={(v) => set({ ...edit, tags: v.split(',') })} />
          <Select
            label="Move to folder"
            items={['', ...prefs.folders]}
            value={edit.folder}
            on={(v) => set({ ...edit, folder: v })}
          />
          <div class="row">
            <B on={() => set(null)}>Cancel</B>
            <B
              primary
              on={() => {
                const i = prefs.saved.indexOf(prefs.saved.find((x) => x.actions === edit.actions)!)
                if (i < 0 || all().some((x) => x.actions !== edit.actions && x.name === edit.name))
                  return update('Name in use')
                try {
                  const v = parsePreset(JSON.stringify(edit)),
                    old = prefs.saved[i].name
                  prefs.saved[i] = v
                  for (const a of [prefs.pins, prefs.recentPresets])
                    if (a.includes(old)) a[a.indexOf(old)] = v.name
                  set(null)
                  update('Saved changes')
                } catch {
                  update('Invalid name or tags')
                }
              }}
            >
              Save changes
            </B>
          </div>
        </div>
      )}
      {!list.length && <p>No matching presets</p>}
      <div class={f.view === 'Grid' ? 'library' : 'stack'}>
        {list.slice(0, f.limit).map((p) => {
          const c = byId(p.actions[0].id),
            custom = prefs.saved.includes(p)
          return (
            <div key={p.name} class={'asset ' + f.view}>
              <button class="tile" title={p.name} onClick={() => load(p)}>
                {f.view === 'Grid' && <Thumb name={c.name} />}
                <span>
                  {p.name}
                  <br />
                  <small>{[p.folder, ...p.tags].filter(Boolean).join(' · ') || c.category}</small>
                </span>
              </button>
              <div class="wrap">
                <B
                  i="Pin"
                  active={prefs.pins.includes(p.name)}
                  t={'Pin ' + p.name}
                  on={() => toggle(prefs.pins, p.name)}
                />
                <B
                  i="Copy"
                  t="Duplicate"
                  on={() => {
                    saveAs(p.name, p.actions)
                    s.tags = p.tags.join(',')
                    s.folder = p.folder
                  }}
                />
                {custom ? (
                  <B
                    i="Edit"
                    t="Rename or move"
                    on={() => {
                      set(p)
                      document.querySelector('main')?.scrollTo(0, 0)
                    }}
                  />
                ) : (
                  <B
                    i="Reset"
                    t="Reset defaults"
                    on={() => {
                      delete s.settings[c.name]
                      update('Defaults restored for ' + c.name)
                    }}
                  />
                )}
                <B i="Save" t="Export JSON" on={() => exportJson(p)} />
              </div>
            </div>
          )
        })}
      </div>
      {list.length > f.limit && (
        <B
          on={() => {
            f.limit += 30
            draw()
          }}
        >
          Show more
        </B>
      )}
    </div>
  )
}
