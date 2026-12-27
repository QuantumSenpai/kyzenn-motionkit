import { markerPlan } from '../../src/markers.ts'
import { random } from '../../src/math.ts'
import { byId, named, validate } from '../../src/core.ts'
import { capability } from '../../src/capabilities.ts'

// UXP provides these native objects at runtime. No published 26.0 type package.
type Native = Record<string, any>
function ensure(value: unknown, message: string): asserts value {
  if (!value) throw Error(message)
}
export function transaction(project: Native, name: string, create: () => unknown[]) {
  let committed = false
  project.lockedAccess(() => {
    committed = project.executeTransaction((compound: Native) => {
      for (const action of create()) ensure(action && compound.addAction(action), 'Adobe refused an action')
    }, 'MotionKit · ' + name)
  })
  ensure(committed, 'Transaction failed. Inspect Undo history')
}
export async function inspect(api: Native) {
  const project = await api.Project.getActiveProject()
  if (!project) return null
  const sequence = await project.getActiveSequence()
  const selection = await (await api.ProjectUtils.getSelection(project)).getItems()
  const lines = [project.name + ' · ' + selection.length + ' project items selected']
  const ids = [project.guid.toString()]
  const stills: Native[] = []
  for (const item of selection.slice(0, 32)) {
    lines.push(item.name)
    try {
      const clip = api.ClipProjectItem.cast(item)
      if (!clip || (await clip.isSequence()) || (await clip.isOffline())) continue
      const path = await clip.getMediaFilePath()
      ids.push(path)
      if (/\.(png|jpe?g|tiff?|webp|psd|heic)$/i.test(path)) stills.push(clip)
    } catch {
      /* Bins have no clip metadata. */
    }
  }
  if (stills.length !== selection.length) stills.length = 0
  let playhead,
    clips: Native[] = []
  if (sequence) {
    const size = await sequence.getFrameSize(),
      rate = (await sequence.getSettings()).getVideoFrameRate()
    playhead = await sequence.getPlayerPosition()
    ids.push(sequence.guid.toString(), playhead.ticks)
    clips = await (await sequence.getSelection()).getTrackItems()
    lines.push(
      sequence.name +
        ' · ' +
        size.width +
        ' × ' +
        size.height +
        ' · ' +
        rate.value.toFixed(3) +
        ' fps · ' +
        playhead.seconds.toFixed(3) +
        ' s · ' +
        clips.length +
        ' clips',
    )
    for (const clip of clips.slice(0, 8)) {
      const start = await clip.getStartTime(),
        end = await clip.getEndTime(),
        item = await clip.getProjectItem()
      lines.push(item.name + ' · ' + start.seconds.toFixed(3) + '–' + end.seconds.toFixed(3) + ' s')
      try {
        const media = api.ClipProjectItem.cast(item)
        lines.push((await media.isOffline()) ? 'Offline' : (await media.getMediaFilePath()).split('/').pop())
      } catch {
        lines.push('No file metadata')
      }
    }
  }
  return {
    project,
    sequence,
    sequenceId: sequence?.guid.toString(),
    ticks: playhead?.ticks,
    playhead,
    stills,
    signature: JSON.stringify(ids),
    lines,
  }
}
type Session = NonNullable<Awaited<ReturnType<typeof inspect>>>
export async function sameProject(api: Native, s: Session) {
  ensure(
    (await api.Project.getActiveProject())?.guid.toString() === s.project.guid.toString(),
    'Active project changed. Refresh',
  )
}
async function samePosition(api: Native, s: Session) {
  await sameProject(api, s)
  const active = await s.project.getActiveSequence()
  ensure(active && active.guid.toString() === s.sequenceId, 'Active sequence changed. Refresh')
  ensure(
    s.playhead?.ticks === s.ticks &&
      typeof s.ticks === 'string' &&
      /^\d+$/.test(s.ticks) &&
      (await active.getPlayerPosition()).ticks === s.ticks,
    'Playhead changed. Refresh',
  )
}
export async function addMarker(api: Native, s: Session) {
  const markers = await api.Markers.getMarkers(s.sequence)
  const atTick = (m: Native) => m.getStart().ticks === s.ticks
  await samePosition(api, s)
  const before = markers.getMarkers()
  ensure(before.length <= 10000, 'Too many markers to verify')
  ensure(!before.some(atTick), 'Marker already at playhead. Refresh')
  const count = before.length
  transaction(s.project, 'Marker', () => [
    markers.createAddMarkerAction(
      'MotionKit',
      api.Marker.MARKER_TYPE_COMMENT,
      s.playhead,
      api.TickTime.TIME_ZERO,
      '',
    ),
  ])
  const after = markers.getMarkers()
  const added = after.filter(atTick)
  ensure(
    after.length === count + 1 && added.length === 1 && added[0].getName() === 'MotionKit',
    'Marker unconfirmed. Inspect sequence and Undo before refreshing',
  )
}

