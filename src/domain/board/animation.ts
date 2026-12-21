import { pitchFrame } from './geometry'
import type { AnimationStep, BoardAnimation, BoardDocument, BoardElement, LineElement, Point, StepElement, SymbolElement, TextElement } from './types'

/**
 * Step animation of a board. State 0 is the board itself; step k moves elements to new poses (only the moved
 * elements are stored) and may hand the ball to a player. Playback eases each element from state k-1 to k.
 */
export const MAX_ANIMATIONS = 10
export const MAX_STEPS = 50
export const DEFAULT_STEP_MS = 1500
export const STEP_DURATIONS = [500, 1000, 1500, 2000, 3000, 4000, 5000] as const
export const SPEEDS = [0.5, 1, 1.5, 2] as const

export type Pose = { x: number; y: number; rotation: number }
export type MovableElement = SymbolElement | TextElement | StepElement
export type StepState = { poses: Map<string, Pose>; carriers: Map<string, string> }

export const isMovable = (el: BoardElement): el is MovableElement => el.kind === 'symbol' || el.kind === 'text' || el.kind === 'step'

const poseOf = (el: MovableElement): Pose => ({ x: el.x, y: el.y, rotation: el.kind === 'step' ? 0 : el.rotation })
const samePose = (a: Pose, b: Pose) => Math.abs(a.x - b.x) < 1e-3 && Math.abs(a.y - b.y) < 1e-3 && Math.abs(a.rotation - b.rotation) < 1e-2
const round = (v: number) => Math.round(v * 1000) / 1000
const symbolSize = (el: SymbolElement) => el.appearance.size * el.scale

/** Where a carried ball sits: next to the player's feet (down-right on screen), clear of the player symbol. */
function carryPose(doc: BoardDocument, player: Pose, playerEl: SymbolElement, ball: SymbolElement): Pose {
  const frame = pitchFrame(doc.pitch)
  const d = ((symbolSize(playerEl) + symbolSize(ball)) / 2) * 0.62
  const at = frame.toDisplay(player)
  const p = frame.toPitch({ x: at.x + d, y: at.y + d })
  return { x: p.x, y: p.y, rotation: 0 }
}

/** States 0…n (end of each step), with ball carriers applied. */
export function resolveStates(doc: BoardDocument, animation: BoardAnimation): StepState[] {
  const movable = doc.elements.filter(isMovable)
  const byId = new Map(movable.map((el) => [el.id, el]))
  const first: StepState = { poses: new Map(movable.map((el) => [el.id, poseOf(el)])), carriers: new Map() }
  const states = [first]
  for (const step of animation.steps) {
    const prev = states.at(-1)!
    const poses = new Map(prev.poses)
    for (const [id, t] of Object.entries(step.transforms)) if (byId.has(id)) poses.set(id, { x: t.x, y: t.y, rotation: t.rotation ?? 0 })
    const carriers = new Map(prev.carriers)
    for (const [ball, player] of Object.entries(step.ballCarrier ?? {})) {
      if (player && byId.get(ball)?.kind === 'symbol' && byId.get(player)?.kind === 'symbol' && ball !== player) carriers.set(ball, player)
      else carriers.delete(ball)
    }
    for (const [ball, player] of carriers) {
      // one level only: a carrier that is itself carried does not carry
      if (carriers.has(player)) continue
      poses.set(ball, carryPose(doc, poses.get(player)!, byId.get(player) as SymbolElement, byId.get(ball) as SymbolElement))
    }
    states.push({ poses, carriers })
  }
  return states
}

/** Lines whose start/end lies on a player follow that player (endpoint moves, the rest bends with it). */
export function lineAttachments(doc: BoardDocument): Map<string, { start?: string; end?: string }> {
  const symbols = doc.elements.filter((el): el is SymbolElement => el.kind === 'symbol')
  const near = (p: Point | undefined) => {
    if (!p) return undefined
    let best: { id: string; dist: number } | undefined
    for (const s of symbols) {
      const dist = Math.hypot(s.x - p.x, s.y - p.y)
      if (dist <= symbolSize(s) / 2 + 0.75 && (!best || dist < best.dist)) best = { id: s.id, dist }
    }
    return best?.id
  }
  const result = new Map<string, { start?: string; end?: string }>()
  for (const el of doc.elements) {
    if (el.kind !== 'line') continue
    const start = near(el.points[0])
    let end = near(el.points.at(-1))
    if (end === start) end = undefined
    if (start || end) result.set(el.id, { start, end })
  }
  return result
}

const ease = (p: number) => (p <= 0 ? 0 : p >= 1 ? 1 : p * p * (3 - 2 * p))
const lerp = (a: number, b: number, p: number) => a + (b - a) * p
function lerpAngle(a: number, b: number, p: number) {
  const d = ((((b - a) % 360) + 540) % 360) - 180
  return a + d * p
}

