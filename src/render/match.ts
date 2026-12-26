import { add, length, scale } from '../core/vector'
import { barrierRadius, goalieRadius } from '../slices/combos-powers'
import { sideOf, type MatchState, type Side, type SkaterId } from '../slices/match-flow'
import { getRoster, type Hairstyle, type PlayerProfile, type TeamRoster } from '../slices/rosters'
import { blade, puckRadius, type Skater } from '../slices/skating-puck'

const navy = '#082142'

export function drawMatch(
  ctx: CanvasRenderingContext2D,
  state: MatchState,
  tick: number,
  options: { hideBanners?: boolean; hideSnow?: boolean } = {},
) {
  const leftRoster = getRoster(state.sides.left.team, state.division)
  const rightRoster = getRoster(state.sides.right.team, state.division)

  function disc(x: number, y: number, radius: number, fill: string) {
    ctx.beginPath()
    ctx.arc(x, y, radius, 0, Math.PI * 2)
    ctx.fillStyle = fill
    ctx.fill()
  }

  function drawHairstyle(style: Hairstyle, color: string, accent: string, sway: number) {
    ctx.fillStyle = color
    ctx.strokeStyle = navy
    ctx.lineWidth = 2

    if (style === 'ponytail') {
      ctx.beginPath()
      ctx.moveTo(-11, -3)
      ctx.quadraticCurveTo(-21, -7 + sway, -26, -1 + sway * 1.4)
      ctx.quadraticCurveTo(-20, 6 + sway, -11, 3)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      disc(-12, 0, 3.2, accent)
    } else if (style === 'braids') {
      for (const side of [-1, 1]) {
        ctx.beginPath()
        ctx.roundRect(-23, side * 7 - 2.4 + sway * 0.4, 13, 4.8, 2.4)
        ctx.fill()
        ctx.stroke()
        disc(-19, side * 7 + sway * 0.4, 2.2, accent)
      }
    } else if (style === 'bun') {
      disc(-14, 0, 5.5, navy)
      disc(-14, 0, 4.2, color)
      disc(-11.5, 0, 2.2, accent)
    } else if (style === 'spike') {
      ctx.beginPath()
      ctx.moveTo(-9, -7)
      ctx.lineTo(-19, -9)
      ctx.lineTo(-12, -2)
      ctx.lineTo(-21, 0)
      ctx.lineTo(-12, 2)
      ctx.lineTo(-19, 9)
      ctx.lineTo(-9, 7)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
    } else if (style === 'swoop') {
      ctx.beginPath()
      ctx.moveTo(-4, -12)
      ctx.quadraticCurveTo(-16, -14, -17, -4)
      ctx.quadraticCurveTo(-12, -5, -6, -9)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
    } else {
      // 'buzz' neat trim edge
      ctx.beginPath()
      ctx.arc(-6, 0, 10, Math.PI * 0.65, Math.PI * 1.35)
      ctx.lineWidth = 3.5
      ctx.strokeStyle = color
      ctx.stroke()
    }
  }

  function drawBarrier(center: { x: number; y: number }, color: string) {
    disc(center.x, center.y, barrierRadius, '#25ccff45')
    ctx.lineWidth = 6
    ctx.strokeStyle = color
    ctx.stroke()
    ctx.lineWidth = 3
    ctx.strokeStyle = 'white'
    ctx.setLineDash([12, 5])
    ctx.stroke()
    ctx.setLineDash([])
  }

  function drawGoalie(side: Side, roster: TeamRoster) {
    const sideState = state.sides[side]
    const { goalie, goalieDisruptedTicks } = sideState
    const facingDir = side === 'left' ? 1 : -1
    const { palette, goalie: profile } = roster

    ctx.save()
    ctx.translate(goalie.x, goalie.y)
    ctx.scale(facingDir, 1)
    if (goalieDisruptedTicks > 0) ctx.globalAlpha = 0.45

    // Goalie leg pads
    ctx.fillStyle = '#132747'
    ctx.fillRect(-10, -26, 20, 52)
    ctx.fillStyle = 'white'
    for (const y of [-24, 13]) ctx.fillRect(-8, y, 16, 11)
    ctx.fillStyle = palette.accent
    for (const y of [-21, 16]) ctx.fillRect(-6, y, 12, 4)

    // Hair peeking behind goalie helmet
    drawHairstyle(profile.hairstyle, profile.hairColor, palette.accent, 0)

    // Body & Mask
    disc(0, 0, goalieRadius, '#142846')
    disc(0, 0, 16, palette.primary)
    disc(4, 0, 12, '#fff')
    for (const y of [-6, 0, 6]) disc(9, y, 2.4, '#132747')
    ctx.restore()

    if (goalieDisruptedTicks > 0) {
      for (let i = 0; i < 3; i++) {
        const angle = tick / 6 + (i * 2 * Math.PI) / 3
        disc(goalie.x + Math.cos(angle) * 24, goalie.y - 32 + Math.sin(angle) * 6, 4, '#fa9c09')
      }
    }
  }

  function drawTrail(position: { x: number; y: number }, velocity: { x: number; y: number }, fill: string) {
    for (let i = 6; i > 0; i--) {
      disc(position.x - (velocity.x * i) / 90, position.y - (velocity.y * i) / 90, 14 - 1.6 * i, fill)
    }
  }

  function drawSkater(id: SkaterId, player: Skater, roster: TeamRoster, profile: PlayerProfile) {
    const isHumanActive = id === state.active
    const isOpponentCarrier = state.puck.owner === id && sideOf(id) === 'right'
    const poke = state.pokeTicks[id]
    const { x, y } = player.position
    const stickTip = poke > 0
      ? add(player.position, scale(player.facing, 38))
      : blade(player)
    const { palette } = roster

    ctx.save()
    ctx.translate(x, y)
    disc(1, 4, 20, '#16376235')

    if (isHumanActive) {
      ctx.lineWidth = 5
      ctx.strokeStyle = navy
      ctx.beginPath()
      ctx.arc(0, 0, 24, 0, Math.PI * 2)
      ctx.stroke()
      ctx.strokeStyle = '#ffdf40'
      ctx.lineWidth = 3
      ctx.stroke()
    } else if (isOpponentCarrier) {
      ctx.lineWidth = 2.5
      ctx.strokeStyle = '#ffffffaa'
      ctx.beginPath()
      ctx.arc(0, 0, 23, 0, Math.PI * 2)
      ctx.stroke()
    }

    // Stick & Poke Check lunge highlight
    ctx.lineCap = 'round'
    ctx.strokeStyle = poke > 0 ? '#ffe770' : navy
    ctx.lineWidth = poke > 0 ? 5 : 4
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(stickTip.x - x, stickTip.y - y)
    ctx.stroke()

    const speed = length(player.velocity)
    const stride = Math.sin(tick * 0.32 + id * 1.7) * (speed / 58)
    ctx.rotate(Math.atan2(player.facing.y, player.facing.x))

    for (const side of [-1, 1]) {
      ctx.fillStyle = navy
      ctx.beginPath()
      ctx.roundRect(-17 + stride * side, side * 8 - 3, 14, 6, 3)
      ctx.fill()
      disc(0, side * 12, 9, navy)
      disc(0, side * 12, 7, palette.secondary)
      ctx.fillStyle = 'white'
      ctx.fillRect(1, side * 12 - 6, 3, 12)
      disc(8, side * 12, 5, navy)
    }

    // Torso & division jersey accent stripe
    disc(0, 0, 15, navy)
    disc(0, 0, 13, palette.primary)
    ctx.fillStyle = palette.accent
    ctx.fillRect(-12, -2.5, 20, 5)

    // Cartoon hairstyle peeking from helmet
    drawHairstyle(profile.hairstyle, profile.hairColor, palette.accent, stride * 1.2)

    // Helmet & Visor
    ctx.fillStyle = navy
    ctx.beginPath()
    ctx.roundRect(4, -10, 10, 20, 4)
    ctx.fill()
    ctx.fillStyle = palette.visor
    ctx.fillRect(9, -7, 3, 14)
    disc(-4, -5, 2.8, '#ffffff88')
    ctx.restore()

    // Jersey number badge & active skater marker
    ctx.save()
    ctx.font = '800 9px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillStyle = '#fff'
    ctx.strokeStyle = navy
    ctx.lineWidth = 2.5
    const numLabel = String(profile.number)
    ctx.strokeText(numLabel, x, y + 32)
    ctx.fillText(numLabel, x, y + 32)

    if (isHumanActive) {
      ctx.fillStyle = '#ffdf40'
      ctx.strokeStyle = navy
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(x, y - 27)
      ctx.lineTo(x - 7, y - 37)
      ctx.lineTo(x + 7, y - 37)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()

      ctx.font = '700 11px system-ui, sans-serif'
      const firstLast = profile.name
      ctx.lineWidth = 3
      ctx.strokeText(firstLast, x, y - 42)
      ctx.fillStyle = '#fff7cc'
      ctx.fillText(firstLast, x, y - 42)
    }
    ctx.restore()
  }

  function drawCelebrationParticles(originX: number) {
    const colors = ['#ffd54f', '#ff5b5b', '#69e7ff', '#ffffff', '#7dffb3']
    for (let i = 0; i < 36; i++) {
      const angle = (i / 36) * Math.PI * 2 + (i % 3) * 0.2
      const progress = ((tick * 2.2 + i * 11) % 120) / 120
      const dist = 24 + progress * 220
      const px = originX * 0.55 + Math.cos(angle) * dist
      const py = Math.sin(angle) * dist * 0.7 + progress * progress * 55 - 20
      const size = (1 - progress * 0.55) * (i % 2 === 0 ? 5.5 : 4)
      disc(px, py, size, colors[i % colors.length])
    }
  }

  function drawAmbientSnow() {
    for (let i = 0; i < 18; i++) {
      const sx = ((i * 137 + tick * 0.45 * ((i % 3) + 1)) % 1060) - 530
      const sy = ((i * 89 + tick * (0.7 + (i % 4) * 0.22)) % 540) - 270
      disc(sx, sy, i % 3 === 0 ? 2.6 : 1.8, '#ffffff44')
    }
  }

  function drawBanner(title: string, subtitle: string, accent: string) {
    ctx.save()
    ctx.fillStyle = '#061733dd'
    ctx.strokeStyle = accent
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.roundRect(-235, -52, 470, 96, 18)
    ctx.fill()
    ctx.stroke()

    ctx.textAlign = 'center'
    ctx.font = 'italic 900 25px system-ui, sans-serif'
    ctx.fillStyle = accent
    ctx.fillText(title, 0, -10)

    ctx.font = '700 14px system-ui, sans-serif'
    ctx.fillStyle = '#e7f6ff'
    ctx.fillText(subtitle, 0, 22)
    ctx.restore()
  }

  // 1. Barriers
  if (state.sides.left.barrier) drawBarrier(state.sides.left.barrier, '#079be5')
  if (state.sides.right.barrier) drawBarrier(state.sides.right.barrier, '#079be5')

  // 2. Goalies
  drawGoalie('left', leftRoster)
  drawGoalie('right', rightRoster)

  // 3. Dash & Super Shot Trails
  for (const side of ['left', 'right'] as const) {
    const sideState = state.sides[side]
    const roster = side === 'left' ? leftRoster : rightRoster
    if (sideState.dashSkater !== null) {
      const dashing = state.skaters[sideState.dashSkater]
      drawTrail(dashing.position, dashing.velocity, roster.palette.trail)
    }
    if (sideState.shotTicks > 0 && state.puck.lastTouchSide === side) {
      drawTrail(state.puck.position, state.puck.velocity, roster.palette.trail)
    }
  }

  // 4. Skaters (non-active first, human active skater on top)
  const order: SkaterId[] = ([0, 1, 2, 3] as SkaterId[]).filter(id => id !== state.active)
  order.push(state.active)
  for (const id of order) {
    const roster = sideOf(id) === 'left' ? leftRoster : rightRoster
    const profile = roster.skaters[id % 2 as 0 | 1]
    drawSkater(id, state.skaters[id], roster, profile)
  }

  // 5. Puck
  const { x, y } = state.puck.position
  disc(x, y, puckRadius + 2, '#fff')
  disc(x, y, puckRadius, '#06132b')
  disc(x, y - 2, puckRadius - 2, '#304362')

  // 6. Gentle holiday snow & phase banners
  if (!options.hideSnow) drawAmbientSnow()
  if (options.hideBanners) return

  if (state.phase === 'faceoff') {
    const periodLabel = state.period === 'OT' ? 'SUDDEN DEATH OVERTIME' : `PERIOD ${state.period}`
    const sub = state.phaseTicks > 30
      ? (state.period === 'OT' ? 'Next Goal Wins!' : `${leftRoster.name} vs ${rightRoster.name}`)
      : 'DROP THE PUCK!'
    drawBanner(periodLabel, sub, '#76e4ff')
  } else if (state.phase === 'goal' && state.lastGoal) {
    const scoringRoster = state.lastGoal.side === 'left' ? leftRoster : rightRoster
    const scorerProfile = scoringRoster.skaters[state.lastGoal.scorer % 2 as 0 | 1]
    drawCelebrationParticles(state.lastGoal.side === 'left' ? 320 : -320)
    const headline = state.period === 'OT'
      ? `OVERTIME GOAL! ${scoringRoster.name.toUpperCase()}!`
      : `GOAL! ${scoringRoster.name.toUpperCase()}!`
    drawBanner(
      headline,
      `${scorerProfile.name} #${scorerProfile.number}  ·  Score ${state.score.left} – ${state.score.right}`,
      '#ffd54f',
    )
  } else if (state.phase === 'intermission') {
    if (state.period === 1) {
      drawBanner(
        'END OF PERIOD 1',
        `${leftRoster.shortName} ${state.score.left} – ${state.score.right} ${rightRoster.shortName}  ·  Period 2 starting...`,
        '#76e4ff',
      )
    } else {
      drawBanner(
        'OVERTIME!',
        `Tied ${state.score.left} – ${state.score.right}  ·  Sudden Death — Next Goal Wins!`,
        '#ffd54f',
      )
    }
  } else if (state.phase === 'final' && state.winner) {
    const winRoster = state.winner === 'left' ? leftRoster : rightRoster
    drawCelebrationParticles(0)
    drawBanner(
      `${winRoster.name.toUpperCase()} WIN!`,
      `Final${state.period === 'OT' ? ' (OT)' : ''}: ${state.score.left} – ${state.score.right}  ·  Merry Christmas & Happy New Year!`,
      '#ffd54f',
    )
  }
}
