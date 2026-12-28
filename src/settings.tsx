import { placement } from './studio.ts'
import { palettes, palette } from '../hosts/cep/editing.ts'
import { exportJson } from './library.tsx'
import { useState } from 'preact/hooks'
import { bg, color, font, num, timing } from './core.ts'
import { state, ownerCandidate, go, native, initial, prefs, profiles, syncContext, update } from './state.ts'
import { B, Fields, Section, Select, Tabs } from './ui.tsx'
const colors:Record<string,string[]> = {
  'Adobe Charcoal':['#1d1d1d','#191919','#4285f4'],
  Graphite:['#1b1c1e','#232426','#80baff'],
  Midnight:['#0d1423','#182234','#92cedf'],
  'Carbon Black':['#070707','#141414','#ebc37c'],
  'Soft Dark':['#25232a','#302d36','#dfb2fa'],
  'Adobe Native':['#202020','#292929','#80baff']
}
function luminance(hex:string){
  return [1,3,5].reduce((v,i,j)=>{
    const x=parseInt(hex.slice(i,i+2),16)/255
    return v+[.2126,.7152,.0722][j]*(x<=.04045?x/12.92:((x+.055)/1.055)**2.4)
  },0)
}
export function theme(){
  const [base,panel,accent]=prefs.theme==='Custom'?[prefs.background,prefs.surface,prefs.accent]:
    Object.hasOwn(colors,prefs.theme)?colors[prefs.theme]:colors['Adobe Charcoal']
  const valid=Math.max(luminance(base),luminance(panel))<=.044
  return {'--base':valid?base:colors['Adobe Charcoal'][0],'--panel':valid?panel:colors['Adobe Charcoal'][1],
    '--accent':luminance(accent)>=.21?accent:'#4285f4','--text':prefs.contrast?'#ffffff':'#f2f2f2',
    '--sub':prefs.contrast?'#dcdcdc':'#bdbdbd'}
}
export function Settings() {
  const [reset, ask] = useState(false)
  const [report, showReport] = useState('')
  return (
    <div class="split">
      <div>
        <div class="pad stack">
          <h1>Settings</h1>
          <small>KYZENN MotionKit · AMV · 0.3.0</small>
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
        {native && ownerCandidate && <Section title="Effect diagnostics">
          <small>Reads existing effects on the selected layer. No values or file paths.</small>
          <B disabled={native.busy}
            on={async () => {
              if (!(await syncContext(true))) return showReport(native!.message || native!.state)
              if (native!.context.selection.layers !== 1) return showReport('Select one layer in After Effects')
              try { showReport(await native!.service('parameters', '', true)) }
              catch (e) { showReport(String(e)) }
            }}>Inspect effect parameters</B>
          {report && <textarea aria-label="Effect parameters" readOnly rows={8} value={report} />}
        </Section>}
        <Section title="Appearance">
          <Select label="Default placement" items={placement} value={prefs.placement} on={v=>{prefs.placement=v;update()}}/>
          <Select label="Theme" items={[...Object.keys(colors),'Custom']} value={prefs.theme} on={v=>{prefs.theme=v;update()}}/>
          {prefs.theme==='Custom'&&<>
            {(['accent','background','surface'] as const).map(k=><label class="row">{k}
              <input type="color" value={prefs[k]} onInput={e=>{prefs[k]=e.currentTarget.value;update()}}/></label>)}
            {(theme()['--base']!==prefs.background||theme()['--panel']!==prefs.surface||theme()['--accent']!==prefs.accent)&&
              <small>Using contrast-safe defaults. Pick dark surfaces and a light accent.</small>}
          </>}
          {(['contrast','compact','previews'] as const).map((k,i)=><label class="row">
            <input type="checkbox" checked={prefs[k]} onChange={()=>{prefs[k]=!prefs[k];update()}}/>
            {['High contrast','Compact density','Show transition previews'][i]}</label>)}
          <Select label="Animation speed" items={['0.25×','0.5×','1×','1.5×','2×']} value={prefs.speed+'×'} on={v=>{prefs.speed=state.speed=parseFloat(v);update()}}/>
          <B on={()=>{go('Welcome')}}>Show welcome</B>
        </Section>
        <Section title="Performance">
          <label class="row"><input type="checkbox" checked={prefs.performance==='Eco'} onChange={()=>{prefs.performance=prefs.performance==='Eco'?'Balanced':'Eco';update()}}/>Low Power Mode · Eco</label>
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
            Edit this profile’s action groups in Settings → Workspace. Assign Option + digit shortcuts in Commands.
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
        <B on={()=>go('Color')}>Color and brand settings</B>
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

export function Color() {
  const [scheme,setScheme]=useState<keyof typeof palettes>(Object.hasOwn(palettes,prefs.palette)?prefs.palette:'Ink')
  const [target,setTarget]=useState('Selected color properties'),[swatch,choose]=useState(String(prefs.brand.color)),[receipt,report]=useState('')
  const [previous,remember]=useState<{bg:string;color:string}|null>(null)
  return (
        <Section title="Brand settings">
          <Select label="Named palette" items={Object.keys(palettes)} value={scheme} on={v=>{prefs.palette=v as keyof typeof palettes;setScheme(prefs.palette);update()}}/>
          <div class="wrap">{palette(scheme,palettes[scheme]).swatches.map(swatch=>
            <B t={swatch.role+' · #'+swatch.hex+' · RGB '+swatch.rgb.join(', ')+' · '+swatch.contrast.toFixed(2)+':1 on background'} on={()=>{choose('#'+swatch.hex);remember({bg:String(prefs.brand.bg),color:String(prefs.brand.color)});prefs.brand[swatch.role==='background'?'bg':'color']='#'+swatch.hex;update('Updated brand '+(swatch.role==='background'?'background':'foreground'))}}>
              <span style={{color:'#'+swatch.hex}}>■</span> {swatch.role} #{swatch.hex}
            </B>)}</div>
          {native&&<><Select label="Palette target" items={['Selected color properties','Selected solid layers']} value={target} on={setTarget}/>
            <B disabled={!ownerCandidate||native.busy} on={async()=>{
              if(!(await syncContext(true)))return report(native!.message||native!.state)
              if(!native!.context.selection.layers)return report('Select layer(s) in After Effects')
              try{report(await native!.service('palette',(target==='Selected solid layers'?'solids:':'props:')+swatch,true))}catch(e){report(String(e))}
            }}>Apply swatch {swatch}</B><small role="status">{receipt||'Selected solids receive a separate source. Static color controls retain alpha.'}</small></>}
          {previous && <B on={()=>{Object.assign(prefs.brand,previous);remember(null);update()}}>Undo swatch</B>}
          <small>Background updates the brand background. Other swatches set the brand foreground for new recipes.</small>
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
  )
}
