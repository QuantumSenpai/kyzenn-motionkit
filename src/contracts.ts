export type Host = 'AE' | 'Pr'
export interface HostCapabilities {
  host: Host
  preview: boolean
  projectWrites: boolean
  undo: boolean
  media: boolean
}
export interface SelectionContext {
  layers: number
  keys: number
  clips: number
}
export interface CompositionContext {
  name: string
  width: number
  height: number
  fps: number
  duration: number
}
export interface SequenceContext extends CompositionContext {
  tracks: number
}
export interface ProjectContext {
  name: string
  issue?: string
  photos?: { id: number; name: string; width: number; height: number }[]
  selection: SelectionContext
  comp?: CompositionContext
  sequence?: SequenceContext
}
export type Curve = [number, number, number, number]
export interface MotionParameters {
  duration: number
  curve: Curve
  delay: number
}
export interface Field {
  label: string
  value: string | number
  min?: number
  max?: number
  step?: number
  unit?: string
  options?: string[]
}
export type Params = Record<string, string | number>
export interface CommandDefinition {
  id: string
  name: string
  category: string
  hosts: Host[]
  required: keyof SelectionContext | null
  fields: Record<string, Field>
  defaults: Params
  availability: string
  effects: string
  undo: boolean
  performance: 'light' | 'medium' | 'heavy'
}
export interface ValidationResult {
  valid: boolean
  errors: string[]
}
export interface Action {
  id: string
  params: Params
}
export interface PresetRecipe {
  version: 1
  name: string
  actions: Action[]
  tags: string[]
  folder: string
}
export interface PreviewRequest {
  recipe: PresetRecipe
  time: number
  quality: number
}
export interface OperationPlan {
  actions: Action[]
  estimate: number
  validation: ValidationResult
}
export interface RecoveryReport {
  restored: string[]
  skipped: string[]
  errors: string[]
}
export interface CommandResult {
  status: 'simulated' | 'blocked' | 'partial'
  message: string
  recovery?: RecoveryReport
}
export interface HostAdapter {
  capabilities: HostCapabilities
  context: ProjectContext
  reason?(c: CommandDefinition): string
  review(plan: OperationPlan): CommandResult
}
export interface JobProgress {
  percent: number
  state: 'Queued' | 'Running' | 'Paused' | 'Cancelled' | 'Failed' | 'Complete'
}
export interface MediaJob extends JobProgress {
  id: number
  name: string
  task: string
  settings: Params
}
