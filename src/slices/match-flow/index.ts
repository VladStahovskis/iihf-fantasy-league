import type { EventBus } from '../../core/EventBus'
import { HZ } from '../../core/loop'
import { add, length, normalize, scale, subtract, type Vec2 } from '../../core/vector'
import {
  barrierDuration,
  barrierRadius,
  blazeMultiplier,
  cooldown,
  curveVelocity,
  dashDuration,
  dashSpeed,
  decayInterval,
  disruption,
  reflectLoosePuck,
  type Team,
} from '../combos-powers'
import { oppositeTeam, type Division } from '../rosters'
import {
  blade,
  passSpeed,
  passVelocity,
  pickupRadius,
  puckRadius,
  shotSpeed,
  skate,
  type Skater,
} from '../skating-puck'
import { constrain } from '../skating-puck/boards'
import { computeOpponentInputs, computeTeammateMove, stepGoalie } from './ai'
import {
  constrainPuckToRinkAndNets,
  constrainSkater,
  detectGoal,
  goalieHomeX,
  goalLineX,
  resolveEntityCollisions,
} from './rink-goals'
import {
  sideOf,
  teammateOf,
  type LeftSkaterId,
  type MatchConfig,
  type MatchEvents,
  type MatchInput,
  type MatchPuck,
  type MatchState,
  type Side,
  type SideState,
  type SkaterId,
} from './types'

export * from './types'
export { detectGoal, goalLineX, goalieHomeX, netBackX, postHalfHeight } from './rink-goals'
export { difficultyProfiles } from './ai'

export const defaultPeriodSeconds = 90
export const faceoffDurationTicks = Math.round(1.5 * HZ)
export const goalCelebrationTicks = Math.round(2.5 * HZ)
export const intermissionDurationTicks = 2 * HZ
export const pokeDurationTicks = 12
export const pokeCooldownDurationTicks = 28
export const stripStunDurationTicks = 22
const pokeReach = 36

const zero: Vec2 = { x: 0, y: 0 }
const dt = 1 / HZ
const countdown = (ticks: number) => Math.max(0, ticks - 1)

function faceoffSkaters(): readonly [Skater, Skater, Skater, Skater] {
  return [
    { position: { x: -58, y: 0 }, velocity: zero, facing: { x: 1, y: 0 } },
    { position: { x: -150, y: -96 }, velocity: zero, facing: { x: 1, y: 0 } },
    { position: { x: 58, y: 0 }, velocity: zero, facing: { x: -1, y: 0 } },
    { position: { x: 150, y: 96 }, velocity: zero, facing: { x: -1, y: 0 } },
  ]
}

function createSideState(team: Team, side: Side): SideState {
  return {
    team,
    combo: 0,
    decayTicks: 0,
    cooldownTicks: 0,
    barrier: null,
    dashSkater: null,
    shotTicks: 0,
    goalie: { x: side === 'left' ? -goalieHomeX : goalieHomeX, y: 0 },
    goalieDisruptedTicks: 0,
  }
}

function resetSideForFaceoff(sideState: SideState, side: Side): SideState {
  return {
    ...sideState,
    combo: 0,
    decayTicks: 0,
    barrier: null,
    dashSkater: null,
    shotTicks: 0,
    goalie: { x: side === 'left' ? -goalieHomeX : goalieHomeX, y: 0 },
    goalieDisruptedTicks: 0,
  }
}

function centerPuck(): MatchPuck {
  return {
    position: zero,
    velocity: zero,
    owner: null,
    target: null,
    releaseTicks: 0,
    lastTouchSide: null,
  }
}

function carryPuck(skater: Skater, owner: SkaterId): MatchPuck {
  return {
    position: blade(skater),
    velocity: skater.velocity,
    owner,
    target: null,
    releaseTicks: 0,
    lastTouchSide: sideOf(owner),
  }
}

