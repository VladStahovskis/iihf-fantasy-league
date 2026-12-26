import { expect, it } from 'vitest'
import { advanceMatch, createMatch, withDivision, type MatchInput, type MatchState } from '../src/slices/match-flow'
import { divisions, getRoster, oppositeTeam } from '../src/slices/rosters'

it('provides complete 3v3 rosters and GDD fantasy names for Mens and Womens divisions', () => {
  expect(oppositeTeam('fire')).toBe('ice')
  expect(oppositeTeam('ice')).toBe('fire')

  const fireMens = getRoster('fire', 'mens')
  const fireWomens = getRoster('fire', 'womens')
  const iceMens = getRoster('ice', 'mens')
  const iceWomens = getRoster('ice', 'womens')

  expect(fireMens.skaters[0].name).toBe('Lukas Blaze')
  expect(fireWomens.skaters[0].name).toBe('Sofia Blaze')
  expect(iceMens.skaters[0].name).toBe('Mika Frost')
  expect(iceWomens.skaters[0].name).toBe('Elena Frost')

  for (const team of ['fire', 'ice'] as const) {
    for (const division of divisions) {
      const roster = getRoster(team, division)
      expect(roster.skaters).toHaveLength(2)
      expect(roster.skaters[0].role).toBe('center')
      expect(roster.skaters[1].role).toBe('wing')
      expect(roster.goalie.role).toBe('goalie')
      expect(roster.goalie.name.length).toBeGreaterThan(3)
    }

    // Swaps stylized cartoon hairstyles and jersey accents across divisions
    const mens = getRoster(team, 'mens')
    const womens = getRoster(team, 'womens')
    expect(mens.skaters[0].hairstyle).not.toBe(womens.skaters[0].hairstyle)
    expect(mens.skaters[1].hairstyle).not.toBe(womens.skaters[1].hairstyle)
    expect(mens.goalie.hairstyle).not.toBe(womens.goalie.hairstyle)
    expect(mens.palette.accent).not.toBe(womens.palette.accent)
  }
})

it('enforces the Strict Fairness Rule: 100% identical physics, speed, hitboxes, and power math across rosters', () => {
  function stripDivision(state: MatchState) {
    const { division: _division, ...physicsState } = state
    return physicsState
  }

  function scriptedInput(tick: number): MatchInput {
    if (tick === 115) return { move: { x: 1, y: -0.3 }, power: true }
    if (tick === 145 || tick === 190 || tick === 235) return { action: 'pass' }
    if (tick === 275) return { move: { x: 1, y: 0 }, action: 'shoot' }
    if (tick === 340) return { action: 'pass' }
    if (tick === 365) return { move: { x: 1, y: 0 }, action: 'shoot' }
    return { move: { x: Math.cos(tick / 35), y: Math.sin(tick / 25) } }
  }

  let mensMatch = createMatch({ playerTeam: 'fire', division: 'mens', difficulty: 'arcade' })
  let womensMatch = createMatch({ playerTeam: 'fire', division: 'womens', difficulty: 'arcade' })

  for (let t = 0; t < 600; t++) {
    const input = scriptedInput(t)
    mensMatch = advanceMatch(mensMatch, input)
    womensMatch = advanceMatch(womensMatch, input)
    if (t % 100 === 0) {
      expect(stripDivision(mensMatch)).toEqual(stripDivision(womensMatch))
    }
  }

  expect(stripDivision(mensMatch)).toEqual(stripDivision(womensMatch))

  const toggled = withDivision(mensMatch, 'womens')
  expect(toggled.division).toBe('womens')
  expect(stripDivision(toggled)).toEqual(stripDivision(mensMatch))
})
