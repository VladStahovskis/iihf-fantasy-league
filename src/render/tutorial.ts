import { teams } from '../slices/combos-powers'
import { goalLineX } from '../slices/match-flow'
import type { TutorialState } from '../slices/tutorial'

const navy = '#082142'

export function drawSnowfall(ctx: CanvasRenderingContext2D, tick: number, count = 72) {
  ctx.save()
  for (let i = 0; i < count; i++) {
    const layer = (i % 3) + 1
    const speedY = 0.55 + layer * 0.38
    const sway = Math.sin(tick / (34 + layer * 9) + i * 1.3) * (10 + layer * 5)
    const x = (((i * 173 + tick * 0.18 * layer) % 1160) - 580) + sway
    const y = (((i * 97 + tick * speedY) % 660) - 330)
    const radius = layer === 3 ? 3.4 : layer === 2 ? 2.4 : 1.6

    ctx.beginPath()
    ctx.arc(x, y, radius, 0, Math.PI * 2)
    ctx.fillStyle = layer === 3 ? '#ffffffcc' : layer === 2 ? '#e3f7ff99' : '#ffffff55'
    ctx.fill()
  }
  ctx.restore()
}

export function drawTutorialOverlay(ctx: CanvasRenderingContext2D, state: TutorialState, tick: number) {
  const pulse = Math.sin(tick * 0.12)
  const activeSkater = state.match.skaters[state.match.active]
  const mateSkater = state.match.skaters[state.match.active === 0 ? 1 : 0]
  const team = state.match.sides.left.team

  // Drill 1: 3 glowing ice rings + guide path to next uncollected ring
  if (state.drill === 1 && !state.completed) {
    const nextRing = state.rings.find(r => !r.collected)
    if (nextRing) {
      ctx.save()
      ctx.strokeStyle = '#ffd95ecc'
      ctx.lineWidth = 3
      ctx.setLineDash([10, 8])
      ctx.lineDashOffset = -tick * 0.8
      ctx.beginPath()
      ctx.moveTo(activeSkater.position.x, activeSkater.position.y)
      ctx.lineTo(nextRing.position.x, nextRing.position.y)
      ctx.stroke()
      ctx.restore()
    }

    state.rings.forEach((ring, idx) => {
      const { x, y } = ring.position
      ctx.save()
      if (ring.collected) {
        ctx.beginPath()
        ctx.arc(x, y, ring.radius * 0.72, 0, Math.PI * 2)
        ctx.fillStyle = '#5dffb628'
        ctx.fill()
        ctx.lineWidth = 3
        ctx.strokeStyle = '#5dffb6aa'
        ctx.stroke()

        ctx.font = '900 18px system-ui, sans-serif'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillStyle = '#48c78e'
        ctx.fillText('✓', x, y)
      } else {
        const glowRadius = ring.radius + 4 + pulse * 3
        ctx.beginPath()
        ctx.arc(x, y, glowRadius, 0, Math.PI * 2)
        ctx.fillStyle = '#45dcff28'
        ctx.fill()
        ctx.lineWidth = 6
        ctx.strokeStyle = '#24b8f0aa'
        ctx.stroke()

        ctx.beginPath()
        ctx.arc(x, y, ring.radius - 4, 0, Math.PI * 2)
        ctx.lineWidth = 3
        ctx.strokeStyle = '#ffe16b'
        ctx.setLineDash([12, 6])
        ctx.lineDashOffset = tick * 0.5
        ctx.stroke()
        ctx.setLineDash([])

        ctx.beginPath()
        ctx.arc(x, y, 14, 0, Math.PI * 2)
        ctx.fillStyle = navy
        ctx.fill()
        ctx.lineWidth = 2
        ctx.strokeStyle = '#ffe16b'
        ctx.stroke()

        ctx.font = '900 14px system-ui, sans-serif'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillStyle = '#ffe16b'
        ctx.fillText(String(idx + 1), x, y + 0.5)
      }
      ctx.restore()
    })
  }

  // Drill 2: Highlight open teammate passing lane
  if (state.drill === 2 && !state.completed && state.transitionTicks === 0) {
    ctx.save()
    ctx.strokeStyle = '#5ce1ffaa'
    ctx.lineWidth = 3
    ctx.setLineDash([9, 7])
    ctx.lineDashOffset = -tick * 0.9
    ctx.beginPath()
    ctx.moveTo(activeSkater.position.x, activeSkater.position.y)
    ctx.lineTo(mateSkater.position.x, mateSkater.position.y)
    ctx.stroke()
    ctx.setLineDash([])

    ctx.beginPath()
    ctx.arc(mateSkater.position.x, mateSkater.position.y, 31 + pulse * 3, 0, Math.PI * 2)
    ctx.lineWidth = 3
    ctx.strokeStyle = '#5ce1ff'
    ctx.stroke()
    ctx.restore()
  }

  // Drill 3: Highlight right goal mouth target reticle for Super Shot
  if (state.drill === 3 && !state.completed && state.transitionTicks === 0) {
    const tx = goalLineX + 4
    const accent = team === 'fire' ? '#ff763b' : '#40d9ff'
    ctx.save()
    ctx.beginPath()
    ctx.arc(tx, 0, 22 + pulse * 3, 0, Math.PI * 2)
    ctx.lineWidth = 3.5
    ctx.strokeStyle = accent
    ctx.stroke()

    ctx.beginPath()
    ctx.arc(tx, 0, 10, 0, Math.PI * 2)
    ctx.fillStyle = '#ffe066aa'
    ctx.fill()
    ctx.restore()
  }

  // Drill 4: Tactical Power readiness aura around active skater
  if (state.drill === 4 && !state.completed && state.powerShowcaseTicks === 0) {
    ctx.save()
    ctx.beginPath()
    ctx.arc(activeSkater.position.x, activeSkater.position.y, 33 + pulse * 3.5, 0, Math.PI * 2)
    ctx.lineWidth = 3
    ctx.strokeStyle = '#b48eff'
    ctx.setLineDash([8, 6])
    ctx.lineDashOffset = tick * 0.7
    ctx.stroke()
    ctx.restore()
  }

  // Celebration banners on drill transition or tutorial completion
  if (state.transitionTicks > 0) {
    drawTutorialBanner(
      ctx,
      `DRILL ${state.drill} COMPLETE!`,
      `Next up: Drill ${state.drill + 1} of 4`,
      '#5dffb6',
    )
  } else if (state.completed) {
    const { power, shot } = teams[team]
    for (let i = 0; i < 36; i++) {
      const angle = (i / 36) * Math.PI * 2
      const progress = ((tick * 2 + i * 9) % 110) / 110
      const dist = 25 + progress * 230
      ctx.beginPath()
      ctx.arc(Math.cos(angle) * dist, Math.sin(angle) * dist * 0.65, 4.2, 0, Math.PI * 2)
      ctx.fillStyle = ['#ffd54f', '#69e7ff', '#ff6b6b', '#7dffb3'][i % 4]
      ctx.fill()
    }
    drawTutorialBanner(
      ctx,
      'TUTORIAL COMPLETE!',
      `${shot} & ${power} mastered — click Play 3v3 Match!`,
      '#ffd54f',
    )
  }
}

function drawTutorialBanner(
  ctx: CanvasRenderingContext2D,
  title: string,
  subtitle: string,
  accent: string,
) {
  ctx.save()
  ctx.fillStyle = '#061733e6'
  ctx.strokeStyle = accent
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.roundRect(-245, -52, 490, 96, 18)
  ctx.fill()
  ctx.stroke()

  ctx.textAlign = 'center'
  ctx.font = 'italic 900 24px system-ui, sans-serif'
  ctx.fillStyle = accent
  ctx.fillText(title, 0, -10)

  ctx.font = '700 14px system-ui, sans-serif'
  ctx.fillStyle = '#e7f6ff'
  ctx.fillText(subtitle, 0, 22)
  ctx.restore()
}
