import { HZ } from '../core/loop'
import { teams, type Practice } from '../slices/combos-powers'
import type { MatchState } from '../slices/match-flow'
import { getRoster } from '../slices/rosters'
import { drillInfo, type TutorialState } from '../slices/tutorial'

const seconds = (ticks: number) => (Math.ceil(ticks * 10 / HZ) / 10).toFixed(1) + 's'

function formatClock(ticks: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ticks / HZ))
  const mins = Math.floor(totalSeconds / 60)
  const secs = totalSeconds % 60
  return `${mins}:${secs.toString().padStart(2, '0')}`
}

function label(element: Element | null, value: string) {
  if (element && element.textContent !== value) element.textContent = value
}

function byId<T extends HTMLElement = HTMLElement>(id: string): T | null {
  return document.querySelector<T>('#' + id)
}

export function updateHud(state: Practice) {
  const meter = document.querySelectorAll('#meter i')
  const { team, combo, cooldownTicks, disruptedTicks } = state
  const { power, shot } = teams[team]
  meter.forEach((bar, i) => bar.classList.toggle('full', i < combo))
  label(byId('charge'), combo === 3 ? '100% · ' + shot + ' ready' : 'Combo ' + combo + '/3')
  label(byId('ability'), power + ' · ' + (cooldownTicks ? seconds(cooldownTicks) : 'Ready'))
  label(byId('status'), disruptedTicks ? shot + ' · Goalie stunned ' + seconds(disruptedTicks) : '')
}

export function updateMatchHud(state: MatchState) {
  const meter = document.querySelectorAll('#meter i')
  const leftScoreEl = byId('left-score')
  const rightScoreEl = byId('right-score')
  const leftRoster = getRoster(state.sides.left.team, state.division)
  const rightRoster = getRoster(state.sides.right.team, state.division)
  const { combo, cooldownTicks } = state.sides.left
  const activeProfile = leftRoster.skaters[state.active]

  label(leftScoreEl, `${leftRoster.shortName} ${state.score.left}`)
  label(rightScoreEl, `${state.score.right} ${rightRoster.shortName}`)
  if (leftScoreEl) leftScoreEl.style.color = leftRoster.id === 'fire' ? '#ff8b78' : '#7ae2ff'
  if (rightScoreEl) rightScoreEl.style.color = rightRoster.id === 'fire' ? '#ff8b78' : '#7ae2ff'

  const clockText = state.phase === 'final'
    ? (state.period === 'OT' ? 'FINAL · OT' : 'FINAL')
    : state.period === 'OT'
      ? `OT · ${formatClock(state.otElapsedTicks)}`
      : `P${state.period} · ${formatClock(state.clockTicks)}`
  label(byId('clock'), clockText)
  label(byId('skater-name'), `★ ${activeProfile.name} #${activeProfile.number}`)

  meter.forEach((bar, i) => bar.classList.toggle('full', i < combo))
  label(byId('charge'), combo === 3 ? `100% · ${leftRoster.shot} ready` : `Combo ${combo}/3`)
  label(byId('ability'), `${leftRoster.power} · ${cooldownTicks ? seconds(cooldownTicks) : 'Ready'}`)

  let statusText = ''
  if (state.phase === 'play' && state.sides.right.goalieDisruptedTicks > 0) {
    statusText = `${leftRoster.shot} · Goalie stunned ${seconds(state.sides.right.goalieDisruptedTicks)}`
  } else if (state.phase === 'play' && state.sides.left.goalieDisruptedTicks > 0) {
    statusText = `Alert · Your goalie stunned ${seconds(state.sides.left.goalieDisruptedTicks)}`
  } else if (state.period === 'OT' && state.phase !== 'final') {
    statusText = 'Sudden Death · Next Goal Wins!'
  }
  label(byId('status'), statusText)
}

export function updateTutorialHud(state: TutorialState) {
  const meter = document.querySelectorAll('#meter i')
  const skipDrillBtn = byId<HTMLButtonElement>('skip-drill')
  const info = drillInfo(state)
  const leftRoster = getRoster(state.match.sides.left.team, state.match.division)
  const { combo, cooldownTicks } = state.match.sides.left
  const activeProfile = leftRoster.skaters[state.match.active]

  label(byId('drill-title'), info.title)
  label(byId('drill-instruction'), info.instruction)
  label(byId('drill-progress'), info.progress)
  label(byId('skater-name'), `★ ${activeProfile.name} #${activeProfile.number}`)

  meter.forEach((bar, i) => bar.classList.toggle('full', i < combo))
  label(byId('charge'), combo === 3 ? `100% · ${leftRoster.shot} ready` : `Combo ${combo}/3`)
  label(byId('ability'), `${leftRoster.power} · ${cooldownTicks ? seconds(cooldownTicks) : 'Ready'}`)
  label(byId('status'), '')

  if (skipDrillBtn) {
    label(skipDrillBtn, state.completed ? 'Play 3v3 Match ★' : 'Skip Drill')
    skipDrillBtn.classList.toggle('ready-cta', state.completed)
  }
}
