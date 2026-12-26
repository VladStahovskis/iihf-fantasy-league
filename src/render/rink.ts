import { rink } from "../slices/skating-puck/boards"

const red = '#ee4361'
const blue = '#2575cd'

export function drawRink(ctx: CanvasRenderingContext2D, tick: number) {
  function circle(x: number, y: number, r: number, color: string, stroke = 0) {
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    if (stroke) {
      ctx.strokeStyle = color
      ctx.lineWidth = stroke
      ctx.stroke()
    } else {
      ctx.fillStyle = color
      ctx.fill()
    }
  }

  function boards(padding: number, color: string | CanvasGradient, offset = 0) {
    ctx.beginPath()
    const w = rink.halfWidth + padding, h = rink.halfHeight + padding
    ctx.roundRect(-w, -h + offset,
      2 * w, 2 * h, rink.corner + padding)
    ctx.fillStyle = color
    ctx.fill()
  }

  boards(23, '#041737', 9)
  boards(21, '#3176aa', 6)
  boards(20, '#8bc8eb')
  boards(17, '#fcffff')
  boards(6, '#ffc447')
  const ice = ctx.createLinearGradient(0, -250, 0, 250)
  ice.addColorStop(0, '#b8e4fa')
  ice.addColorStop(0.5, '#f4fcff')
  ice.addColorStop(1, '#cef1ff')
  boards(0, ice)
  ctx.save()
  ctx.clip()

  ctx.fillStyle = blue
  for (const x of [-145, 145]) ctx.fillRect(x - 5, -250, 10, 500)
  ctx.fillStyle = red
  ctx.fillRect(-5, -250, 10, 500)
  ctx.fillStyle = '#fff'
  for (let y = -240; y <= 240; y += 16) ctx.fillRect(-2, y, 4, 8)

  for (const side of [-1, 1]) {
    ctx.save()
    ctx.scale(side, 1)
    ctx.fillStyle = red
    ctx.fillRect(-432, -250, 4, 500)
    for (const y of [-112, 112]) {
      circle(-115, y, 6, red)
      circle(-295, y, 75, red, 3)
      circle(-295, y, 9, red)
      ctx.fillStyle = red
      for (const dx of [-1, 1]) {
        for (const dy of [-1, 1]) {
          ctx.fillRect(-295 + dx * 14, y + dy * 10, dx * 19, dy * 3)
          ctx.fillRect(-295 + dx * 14, y + dy * 10, dx * 3, dy * 15)
          ctx.fillRect(-295 + dx * 10, y + dy * 74, dx * 3, dy * 10)
        }
      }
    }

    // Crease and net, mirrored across center ice.
    ctx.beginPath()
    ctx.arc(-430, 0, 44, -Math.PI / 2, Math.PI / 2)
    ctx.fillStyle = '#83d7fc'
    ctx.fill()
    ctx.lineWidth = 3
    ctx.strokeStyle = red
    ctx.stroke()
    ctx.beginPath()
    ctx.roundRect(-460, -28, 30, 56, [11, 0, 0, 11])
    ctx.fillStyle = '#fff'
    ctx.fill()
    ctx.fillStyle = '#96bed6'
    for (let x = -454; x < -430; x += 6) ctx.fillRect(x, -25, 1, 50)
    for (let y = -21; y <= 21; y += 6) ctx.fillRect(-458, y, 28, 1)
    ctx.lineWidth = 5
    ctx.stroke()
    ctx.restore()
  }

  circle(0, 0, 75, '#ecfaff')
  circle(0, 0, 75, blue, 4)
  ctx.fillStyle = '#9bdbf6'
  for (let arm = 0; arm < 6; arm++) {
    ctx.rotate(Math.PI / 3)
    ctx.fillRect(-4, 0, 8, 58)
    for (const sign of [-1, 1]) {
      ctx.save()
      ctx.translate(0, 30)
      ctx.rotate(sign * Math.PI / 4)
      ctx.fillRect(-3, 0, 6, 25)
      ctx.restore()
    }
  }
  circle(0, 0, 11, blue)
  ctx.restore()

  for (const y of [-261, 261]) {
    for (let i = -10; i <= 10; i++) {
      const pulse = Math.sin(tick / 25 + i)
      circle(i * 38, y, 3.5 + pulse, i % 2 ? '#36bce7' : red)
    }
  }
}
