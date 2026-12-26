export const HZ = 60
const MAX_CATCH_UP = 15

// Accumulate fractions of a tick, independent of the host's frame rate.
export function createLoop(update: (seconds: number) => void) {
  let ticks = 0

  return (elapsedMs: number) => {
    if (!Number.isFinite(elapsedMs) || elapsedMs <= 0) return
    // Drop excess time after a pause instead of replaying the entire backlog.
    ticks += Math.min(elapsedMs * HZ / 1000, MAX_CATCH_UP)
    while (ticks >= 1) {
      ticks -= 1
      update(1 / HZ)
    }
  }
}
