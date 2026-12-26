import { HZ } from '../../core/loop'
import { add, dot, length, normalize, scale, subtract, type Vec2 } from '../../core/vector'
import type { PracticeInput } from '../combos-powers'
import { blade } from '../skating-puck'
import { goalLineX, goalieHomeX, postHalfHeight } from './rink-goals'
import { sideOf, type Difficulty, type MatchPuck, type MatchState, type Side, type SideState, type SkaterId } from './types'

type DifficultyProfile = Readonly<{
  decisionCadence: number
  moveThrottle: number
  minHoldTicks: number
  shootX: number
  pokeDistance: number
  passDesireComboMax: number
  usePowers: boolean
  opponentGoalieSpeed: number
  playerGoalieSpeed: number
  opponentGoalieReach: number
  playerGoalieReach: number
  goalieLookaheadTicks: number
}>

export const difficultyProfiles: Readonly<Record<Difficulty, DifficultyProfile>> = {
  kid: {
    decisionCadence: 30,
    moveThrottle: 0.46,
    minHoldTicks: 80,
    shootX: -235,
    pokeDistance: 18,
    passDesireComboMax: 1,
    usePowers: false,
    opponentGoalieSpeed: 0.85,
    playerGoalieSpeed: 3.5,
    opponentGoalieReach: 12,
    playerGoalieReach: 24,
    goalieLookaheadTicks: 0,
  },
  arcade: {
    decisionCadence: 12,
    moveThrottle: 0.8,
    minHoldTicks: 32,
    shootX: -155,
    pokeDistance: 29,
    passDesireComboMax: 3,
    usePowers: true,
    opponentGoalieSpeed: 1.85,
    playerGoalieSpeed: 3.5,
    opponentGoalieReach: 15,
    playerGoalieReach: 20.5,
    goalieLookaheadTicks: 3,
  },
}

function steerToward(from: Vec2, target: Vec2, throttle: number, stopRadius = 12): Vec2 {
  const delta = subtract(target, from)
  const dist = length(delta)
  if (dist <= stopRadius) return { x: 0, y: 0 }
  const ramp = Math.min(1, dist / 48)
  return scale(normalize(delta), throttle * ramp)
}

// Drives the human player's non-active teammate so they get open for passes on
// offense and protect the defensive slot when the opponent attacks.
export function computeTeammateMove(state: MatchState): Vec2 {
  const mateId: SkaterId = state.active === 0 ? 1 : 0
  const mate = state.skaters[mateId]
  const leader = state.skaters[state.active]
  const { puck } = state

  if (puck.owner === state.active || puck.target === mateId) {
    if (puck.target === mateId) {
      return steerToward(mate.position, add(puck.position, scale(puck.velocity, 8 / HZ)), 0.9, 10)
    }
    const wingY = leader.position.y >= 0 ? -112 : 112
    const supportX = Math.max(-110, Math.min(305, leader.position.x + 115))
    return steerToward(mate.position, { x: supportX, y: wingY }, 0.92, 16)
  }

  if (puck.owner !== null && sideOf(puck.owner) === 'right') {
    const carrier = state.skaters[puck.owner]
    const guardX = Math.max(-340, Math.min(-80, carrier.position.x - 110))
    const guardY = Math.max(-120, Math.min(120, carrier.position.y * 0.55 + (leader.position.y >= 0 ? -48 : 48)))
    return steerToward(mate.position, { x: guardX, y: guardY }, 0.88, 16)
  }

  // Loose puck: if teammate is much closer than active skater, step toward puck; otherwise hold midfield support.
  const mateDist = length(subtract(puck.position, mate.position))
  const activeDist = length(subtract(puck.position, leader.position))
  if (mateDist + 35 < activeDist && !state.stripStunTicks[mateId]) {
    return steerToward(mate.position, puck.position, 0.9, 6)
  }
  const coverX = Math.max(-290, Math.min(140, puck.position.x - 120))
  const coverY = leader.position.y >= 0 ? -95 : 95
  return steerToward(mate.position, { x: coverX, y: coverY }, 0.84, 18)
}

