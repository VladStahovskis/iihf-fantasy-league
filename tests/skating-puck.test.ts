import { expect, it } from 'vitest'
import { length, subtract } from '../src/core/vector'
import { blade, createPractice, step, type State } from '../src/slices/skating-puck'

function loose(x: number, y: number, vx = 0, vy = 0): State {
  return {
    ...createPractice(),
    puck: { owner: null, target: null, releaseTicks: 0,
      position: { x, y }, velocity: { x: vx, y: vy } },
  }
}

it('leaves a distant puck free and picks it up on entering stick range', () => {
  let s = step(loose(-130, 0))
  expect(s.puck.owner).toBeNull()
  for (let i = 0; i < 20; i++) s = step(s, { move: { x: 1, y: 0 } })
  expect(s.puck.owner).toBe(0)
  expect(s.puck.position).toEqual(blade(s.skaters[0]))
})

it('hands control to the teammate who picks up a loose puck', () => {
  const s = step(loose(120, -110))
  expect(s.active).toBe(1)
  expect(s.puck.owner).toBe(1)
})

it('leads a gliding teammate and completes the pass on their blade', () => {
  const initial = createPractice()
  let s = step({ ...initial, skaters: [initial.skaters[0],
    { ...initial.skaters[1], velocity: { x: 0, y: 250 } }] }, { action: 'pass' })
  expect(s.puck.owner).toBeNull()
  expect(s.puck.target).toBe(1)
  const v = s.puck.velocity
  const delta = subtract(blade(s.skaters[1]), s.puck.position)
  expect(v.y / v.x).toBeGreaterThan(delta.y / delta.x)
  for (let i = 0; i < 60 && s.puck.owner === null; i++) {
    expect(s.puck.velocity).toEqual(v)
    s = step(s)
  }
  expect(s.active).toBe(1)
  expect(s.puck.owner).toBe(1)
  expect(s.puck.position).toEqual(blade(s.skaters[1]))
  expect(step(s, { action: 'pass' }).puck.target).toBe(0)
})

it('coasts and slows after releasing diagonal input', () => {
  const start = step(createPractice(), { move: { x: 1, y: 1 } }).skaters[0]
  const straight = step(createPractice(), { move: { x: 1, y: 0 } }).skaters[0]
  expect(length(start.velocity)).toBeCloseTo(length(straight.velocity))
  const s = step(step(createPractice(), { move: { x: 1, y: 1 } }))
  expect(s.skaters[0].position.x).toBeGreaterThan(start.position.x)
  expect(length(s.skaters[0].velocity)).toBeLessThan(length(start.velocity))
})

it('fires in the aimed direction and escapes pickup range', () => {
  const shot = step(createPractice(), { move: { x: 0, y: -1 }, action: 'shoot' })
  expect(shot.puck.velocity.y).toBeLessThan(-640)
  expect(shot.puck.velocity.x).toBe(0)
  const next = step(shot)
  expect(next.puck.owner).toBeNull()
  expect(next.puck.position.y).toBeLessThan(shot.puck.position.y)
})

it('rebounds off flat boards with energy loss and keeps tangential motion', () => {
  const puck = step(loose(492, 0, 400, 80)).puck
  expect(puck.position.x).toBe(493)
  expect(puck.velocity.x).toBeLessThan(0)
  expect(puck.velocity.x).toBeGreaterThan(-400)
  expect(puck.velocity.y).toBeGreaterThan(0)
  expect(step(loose(0, -242, 0, -400)).puck.velocity.y).toBeGreaterThan(0)
})

it('reflects both components on the rounded corner normal', () => {
  const puck = step(loose(462, 212, 300, 300)).puck
  expect(length(subtract(puck.position, { x: 390, y: 140 }))).toBeCloseTo(103)
  expect(puck.velocity.x).toBeLessThan(0)
  expect(puck.velocity.y).toBeCloseTo(puck.velocity.x)
})