export async function createBin(api: Native, s: Session) {
  const root = await s.project.getRootItem()
  await sameProject(api, s)
  transaction(s.project, 'New bin', () => [root.createBinAction('MotionKit', true)])
}
export async function importMedia(api: Native, s: Session, uxp: Native) {
  const files = await uxp.storage.localFileSystem.getFileForOpening({
    allowMultiple: true,
    types: ['png', 'jpeg', 'jpg', 'mov', 'mp4', 'wav', 'tif'],
  })
  if (!files?.length) return false
  ensure(files.length <= 32, 'Choose up to 32 files')
  const paths = files.map((f: Native) => f.nativePath)
  ensure(
    paths.every(
      (v: string) => typeof v === 'string' && /^\/[^\x00-\x1f]+\.(png|jpe?g|mov|mp4|wav|tif)$/i.test(v),
    ),
    'Invalid local media path',
  )
  await importVerified(api, s, paths)
  return true
}
async function rotationOf(clip: Native) {
  const chain = await clip.getComponentChain()
  for (let i = 0; i < chain.getComponentCount(); i++) {
    const component = chain.getComponentAtIndex(i)
    if (
      (await component.getMatchName()) !== 'AE.ADBE Motion' &&
      (await component.getDisplayName()) !== 'Motion'
    )
      continue
    for (let j = 0; j < component.getParamCount(); j++) {
      const param = component.getParam(j)
      if (
        param.displayName === 'Rotation' &&
        !param.isTimeVarying() &&
        typeof (await param.getStartValue()).value.value === 'number'
      )
        return param
    }
  }
  throw Error('Static Motion / Rotation unavailable. Check language and component settings')
}
// Existing tracks have no documented 26.0 lock getter. Only touch clips just created here.
export async function assemble(
  api: Native,
  s: Session,
  id: string,
  mode: string,
  angle: number,
  seconds: number,
) {
  const def = byId(id)
  ensure(
    def?.category === 'Reels' && capability(def, 'Pr').supported && s.stills.length,
    'Select 1–32 online stills in Project',
  )
  const rotation = named('Rotation')
  ensure(
    !validate(rotation, { angle }).length &&
      [12, 30].includes(seconds) &&
      ['Cuts', 'Rotate', 'Animate', 'Trim', 'Randomise'].includes(mode),
    'Check rotation and timing',
  )
  await sameProject(api, s)
  const seq = await s.project.createSequenceFromMedia('MK · ' + def.name, s.stills)
  ensure(seq && seq.guid.toString() !== s.sequence?.guid.toString(), 'New sequence not confirmed')
  if (mode === 'Cuts') return
  const track = await seq.getVideoTrack(0)
  const clips = await track.getTrackItems(api.Constants.TrackItemType.CLIP, false)
  ensure(clips.length === s.stills.length, 'Unexpected track layout. New sequence left unchanged')
  const rate = (await seq.getSettings()).getVideoFrameRate()
  const activate: (() => unknown)[] = [],
    edits: (() => unknown[])[] = [],
    checks: (() => Promise<boolean>)[] = []
  for (const item of clips) {
    const start = await item.getStartTime(),
      end = await item.getEndTime()
    if (mode === 'Trim') {
      const length = api.TickTime.createWithSeconds(seconds / clips.length).alignToNearestFrame(rate)
      const target = start.add(length)
      if (length.seconds > 0 && target.seconds < end.seconds) {
        edits.push(() => [item.createSetEndAction(target)])
        checks.push(async () => (await item.getEndTime()).ticks === target.ticks)
      }
    } else {
      const param = await rotationOf(item)
      if (mode === 'Rotate' || mode === 'Randomise') {
        const target =
          mode === 'Rotate' ? angle : (random(24, edits.length) - 0.5) * Math.min(100, Math.abs(angle))
        edits.push(() => [param.createSetValueAction(param.createKeyframe(target), true)])
        checks.push(async () => Math.abs((await param.getStartValue()).value.value - target) < 0.001)
      } else {
        ensure(await param.areKeyframesSupported(), 'Rotation keyframes unavailable')
        const from = await item.getInPoint(),
          to = await item.getOutPoint()
        const frame = api.TickTime.createWithTicks(String(rate.ticksPerFrame))
        ensure(to.subtract(from).seconds > frame.seconds, 'Clip too short')
        activate.push(() => param.createSetTimeVaryingAction(true))
        edits.push(() => {
          const a = param.createKeyframe(0),
            b = param.createKeyframe(angle)
          a.position = from
          b.position = to.subtract(frame)
          return [param.createAddKeyframeAction(a), param.createAddKeyframeAction(b)]
        })
        checks.push(async () => param.getKeyframeListAsTickTimes().length === 2)
      }
    }
  }
  if (!edits.length) return
  await sameProject(api, s)
  if (activate.length)
    transaction(s.project, 'Enable rotation animation', () => activate.map((create) => create()))
  transaction(s.project, mode, () => edits.reduce<unknown[]>((a, make) => a.concat(make()), []))
  for (const verify of checks)
    ensure(await verify(), 'Edit unconfirmed. Inspect the new sequence before retrying')
}

