import { expect, it, vi } from 'vitest'
import { EventBus } from '../src/core/EventBus'
import { HZ } from '../src/core/loop'
import { length, subtract } from '../src/core/vector'
import {
  advanceMatch,
  createMatch,
  faceoffDurationTicks,
  goalCelebrationTicks,
  goalLineX,
  intermissionDurationTicks,
  netBackX,
  type MatchEvents,
  type MatchState,
} from '../src/slices/match-flow'
import { blade, puckRadius, skaterRadius } from '../src/slices/skating-puck'

function stepMany(state: MatchState, ticks: number, bus?: EventBus<MatchEvents>): MatchState {
  for (let i = 0; i < ticks; i++) state = advanceMatch(state, {}, bus)
  return state
}

function liveMatch(config: Parameters<typeof createMatch>[0] = {}): MatchState {
  return stepMany(createMatch(config), faceoffDurationTicks)
}

it('holds formations and clock during faceoff, then drops puck into live play', () => {
  const bus = new EventBus<MatchEvents>()
  const onDrop = vi.fn()
  bus.on('puckDrop', onDrop)

  const initial = createMatch()
  expect(initial.phase).toBe('faceoff')
  expect(initial.period).toBe(1)
  expect(initial.clockTicks).toBe(90 * HZ)

  const almost = stepMany(initial, faceoffDurationTicks - 1, bus)
  expect(almost.phase).toBe('faceoff')
  expect(almost.clockTicks).toBe(90 * HZ)
  expect(onDrop).not.toHaveBeenCalled()

  const dropped = advanceMatch(almost, {}, bus)
  expect(dropped.phase).toBe('play')
  expect(onDrop).toHaveBeenCalledWith({ period: 1 })

  const next = advanceMatch(dropped, {}, bus)
  expect(next.clockTicks).toBe(90 * HZ - 1)
})

it('switches controlled skater with Pass on defense and poke-checks opponent carriers with Shoot', () => {
  const base = liveMatch()
  expect(base.puck.owner).toBeNull()
  expect(base.active).toBe(0)

  const switched = advanceMatch(base, { action: 'pass' })
  expect(switched.active).toBe(1)
  expect(advanceMatch(switched, { action: 'pass' }).active).toBe(0)

  // Place opponent skater 2 right in front of active skater 0 carrying the puck with a partial combo
  const defender = { position: { x: 0, y: 0 }, velocity: { x: 0, y: 0 }, facing: { x: 1, y: 0 } }
  const carrier = { position: { x: 42, y: 0 }, velocity: { x: 0, y: 0 }, facing: { x: -1, y: 0 } }
  const setup: MatchState = {
    ...base,
    active: 0,
    skaters: [defender, base.skaters[1], carrier, base.skaters[3]],
    puck: {
      position: blade(carrier),
      velocity: { x: 0, y: 0 },
      owner: 2,
      target: null,
      releaseTicks: 0,
      lastTouchSide: 'right',
    },
    sides: {
      ...base.sides,
      right: { ...base.sides.right, combo: 2, decayTicks: 200 },
    },
  }

  const bus = new EventBus<MatchEvents>()
  const onPoke = vi.fn()
  bus.on('pokeCheck', onPoke)

  const poked = advanceMatch(setup, { action: 'shoot' }, bus)
  expect(onPoke).toHaveBeenCalledWith({ by: 0, dislodged: true })
  expect(poked.puck.owner).toBeNull()
  expect(poked.puck.velocity.x).toBeGreaterThan(200)
  expect(poked.stripStunTicks[2]).toBeGreaterThan(0)
  expect(poked.pokeCooldownTicks[0]).toBeGreaterThan(0)
  expect(poked.sides.right.combo).toBe(0)
})