export function createMatch(config: MatchConfig = {}): MatchState {
  const playerTeam = config.playerTeam ?? 'fire'
  const aiTeam = config.aiTeam ?? oppositeTeam(playerTeam)
  const division = config.division ?? 'mens'
  const difficulty = config.difficulty ?? 'arcade'
  const aiMode = config.aiMode ?? 'active'
  const periodTicks = Math.max(1, Math.round((config.periodSeconds ?? defaultPeriodSeconds) * HZ))

  return {
    phase: 'faceoff',
    phaseTicks: faceoffDurationTicks,
    period: 1,
    clockTicks: periodTicks,
    otElapsedTicks: 0,
    periodTicks,
    difficulty,
    aiMode,
    division,
    tick: 0,
    skaters: faceoffSkaters(),
    active: 0,
    pokeTicks: [0, 0, 0, 0],
    pokeCooldownTicks: [0, 0, 0, 0],
    stripStunTicks: [0, 0, 0, 0],
    carrierTicks: 0,
    puck: centerPuck(),
    lastTouchSkater: { left: 0, right: 2 },
    sides: {
      left: createSideState(playerTeam, 'left'),
      right: createSideState(aiTeam, 'right'),
    },
    score: { left: 0, right: 0 },
    lastGoal: null,
    winner: null,
  }
}

export function withDivision(state: MatchState, division: Division): MatchState {
  return state.division === division ? state : { ...state, division }
}

function setupFaceoff(state: MatchState): MatchState {
  return {
    ...state,
    phase: 'faceoff',
    phaseTicks: faceoffDurationTicks,
    skaters: faceoffSkaters(),
    active: 0,
    pokeTicks: [0, 0, 0, 0],
    pokeCooldownTicks: [0, 0, 0, 0],
    stripStunTicks: [0, 0, 0, 0],
    carrierTicks: 0,
    puck: centerPuck(),
    sides: {
      left: resetSideForFaceoff(state.sides.left, 'left'),
      right: resetSideForFaceoff(state.sides.right, 'right'),
    },
  }
}

function tickSideTimers(sideState: SideState): SideState {
  const cooldownTicks = countdown(sideState.cooldownTicks)
  const goalieDisruptedTicks = countdown(sideState.goalieDisruptedTicks)
  const shotTicks = countdown(sideState.shotTicks)
  const decayTicks = countdown(sideState.decayTicks)
  const barrier = cooldownTicks <= cooldown - barrierDuration ? null : sideState.barrier
  const dashSkater = cooldownTicks <= cooldown - dashDuration ? null : sideState.dashSkater
  return {
    ...sideState,
    cooldownTicks,
    goalieDisruptedTicks,
    shotTicks,
    decayTicks,
    barrier,
    dashSkater,
  }
}

function decayCombo(sideState: SideState, freezeDecay: boolean): SideState {
  if (freezeDecay || sideState.combo === 0 || sideState.decayTicks > 0) return sideState
  const combo = sideState.combo - 1
  return { ...sideState, combo, decayTicks: combo > 0 ? decayInterval : 0 }
}

function expirePeriod(state: MatchState, bus?: EventBus<MatchEvents>): MatchState {
  if (state.period === 1) {
    bus?.emit('periodEnd', { period: 1, score: state.score })
    return { ...state, clockTicks: 0, phase: 'intermission', phaseTicks: intermissionDurationTicks }
  }
  if (state.period === 2) {
    bus?.emit('periodEnd', { period: 2, score: state.score })
    if (state.score.left !== state.score.right) {
      const winner: Side = state.score.left > state.score.right ? 'left' : 'right'
      bus?.emit('matchEnd', { winner, score: state.score, overtime: false })
      return { ...state, clockTicks: 0, phase: 'final', phaseTicks: 0, winner }
    }
    bus?.emit('overtimeStart', { score: state.score })
    return { ...state, clockTicks: 0, phase: 'intermission', phaseTicks: intermissionDurationTicks }
  }
  return state
}

