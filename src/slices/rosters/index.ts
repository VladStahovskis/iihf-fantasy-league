import { teams, type Team } from '../combos-powers'

export type Division = 'mens' | 'womens'
export type PlayerRole = 'center' | 'wing' | 'goalie'
export type Hairstyle = 'spike' | 'swoop' | 'buzz' | 'ponytail' | 'braids' | 'bun'

export type PlayerProfile = Readonly<{
  id: string
  name: string
  number: number
  role: PlayerRole
  hairstyle: Hairstyle
  hairColor: string
}>

export type TeamPalette = Readonly<{
  primary: string
  secondary: string
  accent: string
  visor: string
  trail: string
}>

export type TeamRoster = Readonly<{
  id: Team
  name: string
  shortName: string
  division: Division
  power: string
  shot: string
  palette: TeamPalette
  skaters: readonly [PlayerProfile, PlayerProfile]
  goalie: PlayerProfile
}>

export const divisions: readonly Division[] = ['mens', 'womens']

const catalog: Readonly<Record<Team, Readonly<Record<Division, TeamRoster>>>> = {
  fire: {
    mens: {
      id: 'fire',
      name: 'Fire Hawks',
      shortName: 'FIRE',
      division: 'mens',
      power: teams.fire.power,
      shot: teams.fire.shot,
      palette: {
        primary: '#ff4838',
        secondary: '#ec3243',
        accent: '#ffbe37',
        visor: '#82e8ff',
        trail: '#ff6a09bf',
      },
      skaters: [
        { id: 'fire-m-c', name: 'Lukas Blaze', number: 9, role: 'center', hairstyle: 'spike', hairColor: '#ffd24c' },
        { id: 'fire-m-w', name: 'Mateo Ignis', number: 17, role: 'wing', hairstyle: 'swoop', hairColor: '#4e2513' },
      ],
      goalie: { id: 'fire-m-g', name: 'Henrik Cinder', number: 31, role: 'goalie', hairstyle: 'buzz', hairColor: '#c9561e' },
    },
    womens: {
      id: 'fire',
      name: 'Fire Hawks',
      shortName: 'FIRE',
      division: 'womens',
      power: teams.fire.power,
      shot: teams.fire.shot,
      palette: {
        primary: '#ff4838',
        secondary: '#d9265b',
        accent: '#ffe36e',
        visor: '#9bf0ff',
        trail: '#ff6a09bf',
      },
      skaters: [
        { id: 'fire-w-c', name: 'Sofia Blaze', number: 9, role: 'center', hairstyle: 'ponytail', hairColor: '#ffd24c' },
        { id: 'fire-w-w', name: 'Amara Ignis', number: 17, role: 'wing', hairstyle: 'braids', hairColor: '#35190d' },
      ],
      goalie: { id: 'fire-w-g', name: 'Freja Cinder', number: 31, role: 'goalie', hairstyle: 'bun', hairColor: '#d96528' },
    },
  },
  ice: {
    mens: {
      id: 'ice',
      name: 'Ice Penguins',
      shortName: 'ICE',
      division: 'mens',
      power: teams.ice.power,
      shot: teams.ice.shot,
      palette: {
        primary: '#009ade',
        secondary: '#1262b5',
        accent: '#befaff',
        visor: '#82e8ff',
        trail: '#0babebbf',
      },
      skaters: [
        { id: 'ice-m-c', name: 'Mika Frost', number: 11, role: 'center', hairstyle: 'swoop', hairColor: '#e4f9ff' },
        { id: 'ice-m-w', name: 'Soren Glacier', number: 24, role: 'wing', hairstyle: 'spike', hairColor: '#1d3a63' },
      ],
      goalie: { id: 'ice-m-g', name: 'Kenji Boreal', number: 35, role: 'goalie', hairstyle: 'buzz', hairColor: '#162238' },
    },
    womens: {
      id: 'ice',
      name: 'Ice Penguins',
      shortName: 'ICE',
      division: 'womens',
      power: teams.ice.power,
      shot: teams.ice.shot,
      palette: {
        primary: '#009ade',
        secondary: '#1d53c7',
        accent: '#7dffda',
        visor: '#a3f4ff',
        trail: '#0babebbf',
      },
      skaters: [
        { id: 'ice-w-c', name: 'Elena Frost', number: 11, role: 'center', hairstyle: 'ponytail', hairColor: '#e4f9ff' },
        { id: 'ice-w-w', name: 'Astrid Glacier', number: 24, role: 'wing', hairstyle: 'braids', hairColor: '#1d3a63' },
      ],
      goalie: { id: 'ice-w-g', name: 'Yuki Boreal', number: 35, role: 'goalie', hairstyle: 'bun', hairColor: '#162238' },
    },
  },
}

export function oppositeTeam(team: Team): Team {
  return team === 'fire' ? 'ice' : 'fire'
}

export function getRoster(team: Team, division: Division = 'mens'): TeamRoster {
  return catalog[team][division]
}
