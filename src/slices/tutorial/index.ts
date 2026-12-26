import { EventBus } from '../../core/EventBus'
import { HZ } from '../../core/loop'
import { length, subtract, type Vec2 } from '../../core/vector'
import { teams, type Team } from '../combos-powers'
import {
  advanceMatch,
  createMatch,
  goalieHomeX,
  withDivision,
  type MatchEvents,
  type MatchInput,
  type MatchState,
} from '../match-flow'
import type { Division } from '../rosters'
import { blade, type Skater } from '../skating-puck'

export type DrillNumber = 1 | 2 | 3 | 4

export type IceRing = Readonly<{
  position: Vec2
  radius: number
  collected: boolean
}>

export type TutorialEvents = {
  drillStart: { drill: DrillNumber }
  ringCollected: { index: number; collected: number; total: number }
  drillComplete: { drill: DrillNumber }
  tutorialComplete: { team: Team }
}

export type TutorialConfig = Readonly<{
  team?: Team
  division?: Division
}>

export type TutorialState = Readonly<{
  drill: DrillNumber
  completed: boolean
  transitionTicks: number
  rings: readonly IceRing[]
  superShotArmed: boolean
  looseIdleTicks: number
  powerShowcaseTicks: number
  match: MatchState
}>

export const drillTransitionDurationTicks = Math.round(1.25 * HZ)
export const powerShowcaseDurationTicks = HZ
const looseRecoveryTicks = Math.round(1.6 * HZ)
const zero: Vec2 = { x: 0, y: 0 }

function createDrillRings(): readonly IceRing[] {
  return [
    { position: { x: -75, y: -95 }, radius: 44, collected: false },
    { position: { x: 95, y: 95 }, radius: 44, collected: false },
    { position: { x: 245, y: 0 }, radius: 44, collected: false },
  ]
}

function passiveSkaters(leadPos: Vec2, wingPos: Vec2): readonly [Skater, Skater, Skater, Skater] {
  return [
    { position: leadPos, velocity: zero, facing: { x: 1, y: 0 } },
    { position: wingPos, velocity: zero, facing: { x: 1, y: 0 } },
    { position: { x: 265, y: -165 }, velocity: zero, facing: { x: -1, y: 0 } },
    { position: { x: 265, y: 165 }, velocity: zero, facing: { x: -1, y: 0 } },
  ]
}

function givePuckToActive(match: MatchState, combo = match.sides.left.combo): MatchState {
  const carrier = match.skaters[match.active]
  return {
    ...match,
    phase: 'play',
    phaseTicks: 0,
    puck: {
      position: blade(carrier),
      velocity: carrier.velocity,
      owner: match.active,
      target: null,
      releaseTicks: 0,
      lastTouchSide: 'left',
    },
    sides: {
      ...match.sides,
      left: {
        ...match.sides.left,
        combo,
        decayTicks: combo > 0 ? 10 * HZ : 0,
        shotTicks: 0,
      },
      right: {
        ...match.sides.right,
        goalie: { x: goalieHomeX, y: match.sides.right.goalie.y },
        goalieDisruptedTicks: 0,
      },
    },
  }
}

function configureDrillMatch(base: MatchState, drill: DrillNumber): MatchState {
  if (drill === 1) {
    const skaters = passiveSkaters({ x: -245, y: 0 }, { x: -330, y: -120 })
    return givePuckToActive({ ...base, phase: 'play', phaseTicks: 0, active: 0, skaters }, 0)
  }
  if (drill === 2) {
    const skaters = passiveSkaters({ x: -135, y: -65 }, { x: 45, y: 75 })
    return givePuckToActive({ ...base, phase: 'play', phaseTicks: 0, active: 0, skaters }, 0)
  }
  if (drill === 3) {
    const skaters = passiveSkaters({ x: 235, y: -16 }, { x: 70, y: 120 })
    return givePuckToActive(
      {
        ...base,
        phase: 'play',
        phaseTicks: 0,
        active: 0,
        skaters,
        sides: {
          ...base.sides,
          right: { ...base.sides.right, goalie: { x: goalieHomeX, y: 0 }, goalieDisruptedTicks: 0 },
        },
      },
      3,
    )
  }
  // Drill 4: Tactical Power
  const skaters = passiveSkaters({ x: -95, y: 0 }, { x: -210, y: 95 })
  return givePuckToActive(
    {
      ...base,
      phase: 'play',
      phaseTicks: 0,
      active: 0,
      skaters,
      sides: {
        ...base.sides,
        left: { ...base.sides.left, cooldownTicks: 0, barrier: null, dashSkater: null },
      },
    },
    0,
  )
}

