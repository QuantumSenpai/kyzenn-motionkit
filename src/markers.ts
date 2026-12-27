export function markerPlan(ticks: string[], occupied: string[], run: string) {
  if (
    !/^[a-zA-Z0-9_-]{1,48}$/.test(run) ||
    ticks.some((t) => typeof t !== 'string' || !/^(0|[1-9]\d{0,18})$/.test(t))
  )
    throw Error('Invalid marker run')
  const used = new Set(occupied)
  const conflicts: string[] = [],
    add: string[] = []
  for (const t of new Set(ticks)) (used.has(t) ? conflicts : add).push(t)
  if (add.length > 128) throw Error('Select up to 128 markers')
  return { conflicts, add, owner: 'MotionKit/' + run, label: 'MotionKit Beat' }
}