it('scores on front-mouth crossing, rejects shots from behind the net, and keeps skaters out of the cage', () => {
  const bus = new EventBus<MatchEvents>()
  const onGoal = vi.fn()
  bus.on('goal', onGoal)

  const base = liveMatch()
  // Move right goalie out of the way (stunned) and shoot across right goal mouth x = +430
  const scoringState: MatchState = {
    ...base,
    sides: {
      ...base.sides,
      right: { ...base.sides.right, goalieDisruptedTicks: 30 },
    },
    lastTouchSkater: { left: 1, right: 2 },
    puck: {
      position: { x: goalLineX - 6, y: 8 },
      velocity: { x: 900, y: 0 },
      owner: null,
      target: null,
      releaseTicks: 0,
      lastTouchSide: 'left',
    },
  }

  const scored = advanceMatch(scoringState, {}, bus)
  expect(scored.phase).toBe('goal')
  expect(scored.score).toEqual({ left: 1, right: 0 })
  expect(scored.lastGoal).toEqual({ side: 'left', team: 'fire', scorer: 1, period: 1 })
  expect(onGoal).toHaveBeenCalledOnce()

  // Clock stays paused during celebration, then resets to center-ice faceoff
  const afterCelebration = stepMany(scored, goalCelebrationTicks)
  expect(afterCelebration.phase).toBe('faceoff')
  expect(afterCelebration.puck.position).toEqual({ x: 0, y: 0 })

  // High-speed shot fired from behind the right net (x = 472 -> toward 445) rebounds off back mesh without scoring
  const behindNetShot: MatchState = {
    ...base,
    puck: {
      position: { x: netBackX + 12, y: 0 },
      velocity: { x: -1500, y: 0 },
      owner: null,
      target: null,
      releaseTicks: 5,
      lastTouchSide: 'left',
    },
  }
  const rebounded = advanceMatch(behindNetShot)
  expect(rebounded.phase).toBe('play')
  expect(rebounded.score.left).toBe(0)
  expect(rebounded.puck.position.x).toBeGreaterThanOrEqual(netBackX + puckRadius)
  expect(rebounded.puck.velocity.x).toBeGreaterThan(0)

  // Skater trying to skate through the back of the net stays outside the cage
  let behindSkater: MatchState = {
    ...base,
    active: 0,
    skaters: [
      { position: { x: netBackX + skaterRadius + 2, y: 0 }, velocity: { x: -250, y: 0 }, facing: { x: -1, y: 0 } },
      base.skaters[1],
      base.skaters[2],
      base.skaters[3],
    ],
  }
  for (let i = 0; i < 15; i++) behindSkater = advanceMatch(behindSkater, { move: { x: -1, y: 0 } })
  expect(behindSkater.skaters[0].position.x).toBeGreaterThanOrEqual(netBackX + skaterRadius - 0.01)
})

