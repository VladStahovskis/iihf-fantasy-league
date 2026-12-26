import { HZ } from '../../core/loop'
import { add, dot, length, normalize, scale, subtract, type Vec2 } from '../../core/vector'
import { createPractice, step, puckRadius, type State, type Input } from '../skating-puck'

export type Team = 'fire' | 'ice'
export type PracticeInput = Input & { power?: boolean }
export const teams = {
  fire: { power: 'Afterburner Dash', shot: 'Blaze Slapshot' },
  ice: { power: 'Frost Barrier', shot: 'Glacier Curve' },
}
export const barrierRadius = 64
export const goalieRadius = 20
export const decayInterval = 4 * HZ
export const cooldown = 8 * HZ
export const disruption = 1.5 * HZ
export const barrierDuration = 2 * HZ
export const dashDuration = HZ / 2
export const dashSpeed = 720
export const blazeMultiplier = 1.6

export type Practice = Readonly<{
  play: State
  team: Team
  combo: number
  decayTicks: number
  cooldownTicks: number
  barrier: Vec2 | null
  dashSkater: State['active'] | null
  shotTicks: number
  disruptedTicks: number
  goalie: Vec2
}>

export function start(team: Team = 'fire'): Practice {
  return {
    play: createPractice(), team, combo: 0, decayTicks: 0, cooldownTicks: 0,
    barrier: null, dashSkater: null, shotTicks: 0, disruptedTicks: 0, goalie: { x: 406, y: 0 },
  }
}

function dash(play: State, move?: Vec2): State {
  const player = play.skaters[play.active]
  const direction = move && length(move) ? normalize(move) : player.facing
  const skaters: [...State['skaters']] = [...play.skaters]
  skaters[play.active] = { ...player, velocity: scale(direction, 720) }
  return { ...play, skaters }
}

export function reflectLoosePuck(position: Vec2, velocity: Vec2, center: Vec2, radius: number): Vec2 | null {
  const offset = subtract(position, center)
  const dist = length(offset)
  if (dist > radius + puckRadius || dist < Math.max(0, radius - 28)) return null
  const normal = normalize(offset)
  const speed = dot(velocity, normal)
  if (speed >= 0) return null
  return subtract(velocity, scale(normal, 1.9 * speed))
}

// Only inbound loose pucks reflect. A skater inside the shield can shoot out.
function deflect(play: State, center: Vec2, radius: number): State {
  const { puck } = play
  if (puck.owner !== null || puck.target !== null) return play
  const velocity = reflectLoosePuck(puck.position, puck.velocity, center, radius)
  return velocity ? { ...play, puck: { ...puck, velocity } } : play
}

export function curveVelocity(velocity: Vec2, sign = 1): Vec2 {
  const { x, y } = velocity
  const angle = (1.6 / HZ) * sign
  return {
    x: x * Math.cos(angle) - y * Math.sin(angle),
    y: x * Math.sin(angle) + y * Math.cos(angle),
  }
}

function curve(play: State): State {
  const { puck } = play
  return { ...play, puck: { ...puck, velocity: curveVelocity(puck.velocity) } }
}

const countdown = (ticks: number) => Math.max(0, ticks - 1)

export function advancePractice(state: Practice, input: PracticeInput = {}): Practice {
  let { play, team, combo, goalie, barrier, dashSkater } = state
  let cooldownTicks = countdown(state.cooldownTicks)
  let disruptedTicks = countdown(state.disruptedTicks)
  let shotTicks = countdown(state.shotTicks)
  let decayTicks = countdown(state.decayTicks)
  if (cooldownTicks <= cooldown - 2 * HZ) barrier = null
  if (cooldownTicks <= cooldown - HZ / 2) dashSkater = null

  if (input.power && !cooldownTicks) {
    cooldownTicks = cooldown
    if (team === 'fire') {
      dashSkater = play.active
      play = dash(play, input.move)
    } else {
      barrier = play.skaters[play.active].position
    }
  }

  const shooting = input.action === 'shoot' && play.puck.owner !== null
  const receiver = play.puck.target
  if (shotTicks && team === 'ice') play = curve(play)
  play = step(play, input)

  if (shooting) {
    if (combo === 3) {
      disruptedTicks = disruption
      shotTicks = HZ / 2
      if (team === 'fire') {
        play = { ...play, puck: { ...play.puck, velocity: scale(play.puck.velocity, 1.6) } }
      }
    }
    combo = 0
    decayTicks = 0
  } else if (receiver !== null && play.puck.owner === receiver) {
    combo = Math.min(3, combo + 1)
    decayTicks = decayInterval
  } else if (combo && !decayTicks) {
    combo--
    if (combo) decayTicks = decayInterval
  }

  if (play.puck.owner !== null) shotTicks = 0
  if (barrier) play = deflect(play, barrier, barrierRadius)
  if (!disruptedTicks) {
    const target = Math.max(-28, Math.min(28, play.puck.position.y))
    goalie = add(goalie, { x: 0, y: Math.max(-3, Math.min(3, target - goalie.y)) })
    play = deflect(play, goalie, goalieRadius)
  }

  return { play, team, combo, decayTicks, cooldownTicks, barrier, dashSkater, shotTicks, disruptedTicks, goalie }
}
