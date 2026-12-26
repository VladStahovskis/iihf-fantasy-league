import { add, dot, length, normalize, scale, subtract, type Vec2 } from '../../core/vector'
import { goalieRadius } from '../combos-powers'
import { puckRadius, skaterRadius, type Skater } from '../skating-puck'
import { constrain } from '../skating-puck/boards'
import type { Side } from './types'

export const goalLineX = 430
export const netBackX = 460
export const postHalfHeight = 28
export const goalieHomeX = 406
const goalMouthHalfHeight = postHalfHeight - puckRadius * 0.5

// Front-to-back crossing of either goal mouth awards a goal to the attacking side.
// Shots coming from behind or beside the goal line never trigger phantom goals.
export function detectGoal(prev: Vec2, next: Vec2): Side | null {
  if (prev.x < goalLineX && next.x >= goalLineX) {
    const t = (goalLineX - prev.x) / (next.x - prev.x)
    const yAtLine = prev.y + (next.y - prev.y) * t
    if (Math.abs(yAtLine) <= goalMouthHalfHeight) return 'left'
  }
  if (prev.x > -goalLineX && next.x <= -goalLineX) {
    const t = (-goalLineX - prev.x) / (next.x - prev.x)
    const yAtLine = prev.y + (next.y - prev.y) * t
    if (Math.abs(yAtLine) <= goalMouthHalfHeight) return 'right'
  }
  return null
}

function collideSegment(
  position: Vec2,
  velocity: Vec2,
  a: Vec2,
  b: Vec2,
  radius: number,
  bounce: number,
): { position: Vec2; velocity: Vec2 } {
  const ab = subtract(b, a)
  const abLenSq = dot(ab, ab)
  const t = abLenSq > 0 ? Math.max(0, Math.min(1, dot(subtract(position, a), ab) / abLenSq)) : 0
  const nearest = add(a, scale(ab, t))
  const offset = subtract(position, nearest)
  const dist = length(offset)
  if (dist >= radius) return { position, velocity }
  const normal = dist > 0.0001 ? scale(offset, 1 / dist) : { x: 0, y: 1 }
  const inward = Math.min(0, dot(velocity, normal))
  return {
    position: add(nearest, scale(normal, radius)),
    velocity: subtract(velocity, scale(normal, inward * (1 + bounce))),
  }
}

function collidePuckSingleNet(
  prev: Vec2,
  position: Vec2,
  velocity: Vec2,
  radius: number,
  bounce: number,
  sign: -1 | 1,
): { position: Vec2; velocity: Vec2 } {
  const minX = sign === 1 ? goalLineX : -netBackX
  const maxX = sign === 1 ? netBackX : -goalLineX
  const backX = sign === 1 ? netBackX : -netBackX
  const frontX = sign === 1 ? goalLineX : -goalLineX

  // Tunnel-safe back-wall check for high-speed shots fired from behind the net.
  if (sign === 1 && prev.x >= maxX && position.x - radius < maxX && Math.abs(position.y) < postHalfHeight + radius) {
    return {
      position: { x: maxX + radius, y: position.y },
      velocity: { x: Math.abs(velocity.x) * bounce, y: velocity.y },
    }
  }
  if (sign === -1 && prev.x <= minX && position.x + radius > minX && Math.abs(position.y) < postHalfHeight + radius) {
    return {
      position: { x: minX - radius, y: position.y },
      velocity: { x: -Math.abs(velocity.x) * bounce, y: velocity.y },
    }
  }

  // Tunnel-safe side-netting check when approaching from above or below the cage.
  if (Math.abs(prev.y) >= postHalfHeight && position.x + radius > minX && position.x - radius < maxX) {
    const sideSign = prev.y >= 0 ? 1 : -1
    if (sideSign === 1 && position.y - radius < postHalfHeight) {
      return {
        position: { x: position.x, y: postHalfHeight + radius },
        velocity: { x: velocity.x, y: Math.abs(velocity.y) * bounce },
      }
    }
    if (sideSign === -1 && position.y + radius > -postHalfHeight) {
      return {
        position: { x: position.x, y: -postHalfHeight - radius },
        velocity: { x: velocity.x, y: -Math.abs(velocity.y) * bounce },
      }
    }
  }

  // Open front mouth: collide only with top side wall, bottom side wall, and back wall (endpoints = goalposts).
  let current = { position, velocity }
  current = collideSegment(current.position, current.velocity, { x: frontX, y: -postHalfHeight }, { x: backX, y: -postHalfHeight }, radius, bounce)
  current = collideSegment(current.position, current.velocity, { x: frontX, y: postHalfHeight }, { x: backX, y: postHalfHeight }, radius, bounce)
  current = collideSegment(current.position, current.velocity, { x: backX, y: -postHalfHeight }, { x: backX, y: postHalfHeight }, radius, bounce)
  return current
}