/** The board with every element at `poses` (elements that did not move keep their identity). */
function placeElements(doc: BoardDocument, base: StepState, poses: Map<string, Pose>, attachments: Map<string, { start?: string; end?: string }>, lockAll: boolean, editable?: Set<string>): BoardDocument {
  const delta = (id: string | undefined): Point => {
    if (!id) return { x: 0, y: 0 }
    const a = base.poses.get(id)
    const b = poses.get(id)
    return a && b ? { x: b.x - a.x, y: b.y - a.y } : { x: 0, y: 0 }
  }
  const elements: BoardElement[] = []
  for (const el of doc.elements) {
    let next: BoardElement = el
    if (isMovable(el)) {
      const pose = poses.get(el.id)
      if (pose && !samePose(pose, base.poses.get(el.id)!)) next = el.kind === 'step' ? { ...el, x: pose.x, y: pose.y } : { ...el, x: pose.x, y: pose.y, rotation: pose.rotation }
    } else if (el.kind === 'line') {
      const att = attachments.get(el.id)
      if (att) {
        const s = delta(att.start)
        const e = delta(att.end)
        if (s.x || s.y || e.x || e.y) {
          const n = el.points.length - 1
          const points = el.points.map((p, i) => ({ x: p.x + lerp(s.x, e.x, i / n), y: p.y + lerp(s.y, e.y, i / n) }))
          // a run arrow is used up when the player reaches its end
          const first = points[0]!
          const last = points.at(-1)!
          if (Math.hypot(last.x - first.x, last.y - first.y) < 0.5) continue
          next = { ...(el as LineElement), points }
        }
      }
    }
    const locked = lockAll || (editable ? !editable.has(el.id) : false)
    if (locked && !next.locked) next = { ...next, locked: true }
    elements.push(next)
  }
  // while editing a step, what can be moved is drawn on top, so arrows over a player never catch the finger
  if (editable) return { ...doc, elements: [...elements.filter((el) => !editable.has(el.id)), ...elements.filter((el) => editable.has(el.id))] }
  return { ...doc, elements }
}

export const animationDuration = (animation: BoardAnimation) => animation.steps.reduce((sum, s) => sum + s.durationMs, 0)

/** Start time of the transition into step k (k = 1…n); k = 0 → 0. */
export const stepTime = (animation: BoardAnimation, k: number) => animation.steps.slice(0, k).reduce((sum, s) => sum + s.durationMs, 0)

/** Which transition is running at `time`: step k (1…n) and its progress 0…1; time ≤ 0 → step 0. */
export function stepAt(animation: BoardAnimation, time: number): { step: number; progress: number } {
  if (time <= 0 || animation.steps.length === 0) return { step: 0, progress: 1 }
  let t = time
  for (let k = 0; k < animation.steps.length; k++) {
    const d = animation.steps[k]!.durationMs
    if (t < d) return { step: k + 1, progress: t / d }
    t -= d
  }
  return { step: animation.steps.length, progress: 1 }
}

/** Precomputed playback of one animation: the board at any time, read-only (all elements locked). */
export function createTimeline(doc: BoardDocument, animation: BoardAnimation) {
  const states = resolveStates(doc, animation)
  const attachments = lineAttachments(doc)
  const base = states[0]!
  return {
    states,
    duration: animationDuration(animation),
    frameAt(time: number): BoardDocument {
      const { step, progress } = stepAt(animation, time)
      const to = states[step]!
      if (step === 0 || progress >= 1) return placeElements(doc, base, to.poses, attachments, true)
      const from = states[step - 1]!
      const p = ease(progress)
      const poses = new Map<string, Pose>()
      for (const [id, b] of to.poses) {
        const a = from.poses.get(id) ?? b
        poses.set(id, { x: lerp(a.x, b.x, p), y: lerp(a.y, b.y, p), rotation: lerpAngle(a.rotation, b.rotation, p) })
      }
      return placeElements(doc, base, poses, attachments, true)
    },
    /** The board at the end of step k for editing: only elements that can be moved in this step are unlocked. */
    stepDocument(k: number): BoardDocument {
      const state = states[k]!
      const editable = new Set<string>()
      if (k > 0) for (const el of doc.elements) if (isMovable(el) && !el.locked && !state.carriers.has(el.id)) editable.add(el.id)
      return placeElements(doc, base, state.poses, attachments, false, editable)
    },
  }
}

export type Timeline = ReturnType<typeof createTimeline>

// ---------- editing ----------

const newId = () => crypto.randomUUID()

function updateAnimation(doc: BoardDocument, id: string, fn: (a: BoardAnimation) => BoardAnimation): BoardDocument {
  return { ...doc, animations: doc.animations.map((a) => (a.id === id ? fn(a) : a)) }
}

/** (no Array.prototype.toSpliced: older iPhones) */
const insertAt = <T,>(list: T[], i: number, item: T) => [...list.slice(0, i), item, ...list.slice(i)]