it('builds 3-pass combos, stuns the opposing goalie on Super Shot, and resets combo on turnover', () => {
  const bus = new EventBus<MatchEvents>()
  const onComboMax = vi.fn()
  bus.on('comboMax', onComboMax)

  // Park opponents far left so left team can chain 3 clean passes
  const base = liveMatch({ playerTeam: 'fire' })
  let s: MatchState = {
    ...base,
    active: 0,
    skaters: [
      { position: { x: 40, y: -60 }, velocity: { x: 0, y: 0 }, facing: { x: 1, y: 0 } },
      { position: { x: 150, y: 60 }, velocity: { x: 0, y: 0 }, facing: { x: 1, y: 0 } },
      { position: { x: -340, y: -150 }, velocity: { x: 0, y: 0 }, facing: { x: -1, y: 0 } },
      { position: { x: -340, y: 150 }, velocity: { x: 0, y: 0 }, facing: { x: -1, y: 0 } },
    ],
    puck: {
      position: { x: 68, y: -60 },
      velocity: { x: 0, y: 0 },
      owner: 0,
      target: null,
      releaseTicks: 0,
      lastTouchSide: 'left',
    },
  }

  for (const expectedCombo of [1, 2, 3]) {
    const prevActive = s.active
    s = advanceMatch(s, { action: 'pass' }, bus)
    for (let i = 0; i < 90 && s.puck.target !== null; i++) s = advanceMatch(s, {}, bus)
    expect(s.active).not.toBe(prevActive)
    expect(s.sides.left.combo).toBe(expectedCombo)
  }
  expect(onComboMax).toHaveBeenCalledWith({ side: 'left', team: 'fire' })

  // Fire Blaze Slapshot stuns the right goalie for 1.5s (90 ticks) and boosts shot velocity > 960
  const fired = advanceMatch(s, { move: { x: 1, y: 0 }, action: 'shoot' }, bus)
  expect(fired.sides.left.combo).toBe(0)
  expect(fired.sides.right.goalieDisruptedTicks).toBe(90)
  expect(length(fired.puck.velocity)).toBeGreaterThan(1400)

  // Verify turnover resets partial combo
  const partial: MatchState = {
    ...base,
    sides: { ...base.sides, left: { ...base.sides.left, combo: 2, decayTicks: 180 } },
    skaters: [
      base.skaters[0],
      base.skaters[1],
      { position: { x: 100, y: 0 }, velocity: { x: 0, y: 0 }, facing: { x: -1, y: 0 } },
      base.skaters[3],
    ],
    puck: {
      position: { x: 95, y: 0 },
      velocity: { x: 0, y: 0 },
      owner: null,
      target: null,
      releaseTicks: 0,
      lastTouchSide: 'left',
    },
  }
  const stolen = advanceMatch(partial)
  expect(stolen.puck.owner).toBe(2)
  expect(stolen.sides.left.combo).toBe(0)
})

it('drives off-puck teammate support, goalie saves, and faster opponent response in Arcade vs Kid mode', () => {
  const base = liveMatch()

  // 1. Off-puck teammate advances into offensive support when skater 0 carries puck
  let attack: MatchState = {
    ...base,
    active: 0,
    skaters: [
      { position: { x: 20, y: 40 }, velocity: { x: 0, y: 0 }, facing: { x: 1, y: 0 } },
      { position: { x: -140, y: 30 }, velocity: { x: 0, y: 0 }, facing: { x: 1, y: 0 } },
      { position: { x: 320, y: -120 }, velocity: { x: 0, y: 0 }, facing: { x: -1, y: 0 } },
      { position: { x: 320, y: 120 }, velocity: { x: 0, y: 0 }, facing: { x: -1, y: 0 } },
    ],
    puck: {
      position: { x: 48, y: 40 },
      velocity: { x: 0, y: 0 },
      owner: 0,
      target: null,
      releaseTicks: 0,
      lastTouchSide: 'left',
    },
  }
  const startWingX = attack.skaters[1].position.x
  for (let i = 0; i < 40; i++) attack = advanceMatch(attack, { move: { x: 0.4, y: 0 } })
  expect(attack.skaters[1].position.x).toBeGreaterThan(startWingX + 50)
  expect(attack.skaters[1].position.y).toBeLessThan(0)

  // 2. Unstunned goalie deflects a straight-on shot away from the net and emits 'save'
  const bus = new EventBus<MatchEvents>()
  const onSave = vi.fn()
  bus.on('save', onSave)
  let onNet: MatchState = {
    ...base,
    puck: {
      position: { x: 350, y: 6 },
      velocity: { x: 850, y: 0 },
      owner: null,
      target: null,
      releaseTicks: 0,
      lastTouchSide: 'left',
    },
  }
  for (let i = 0; i < 12; i++) onNet = advanceMatch(onNet, {}, bus)
  expect(onSave).toHaveBeenCalledWith({ side: 'right' })
  expect(onNet.score.left).toBe(0)
  expect(onNet.puck.velocity.x).toBeLessThan(0)

  // Far-post snipe beats an out-of-position goalie pulled to the opposite post
  let farPostSnipe: MatchState = {
    ...base,
    sides: { ...base.sides, right: { ...base.sides.right, goalie: { x: 406, y: -18 } } },
    puck: {
      position: { x: 392, y: 20 },
      velocity: { x: 960, y: 0 },
      owner: null,
      target: null,
      releaseTicks: 0,
      lastTouchSide: 'left',
    },
  }
  for (let i = 0; i < 6 && farPostSnipe.phase === 'play'; i++) farPostSnipe = advanceMatch(farPostSnipe)
  expect(farPostSnipe.phase).toBe('goal')
  expect(farPostSnipe.score.left).toBe(1)

  // 3. Kid vs Arcade difficulty: Arcade opponent closes distance on loose puck and tracks goalie faster
  let kidState: MatchState = {
    ...liveMatch({ difficulty: 'kid' }),
    puck: { position: { x: 0, y: 24 }, velocity: { x: 0, y: 0 }, owner: null, target: null, releaseTicks: 0, lastTouchSide: null },
  }
  let arcadeState: MatchState = {
    ...liveMatch({ difficulty: 'arcade' }),
    puck: { position: { x: 0, y: 24 }, velocity: { x: 0, y: 0 }, owner: null, target: null, releaseTicks: 0, lastTouchSide: null },
  }

  const kidGoalieStep1 = advanceMatch(kidState).sides.right.goalie.y
  const arcadeGoalieStep1 = advanceMatch(arcadeState).sides.right.goalie.y
  expect(arcadeGoalieStep1).toBeGreaterThan(kidGoalieStep1)

  for (let i = 0; i < 20; i++) {
    kidState = advanceMatch(kidState)
    arcadeState = advanceMatch(arcadeState)
  }
  const kidDist = length(subtract(kidState.skaters[2].position, { x: 0, y: 24 }))
  const arcadeDist = length(subtract(arcadeState.skaters[2].position, { x: 0, y: 24 }))
  expect(arcadeDist).toBeLessThan(kidDist)
})

