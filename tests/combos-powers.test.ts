import { expect, it } from 'vitest'
import { HZ } from '../src/core/loop'
import { length } from '../src/core/vector'
import { start, advancePractice as step, type Practice } from '../src/slices/combos-powers'

function wait(s: Practice, ticks: number) {
  for (let i = 0; i < ticks; i++) s = step(s)
  return s
}

function completePass(s: Practice) {
  let next = step(s, { action: 'pass' })
  expect(next.combo).toBe(s.combo)
  for (let i = 0; i < 120 && next.play.puck.target !== null; i++) next = step(next)
  expect(next.play.active).not.toBe(s.play.active)
  return next
}

it('counts receptions, caps at three and loses one charge per four idle seconds', () => {
  let s = start()
  for (const charge of [1, 2, 3, 3]) {
    s = completePass(s)
    expect(s.combo).toBe(charge)
  }
  expect(wait(s, 239).combo).toBe(3)
  expect(wait(s, 240).combo).toBe(2)
  expect(wait(s, 720).combo).toBe(0)
})

it('breaks a partial chain on a normal shot without disrupting the goalie', () => {
  const s = step(completePass(start()), { action: 'shoot' })
  expect(s.combo).toBe(0)
  expect(s.disruptedTicks).toBe(0)
  expect(s.shotTicks).toBe(0)
})

for (const team of ['fire', 'ice'] as const) {
  it(`${team} rejects reuse until exactly eight seconds after activation`, () => {
    const used = step(start(team), { power: true })
    expect(used.cooldownTicks).toBe(480)
    const early = step(wait(used, 478), { power: true })
    expect(early.cooldownTicks).toBe(1)
    expect(early.barrier).toBeNull()
    expect(early.dashSkater).toBeNull()
    expect(step(early, { power: true }).cooldownTicks).toBe(8 * HZ)
  })

  it(`${team} consumes all three passes and disables goalie tracking and saves for 1.5s`, () => {
    const full = completePass(completePass(completePass(start(team))))
    const fired = step(full, { action: 'shoot', move: { x: 1, y: 0 } })
    expect(fired.combo).toBe(0)
    expect(fired.disruptedTicks).toBe(90)
    const flight = wait(fired, 5)
    if (team === 'fire') {
      expect(length(fired.play.puck.velocity)).toBeGreaterThan(960)
      expect(flight.play.puck.velocity.y).toBe(0)
    } else {
      expect(flight.play.puck.velocity.y).toBeGreaterThan(0)
    }
    const last = wait(fired, 89)
    expect(last.goalie).toEqual(full.goalie)
    expect(last.disruptedTicks).toBe(1)
    expect(step(last).disruptedTicks).toBe(0)
    const incoming = incomingPuck(last, last.goalie.x - 30, last.goalie.y + 10)
    expect(step({ ...incoming, disruptedTicks: 2 }).play.puck.velocity.x).toBeGreaterThan(0)
    const recovered = step(incoming)
    expect(recovered.goalie.y).toBeGreaterThan(last.goalie.y)
    expect(recovered.play.puck.velocity.x).toBeLessThan(0)
  })
}

function incomingPuck(s: Practice, x: number, y: number): Practice {
  const puck = { position: { x, y }, velocity: { x: 600, y: 0 }, owner: null, target: null, releaseTicks: 0 }
  return { ...s, play: { ...s.play, puck } }
}

it('dashes in the requested direction while carrying the puck', () => {
  const s = step(start(), { power: true, move: { x: 0, y: -1 } })
  expect(s.play.skaters[0].velocity.y).toBeLessThan(-300)
  expect(s.play.puck.owner).toBe(0)
})

it('reflects incoming loose pucks until the barrier expires at two seconds', () => {
  const shield = step(start('ice'), { power: true })
  const incoming = incomingPuck(wait(shield, 118), -255, 0)
  expect(step(incoming).play.puck.velocity.x).toBeLessThan(0)
  const expired = step(incomingPuck(wait(shield, 119), -255, 0))
  expect(expired.barrier).toBeNull()
  expect(expired.play.puck.velocity.x).toBeGreaterThan(0)
})
