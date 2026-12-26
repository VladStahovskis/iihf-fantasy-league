import { HZ } from '../../core/loop'
import { add, length, normalize, scale, subtract, type Vec2 } from '../../core/vector'
import { constrain } from './boards'

type Id = 0 | 1
export type Skater = Readonly<{ position: Vec2; velocity: Vec2; facing: Vec2 }>
type Puck = Readonly<{
  position: Vec2
  velocity: Vec2
  owner: Id | null
  target: Id | null
  releaseTicks: number
}>
export type State = Readonly<{
  skaters: readonly [Skater, Skater]
  active: Id
  puck: Puck
}>
export type Action = 'pass' | 'shoot'
export type Input = { move?: Vec2; action?: Action }

const zero = { x: 0, y: 0 }
const dt = 1 / HZ
export const passSpeed = 640
export const shotSpeed = 960
export const pickupRadius = 30
export const puckRadius = 7
export const skaterRadius = 19

export function blade(player: Skater) {
  return constrain(add(player.position, scale(player.facing, 28)), zero, puckRadius, 0).position
}

function carry(player: Skater, owner: Id): Puck {
  return { position: blade(player), velocity: player.velocity, owner, target: null, releaseTicks: 0 }
}

export function createPractice(): State {
  const first = { position: { x: -180, y: 0 }, velocity: zero, facing: { x: 1, y: 0 } }
  const second = { position: { x: 110, y: -110 }, velocity: zero, facing: { x: -1, y: 0 } }
  return { skaters: [first, second], active: 0, puck: carry(first, 0) }
}

export function skate(player: Skater, move: Vec2 = zero): Skater {
  const pushing = length(move) > 0
  const facing = pushing ? normalize(move) : player.facing
  // Accelerate toward the requested velocity, coast more slowly on release.
  const goal = scale(facing, 300 * Math.min(1, length(move)))
  const response = 1 - Math.exp(-(pushing ? 7 : 2.4) * dt)
  let velocity = add(player.velocity, scale(subtract(goal, player.velocity), response))
  if (length(velocity) < 1) velocity = zero
  const position = add(player.position, scale(velocity, dt))
  return { facing, ...constrain(position, velocity, skaterRadius, 0) }
}

// Predict the free-gliding receiver's stick using the same drag and boards.
// The pass then travels in a straight line at constant speed.
export function passVelocity(start: Vec2, receiver: Skater): Vec2 {
  let future = receiver
  for (let ticks = 1; ticks <= 2 * HZ; ticks++) {
    future = skate(future)
    const delta = subtract(blade(future), start)
    if (length(delta) <= ticks * passSpeed * dt) return scale(normalize(delta), passSpeed)
  }
  return scale(normalize(subtract(blade(future), start)), passSpeed)
}

function receive(skaters: State['skaters'], active: Id): State {
  return { skaters, active, puck: carry(skaters[active], active) }
}

export function step(state: State, input: Input = {}): State {
  let { active, puck } = state
  const other = active === 0 ? 1 : 0
  const skaters: State['skaters'] = [
    skate(state.skaters[0], active === 0 ? input.move : zero),
    skate(state.skaters[1], active === 1 ? input.move : zero),
  ]

  if (puck.owner !== null) {
    if (!input.action) return receive(skaters, active)
    const player = skaters[active]
    const position = blade(player)
    const target = input.action === 'pass' ? other : null
    const velocity = target === null
      ? scale(player.facing, shotSpeed)
      : passVelocity(position, skaters[target])
    return { skaters, active, puck: { position, velocity, owner: null, target, releaseTicks: 6 } }
  }

  if (puck.target !== null) {
    const target = puck.target
    const position = add(puck.position, scale(puck.velocity, dt))
    if (length(subtract(blade(skaters[target]), position)) <= passSpeed * dt) {
      return receive(skaters, target)
    }
    return { skaters, active, puck: { ...puck, position } }
  }

  if (input.action === 'pass') active = other
  const next = constrain(add(puck.position, scale(puck.velocity, dt)), puck.velocity, puckRadius, 0.82)
  const releaseTicks = Math.max(0, puck.releaseTicks - 1)
  if (!releaseTicks) {
    const distances = skaters.map(s => length(subtract(s.position, next.position)))
    const nearest = distances[0] <= distances[1] ? 0 : 1
    if (distances[nearest] <= pickupRadius) return receive(skaters, nearest)
  }
  const velocity = length(next.velocity) < 2 ? zero : scale(next.velocity, Math.exp(-0.75 * dt))
  return { skaters, active, puck: { ...puck, position: next.position, velocity, releaseTicks } }
}
