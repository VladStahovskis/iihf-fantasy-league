import { expect, it, vi } from 'vitest'
import { createLoop } from '../src/core/loop'
import { EventBus } from '../src/core/EventBus'
import { add, subtract, scale, dot, length, normalize } from '../src/core/vector'

it.each([30, 60, 120])('runs 60 equal updates at %i fps', fps => {
  const update = vi.fn()
  const advance = createLoop(update)
  for (let frame = 0; frame < fps; frame++) advance(1000 / fps)
  expect(update).toHaveBeenCalledTimes(60)
  for (const args of update.mock.calls) expect(args).toEqual([1 / 60])
})

it('preserves partial ticks and limits catch-up after a stall', () => {
  const update = vi.fn()
  const advance = createLoop(update)
  advance(10)
  advance(NaN)
  advance(-10)
  expect(update).not.toHaveBeenCalled()
  advance(10)
  expect(update).toHaveBeenCalledTimes(1)
  advance(5000)
  advance(1)
  expect(update).toHaveBeenCalledTimes(16)
})

it('computes vectors without changing inputs', () => {
  const a = Object.freeze({ x: 3, y: 4 })
  const b = { x: -4, y: 3 }
  expect(subtract(add(a, b), b)).toEqual(a)
  expect(dot(a, b)).toBe(0)
  expect(scale(a, -2)).toEqual({ x: -6, y: -8 })
  expect(length(a)).toBe(5)
  expect(normalize(a)).toEqual({ x: 0.6, y: 0.8 })
  expect(normalize({ x: 0, y: 0 })).toEqual({ x: 0, y: 0 })
})

it('routes typed events and snapshots listeners during dispatch', () => {
  const bus = new EventBus<{ goal: number; pass: string }>()
  const receive = vi.fn()
  bus.on('goal', () => unsubscribe())
  const unsubscribe = bus.on('goal', receive)
  bus.emit('pass', 'wing')
  bus.emit('goal', 1)
  bus.emit('goal', 2)
  expect(receive.mock.calls).toEqual([[1]])
})
