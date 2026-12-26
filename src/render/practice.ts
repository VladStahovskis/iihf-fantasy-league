import { length } from '../core/vector'
import { blade, puckRadius, type Skater } from '../slices/skating-puck'

import { barrierRadius, goalieRadius, type Practice } from '../slices/combos-powers'

export function drawPractice(ctx: CanvasRenderingContext2D, practice: Practice, tick: number) {
  const { play: state, team, barrier, dashSkater, goalie, disruptedTicks, shotTicks } = practice
  const fire = team === 'fire'
  function disc(x: number, y: number, radius: number, fill: string) {
    ctx.beginPath()
    ctx.arc(x, y, radius, 0, Math.PI * 2)
    ctx.fillStyle = fill
    ctx.fill()
  }

  function skater(player: Skater, active: boolean) {
    const { x, y } = player.position
    const stick = blade(player)
    const navy = '#082142'
    ctx.save()
    ctx.translate(x, y)
    disc(1, 4, 20, '#16376235')
    if (active) {
      ctx.lineWidth = 5
      ctx.strokeStyle = navy
      ctx.beginPath()
      ctx.arc(0, 0, 24, 0, Math.PI * 2)
      ctx.stroke()
      ctx.strokeStyle = '#ffdf40'
      ctx.lineWidth = 3
      ctx.stroke()
    }
    ctx.lineCap = 'round'
    ctx.strokeStyle = navy
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(stick.x - x, stick.y - y)
    ctx.stroke()
    ctx.rotate(Math.atan2(player.facing.y, player.facing.x))
    const stride = Math.sin(tick * 0.32) * length(player.velocity) / 58
    for (const side of [-1, 1]) {
      ctx.fillStyle = navy
      ctx.beginPath()
      ctx.roundRect(-17 + stride * side, side * 8 - 3, 14, 6, 3)
      ctx.fill()
      disc(0, side * 12, 9, navy)
      disc(0, side * 12, 7, fire ? '#ec3243' : '#1262b5')
      ctx.fillStyle = 'white'
      ctx.fillRect(1, side * 12 - 6, 3, 12)
      disc(8, side * 12, 5, navy)
    }
    disc(0, 0, 15, navy)
    disc(0, 0, 13, fire ? '#ff4838' : '#009ade')
    ctx.fillStyle = fire ? '#ffbe37' : '#befaff'
    ctx.fillRect(-12, -2, 20, 4)
    ctx.fillStyle = navy
    ctx.beginPath()
    ctx.roundRect(5, -10, 9, 20, 4)
    ctx.fill()
    ctx.fillStyle = '#82e8ff'
    ctx.fillRect(9, -7, 3, 12)
    disc(-5, -6, 3, '#ffffff99')
    ctx.restore()
    if (active) {
      ctx.fillStyle = navy
      ctx.beginPath()
      ctx.moveTo(x, y - 28)
      ctx.lineTo(x - 8, y - 39)
      ctx.lineTo(x + 8, y - 39)
      ctx.fill()
    }
  }

  if (barrier) {
    disc(barrier.x, barrier.y, barrierRadius, '#25ccff45')
    ctx.lineWidth = 6
    ctx.strokeStyle = '#079be5'
    ctx.stroke()
    ctx.lineWidth = 3
    ctx.strokeStyle = 'white'
    ctx.setLineDash([12, 5])
    ctx.stroke()
    ctx.setLineDash([])
  }

  ctx.save()
  ctx.translate(goalie.x, goalie.y)
  if (disruptedTicks) ctx.globalAlpha = 0.4
  ctx.fillStyle = '#132747'
  ctx.fillRect(-10, -26, 20, 52)
  ctx.fillStyle = 'white'
  for (const y of [-24, 13]) ctx.fillRect(-8, y, 16, 11)
  disc(0, 0, goalieRadius, '#142846')
  disc(0, 0, 16, fire ? '#00a2ce' : '#ff4838')
  disc(-4, 0, 12, '#fff')
  for (const y of [-6, 0, 6]) disc(-9, y, 2.5, '#132747')
  ctx.restore()
  if (disruptedTicks) {
    for (let i = 0; i < 3; i++) {
      const angle = tick / 6 + i * 2 * Math.PI / 3
      disc(goalie.x + Math.cos(angle) * 24, goalie.y - 32 + Math.sin(angle) * 6, 4, '#fa9c09')
    }
  }

  function trail(position: { x: number; y: number }, velocity: { x: number; y: number }) {
    for (let i = 6; i > 0; i--) {
      disc(position.x - velocity.x * i / 90, position.y - velocity.y * i / 90,
        14 - 1.6 * i, fire ? '#ff6a09bf' : '#0babebbf')
    }
  }
  if (dashSkater !== null) {
    const player = state.skaters[dashSkater]
    trail(player.position, player.velocity)
  }
  if (shotTicks) trail(state.puck.position, state.puck.velocity)

  skater(state.skaters[state.active === 0 ? 1 : 0], false)
  skater(state.skaters[state.active], true)
  const { x, y } = state.puck.position
  disc(x, y, puckRadius + 2, '#fff')
  disc(x, y, puckRadius, '#06132b')
  disc(x, y - 2, puckRadius - 2, '#304362')
}
