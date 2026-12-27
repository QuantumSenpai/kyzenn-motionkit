import { fuzzy } from '../../src/core.ts'
const groups = [
  ['host', 'project', 'Refresh selection|New bin|Import picked files'],
  ['host', 'sequence', 'Reveal sequence details|Comment at playhead'],
  ['host', 'outputs', 'Import verified outputs'],
  ['host', 'stills', 'Stills to new sequence'],
  [
    'local',
    'review',
    'Previous proposed cut|Next proposed cut|Keep|Shorten|Restore|Protect range|Undo review choice|Export decisions',
  ],
  ['blocked', 'review', 'Audition join|Accept high-confidence set'],
  ['local', 'words', 'Jump to next low-confidence word'],
  [
    'local',
    'music',
    'Detect hits|Detect beats|Half tempo|Double tempo|Nudge phase|Mark every second beat|Mark every fourth beat|Preview markers',
  ],
  [
    'blocked',
    'sequence',
    'Commit reviewed markers|Remove this run’s unchanged markers|Mark selection bounds|Duplicate sequence|Set review in/out|Create selects|Assemble approved ranges|Add chapter markers',
  ],
  ['local', 'words', 'Export caption file'],
  [
    'blocked',
    'clips',
    'Fit|Fill|Center|Punch zoom|Rotation|Opacity fade|Apply saved effect|Paste timing|Reset only owned keys|Apply chosen transition',
  ],
  [
    'manual',
    'clips',
    'Ripple trim|Close gaps|Split at playhead|Nest|Unnest|Multicam switching|Linked audio crossfades',
  ],
]
export function shortcuts(query: string, available: Set<string>) {
  return groups.flatMap(([route, target, labels]) =>
    labels
      .split('|')
      .filter((label) => fuzzy(label, query))
      .map((label) => {
        const reason =
          route === 'manual'
            ? 'Use Premiere manually'
            : route === 'blocked'
              ? target === 'review'
                ? 'Audition or speech evidence unavailable'
                : 'Native write unverified'
              : !available.has(target)
                ? 'Requires ' + target
                : route === 'host' && (!available.has('project') || !available.has(label))
                  ? 'Refresh project and check action support'
                  : ''
        return { label, target, route, reason, enabled: !reason }
      }),
  )
}