it('runs 2x90s regulation periods and ends immediately after Period 2 when a team leads', () => {
  const bus = new EventBus<MatchEvents>()
  const events: string[] = []
  bus.on('periodEnd', e => events.push(`P${e.period}-end`))
  bus.on('matchEnd', e => events.push(`final-${e.winner}-ot:${e.overtime}`))

  // Verify default periodTicks is strictly 90s (5400 ticks)
  let s = liveMatch()
  expect(s.periodTicks).toBe(90 * HZ)

  // Run all 5400 ticks of Period 1 while keeping puck safely held away from nets
  s = { ...s, score: { left: 2, right: 1 } }
  for (let i = 0; i < 90 * HZ; i++) {
    s = advanceMatch({
      ...s,
      puck: { position: { x: 0, y: 180 }, velocity: { x: 0, y: 0 }, owner: null, target: null, releaseTicks: 10, lastTouchSide: null },
    }, {}, bus)
  }
  expect(s.phase).toBe('intermission')
  expect(events).toContain('P1-end')

  // Advance through intermission + faceoff into Period 2
  s = stepMany(s, intermissionDurationTicks + faceoffDurationTicks, bus)
  expect(s.phase).toBe('play')
  expect(s.period).toBe(2)
  expect(s.clockTicks).toBe(90 * HZ)

  // Run all 5400 ticks of Period 2 with unequal score (2-1) -> ends match immediately
  for (let i = 0; i < 90 * HZ; i++) {
    s = advanceMatch({
      ...s,
      score: { left: 2, right: 1 },
      puck: { position: { x: 0, y: 180 }, velocity: { x: 0, y: 0 }, owner: null, target: null, releaseTicks: 10, lastTouchSide: null },
    }, {}, bus)
  }
  expect(s.phase).toBe('final')
  expect(s.winner).toBe('left')
  expect(events).toEqual(['P1-end', 'P2-end', 'final-left-ot:false'])
})