function nearestDefenderDist(pos: Vec2, state: MatchState): number {
  const d0 = length(subtract(state.skaters[0].position, pos))
  const d1 = length(subtract(state.skaters[1].position, pos))
  return Math.min(d0, d1)
}

function passingLaneClear(from: Vec2, to: Vec2, state: MatchState): boolean {
  const seg = subtract(to, from)
  const segLen = length(seg)
  if (segLen < 40) return false
  const dir = scale(seg, 1 / segLen)
  for (const defId of [0, 1] as const) {
    const rel = subtract(state.skaters[defId].position, from)
    const proj = dot(rel, dir)
    if (proj <= 15 || proj >= segLen - 15) continue
    const perp = length(subtract(rel, scale(dir, proj)))
    if (perp < 30) return false
  }
  return true
}

// Computes standard { move, action, power } inputs for opponent skaters 2 and 3.
export function computeOpponentInputs(state: MatchState): readonly [PracticeInput, PracticeInput] {
  if (state.aiMode === 'passive') {
    return [
      { move: steerToward(state.skaters[2].position, { x: 265, y: -165 }, 0.5, 10) },
      { move: steerToward(state.skaters[3].position, { x: 265, y: 165 }, 0.5, 10) },
    ]
  }
  const profile = difficultyProfiles[state.difficulty]
  const canDecide = state.tick % profile.decisionCadence === 0
  const s2 = state.skaters[2]
  const s3 = state.skaters[3]
  const { puck } = state
  const rightSide = state.sides.right

  // Case 1: Opponent owns the puck (Offense, attacking left net at x = -430)
  if (puck.owner === 2 || puck.owner === 3) {
    const carrierId = puck.owner
    const wingId: 2 | 3 = carrierId === 2 ? 3 : 2
    const carrier = state.skaters[carrierId]
    const wing = state.skaters[wingId]

    const wingTarget: Vec2 = {
      x: Math.max(-310, Math.min(120, carrier.position.x - 95)),
      y: carrier.position.y >= 0 ? -112 : 112,
    }
    const wingInput: PracticeInput = { move: steerToward(wing.position, wingTarget, profile.moveThrottle, 16) }

    const playerGoalieY = state.sides.left.goalie.y
    const aimCornerY = playerGoalieY >= 0 ? -18 : 18
    const netTarget: Vec2 = { x: -goalLineX, y: aimCornerY }
    const pressure = nearestDefenderDist(carrier.position, state)

    // Choose an evade lane toward the attacking zone before shooting range.
    const attackTarget: Vec2 = carrier.position.x > profile.shootX + 40
      ? { x: -goalLineX + 60, y: Math.max(-130, Math.min(130, carrier.position.y + (state.skaters[state.active].position.y >= carrier.position.y ? -55 : 55))) }
      : netTarget

    let carrierAction: PracticeInput['action']
    let carrierPower = false
    let carrierMove = steerToward(carrier.position, attackTarget, profile.moveThrottle, 4)

    if (canDecide) {
      const inShootZone = carrier.position.x <= profile.shootX && Math.abs(carrier.position.y) <= 165
      const readyToShoot = state.carrierTicks >= profile.minHoldTicks || rightSide.combo === 3

      if (inShootZone && readyToShoot) {
        // Point directly at the open corner so facing updates onto target on this tick.
        carrierMove = scale(normalize(subtract(netTarget, carrier.position)), profile.moveThrottle)
        carrierAction = 'shoot'
      } else if (
        state.carrierTicks >= 14 &&
        passingLaneClear(carrier.position, wing.position, state) &&
        ((rightSide.combo < profile.passDesireComboMax && wing.position.x < carrier.position.x + 50) || pressure < 78)
      ) {
        carrierAction = 'pass'
      } else if (profile.usePowers && !rightSide.cooldownTicks) {
        if (rightSide.team === 'fire' && carrier.position.x > -260 && carrier.position.x < 180) {
          carrierPower = true
        } else if (rightSide.team === 'ice' && pressure < 72) {
          carrierPower = true
        }
      }
    }

    const carrierInput: PracticeInput = { move: carrierMove, action: carrierAction, power: carrierPower }
    return carrierId === 2 ? [carrierInput, wingInput] : [wingInput, carrierInput]
  }

  // Case 2: Pass in flight toward an opponent skater
  if (puck.target === 2 || puck.target === 3) {
    const recvId = puck.target
    const otherId: 2 | 3 = recvId === 2 ? 3 : 2
    const meet = add(puck.position, scale(puck.velocity, 6 / HZ))
    const recvInput: PracticeInput = { move: steerToward(state.skaters[recvId].position, meet, profile.moveThrottle, 8) }
    const otherInput: PracticeInput = {
      move: steerToward(state.skaters[otherId].position, { x: Math.max(-260, puck.position.x - 80), y: state.skaters[recvId].position.y >= 0 ? -105 : 105 }, profile.moveThrottle, 18),
    }
    return recvId === 2 ? [recvInput, otherInput] : [otherInput, recvInput]
  }

  // Case 3: Defending or chasing a loose puck (defending right net at x = +430)
  const d2 = length(subtract(puck.position, s2.position)) + (state.stripStunTicks[2] ? 160 : 0)
  const d3 = length(subtract(puck.position, s3.position)) + (state.stripStunTicks[3] ? 160 : 0)
  const primaryId: 2 | 3 = d2 <= d3 ? 2 : 3
  const secondaryId: 2 | 3 = primaryId === 2 ? 3 : 2
  const primary = state.skaters[primaryId]
  const secondary = state.skaters[secondaryId]

  // Primary skater chases loose puck or angles between carrier and right net.
  const chaseTarget = puck.owner !== null
    ? add(puck.position, { x: 18, y: 0 })
    : puck.position
  let primaryMove = steerToward(primary.position, chaseTarget, profile.moveThrottle, 4)
  let primaryAction: PracticeInput['action']
  let primaryPower = false

  const protectionTicks = state.difficulty === 'kid' ? 2 * HZ : HZ / 2
  if (canDecide && (puck.owner === null || state.carrierTicks >= protectionTicks)) {
    const tipDist = length(subtract(puck.position, blade(primary)))
    if (puck.owner !== null && sideOf(puck.owner) === 'left' && tipDist <= profile.pokeDistance && !state.pokeCooldownTicks[primaryId]) {
      primaryMove = scale(normalize(subtract(puck.position, primary.position)), profile.moveThrottle)
      primaryAction = 'shoot'
    } else if (profile.usePowers && !rightSide.cooldownTicks) {
      if (rightSide.team === 'fire' && puck.position.x > 80 && length(subtract(puck.position, primary.position)) > 110) {
        primaryPower = true
      } else if (rightSide.team === 'ice' && puck.owner !== null && puck.position.x > 190 && Math.abs(primary.position.y) < 90) {
        primaryPower = true
      }
    }
  }

  // Secondary skater protects the high defensive slot in front of right crease.
  const slotTarget: Vec2 = {
    x: Math.max(110, Math.min(330, Math.max(puck.position.x + 120, 245))),
    y: Math.max(-95, Math.min(95, puck.position.y * 0.5 + (primary.position.y >= 0 ? -36 : 36))),
  }
  const secondaryInput: PracticeInput = {
    move: steerToward(secondary.position, slotTarget, profile.moveThrottle, 16),
  }
  const primaryInput: PracticeInput = { move: primaryMove, action: primaryAction, power: primaryPower }

  return primaryId === 2 ? [primaryInput, secondaryInput] : [secondaryInput, primaryInput]
}

