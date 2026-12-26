import { createAudio } from './audio'
import { controls } from './controls'
import { EventBus } from './core/EventBus'
import { createLoop } from './core/loop'
import { length } from './core/vector'
import { updateMatchHud, updateTutorialHud } from './render/hud'
import { drawMatch } from './render/match'
import { drawRink } from './render/rink'
import { drawSnowfall, drawTutorialOverlay } from './render/tutorial'
import type { Team } from './slices/combos-powers'
import {
  advanceMatch,
  createMatch,
  withDivision,
  type Difficulty,
  type MatchEvents,
  type MatchState,
} from './slices/match-flow'
import { getRoster, type Division } from './slices/rosters'
import {
  advanceTutorial,
  createTutorial,
  skipTutorialDrill,
  withTutorialDivision,
  withTutorialTeam,
  type TutorialEvents,
  type TutorialState,
} from './slices/tutorial'

type ScreenMode = 'title' | 'tutorial' | 'match'

function boot() {
  ;(window as unknown as { __iihfReady?: boolean }).__iihfReady = true

  const canvas = document.querySelector('canvas')!
  const context = canvas.getContext('2d')!

  const teamSelect = document.querySelector<HTMLSelectElement>('#team')!
  const divisionSelect = document.querySelector<HTMLSelectElement>('#division')!
  const difficultySelect = document.querySelector<HTMLSelectElement>('#difficulty')!
  const titleTeamSelect = document.querySelector<HTMLSelectElement>('#title-team')!
  const titleDivisionSelect = document.querySelector<HTMLSelectElement>('#title-division')!
  const titleDifficultySelect = document.querySelector<HTMLSelectElement>('#title-difficulty')!
  const rosterPreviewEl = document.querySelector<HTMLElement>('#roster-preview')!
  const modeLabelEl = document.querySelector<HTMLElement>('#mode-label')!
  const resetBtn = document.querySelector<HTMLButtonElement>('#reset')!
  const skipDrillBtn = document.querySelector<HTMLButtonElement>('#skip-drill')!
  const menuBtn = document.querySelector<HTMLButtonElement>('#menu-btn')!
  const startMatchBtn = document.querySelector<HTMLButtonElement>('#start-match')!
  const startTutorialBtn = document.querySelector<HTMLButtonElement>('#start-tutorial')!
  const muteBtn = document.querySelector<HTMLButtonElement>('#mute-btn')!
  const titleMuteBtn = document.querySelector<HTMLButtonElement>('#title-mute')!

  const matchBus = new EventBus<MatchEvents>()
  const tutorialBus = new EventBus<TutorialEvents>()
  const audio = createAudio()
  audio.bindEvents(matchBus, tutorialBus)

  let screen: ScreenMode = 'title'
  let tick = 0

  function currentTeam(): Team {
    return teamSelect.value === 'ice' ? 'ice' : 'fire'
  }

  function currentDivision(): Division {
    return divisionSelect.value === 'womens' ? 'womens' : 'mens'
  }

  function currentDifficulty(): Difficulty {
    return difficultySelect.value === 'kid' ? 'kid' : 'arcade'
  }

  function syncRosterPreview() {
    const roster = getRoster(currentTeam(), currentDivision())
    const [center, wing] = roster.skaters
    rosterPreviewEl.textContent =
      `${roster.name}: ${center.name} #${center.number} · ${wing.name} #${wing.number} · G ${roster.goalie.name} #${roster.goalie.number} — ${roster.shot} & ${roster.power}`
  }

  function syncMuteLabels() {
    const muted = audio.isMuted()
    muteBtn.textContent = muted ? '🔇' : '🔊'
    titleMuteBtn.textContent = muted ? '🔇 Muted' : '🔊 Sound On'
  }

  function buildMatch(): MatchState {
    return createMatch({
      playerTeam: currentTeam(),
      division: currentDivision(),
      difficulty: currentDifficulty(),
    })
  }

  function buildTutorial(): TutorialState {
    return createTutorial({
      team: currentTeam(),
      division: currentDivision(),
    })
  }

  function buildDemoMatch(): MatchState {
    const demo = createMatch({
      playerTeam: currentTeam(),
      division: currentDivision(),
      difficulty: 'arcade',
    })
    return { ...demo, phase: 'play', phaseTicks: 0 }
  }

  let matchState = buildMatch()
  let tutorialState = buildTutorial()
  let demoState = buildDemoMatch()

  function setScreen(next: ScreenMode) {
    screen = next
    document.body.dataset.screen = next
    audio.setJingleMix(next === 'title' ? 1.0 : 0.55)
    if (next === 'match') {
      modeLabelEl.textContent = '/ 3v3 Match'
      resetBtn.textContent = 'New Match'
      matchState = buildMatch()
    } else if (next === 'tutorial') {
      modeLabelEl.textContent = '/ Tutorial'
      resetBtn.textContent = 'Restart'
      tutorialState = buildTutorial()
    } else {
      demoState = buildDemoMatch()
    }
  }

  function applyTeam(value: string) {
    const normalized = value === 'ice' ? 'ice' : 'fire'
    teamSelect.value = normalized
    titleTeamSelect.value = normalized
    syncRosterPreview()
    if (screen === 'match') matchState = buildMatch()
    else if (screen === 'tutorial') tutorialState = withTutorialTeam(tutorialState, normalized)
    else demoState = buildDemoMatch()
  }

  function applyDivision(value: string) {
    const normalized: Division = value === 'womens' ? 'womens' : 'mens'
    divisionSelect.value = normalized
    titleDivisionSelect.value = normalized
    syncRosterPreview()
    matchState = withDivision(matchState, normalized)
    tutorialState = withTutorialDivision(tutorialState, normalized)
    demoState = withDivision(demoState, normalized)
  }

  function applyDifficulty(value: string) {
    const normalized: Difficulty = value === 'kid' ? 'kid' : 'arcade'
    difficultySelect.value = normalized
    titleDifficultySelect.value = normalized
    if (screen === 'match') matchState = buildMatch()
  }

  // Unlock Web Audio on first trusted user activation event anywhere in the document
  for (const evt of ['click', 'mousedown', 'pointerdown', 'pointerup', 'touchend', 'keydown'] as const) {
    window.addEventListener(evt, () => audio.unlock(), { capture: true, passive: true })
  }

  teamSelect.addEventListener('change', () => { applyTeam(teamSelect.value); teamSelect.blur() })
  titleTeamSelect.addEventListener('change', () => { applyTeam(titleTeamSelect.value) })

  divisionSelect.addEventListener('change', () => { applyDivision(divisionSelect.value); divisionSelect.blur() })
  titleDivisionSelect.addEventListener('change', () => { applyDivision(titleDivisionSelect.value) })

  difficultySelect.addEventListener('change', () => { applyDifficulty(difficultySelect.value); difficultySelect.blur() })
  titleDifficultySelect.addEventListener('change', () => { applyDifficulty(titleDifficultySelect.value) })

  startMatchBtn.addEventListener('click', () => {
    setScreen('match')
    audio.unlock()
    audio.holidayChime()
  })

  startTutorialBtn.addEventListener('click', () => {
    setScreen('tutorial')
    audio.unlock()
    audio.holidayChime()
  })

  menuBtn.addEventListener('click', () => {
    setScreen('title')
    audio.unlock()
    menuBtn.blur()
  })

  skipDrillBtn.addEventListener('click', () => {
    if (screen !== 'tutorial') return
    audio.unlock()
    if (tutorialState.completed) {
      setScreen('match')
      audio.holidayChime()
    } else {
      tutorialState = skipTutorialDrill(tutorialState, tutorialBus)
    }
    skipDrillBtn.blur()
  })

  for (const btn of [muteBtn, titleMuteBtn]) {
    btn.addEventListener('click', () => {
      audio.toggleMute()
      syncMuteLabels()
      btn.blur()
    })
  }

  const controlsState = controls(
    () => {
      if (screen === 'tutorial') tutorialState = buildTutorial()
      else if (screen === 'match') matchState = buildMatch()
    },
    () => audio.unlock(),
  )

  syncRosterPreview()
  syncMuteLabels()
  audio.setJingleMix(1.0)

  const advance = createLoop(() => {
    tick++
    const input = controlsState.read()
    const pushing = Boolean(input.move && length(input.move) > 0.15)

    if (screen === 'title') {
      demoState = advanceMatch(demoState)
      if (demoState.phase === 'final') demoState = buildDemoMatch()
      return
    }

    if (screen === 'tutorial') {
      tutorialState = advanceTutorial(tutorialState, input, matchBus, tutorialBus)
      const activeVelocity = tutorialState.match.skaters[tutorialState.match.active].velocity
      audio.notifySkating(length(activeVelocity), pushing)
      return
    }

    matchState = advanceMatch(matchState, input, matchBus)
    if (matchState.phase === 'play') {
      const activeVelocity = matchState.skaters[matchState.active].velocity
      audio.notifySkating(length(activeVelocity), pushing)
    }
  })

  let previous = performance.now()
  const pauseDialog = document.querySelector<HTMLDialogElement>('#pause-dialog')!
  const pauseButton = document.querySelector<HTMLButtonElement>('#pause')!
  let mutedBeforePause = false

  function togglePause() {
    if (screen === 'title') return
    controlsState.clear()
    if (pauseDialog.open) {
      pauseDialog.close()
      pauseButton.blur()
      audio.setMuted(mutedBeforePause)
      previous = performance.now()
    } else {
      mutedBeforePause = audio.isMuted()
      audio.setMuted(true)
      pauseDialog.showModal()
    }
  }

  pauseButton.onclick = togglePause
  document.querySelector<HTMLButtonElement>('#resume')!.onclick = togglePause
  pauseDialog.oncancel = event => {
    event.preventDefault()
    togglePause()
  }
  window.addEventListener('keydown', event => {
    if (screen === 'title' || event.metaKey || event.ctrlKey || event.altKey) return
    const toggle = event.code === 'Escape' || event.code === 'KeyP'
    if (toggle || pauseDialog.open) event.stopImmediatePropagation()
    if (toggle) {
      event.preventDefault()
      if (!event.repeat) togglePause()
    }
  }, true)

  function frame(now: number) {
    if (!pauseDialog.open) advance(now - previous)
    previous = now
    const width = Math.round(canvas.clientWidth * devicePixelRatio)
    const height = Math.round(canvas.clientHeight * devicePixelRatio)
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width
      canvas.height = height
    }
    context.resetTransform()
    context.clearRect(0, 0, width, height)
    const scale = Math.min(width / 1120, height / 620)
    context.translate(width / 2, height / 2)
    context.scale(scale, scale)

    drawRink(context, tick)

    if (screen === 'title') {
      drawMatch(context, demoState, tick, { hideBanners: true, hideSnow: true })
      drawSnowfall(context, tick, 76)
    } else if (screen === 'tutorial') {
      drawMatch(context, tutorialState.match, tick, { hideBanners: true })
      drawTutorialOverlay(context, tutorialState, tick)
    } else {
      drawMatch(context, matchState, tick)
    }

    if (screen === 'tutorial') updateTutorialHud(tutorialState)
    else if (screen === 'match') updateMatchHud(matchState)

    requestAnimationFrame(frame)
  }

  requestAnimationFrame(frame)
}

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', boot, { once: true })
} else {
  boot()
}