it('enters Sudden Death Overtime when tied after 2 periods and crowns winner on next goal', () => {
  const bus = new EventBus<MatchEvents>()
  const onOt = vi.fn()
  const onEnd = vi.fn()
  bus.on('overtimeStart', onOt)
  bus.on('matchEnd', onEnd)

  // Fast-forward end of Period 2 with a 1-1 tie
  let s: MatchState = {
    ...liveMatch(),
    period: 2,
    clockTicks: 1,
    score: { left: 1, right: 1 },
    puck: { position: { x: 0, y: 150 }, velocity: { x: 0, y: 0 }, owner: null, target: null, releaseTicks: 5, lastTouchSide: null },
  }

  s = advanceMatch(s, {}, bus)
  expect(onOt).toHaveBeenCalledWith({ score: { left: 1, right: 1 } })
  expect(s.phase).toBe('intermission')

  s = stepMany(s, intermissionDurationTicks + faceoffDurationTicks, bus)
  expect(s.period).toBe('OT')
  expect(s.phase).toBe('play')

  // OT does not expire on clock ticks; elapsed OT ticks count up
  for (let i = 0; i < 200; i++) {
    s = advanceMatch({
      ...s,
      puck: { position: { x: 0, y: 150 }, velocity: { x: 0, y: 0 }, owner: null, target: null, releaseTicks: 5, lastTouchSide: null },
    }, {}, bus)
  }
  expect(s.phase).toBe('play')
  expect(s.otElapsedTicks).toBe(200)

  // Sudden Death goal into left net immediately sets winner = 'right', celebrates, then enters 'final'
  const otWinnerShot: MatchState = {
    ...s,
    sides: { ...s.sides, left: { ...s.sides.left, goalieDisruptedTicks: 30 } },
    puck: {
      position: { x: -goalLineX + 5, y: -6 },
      velocity: { x: -950, y: 0 },
      owner: null,
      target: null,
      releaseTicks: 0,
      lastTouchSide: 'right',
    },
  }

  const celebrating = advanceMatch(otWinnerShot, {}, bus)
  expect(celebrating.phase).toBe('goal')
  expect(celebrating.winner).toBe('right')
  expect(celebrating.score).toEqual({ left: 1, right: 2 })

  const finished = stepMany(celebrating, goalCelebrationTicks, bus)
  expect(finished.phase).toBe('final')
  expect(finished.winner).toBe('right')
  expect(onEnd).toHaveBeenCalledWith({ winner: 'right', score: { left: 1, right: 2 }, overtime: true })
})

it('helps forward shots score more often in Kid Mode while keeping Arcade beatable', () => {
  function goals(difficulty: MatchState['difficulty']) {
    const s = liveMatch({ difficulty })
    let count = 0
    for (const x of [100, 220, 310]) {
      for (const y of [-90, -45, 0, 45, 90]) {
        const player = { ...s.skaters[0], position: { x, y } }
        const shot = advanceMatch({
          ...s,
          skaters: [player, s.skaters[1], s.skaters[2], s.skaters[3]],
          puck: { ...s.puck, position: blade(player), owner: 0, lastTouchSide: 'left' },
        }, { action: 'shoot' })
        count += stepMany(shot, 32).score.left
      }
    }
    return count
  }
  const arcade = goals('arcade')
  expect(arcade).toBeGreaterThan(0)
  expect(goals('kid')).toBeGreaterThan(arcade)
})

it('gives younger players extra reach without extending opponent pickup range', () => {
  for (const difficulty of ['kid', 'arcade'] as const) {
    const s = liveMatch({ difficulty })
    const nearby = (x: number) => advanceMatch({
      ...s, puck: { ...s.puck, position: { x, y: 0 }, releaseTicks: 0 },
    }).puck.owner
    expect(nearby(-16)).toBe(difficulty === 'kid' ? 0 : null)
    expect(nearby(16)).toBeNull()
  }
})
