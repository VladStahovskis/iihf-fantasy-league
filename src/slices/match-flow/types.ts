import type { Vec2 } from '../../core/vector'
import type { Team, PracticeInput } from '../combos-powers'
import type { Division } from '../rosters'
import type { Skater } from '../skating-puck'

export type Side = 'left' | 'right'
export type SkaterId = 0 | 1 | 2 | 3
export type LeftSkaterId = 0 | 1
export type Difficulty = 'kid' | 'arcade'
export type AiMode = 'active' | 'passive'
export type Period = 1 | 2 | 'OT'
export type MatchPhase = 'faceoff' | 'play' | 'goal' | 'intermission' | 'final'

export type SideState = Readonly<{
  team: Team
  combo: number
  decayTicks: number
  cooldownTicks: number
  barrier: Vec2 | null
  dashSkater: SkaterId | null
  shotTicks: number
  goalie: Vec2
  goalieDisruptedTicks: number
}>

export type MatchPuck = Readonly<{
  position: Vec2
  velocity: Vec2
  owner: SkaterId | null
  target: SkaterId | null
  releaseTicks: number
  lastTouchSide: Side | null
}>

export type GoalSummary = Readonly<{
  side: Side
  team: Team
  scorer: SkaterId
  period: Period
}>

export type Score = Readonly<{
  left: number
  right: number
}>

export type MatchConfig = Readonly<{
  playerTeam?: Team
  aiTeam?: Team
  division?: Division
  difficulty?: Difficulty
  aiMode?: AiMode
  periodSeconds?: number
}>

export type MatchState = Readonly<{
  phase: MatchPhase
  phaseTicks: number
  period: Period
  clockTicks: number
  otElapsedTicks: number
  periodTicks: number
  difficulty: Difficulty
  aiMode: AiMode
  division: Division
  tick: number
  skaters: readonly [Skater, Skater, Skater, Skater]
  active: LeftSkaterId
  pokeTicks: readonly [number, number, number, number]
  pokeCooldownTicks: readonly [number, number, number, number]
  stripStunTicks: readonly [number, number, number, number]
  carrierTicks: number
  puck: MatchPuck
  lastTouchSkater: Readonly<{ left: SkaterId; right: SkaterId }>
  sides: Readonly<{ left: SideState; right: SideState }>
  score: Score
  lastGoal: GoalSummary | null
  winner: Side | null
}>

export type MatchInput = PracticeInput

export type MatchEvents = {
  faceoff: { period: Period }
  puckDrop: { period: Period }
  pass: { from: SkaterId; to: SkaterId; side: Side }
  comboMax: { side: Side; team: Team }
  shot: { by: SkaterId; side: Side; superShot: boolean }
  powerUsed: { by: SkaterId; side: Side; team: Team }
  pokeCheck: { by: SkaterId; dislodged: boolean }
  save: { side: Side }
  goal: { side: Side; team: Team; scorer: SkaterId; period: Period; score: Score }
  periodEnd: { period: 1 | 2; score: Score }
  overtimeStart: { score: Score }
  matchEnd: { winner: Side; score: Score; overtime: boolean }
}

export function sideOf(id: SkaterId): Side {
  return id < 2 ? 'left' : 'right'
}

export function teammateOf(id: SkaterId): SkaterId {
  return (id === 0 ? 1 : id === 1 ? 0 : id === 2 ? 3 : 2)
}

export function oppositeSide(side: Side): Side {
  return side === 'left' ? 'right' : 'left'
}
