import { add, dot, length, normalize, scale, subtract, type Vec2 } from '../../core/vector'

export const rink = { halfWidth: 500, halfHeight: 250, corner: 110 } as const

// The ice is a rectangle expanded by the corner radius. The nearest point
// on that inner rectangle gives the normal for both flat and curved boards.
export function constrain(position: Vec2, velocity: Vec2, radius: number, bounce: number) {
  const clamp = (n: number, half: number) => Math.max(-half, Math.min(half, n))
  const nearest = {
    x: clamp(position.x, rink.halfWidth - rink.corner),
    y: clamp(position.y, rink.halfHeight - rink.corner),
  }
  const offset = subtract(position, nearest)
  const limit = rink.corner - radius
  if (length(offset) <= limit) return { position, velocity }

  const normal = normalize(offset)
  const outward = Math.max(0, dot(velocity, normal))
  return {
    position: add(nearest, scale(normal, limit)),
    velocity: subtract(velocity, scale(normal, outward * (1 + bounce))),
  }
}
