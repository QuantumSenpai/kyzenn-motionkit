import { exportJson } from './library.tsx'
import { useState } from 'preact/hooks'
import { bg, color, font, num, timing } from './core.ts'
import { native, initial, prefs, profiles, update } from './state.ts'
import { B, Fields, Section, Select, Tabs } from './ui.tsx'
export function Settings() {
  const [reset, ask] = useState(false)
  return (
    <div class="split">
      <div>
        <div class="pad stack">
          <h1>Settings</h1>
          <small>KYZENN MotionKit · 0.1.0</small>
          <small>Less repetition. More creation.</small>
        </div>
        {!native && (
          <Section title="Demo host">
            <Tabs
              items={['AE', 'Pr']}
              value={prefs.host}
              on={(v) => {
                prefs.host = v === 'AE' ? 'AE' : 'Pr'
                update()
              }}
            />
            <small>Simulated selection · no Adobe connection</small>
          </Section>
        )}
        <Section title="Performance">
          <Tabs
            items={['Eco', 'Balanced', 'Performance']}
            value={prefs.performance}
            on={(v) => {
              prefs.performance = v
              update()
            }}
          />
          <small>Playback limit · 15 / 30 / 60 fps. Preview quality can lower this.</small>
          <label class="row">
            <input
              type="checkbox"
              checked={prefs.reduce}
              onChange={(e) => {
                prefs.reduce = e.currentTarget.checked
                update()
              }}
            />
            Reduce interface motion
          </label>
        </Section>
        <Section title="Workspace">
          <Select
            label="Profile"
            items={profiles}
            value={prefs.profile}
            on={(v) => {
              prefs.profile = v
              update()
            }}
          />
          <small>
            Edit this profile’s action groups on Home. Assign Option + digit shortcuts in Commands.
          </small>
          <B
            on={() => {
              if (reset) {
                prefs.workspaces = initial().workspaces
                prefs.pins = initial().pins
                prefs.keys = {}
                ask(false)
                update('Groups, pins and shortcuts restored')
              } else ask(true)
            }}
          >
            {reset ? 'Confirm reset groups, pins & shortcuts' : 'Restore defaults'}
          </B>
        </Section>
      </div>
      <div>
        <Section title="Brand settings">
          <Fields
            p={prefs.brand}
            fields={{
              color,
              bg,
              font,
              radius: num('Radius', 4, 0, 30),
              spacing: num('Spacing', 6, 0, 40),
              duration: timing.duration,
              ease: timing.ease,
            }}
            change={(k, v) => {
              prefs.brand[k] = v
              update()
            }}
          />
          <small>Use brand copies compatible fields to a recipe.</small>
        </Section>
        <Section title="Local storage">
          <B
            on={() => {
              try {
                exportJson({
                  name: 'MotionKit settings ' + Date.now(),
                  version: 1,
                  preferences: prefs,
                  conversionPresets: JSON.parse(localStorage.getItem('motionkit.convert.v1') || '{}'),
                })
              } catch {
                update('Cannot export settings. Check local storage and download permissions.')
              }
            }}
          >
            Back up preferences
          </B>
          <p>
            Saved presets, groups and preferences stay in this panel.{' '}
            {native ? 'Companion history stays on this Mac.' : 'Demo selections and jobs clear on reload.'}
          </p>
        </Section>
      </div>
    </div>
  )
}