export function createTutorial(config: TutorialConfig = {}): TutorialState {
  const base = createMatch({
    playerTeam: config.team ?? 'fire',
    division: config.division ?? 'mens',
    difficulty: 'kid',
    aiMode: 'passive',
  })
  return {
    drill: 1,
    completed: false,
    transitionTicks: 0,
    rings: createDrillRings(),
    superShotArmed: false,
    looseIdleTicks: 0,
    powerShowcaseTicks: 0,
    match: configureDrillMatch(base, 1),
  }
}

export function withTutorialDivision(state: TutorialState, division: Division): TutorialState {
  return { ...state, match: withDivision(state.match, division) }
}

export function withTutorialTeam(state: TutorialState, team: Team): TutorialState {
  return createTutorial({ team, division: state.match.division })
}

export function skipTutorialDrill(
  state: TutorialState,
  tutorialBus?: EventBus<TutorialEvents>,
): TutorialState {
  if (state.completed) return state
  tutorialBus?.emit('drillComplete', { drill: state.drill })
  if (state.drill === 4) {
    tutorialBus?.emit('tutorialComplete', { team: state.match.sides.left.team })
    return { ...state, completed: true, transitionTicks: 0, powerShowcaseTicks: 0 }
  }
  const nextDrill = (state.drill + 1) as DrillNumber
  tutorialBus?.emit('drillStart', { drill: nextDrill })
  return {
    drill: nextDrill,
    completed: false,
    transitionTicks: 0,
    rings: nextDrill === 1 ? createDrillRings() : [],
    superShotArmed: false,
    looseIdleTicks: 0,
    powerShowcaseTicks: 0,
    match: configureDrillMatch(state.match, nextDrill),
  }
}

export function drillInfo(state: TutorialState): Readonly<{
  title: string
  instruction: string
  progress: string
}> {
  const team = state.match.sides.left.team
  const { power, shot } = teams[team]

  if (state.completed) {
    return {
      title: 'Tutorial Complete!',
      instruction: 'All 4 IIHF Fantasy League drills mastered — start a 3v3 Quick Match!',
      progress: '4 / 4 Drills Complete',
    }
  }

  if (state.drill === 1) {
    const done = state.rings.filter(r => r.collected).length
    return {
      title: 'Drill 1/4 · Skate & Glide',
      instruction: 'Skate through all 3 glowing ice rings to practice momentum and carving turns.',
      progress: `Rings ${done} / ${state.rings.length}`,
    }
  }
  if (state.drill === 2) {
    const combo = state.match.sides.left.combo
    return {
      title: 'Drill 2/4 · Combo Passing',
      instruction: 'Complete 3 consecutive passes (Z / J or Pass) to charge your Combo Meter to 100%.',
      progress: `Combo ${combo} / 3`,
    }
  }
  if (state.drill === 3) {
    return {
      title: `Drill 3/4 · ${shot}`,
      instruction: `Aim at the right net and shoot (X / K or Shoot) to score with your ${shot}!`,
      progress: state.match.sides.left.combo === 3 ? '100% Super Shot Ready' : 'Super Shot In Flight!',
    }
  }
  return {
    title: `Drill 4/4 · ${power}`,
    instruction: `Activate ${power} (Space / L or Power) once to master your tactical ability.`,
    progress: state.powerShowcaseTicks > 0 ? `${power} Activated!` : 'Power Ready',
  }
}