export type GoalieStepResult = Readonly<{
  goalie: Vec2
  puck: MatchPuck
  saved: boolean
  strippedCarrier: SkaterId | null
}>

export function stepGoalie(
  side: Side,
  sideState: SideState,
  puck: MatchPuck,
  difficulty: Difficulty,
  passive = false,
): GoalieStepResult {
  if (sideState.goalieDisruptedTicks > 0) {
    return { goalie: sideState.goalie, puck, saved: false, strippedCarrier: null }
  }

  const profile = difficultyProfiles[difficulty]
  const maxSpeed = side === 'left'
    ? profile.playerGoalieSpeed
    : passive
      ? 1.9
      : profile.opponentGoalieSpeed
  const homeSign = side === 'left' ? -1 : 1
  const outwardSign = -homeSign

  // Subtly challenge the shooter at top of crease when puck is in this zone, tuck back on sharp wide angles.
  const inZone = side === 'left' ? puck.position.x < -80 : puck.position.x > 80
  const wideAngle = Math.abs(puck.position.x) > goalLineX - 15 || Math.abs(puck.position.y) > 130
  const targetX = homeSign * (inZone && !wideAngle ? goalieHomeX - 6 : goalieHomeX + 2)

  const predictedY = puck.position.y + (puck.owner === null ? puck.velocity.y * (profile.goalieLookaheadTicks / HZ) : 0)
  const creaseSlideLimit = postHalfHeight - 9
  // Give young players time to beat the keeper after releasing a shot.
  const tracking = side === 'right' && !passive && puck.owner === null && puck.velocity.x > 0
    ? (difficulty === 'kid' ? 0.25 : 0.45) : 1
  const targetY = Math.max(-creaseSlideLimit, Math.min(creaseSlideLimit, predictedY))

  const clampStep = (delta: number, limit: number) => Math.max(-limit, Math.min(limit, delta))
  const goalie: Vec2 = {
    x: sideState.goalie.x + clampStep(targetX - sideState.goalie.x, maxSpeed * 0.6),
    y: sideState.goalie.y + clampStep(targetY - sideState.goalie.y, maxSpeed * tracking),
  }

  const reach = side === 'left' ? profile.playerGoalieReach : profile.opponentGoalieReach
  const offset = subtract(puck.position, goalie)
  const dist = length(offset)
  if (dist > reach) {
    return { goalie, puck, saved: false, strippedCarrier: null }
  }

  // Opposing carrier trying to walk the puck straight through the goalie gets poke-saved.
  if (puck.owner !== null) {
    if (sideOf(puck.owner) === side) {
      return { goalie, puck, saved: false, strippedCarrier: null }
    }
    const clearY = (puck.position.y >= goalie.y ? 1 : -1) * 185
    const clearedPos = add(goalie, { x: outwardSign * (reach + 3), y: (puck.position.y - goalie.y) * 0.5 })
    return {
      goalie,
      puck: {
        position: clearedPos,
        velocity: { x: outwardSign * 360, y: clearY },
        owner: null,
        target: null,
        releaseTicks: 12,
        lastTouchSide: side,
      },
      saved: true,
      strippedCarrier: puck.owner,
    }
  }

  // Loose puck or in-flight pass entering goalie pads deflects toward the corner boards.
  const normal = dist > 0.001 ? scale(offset, 1 / dist) : { x: outwardSign, y: 0 }
  const approaching = dot(puck.velocity, normal) < 0 || (side === 'left' ? puck.velocity.x < 0 : puck.velocity.x > 0)
  if (!approaching) {
    return { goalie, puck, saved: false, strippedCarrier: null }
  }

  const cornerSign = Math.abs(puck.position.y - goalie.y) > 2
    ? (puck.position.y >= goalie.y ? 1 : -1)
    : (puck.position.y >= 0 ? 1 : -1)
  const reboundSpeed = Math.max(360, Math.min(620, length(puck.velocity) * 0.72))
  const clearDir = normalize({ x: outwardSign * 1.35, y: cornerSign * 0.85 })
  return {
    goalie,
    puck: {
      position: add(goalie, scale(clearDir, reach + 2)),
      velocity: scale(clearDir, reboundSpeed),
      owner: null,
      target: null,
      releaseTicks: 8,
      lastTouchSide: side,
    },
    saved: true,
    strippedCarrier: null,
  }
}