export async function importVerified(api: Native, s: Session, paths: string[], folder = '') {
  ensure(
    paths.length > 0 &&
      paths.length <= 32 &&
      paths.every(
        (path) =>
          /^\/[^\x00-\x1f]+\.(png|jpe?g|heic|mov|mp4|wav|mp3|m4a|aac|mxf|webm|m4v|mkv)$/i.test(path) &&
          !path.includes('/../'),
      ),
    'Choose 1–32 verified media files',
  )
  await sameProject(api, s)
  let bin = await s.project.getRootItem()
  if (folder) {
    ensure(/^[^./:\\][^/:\\\x00-\x1f]{0,118}$/.test(folder), 'Invalid bin name')
    const find = async () => (await bin.getItems()).filter((a: Native) => a.name === folder)
    if (!(await find()).length) {
      await sameProject(api, s)
      transaction(s.project, 'Create ' + folder, () => [bin.createBinAction(folder, false)])
    }
    const match = await find()
    ensure(match.length === 1, 'Bin creation not confirmed')
    bin = api.FolderItem.cast(match[0])
  }
  const read = async () => {
    const items = await bin.getItems()
    ensure(items.length <= 300, 'Use a smaller bin to verify the import')
    const found = new Set<string>()
    for (const item of items) {
      if (!paths.some((path) => path.endsWith('/' + item.name))) continue
      try {
        const media = api.ClipProjectItem.cast(item)
        if (!(await media.isOffline())) found.add(await media.getMediaFilePath())
      } catch {
        /* Skip folders */
      }
    }
    return found
  }
  const before = await read()
  const files = [...new Set(paths)].filter((p) => !before.has(p))
  if (!files.length) return 'Already present · ' + paths.length
  ensure((await bin.getItems()).length + files.length <= 300, 'Use a smaller bin')
  await sameProject(api, s)
  ensure(
    await s.project.importFiles(files, true, api.ProjectItem.cast(bin), false),
    'Import incomplete. Inspect the Project panel',
  )
  const after = await read()
  ensure(
    files.every((p) => after.has(p)),
    'Import unconfirmed. Check paths before retrying',
  )
  return 'Confirmed · ' + files.length + ' imported'
}

// No panel route. Only remove a marker if every recorded field still matches.
export async function beatMarkers(
  api: Native,
  s: Session,
  ticks: string[],
  run: string,
  remove?: Map<string, string>,
) {
  const receipt = new Map<string, string>()
  if (!ticks.length) return receipt
  const end = await s.sequence.getEndTime()
  ensure(
    typeof end.ticks === 'string' &&
      ticks.every((t) => t.length < end.ticks.length || (t.length === end.ticks.length && t < end.ticks)),
    'Beat outside sequence',
  )
  const markers = await api.Markers.getMarkers(s.sequence)
  const fingerprint = (m: Native) =>
    JSON.stringify([m.getName(), m.getComments(), m.getDuration().ticks, m.getColorIndex(), m.getType()])
  await samePosition(api, s)
  const before: Native[] = markers.getMarkers()
  ensure(before.length <= 10000, 'Too many markers to verify')
  const at = (m: Native) => m.getStart().ticks
  const { add, owner, label } = markerPlan(ticks, before.map(at), run)
  const targets = new Set(ticks)
  const deleting = remove
    ? before.filter(
        (m) =>
          targets.has(at(m)) &&
          m.getComments() === owner &&
          m.getName() === label &&
          remove.get(at(m)) === fingerprint(m),
      )
    : []
  if (remove ? !deleting.length : !add.length) return receipt
  const removedTicks = deleting.map(at)
  ensure(
    deleting.length <= 128 && removedTicks.every((t) => before.filter((m) => at(m) === t).length === 1),
    'Ambiguous marker removal or too many markers',
  )
  const expected = before.length + (remove ? -deleting.length : add.length)
  transaction(s.project, 'Beats', () =>
    remove
      ? deleting.map((m) => markers.createRemoveMarkerAction(m))
      : add.map((t) =>
          markers.createAddMarkerAction(
            label,
            api.Marker.MARKER_TYPE_COMMENT,
            api.TickTime.createWithTicks(t),
            api.TickTime.TIME_ZERO,
            owner,
          ),
        ),
  )
  const after: Native[] = markers.getMarkers()
  ensure(after.length === expected, 'Marker count changed. Inspect and Undo')
  if (remove)
    ensure(
      removedTicks.every((t) => !after.some((m) => at(m) === t)),
      'Check marker removal and Undo',
    )
  else
    for (const t of add) {
      const found = after.filter((m) => at(m) === t)
      ensure(
        found.length === 1 && found[0].getName() === label && found[0].getComments() === owner,
        'Check beat markers and Undo',
      )
      receipt.set(t, fingerprint(found[0]))
    }
  return receipt
}