export function advanceTutorial(
  state: TutorialState,
  input: MatchInput = {},
  externalMatchBus?: EventBus<MatchEvents>,
  tutorialBus?: EventBus<TutorialEvents>,
): TutorialState {
  if (state.completed) return state

  // Pause briefly between drills so the player sees the completion celebration banner.
  if (state.transitionTicks > 0) {
    const transitionTicks = state.transitionTicks - 1
    if (transitionTicks > 0) return { ...state, transitionTicks }
    const nextDrill = (state.drill + 1) as DrillNumber
    tutorialBus?.emit('drillStart', { drill: nextDrill })
    return {
      drill: nextDrill,
      completed: false,
      transitionTicks: 0,
      rings: [],
      superShotArmed: false,
      looseIdleTicks: 0,
      powerShowcaseTicks: 0,
      match: configureDrillMatch(state.match, nextDrill),
    }
  }

  // Forward simulation milestones through a dedicated EventBus listener per step.
  const stepBus = new EventBus<MatchEvents>()
  let reachedComboMax = false
  let firedSuperShot = false
  let scoredLeftGoal = false
  let activatedLeftPower = false

  const forward = <K extends keyof MatchEvents>(name: K) => {
    stepBus.on(name, payload => externalMatchBus?.emit(name, payload))
  }
  forward('faceoff')
  forward('puckDrop')
  forward('pass')
  forward('comboMax')
  forward('shot')
  forward('powerUsed')
  forward('pokeCheck')
  forward('save')
  forward('goal')

  stepBus.on('comboMax', e => {
    if (e.side === 'left') reachedComboMax = true
  })
  stepBus.on('shot', e => {
    if (e.side === 'left' && e.superShot) firedSuperShot = true
  })
  stepBus.on('goal', e => {
    if (e.side === 'left') scoredLeftGoal = true
  })
  stepBus.on('powerUsed', e => {
    if (e.side === 'left') activatedLeftPower = true
  })

  // Keep Super Shot charge frozen at 3 while aiming in Drill 3 so kids never lose charge to idle decay.
  const preStepMatch = state.drill === 3 && state.match.sides.left.combo === 3
    ? {
        ...state.match,
        sides: {
          ...state.match.sides,
          left: { ...state.match.sides.left, decayTicks: 10 * HZ },
        },
      }
    : state.match

  let match = advanceMatch(preStepMatch, input, stepBus)
  let { rings, superShotArmed, looseIdleTicks, powerShowcaseTicks } = state

  // Drill 1: Check glowing ice ring collection
  if (state.drill === 1) {
    const skaterPos = match.skaters[match.active].position
    let newlyCollected = false
    const updatedRings = rings.map((ring, index) => {
      if (ring.collected) return ring
      if (length(subtract(skaterPos, ring.position)) <= ring.radius + 10) {
        newlyCollected = true
        const collectedCount = rings.filter((r, i) => r.collected || i === index).length
        tutorialBus?.emit('ringCollected', { index, collected: collectedCount, total: rings.length })
        return { ...ring, collected: true }
      }
      return ring
    })
    rings = updatedRings

    if (newlyCollected && rings.every(r => r.collected)) {
      tutorialBus?.emit('drillComplete', { drill: 1 })
      return { ...state, match, rings, transitionTicks: drillTransitionDurationTicks }
    }
    if (match.phase === 'goal') match = configureDrillMatch(match, 1)
    return { ...state, match, rings }
  }

  // Drill 2: Listen for EventBus 'comboMax' (3 consecutive passes)
  if (state.drill === 2) {
    if (reachedComboMax || match.sides.left.combo === 3) {
      tutorialBus?.emit('drillComplete', { drill: 2 })
      return { ...state, match, transitionTicks: drillTransitionDurationTicks, looseIdleTicks: 0 }
    }
    if (match.phase === 'goal') {
      match = givePuckToActive(match, match.sides.left.combo)
      looseIdleTicks = 0
    } else if (match.puck.owner === null && match.puck.target === null) {
      looseIdleTicks++
      if (looseIdleTicks >= looseRecoveryTicks) {
        match = givePuckToActive(match, match.sides.left.combo)
        looseIdleTicks = 0
      }
    } else {
      looseIdleTicks = 0
    }
    return { ...state, match, looseIdleTicks }
  }

  // Drill 3: Listen for EventBus 'shot' (superShot: true) followed by 'goal'
  if (state.drill === 3) {
    if (firedSuperShot) superShotArmed = true

    if (scoredLeftGoal && superShotArmed) {
      tutorialBus?.emit('drillComplete', { drill: 3 })
      return {
        ...state,
        match,
        superShotArmed: true,
        transitionTicks: drillTransitionDurationTicks,
        looseIdleTicks: 0,
      }
    }

    // If a non-super goal happened or a missed Super Shot finished its stun duration, recharge for another try.
    if (match.phase === 'goal') {
      match = configureDrillMatch(match, 3)
      superShotArmed = false
      looseIdleTicks = 0
    } else if (match.puck.owner !== null) {
      superShotArmed = false
      looseIdleTicks = 0
      if (match.sides.left.combo < 3) match = givePuckToActive(match, 3)
    } else if (match.puck.target === null) {
      if (match.sides.right.goalieDisruptedTicks === 0 && match.sides.left.shotTicks === 0) {
        superShotArmed = false
      }
      looseIdleTicks++
      if (looseIdleTicks >= looseRecoveryTicks) {
        match = configureDrillMatch(match, 3)
        superShotArmed = false
        looseIdleTicks = 0
      }
    }

    return { ...state, match, superShotArmed, looseIdleTicks }
  }

  // Drill 4: Listen for EventBus 'powerUsed', let effect showcase briefly, then finish tutorial
  if (activatedLeftPower && powerShowcaseTicks === 0) {
    powerShowcaseTicks = powerShowcaseDurationTicks
  } else if (powerShowcaseTicks > 0) {
    powerShowcaseTicks--
    if (powerShowcaseTicks === 0) {
      tutorialBus?.emit('drillComplete', { drill: 4 })
      tutorialBus?.emit('tutorialComplete', { team: match.sides.left.team })
      return { ...state, match, completed: true, powerShowcaseTicks: 0 }
    }
  }

  if (match.phase === 'goal') {
    match = givePuckToActive(match, 0)
  }

  return { ...state, match, powerShowcaseTicks }
}