const emptyStep = (durationMs = DEFAULT_STEP_MS): AnimationStep => ({ id: newId(), durationMs, transforms: {} })

export function addAnimation(doc: BoardDocument, name: string): { doc: BoardDocument; id: string } {
  const animation: BoardAnimation = { id: newId(), name: name.slice(0, 60), steps: [emptyStep()] }
  return { doc: { ...doc, animations: [...doc.animations, animation].slice(0, MAX_ANIMATIONS) }, id: animation.id }
}

export const renameAnimation = (doc: BoardDocument, id: string, name: string) => updateAnimation(doc, id, (a) => ({ ...a, name: name.slice(0, 60) }))

export const removeAnimation = (doc: BoardDocument, id: string): BoardDocument => ({ ...doc, animations: doc.animations.filter((a) => a.id !== id) })

/** Adds an empty step after step k (it starts where step k ends). */
export function insertStep(doc: BoardDocument, id: string, k: number): BoardDocument {
  return updateAnimation(doc, id, (a) => (a.steps.length >= MAX_STEPS ? a : { ...a, steps: insertAt(a.steps, k, emptyStep(a.steps[k - 1]?.durationMs)) }))
}

/** Copies step k (1…n) right after itself. */
export function duplicateStep(doc: BoardDocument, id: string, k: number): BoardDocument {
  return updateAnimation(doc, id, (a) => {
    const step = a.steps[k - 1]
    if (!step || a.steps.length >= MAX_STEPS) return a
    return { ...a, steps: insertAt(a.steps, k, { ...structuredClone(step), id: newId() }) }
  })
}

export const removeStep = (doc: BoardDocument, id: string, k: number) => updateAnimation(doc, id, (a) => ({ ...a, steps: a.steps.filter((_, i) => i !== k - 1) }))

/** Moves step k (1…n) one place earlier (-1) or later (+1). */
export function moveStep(doc: BoardDocument, id: string, k: number, dir: -1 | 1): BoardDocument {
  return updateAnimation(doc, id, (a) => {
    const i = k - 1
    const j = i + dir
    if (i < 0 || j < 0 || j >= a.steps.length) return a
    const steps = [...a.steps]
    ;[steps[i], steps[j]] = [steps[j]!, steps[i]!]
    return { ...a, steps }
  })
}

export const setStepDuration = (doc: BoardDocument, id: string, k: number, durationMs: number) =>
  updateAnimation(doc, id, (a) => ({ ...a, steps: a.steps.map((s, i) => (i === k - 1 ? { ...s, durationMs } : s)) }))

/**
 * Stores the poses of the edited step-k board: an element that stands where it stood after step k-1 is not stored.
 * Returns `doc` itself when nothing changed.
 */
export function setStepPoses(doc: BoardDocument, id: string, k: number, edited: BoardDocument, states: StepState[]): BoardDocument {
  const animation = doc.animations.find((a) => a.id === id)
  const step = animation?.steps[k - 1]
  const prev = states[k - 1]
  const current = states[k]
  if (!animation || !step || !prev || !current) return doc
  const transforms: AnimationStep['transforms'] = {}
  for (const el of edited.elements) {
    if (!isMovable(el) || current.carriers.has(el.id)) continue
    const pose = poseOf(el)
    const before = prev.poses.get(el.id)
    if (before && !samePose(pose, before)) transforms[el.id] = el.kind === 'step' ? { x: round(pose.x), y: round(pose.y) } : { x: round(pose.x), y: round(pose.y), rotation: round(pose.rotation) }
  }
  // carried balls keep what was stored (their pose comes from the carrier)
  for (const ball of current.carriers.keys()) if (step.transforms[ball]) transforms[ball] = step.transforms[ball]!
  if (JSON.stringify(transforms) === JSON.stringify(step.transforms)) return doc
  return updateAnimation(doc, id, (a) => ({ ...a, steps: a.steps.map((s, i) => (i === k - 1 ? { ...s, transforms } : s)) }))
}

/** From step k on, `ballId` sticks to `playerId` (null = the ball is played free and stays where it is). */
export function setBallCarrier(doc: BoardDocument, id: string, k: number, ballId: string, playerId: string | null, states: StepState[]): BoardDocument {
  const inherited = states[k - 1]?.carriers.get(ballId) ?? null
  return updateAnimation(doc, id, (a) => ({
    ...a,
    steps: a.steps.map((s, i) => {
      if (i !== k - 1) return s
      const ballCarrier = { ...s.ballCarrier }
      if (playerId === inherited) delete ballCarrier[ballId]
      else ballCarrier[ballId] = playerId
      const transforms = { ...s.transforms }
      // a released ball starts from the carried position, not from an old stored one
      if (playerId === null) delete transforms[ballId]
      const { ballCarrier: _old, ...rest } = s
      return Object.keys(ballCarrier).length ? { ...rest, transforms, ballCarrier } : { ...rest, transforms }
    }),
  }))
}