export function advanceMatch(
  state: MatchState,
  playerInput: MatchInput = {},
  bus?: EventBus<MatchEvents>,
): MatchState {
  if (state.phase === 'final') return state

  const tick = state.tick + 1

  if (state.phase === 'faceoff') {
    const phaseTicks = countdown(state.phaseTicks)
    if (phaseTicks === 0) {
      bus?.emit('puckDrop', { period: state.period })
      return { ...state, tick, phase: 'play', phaseTicks: 0 }
    }
    return { ...state, tick, phaseTicks }
  }

  if (state.phase === 'goal') {
    const phaseTicks = countdown(state.phaseTicks)
    if (phaseTicks > 0) return { ...state, tick, phaseTicks }

    if (state.period === 'OT' && state.winner !== null) {
      bus?.emit('matchEnd', { winner: state.winner, score: state.score, overtime: true })
      return { ...state, tick, phase: 'final', phaseTicks: 0 }
    }
    if (state.period !== 'OT' && state.clockTicks === 0) {
      return expirePeriod({ ...state, tick, phaseTicks: 0 }, bus)
    }
    const nextFaceoff = setupFaceoff({ ...state, tick })
    bus?.emit('faceoff', { period: nextFaceoff.period })
    return nextFaceoff
  }

  if (state.phase === 'intermission') {
    const phaseTicks = countdown(state.phaseTicks)
    if (phaseTicks > 0) return { ...state, tick, phaseTicks }

    const nextPeriod = state.period === 1 ? 2 : 'OT'
    const nextClock = nextPeriod === 'OT' ? 0 : state.periodTicks
    const nextFaceoff = setupFaceoff({
      ...state,
      tick,
      period: nextPeriod,
      clockTicks: nextClock,
      lastGoal: null,
    })
    bus?.emit('faceoff', { period: nextPeriod })
    return nextFaceoff
  }

  // --- LIVE PLAY PHASE ---
  let active: LeftSkaterId = state.puck.owner === 0 || state.puck.owner === 1
    ? state.puck.owner
    : state.active
  let effectivePlayerInput: MatchInput = playerInput

  // On defense / loose puck, Pass switches the human player's controlled skater.
  if (
    effectivePlayerInput.action === 'pass' &&
    state.puck.owner !== 0 &&
    state.puck.owner !== 1
  ) {
    active = active === 0 ? 1 : 0
    effectivePlayerInput = { ...effectivePlayerInput, action: undefined }
  }

  const stateWithActive = active === state.active ? state : { ...state, active }
  const mateMove = computeTeammateMove(stateWithActive)
  const [ai2Input, ai3Input] = computeOpponentInputs(stateWithActive)

  const inputs: [MatchInput, MatchInput, MatchInput, MatchInput] = [
    active === 0 ? effectivePlayerInput : { move: mateMove },
    active === 1 ? effectivePlayerInput : { move: mateMove },
    ai2Input,
    ai3Input,
  ]

  let left = tickSideTimers(state.sides.left)
  let right = tickSideTimers(state.sides.right)
  let skaters: [Skater, Skater, Skater, Skater] = [...state.skaters]
  const pokeTicks: [number, number, number, number] = [
    countdown(state.pokeTicks[0]),
    countdown(state.pokeTicks[1]),
    countdown(state.pokeTicks[2]),
    countdown(state.pokeTicks[3]),
  ]
  const pokeCooldownTicks: [number, number, number, number] = [
    countdown(state.pokeCooldownTicks[0]),
    countdown(state.pokeCooldownTicks[1]),
    countdown(state.pokeCooldownTicks[2]),
    countdown(state.pokeCooldownTicks[3]),
  ]
  const stripStunTicks: [number, number, number, number] = [
    countdown(state.stripStunTicks[0]),
    countdown(state.stripStunTicks[1]),
    countdown(state.stripStunTicks[2]),
    countdown(state.stripStunTicks[3]),
  ]

  // 1. Tactical Powers (Afterburner Dash / Frost Barrier)
  const tryActivatePower = (actor: SkaterId, side: Side, sideState: SideState, move?: Vec2): SideState => {
    if (sideState.cooldownTicks > 0) return sideState
    bus?.emit('powerUsed', { by: actor, side, team: sideState.team })
    if (sideState.team === 'fire') {
      const player = skaters[actor]
      const dir = move && length(move) > 0 ? normalize(move) : player.facing
      skaters[actor] = { ...player, velocity: scale(dir, dashSpeed) }
      return { ...sideState, cooldownTicks: cooldown, dashSkater: actor }
    }
    return { ...sideState, cooldownTicks: cooldown, barrier: skaters[actor].position }
  }

  if (inputs[active].power) {
    left = tryActivatePower(active, 'left', left, inputs[active].move)
  }
  const rightPowerActor: SkaterId | null = inputs[2].power ? 2 : inputs[3].power ? 3 : null
  if (rightPowerActor !== null) {
    right = tryActivatePower(rightPowerActor, 'right', right, inputs[rightPowerActor].move)
  }

  // 2. Skate all 4 skaters & resolve body/crease/net separation
  const prevPositions = skaters.map(s => s.position)
  for (let i = 0; i < 4; i++) {
    skaters[i] = constrainSkater(prevPositions[i], skate(skaters[i], inputs[i].move))
  }
  skaters = resolveEntityCollisions(skaters, left.goalie, right.goalie)

  let puck = state.puck
  const initialOwner = puck.owner
  const prevPuckPos = puck.position
  let lastTouchSkater = state.lastTouchSkater
  let carrierTicks = puck.owner !== null ? state.carrierTicks + 1 : 0
  let leftComboTouched = false
  let rightComboTouched = false

  // 3. Defensive Poke Checks (action === 'shoot' when not owning the puck)
  for (const id of [0, 1, 2, 3] as const) {
    if (
      id === initialOwner ||
      stripStunTicks[id] > 0 ||
      inputs[id].action !== 'shoot' ||
      puck.owner === id ||
      pokeCooldownTicks[id] > 0
    ) continue
    pokeTicks[id] = pokeDurationTicks
    pokeCooldownTicks[id] = pokeCooldownDurationTicks
    const pokerSide = sideOf(id)
    const tip = add(skaters[id].position, scale(skaters[id].facing, 32))
    const canPokeCarrier = puck.owner !== null && sideOf(puck.owner) !== pokerSide
    const canPokeLoose = puck.owner === null && puck.target === null && puck.releaseTicks === 0
    const inReach = length(subtract(puck.position, tip)) <= pokeReach ||
      (puck.owner !== null && length(subtract(skaters[puck.owner].position, tip)) <= pokeReach)

    if ((canPokeCarrier || canPokeLoose) && inReach) {
      if (puck.owner !== null) {
        stripStunTicks[puck.owner] = stripStunDurationTicks
        if (sideOf(puck.owner) === 'left') left = { ...left, combo: 0, decayTicks: 0 }
        else right = { ...right, combo: 0, decayTicks: 0 }
      }
      const launchPos = constrain(tip, zero, puckRadius, 0).position
      const launchVel = add(scale(skaters[id].facing, 340), scale(skaters[id].velocity, 0.35))
      puck = {
        position: launchPos,
        velocity: launchVel,
        owner: null,
        target: null,
        releaseTicks: 8,
        lastTouchSide: pokerSide,
      }
      lastTouchSkater = { ...lastTouchSkater, [pokerSide]: id }
      carrierTicks = 0
      bus?.emit('pokeCheck', { by: id, dislodged: true })
    } else {
      bus?.emit('pokeCheck', { by: id, dislodged: false })
    }
  }

  // 4. Puck Dynamics (Owned -> Pass/Shoot/Carry; Targeted Pass -> Receive/Intercept; Loose -> Flight/Pickup)
  if (puck.owner !== null) {
    const owner = puck.owner
    const ownerSide = sideOf(owner)
    const ownerInput = inputs[owner]
    lastTouchSkater = { ...lastTouchSkater, [ownerSide]: owner }

    if (ownerInput.action === 'pass') {
      const target = teammateOf(owner)
      const position = blade(skaters[owner])
      const velocity = passVelocity(position, skaters[target])
      puck = { position, velocity, owner: null, target, releaseTicks: 6, lastTouchSide: ownerSide }
      carrierTicks = 0
      bus?.emit('pass', { from: owner, to: target, side: ownerSide })
    } else if (ownerInput.action === 'shoot') {
      const position = blade(skaters[owner])
      const sideState = ownerSide === 'left' ? left : right
      const isSuper = sideState.combo === 3
      const kid = state.difficulty === 'kid'
      const facing = skaters[owner].facing
      const assisted = ownerSide === 'left' && state.aiMode === 'active' &&
        position.x >= (kid ? 65 : 160) && position.x < goalLineX - 20 &&
        Math.abs(position.y) <= (kid ? 160 : 90) && facing.x > 0
      const corner = { x: goalLineX, y: right.goalie.y >= 0 ? -21 : 21 }
      const aim = normalize(subtract(corner, position))
      // Preserve deliberate shots away from the net and manual tutorial aiming.
      const aligned = facing.x * aim.x + facing.y * aim.y
      let velocity = scale(assisted && aligned >= (kid ? 0.4 : 0.83) ? aim : facing, shotSpeed)
      if (kid && ownerSide === 'right') velocity = scale(velocity, 0.7)

      if (isSuper) {
        if (sideState.team === 'fire') velocity = scale(velocity, blazeMultiplier)
        if (ownerSide === 'left') {
          left = { ...left, combo: 0, decayTicks: 0, shotTicks: HZ / 2 }
          right = { ...right, goalieDisruptedTicks: disruption }
        } else {
          right = { ...right, combo: 0, decayTicks: 0, shotTicks: HZ / 2 }
          left = { ...left, goalieDisruptedTicks: disruption }
        }
      } else if (ownerSide === 'left') {
        left = { ...left, combo: 0, decayTicks: 0 }
      } else {
        right = { ...right, combo: 0, decayTicks: 0 }
      }

      if (ownerSide === 'left') leftComboTouched = true
      else rightComboTouched = true

      puck = { position, velocity, owner: null, target: null, releaseTicks: 7, lastTouchSide: ownerSide }
      carrierTicks = 0
      bus?.emit('shot', { by: owner, side: ownerSide, superShot: isSuper })
    } else {
      puck = carryPuck(skaters[owner], owner)
    }
  } else if (puck.target !== null) {
    const target = puck.target
    const passSide = sideOf(target)
    const position = add(puck.position, scale(puck.velocity, dt))
    const releaseTicks = countdown(puck.releaseTicks)

    if (length(subtract(blade(skaters[target]), position)) <= passSpeed * dt + 6) {
      puck = carryPuck(skaters[target], target)
      carrierTicks = 0
      lastTouchSkater = { ...lastTouchSkater, [passSide]: target }
      if (passSide === 'left') {
        active = target as LeftSkaterId
        const nextCombo = Math.min(3, left.combo + 1)
        if (left.combo < 3 && nextCombo === 3) bus?.emit('comboMax', { side: 'left', team: left.team })
        left = { ...left, combo: nextCombo, decayTicks: decayInterval }
        right = { ...right, combo: 0, decayTicks: 0 }
        leftComboTouched = true
      } else {
        const nextCombo = Math.min(3, right.combo + 1)
        if (right.combo < 3 && nextCombo === 3) bus?.emit('comboMax', { side: 'right', team: right.team })
        right = { ...right, combo: nextCombo, decayTicks: decayInterval }
        left = { ...left, combo: 0, decayTicks: 0 }
        rightComboTouched = true
      }
    } else {
      // Allow opposing defenders in the passing lane to intercept after release clears.
      let interceptedBy: SkaterId | null = null
      if (!releaseTicks && !(state.aiMode === 'passive' && passSide === 'left')) {
        const opponents: readonly [SkaterId, SkaterId] = passSide === 'left' ? [2, 3] : [0, 1]
        for (const opp of opponents) {
          if (stripStunTicks[opp] > 0) continue
          if (length(subtract(skaters[opp].position, position)) <= pickupRadius * 0.78) {
            interceptedBy = opp
            break
          }
        }
      }

      if (interceptedBy !== null) {
        const intSide = sideOf(interceptedBy)
        puck = carryPuck(skaters[interceptedBy], interceptedBy)
        carrierTicks = 0
        lastTouchSkater = { ...lastTouchSkater, [intSide]: interceptedBy }
        if (intSide === 'left') {
          active = interceptedBy as LeftSkaterId
          right = { ...right, combo: 0, decayTicks: 0 }
        } else {
          left = { ...left, combo: 0, decayTicks: 0 }
        }
      } else {
        const bounded = constrainPuckToRinkAndNets(prevPuckPos, position, puck.velocity)
        const hitWall = bounded.position.x !== position.x || bounded.position.y !== position.y
        puck = {
          ...puck,
          position: bounded.position,
          velocity: bounded.velocity,
          target: hitWall ? null : target,
          releaseTicks,
        }
      }
    }
  } else {
    // Free / shot puck flight
    let velocity = puck.velocity
    if (left.shotTicks > 0 && left.team === 'ice' && puck.lastTouchSide === 'left') {
      velocity = curveVelocity(velocity, 1)
    } else if (right.shotTicks > 0 && right.team === 'ice' && puck.lastTouchSide === 'right') {
      velocity = curveVelocity(velocity, -1)
    }
    const movedPos = add(puck.position, scale(velocity, dt))
    const releaseTicks = countdown(puck.releaseTicks)
    puck = { ...puck, position: movedPos, velocity, releaseTicks }
  }

  // 5. Frost Barrier Reflections (affect inbound loose pucks only)
  if (puck.owner === null && puck.target === null) {
    for (const barrier of [left.barrier, right.barrier]) {
      if (!barrier) continue
      const reflected = reflectLoosePuck(puck.position, puck.velocity, barrier, barrierRadius)
      if (reflected) puck = { ...puck, velocity: reflected }
    }
  }

  // 6. Goalie Crease Tracking & Saves (run before goal detection so goalie saves prevent goals!)
  const isPassive = state.aiMode === 'passive'
  const leftGoalieStep = stepGoalie('left', left, puck, state.difficulty, isPassive)
  left = { ...left, goalie: leftGoalieStep.goalie }
  puck = leftGoalieStep.puck
  if (leftGoalieStep.strippedCarrier !== null) {
    stripStunTicks[leftGoalieStep.strippedCarrier] = stripStunDurationTicks
    right = { ...right, combo: 0, decayTicks: 0 }
    carrierTicks = 0
  }
  if (leftGoalieStep.saved) bus?.emit('save', { side: 'left' })

  const rightGoalieStep = stepGoalie('right', right, puck, state.difficulty, isPassive)
  right = { ...right, goalie: rightGoalieStep.goalie }
  puck = rightGoalieStep.puck
  if (rightGoalieStep.strippedCarrier !== null) {
    stripStunTicks[rightGoalieStep.strippedCarrier] = stripStunDurationTicks
    left = { ...left, combo: 0, decayTicks: 0 }
    carrierTicks = 0
  }
  if (rightGoalieStep.saved) bus?.emit('save', { side: 'right' })

  // 7. Goal Scoring Detection (works for shots, deflections, and clean walk-in dekes!)
  const scoredBy = detectGoal(prevPuckPos, puck.position)
  const clockTicks = state.period === 'OT'
    ? 0
    : isPassive
      ? state.clockTicks
      : countdown(state.clockTicks)
  const otElapsedTicks = state.period === 'OT' ? state.otElapsedTicks + 1 : state.otElapsedTicks

  if (scoredBy !== null) {
    const scorer = lastTouchSkater[scoredBy]
    const scoringTeam = scoredBy === 'left' ? left.team : right.team
    const score = {
      left: state.score.left + (scoredBy === 'left' ? 1 : 0),
      right: state.score.right + (scoredBy === 'right' ? 1 : 0),
    }
    const lastGoal = { side: scoredBy, team: scoringTeam, scorer, period: state.period }
    const winner = state.period === 'OT' ? scoredBy : null
    const settledPuck: MatchPuck = {
      position: { x: scoredBy === 'left' ? 444 : -444, y: Math.max(-20, Math.min(20, puck.position.y)) },
      velocity: zero,
      owner: null,
      target: null,
      releaseTicks: 0,
      lastTouchSide: scoredBy,
    }

    left = decayCombo(left, leftComboTouched)
    right = decayCombo(right, rightComboTouched)
    bus?.emit('goal', { side: scoredBy, team: scoringTeam, scorer, period: state.period, score })

    return {
      ...state,
      tick,
      phase: 'goal',
      phaseTicks: goalCelebrationTicks,
      clockTicks,
      otElapsedTicks,
      skaters,
      active,
      pokeTicks,
      pokeCooldownTicks,
      stripStunTicks,
      carrierTicks: 0,
      puck: settledPuck,
      lastTouchSkater,
      sides: { left, right },
      score,
      lastGoal,
      winner,
    }
  }

  // 8. Non-scoring Loose Puck Board/Net Bounce, Pickup & Drag
  if (puck.owner === null && puck.target === null) {
    const bounded = constrainPuckToRinkAndNets(prevPuckPos, puck.position, puck.velocity)
    let pickedOwner: SkaterId | null = null

    if (!puck.releaseTicks) {
      let bestDist = Infinity
      const candidates: readonly SkaterId[] = isPassive ? [0, 1] : [0, 1, 2, 3]
      for (const id of candidates) {
        if (stripStunTicks[id] > 0) continue
        const dist = length(subtract(skaters[id].position, bounded.position))
        const bonus = !isPassive && id === active ? (state.difficulty === 'kid' ? 18 : 6) : 0
        if (dist <= pickupRadius + bonus && dist <= bestDist) {
          bestDist = dist
          pickedOwner = id
        }
      }
    }

    if (pickedOwner !== null) {
      const pickedSide = sideOf(pickedOwner)
      puck = carryPuck(skaters[pickedOwner], pickedOwner)
      carrierTicks = 0
      lastTouchSkater = { ...lastTouchSkater, [pickedSide]: pickedOwner }
      left = { ...left, shotTicks: 0 }
      right = { ...right, shotTicks: 0 }
      if (pickedSide === 'left') {
        active = pickedOwner as LeftSkaterId
        right = { ...right, combo: 0, decayTicks: 0 }
      } else {
        left = { ...left, combo: 0, decayTicks: 0 }
      }
    } else {
      const dragged = length(bounded.velocity) < 2 ? zero : scale(bounded.velocity, Math.exp(-0.75 * dt))
      puck = { ...puck, position: bounded.position, velocity: dragged }
    }
  }

  left = decayCombo(left, leftComboTouched)
  right = decayCombo(right, rightComboTouched)

  const updated: MatchState = {
    ...state,
    tick,
    clockTicks,
    otElapsedTicks,
    skaters,
    active,
    pokeTicks,
    pokeCooldownTicks,
    stripStunTicks,
    carrierTicks,
    puck,
    lastTouchSkater,
    sides: { left, right },
  }

  if (state.period !== 'OT' && clockTicks === 0) {
    return expirePeriod(updated, bus)
  }

  return updated
}