function collideSkaterSingleNet(
  position: Vec2,
  velocity: Vec2,
  radius: number,
  sign: -1 | 1,
): { position: Vec2; velocity: Vec2 } {
  const minX = sign === 1 ? goalLineX : -netBackX
  const maxX = sign === 1 ? netBackX : -goalLineX
  const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))
  const nearest = {
    x: clamp(position.x, minX, maxX),
    y: clamp(position.y, -postHalfHeight, postHalfHeight),
  }
  const offset = subtract(position, nearest)
  const dist = length(offset)
  if (dist >= radius) return { position, velocity }

  let normal: Vec2
  if (dist > 0.0001) {
    normal = scale(offset, 1 / dist)
  } else {
    const toFront = sign === 1 ? position.x - minX : maxX - position.x
    const toBack = sign === 1 ? maxX - position.x : position.x - minX
    const toTop = position.y + postHalfHeight
    const toBottom = postHalfHeight - position.y
    const minPen = Math.min(toFront, toBack, toTop, toBottom)
    if (minPen === toFront) normal = { x: -sign, y: 0 }
    else if (minPen === toBack) normal = { x: sign, y: 0 }
    else if (minPen === toTop) normal = { x: 0, y: -1 }
    else normal = { x: 0, y: 1 }
  }

  const pushedBase = dist > 0.0001 ? nearest : {
    x: normal.x < 0 ? minX : normal.x > 0 ? maxX : position.x,
    y: normal.y < 0 ? -postHalfHeight : normal.y > 0 ? postHalfHeight : position.y,
  }
  const pushed = add(pushedBase, scale(normal, radius))
  const inward = Math.min(0, dot(velocity, normal))
  return {
    position: pushed,
    velocity: subtract(velocity, scale(normal, inward)),
  }
}

export function constrainPuckToRinkAndNets(prev: Vec2, position: Vec2, velocity: Vec2, bounce = 0.72) {
  let current = { position, velocity }
  current = collidePuckSingleNet(prev, current.position, current.velocity, puckRadius, bounce, -1)
  current = collidePuckSingleNet(prev, current.position, current.velocity, puckRadius, bounce, 1)
  return constrain(current.position, current.velocity, puckRadius, 0.82)
}

export function constrainSkater(_prev: Vec2, skater: Skater): Skater {
  let current = { position: skater.position, velocity: skater.velocity }
  current = collideSkaterSingleNet(current.position, current.velocity, skaterRadius, -1)
  current = collideSkaterSingleNet(current.position, current.velocity, skaterRadius, 1)
  const bounded = constrain(current.position, current.velocity, skaterRadius, 0)
  return { ...skater, position: bounded.position, velocity: bounded.velocity }
}

export function resolveEntityCollisions(
  skaters: readonly [Skater, Skater, Skater, Skater],
  leftGoalie: Vec2,
  rightGoalie: Vec2,
): [Skater, Skater, Skater, Skater] {
  const next: [Skater, Skater, Skater, Skater] = [...skaters]
  const pairDist = skaterRadius * 2

  for (let i = 0; i < 4; i++) {
    for (let j = i + 1; j < 4; j++) {
      const a = next[i]
      const b = next[j]
      const delta = subtract(b.position, a.position)
      const dist = length(delta)
      if (dist >= pairDist) continue
      const normal = dist > 0.001 ? scale(delta, 1 / dist) : { x: 0, y: 1 }
      const push = (pairDist - dist) * 0.5
      const relVel = dot(subtract(b.velocity, a.velocity), normal)
      const impulse = relVel < 0 ? scale(normal, relVel * 0.5) : { x: 0, y: 0 }
      next[i] = {
        ...a,
        position: subtract(a.position, scale(normal, push)),
        velocity: add(a.velocity, impulse),
      }
      next[j] = {
        ...b,
        position: add(b.position, scale(normal, push)),
        velocity: subtract(b.velocity, impulse),
      }
    }
  }

  const creaseDist = skaterRadius + goalieRadius
  for (let i = 0; i < 4; i++) {
    for (const goalie of [leftGoalie, rightGoalie]) {
      const s = next[i]
      const delta = subtract(s.position, goalie)
      const dist = length(delta)
      if (dist >= creaseDist) continue
      const normal = dist > 0.001 ? scale(delta, 1 / dist) : { x: goalie.x < 0 ? 1 : -1, y: 0 }
      const inward = Math.min(0, dot(s.velocity, normal))
      next[i] = {
        ...s,
        position: add(goalie, scale(normal, creaseDist)),
        velocity: subtract(s.velocity, scale(normal, inward)),
      }
    }
    next[i] = constrainSkater(skaters[i].position, next[i])
  }

  return next
}
