import { expect, it, vi } from 'vitest'
import { EventBus } from '../src/core/EventBus'
import { normalize, subtract } from '../src/core/vector'
import type { MatchEvents } from '../src/slices/match-flow'
import {
  advanceTutorial,
  createTutorial,
  drillInfo,
  drillTransitionDurationTicks,
  powerShowcaseDurationTicks,
  skipTutorialDrill,
  withTutorialDivision,
  type TutorialEvents,
  type TutorialState,
} from '../src/slices/tutorial'

function stepTicks(
  state: TutorialState,
  ticks: number,
  matchBus?: EventBus<MatchEvents>,
  tutorialBus?: EventBus<TutorialEvents>,
): TutorialState {
  for (let i = 0; i < ticks; i++) {
    state = advanceTutorial(state, {}, matchBus, tutorialBus)
  }
  return state
}

it('completes Drill 1 (Skate & Glide) by skating through all 3 glowing ice rings with passive AI', () => {
  const tutorialBus = new EventBus<TutorialEvents>()
  const ringsHit: number[] = []
  const completedDrills: number[] = []
  tutorialBus.on('ringCollected', e => ringsHit.push(e.collected))
  tutorialBus.on('drillComplete', e => completedDrills.push(e.drill))

  let s = createTutorial({ team: 'fire', division: 'womens' })
  expect(s.drill).toBe(1)
  expect(s.match.aiMode).toBe('passive')
  expect(drillInfo(s).title).toContain('Skate & Glide')
  const initialClock = s.match.clockTicks

  // Steer toward each uncollected ring in order
  for (let guard = 0; guard < 600 && s.transitionTicks === 0; guard++) {
    const targetRing = s.rings.find(r => !r.collected)!
    const pos = s.match.skaters[s.match.active].position
    const move = normalize(subtract(targetRing.position, pos))
    s = advanceTutorial(s, { move }, undefined, tutorialBus)
  }

  expect(ringsHit).toEqual([1, 2, 3])
  expect(completedDrills).toEqual([1])
  expect(s.rings.every(r => r.collected)).toBe(true)
  expect(s.match.clockTicks).toBe(initialClock)

  // Transition pause finishes and advances to Drill 2
  s = stepTicks(s, drillTransitionDurationTicks, undefined, tutorialBus)
  expect(s.drill).toBe(2)
  expect(drillInfo(s).title).toContain('Combo Passing')
})

it('completes Drill 2 (Combo Passing) via EventBus comboMax and recovers accidental loose pucks', () => {
  const matchBus = new EventBus<MatchEvents>()
  const tutorialBus = new EventBus<TutorialEvents>()
  const onComboMax = vi.fn()
  const onDrillDone = vi.fn()
  matchBus.on('comboMax', onComboMax)
  tutorialBus.on('drillComplete', onDrillDone)

  let s = skipTutorialDrill(createTutorial({ team: 'fire' }))
  expect(s.drill).toBe(2)

  // Accidental shot away recovers back onto active skater's blade so kids never soft-lock
  s = advanceTutorial(s, { move: { x: 0, y: -1 }, action: 'shoot' }, matchBus, tutorialBus)
  expect(s.match.puck.owner).toBeNull()
  s = stepTicks(s, 120, matchBus, tutorialBus)
  expect(s.match.puck.owner).toBe(s.match.active)

  // Complete 3 consecutive passes to charge Combo Meter to 100%
  for (let pass = 0; pass < 3; pass++) {
    s = advanceTutorial(s, { action: 'pass' }, matchBus, tutorialBus)
    for (let t = 0; t < 90 && s.match.puck.target !== null && s.transitionTicks === 0; t++) {
      s = advanceTutorial(s, {}, matchBus, tutorialBus)
    }
  }

  expect(onComboMax).toHaveBeenCalledOnce()
  expect(onDrillDone).toHaveBeenCalledWith({ drill: 2 })
  expect(s.transitionTicks).toBe(drillTransitionDurationTicks)

  s = stepTicks(s, drillTransitionDurationTicks, matchBus, tutorialBus)
  expect(s.drill).toBe(3)
  expect(s.match.sides.left.combo).toBe(3)
})

for (const team of ['fire', 'ice'] as const) {
  it(`completes Drill 3 (Super Shot) and Drill 4 (Tactical Power) via EventBus for ${team}`, () => {
    const matchBus = new EventBus<MatchEvents>()
    const tutorialBus = new EventBus<TutorialEvents>()
    const done: number[] = []
    const onTutorialComplete = vi.fn()
    tutorialBus.on('drillComplete', e => done.push(e.drill))
    tutorialBus.on('tutorialComplete', onTutorialComplete)

    let s = skipTutorialDrill(skipTutorialDrill(createTutorial({ team })))
    expect(s.drill).toBe(3)
    expect(s.match.sides.left.combo).toBe(3)

    // Waiting 300 ticks while aiming in Drill 3 does NOT decay the 100% Super Shot charge
    s = stepTicks(s, 300, matchBus, tutorialBus)
    expect(s.match.sides.left.combo).toBe(3)

    // Missing wide into the top boards does NOT complete Drill 3 and recovers cleanly
    s = advanceTutorial(s, { move: { x: -1, y: -1 }, action: 'shoot' }, matchBus, tutorialBus)
    s = stepTicks(s, 120, matchBus, tutorialBus)
    expect(s.drill).toBe(3)
    expect(s.match.sides.left.combo).toBe(3)
    expect(s.match.puck.owner).toBe(0)

    // Holding straight Right + Shoot from the slot scores for BOTH Blaze Slapshot and Glacier Curve!
    s = advanceTutorial(s, { move: { x: 1, y: 0 }, action: 'shoot' }, matchBus, tutorialBus)
    for (let t = 0; t < 60 && s.transitionTicks === 0; t++) {
      s = advanceTutorial(s, {}, matchBus, tutorialBus)
    }
    expect(done).toContain(3)

    // Advance into Drill 4 (Tactical Power)
    s = stepTicks(s, drillTransitionDurationTicks, matchBus, tutorialBus)
    expect(s.drill).toBe(4)
    expect(drillInfo(s).title).toContain(team === 'fire' ? 'Afterburner Dash' : 'Frost Barrier')

    // Activate Tactical Power once via Space / Power input
    s = advanceTutorial(s, { move: { x: 1, y: 0 }, power: true }, matchBus, tutorialBus)
    expect(s.powerShowcaseTicks).toBe(powerShowcaseDurationTicks)
    expect(s.completed).toBe(false)

    s = stepTicks(s, powerShowcaseDurationTicks, matchBus, tutorialBus)
    expect(s.completed).toBe(true)
    expect(done).toEqual([3, 4])
    expect(onTutorialComplete).toHaveBeenCalledWith({ team })
  })
}

it('supports skipping drills and hot-swapping Mens/Womens division without altering drill state', () => {
  const s = createTutorial({ team: 'ice', division: 'mens' })
  const swapped = withTutorialDivision(s, 'womens')
  expect(swapped.match.division).toBe('womens')
  expect(swapped.rings).toEqual(s.rings)

  let skipped = swapped
  for (let i = 0; i < 4; i++) skipped = skipTutorialDrill(skipped)
  expect(skipped.completed).toBe(true)
})
