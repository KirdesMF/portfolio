import { Store } from '@tanstack/react-store'
import {
  RASTER_MODES,
  cycleRaster,
  desktopStore,
  exitGameMode,
  setGameOverMode,
  setRasterIndex,
  startGameMode,
  togglePaused,
} from './desktop-store'
import { vhsAudio } from './vhs-audio'

export type WeaponKind = 'twin' | 'spread' | 'beam' | 'rocket'

export interface HudPopup {
  id: number
  x: number // normalized playfield 0..1
  y: number // normalized 0..1
  text: string
  accent: boolean
}

export interface SpaceInvadersHudState {
  score: number
  bestScore: number
  wave: number // Stage number
  subWave: number // 0 = bonus challenging stage, 1..3 = waves, 4 = boss
  lives: number
  dualFighter: boolean
  hasShield: boolean
  slowTimer: number
  invincibleTimer: number
  invertTimer: number
  rasterChaosTimer: number
  fastTimer: number
  blackoutTimer: number
  magnetTimer: number
  overclockTimer: number
  combo: number
  maxCombo: number
  accuracy: number
  bossesDefeated: number
  degaussCharge: number // 0..100
  dodgeCharge: number // 0..100
  weapon: WeaponKind
  weaponAmmo: number
  weaponMaxAmmo: number
  bossHp: number
  bossMaxHp: number
  bossName: string | null
  waveBanner: string | null
  countdown: string | null
  popups: ReadonlyArray<HudPopup>
}

export const spaceInvadersStore = new Store<SpaceInvadersHudState>({
  score: 0,
  bestScore: 0,
  wave: 1,
  subWave: 1,
  lives: 3,
  dualFighter: false,
  hasShield: false,
  slowTimer: 0,
  invincibleTimer: 0,
  invertTimer: 0,
  rasterChaosTimer: 0,
  fastTimer: 0,
  blackoutTimer: 0,
  magnetTimer: 0,
  overclockTimer: 0,
  combo: 1,
  maxCombo: 1,
  accuracy: 0,
  bossesDefeated: 0,
  degaussCharge: 45,
  dodgeCharge: 100,
  weapon: 'twin',
  weaponAmmo: 0,
  weaponMaxAmmo: 0,
  bossHp: 0,
  bossMaxHp: 0,
  bossName: null,
  waveBanner: null,
  countdown: null,
  popups: [],
})

const SPRITE_COMMANDER: [ReadonlyArray<string>, ReadonlyArray<string>] = [
  [
    '...#...#...',
    '..#######..',
    '.#########.',
    '###.###.###',
    '###########',
    '.#########.',
    '..##...##..',
    '.#.......#.',
  ],
  [
    '..#.....#..',
    '..#######..',
    '###########',
    '###.###.###',
    '.#########.',
    '..#######..',
    '.#..#.#..#.',
    '#.........#',
  ],
]

const SPRITE_BUTTERFLY: [ReadonlyArray<string>, ReadonlyArray<string>] = [
  [
    '.#.......#.',
    '###.....###',
    '####.#.####',
    '.#########.',
    '..#######..',
    '.####.####.',
    '###.....###',
    '.#.......#.',
  ],
  [
    '...........',
    '..#.....#..',
    '.###.#.###.',
    '###########',
    '.#########.',
    '..###.###..',
    '..#.....#..',
    '...........',
  ],
]

const SPRITE_BEE: [ReadonlyArray<string>, ReadonlyArray<string>] = [
  [
    '...#...#...',
    '....###....',
    '..#######..',
    '.##.###.##.',
    '.#########.',
    '..#######..',
    '...#...#...',
    '..#.....#..',
  ],
  [
    '..#.....#..',
    '....###....',
    '.#########.',
    '###.###.###',
    '.#########.',
    '..##...##..',
    '..#.....#..',
    '...........',
  ],
]

// Bullet-hell Splitter mob (pulsing diamond core that fires splitting shells)
const SPRITE_SPLITTER: [ReadonlyArray<string>, ReadonlyArray<string>] = [
  [
    '....###....',
    '...#####...',
    '..##...##..',
    '.###.#.###.',
    '####...####',
    '.###.#.###.',
    '..##...##..',
    '...#...#...',
  ],
  [
    '....###....',
    '..#######..',
    '.##..#..##.',
    '###.###.###',
    '####.#.####',
    '.###...###.',
    '..##.#.##..',
    '....#.#....',
  ],
]

// Heavy arcade rocket warhead + swept tail fins
const SPRITE_ROCKET: ReadonlyArray<string> = [
  '...#...',
  '..###..',
  '..###..',
  '.#####.',
  '.##.##.',
  '.#####.',
  '#######',
  '##.#.##',
  '#..#..#',
]

const SPRITE_UFO: ReadonlyArray<string> = [
  '.....######.....',
  '...##########...',
  '..############..',
  '.##.##.##.##.##.',
  '################',
  '..###..##..###..',
  '...#........#...',
]

const SPRITE_BOSS: [ReadonlyArray<string>, ReadonlyArray<string>] = [
  [
    '.......#########.......',
    '.....#############.....',
    '....###.#######.###....',
    '..###################..',
    '.####.###.###.###.####.',
    '#######################',
    '#####.###########.#####',
    '####..###.###.###..####',
    '.###...#########...###.',
    '..##....##...##....##..',
    '...#.....#...#.....#...',
    '..........###..........',
  ],
  [
    '.......#########.......',
    '.....#############.....',
    '...####.#######.####...',
    '..###################..',
    '.####.##.#####.##.####.',
    '#######################',
    '#####.###########.#####',
    '.####.###.###.###.####.',
    '..###..#########..###..',
    '...##...##...##...##...',
    '..#......#...#......#..',
    '.........#####.........',
  ],
]

// Stage 2: Twin-Hull Carrier MK-II
const SPRITE_BOSS_CARRIER: [ReadonlyArray<string>, ReadonlyArray<string>] = [
  [
    '####...............####',
    '######...........######',
    '#######.#######.#######',
    '####.#############.####',
    '#######################',
    '.####.###.###.###.####.',
    '.#####.#########.#####.',
    '..####...#####...####..',
    '..###.....###.....###..',
    '...#.......#.......#...',
  ],
  [
    '####...............####',
    '######...........######',
    '#######.#######.#######',
    '#######################',
    '####.#############.####',
    '.####.##.#####.##.####.',
    '.#####.#########.#####.',
    '..####...#####...####..',
    '...###...#####...###...',
    '..#........#........#..',
  ],
]

// Stage 3+: Circular Phosphor Mothership
const SPRITE_BOSS_MOTHERSHIP: [ReadonlyArray<string>, ReadonlyArray<string>] = [
  [
    '......###########......',
    '....###############....',
    '..#####.#######.#####..',
    '.####.###########.####.',
    '####.#############.####',
    '#######################',
    '.####.###.###.###.####.',
    '..#####.#######.#####..',
    '....###..#####..###....',
    '......#...###...#......',
  ],
  [
    '......###########......',
    '....###############....',
    '..###################..',
    '.####.###.###.###.####.',
    '####.#############.####',
    '#######################',
    '.####.###########.####.',
    '..#####.#######.#####..',
    '....###..#####..###....',
    '.....#...#####...#.....',
  ],
]

const BOSS_SPRITES = [
  SPRITE_BOSS,
  SPRITE_BOSS_CARRIER,
  SPRITE_BOSS_MOTHERSHIP,
] as const

const SPRITE_PLAYER: ReadonlyArray<string> = [
  '......#......',
  '......#......',
  '.....###.....',
  '....#####....',
  '..#.#####.#..',
  '.###########.',
  '#####.#.#####',
  '###..###..###',
  '#...........#',
]

// Distinct 9x8 pixel-art heart (no frame, pulses like a heartbeat)
const SPRITE_PICKUP_LIFE: ReadonlyArray<string> = [
  '.##...##.',
  '####.####',
  '#########',
  '#########',
  '.#######.',
  '..#####..',
  '...###...',
  '....#....',
]

// Distinct 7x7 letter/emblem icons for square weapon crates: S, B, H, 2x
const SPRITE_PICKUP_SPREAD: ReadonlyArray<string> = [
  '.#####.',
  '##.....',
  '.#####.',
  '.....##',
  '.#####.',
]

const SPRITE_PICKUP_BEAM: ReadonlyArray<string> = [
  '#####..',
  '##..##.',
  '#####..',
  '##..##.',
  '#####..',
]

const SPRITE_PICKUP_ROCKET: ReadonlyArray<string> = [
  '#####..',
  '##..##.',
  '#####..',
  '##.##..',
  '##..##.',
]

const SPRITE_PICKUP_WINGMAN: ReadonlyArray<string> = [
  '.#...#.',
  '###.###',
  '###.###',
  '.#...#.',
]

// Distinct shield crest (inside a glowing circular bubble)
const SPRITE_PICKUP_SHIELD: ReadonlyArray<string> = [
  '.#####.',
  '#######',
  '##.#.##',
  '##...##',
  '.##.##.',
  '..###..',
  '...#...',
]

// Distinct open hourglass (inside a rotating clock ring)
const SPRITE_PICKUP_SLOW: ReadonlyArray<string> = [
  '#######',
  '.#...#.',
  '..#.#..',
  '...#...',
  '..#.#..',
  '.#####.',
  '#######',
]

// Distinct "?" emblem for Mystery Bonus/Malus drops (inside a rotating diamond)
const SPRITE_PICKUP_MYSTERY: ReadonlyArray<string> = [
  '.#####.',
  '##...##',
  '....##.',
  '...##..',
  '...##..',
  '.......',
  '...##..',
]

type EnemyKind = 'commander' | 'butterfly' | 'bee' | 'splitter'
type EnemyState = 'entering' | 'formation' | 'diving' | 'returning' | 'bonus'
type EntryPattern = 'topLoop' | 'sideBarrel' | 'crossRibbon'
type DivePattern = 'escort' | 'corkscrew' | 'hairpin' | 'tractor'
type DropKind =
  | Exclude<WeaponKind, 'twin'>
  | 'life'
  | 'wingman'
  | 'shield'
  | 'slow'
  | 'mystery'

interface Enemy {
  id: number
  row: number
  col: number
  kind: EnemyKind
  hp: number
  maxHp: number
  homeX: number
  homeY: number
  x: number
  y: number
  alive: boolean
  points: number
  state: EnemyState
  enterPattern: EntryPattern
  enterDelay: number
  enterProgress: number
  enterSide: -1 | 1
  divePattern: DivePattern
  diveTime: number
  diveStartX: number
  diveStartY: number
  diveTargetX: number
  diveSwoopSign: -1 | 1
  diveOffsetX: number
  diveShotCount: number
  hitFlash: number
  tractorBeam?: number
  tractorSoundTimer?: number
}

interface Boss {
  active: boolean
  entering: boolean
  x: number
  y: number
  targetY: number
  hp: number
  maxHp: number
  leftTurretHp: number
  rightTurretHp: number
  movePhase: number
  attackTimer: number
  attackIndex: number
  chargeTimer: number
  beamTimer: number
  hitFlash: number
  deathTimer: number
}

interface Bullet {
  x: number
  y: number
  vx: number
  vy: number
  fromPlayer: boolean
  kind: 'normal' | 'rocket' | 'orb' | 'splitter' | 'splitOrb'
  pierce: number
  wobblePhase: number
  age: number
  splitTimer?: number
  targetEnemyId?: number
  targetBoss?: boolean
}

interface WeaponDrop {
  x: number
  y: number
  vy: number
  kind: DropKind
  phase: number
}

interface FloatingPopup {
  id: number
  x: number
  y: number
  text: string
  age: number
  life: number
  accent: boolean
}

interface StarStreak {
  x: number
  y: number
  depth: number // 0 = far dim background, 0.5 = mid-space, 1 = near bright foreground
  speed: number
  len: number
  bright: number
  size: number
  phase: number
}

interface DistantPlanet {
  x: number
  y: number
  radius: number // fraction of min(width, height)
  depth: number
  speed: number
  kind: 'crescent' | 'ringed'
  ringTilt: number
  lightAngle: number
}

interface CloudPuff {
  x: number
  y: number
  vx: number
  vy: number
  radius: number
  age: number
  life: number
  accent: number
}

interface ShockRing {
  x: number
  y: number
  age: number
  life: number
  maxRadius: number
}

interface Ufo {
  active: boolean
  x: number
  y: number
  dir: 1 | -1
  speed: number
}

const WEAPON_AMMO: Record<Exclude<WeaponKind, 'twin'>, number> = {
  spread: 22,
  rocket: 24,
  beam: 100,
}

const BOSS_NAMES = [
  'SIGNAL DREADNOUGHT',
  'CARRIER MK-II',
  'PHOSPHOR MOTHERSHIP',
  'APEX OVERLORD',
] as const

function emitShake(intensity: number, flash = 0) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(
    new CustomEvent('vhs:game-shake', { detail: { intensity, flash } }),
  )
}

class GalagaEngine {
  private enemies: Array<Enemy> = []
  private boss: Boss = {
    active: false,
    entering: false,
    x: 0.5,
    y: -0.14,
    targetY: 0.21,
    hp: 0,
    maxHp: 0,
    leftTurretHp: 0,
    rightTurretHp: 0,
    movePhase: 0,
    attackTimer: 1.5,
    attackIndex: 0,
    chargeTimer: 0,
    beamTimer: 0,
    hitFlash: 0,
    deathTimer: 0,
  }
  private bullets: Array<Bullet> = []
  private drops: Array<WeaponDrop> = []
  private popups: Array<FloatingPopup> = []
  // 3-layer parallax starfield: far dim dust -> mid stars -> bright near foreground stars
  private stars: Array<StarStreak> = Array.from({ length: 54 }, (_, i) => {
    const layer = i < 26 ? 0 : i < 44 ? 1 : 2
    const depth =
      layer === 0
        ? 0.08 + Math.random() * 0.2
        : layer === 1
          ? 0.42 + Math.random() * 0.24
          : 0.8 + Math.random() * 0.2
    return {
      x: Math.random(),
      y: Math.random(),
      depth,
      speed:
        layer === 0
          ? 0.05 + depth * 0.35
          : layer === 1
            ? 0.2 + depth * 0.38
            : 0.54 + depth * 0.42,
      len: 0.005 + depth * depth * 0.032,
      bright:
        layer === 0
          ? 0.14 + Math.random() * 0.16
          : layer === 1
            ? 0.42 + Math.random() * 0.24
            : 0.78 + Math.random() * 0.22,
      size:
        layer === 0
          ? 0.55 + Math.random() * 0.2
          : layer === 1
            ? 0.88 + Math.random() * 0.24
            : 1.25 + Math.random() * 0.35,
      phase: Math.random() * Math.PI * 2,
    }
  })
  // Subtle distant planets drifting slowly along the outer sky margins (low luminance so they never compete with gameplay)
  private planets: Array<DistantPlanet> = [
    {
      x: 0.14 + Math.random() * 0.1,
      y: 0.2 + Math.random() * 0.18,
      radius: 0.028 + Math.random() * 0.012,
      depth: 0.2,
      speed: 0.018,
      kind: 'ringed',
      ringTilt: -0.34,
      lightAngle: -0.75,
    },
    {
      x: 0.78 + Math.random() * 0.12,
      y: -0.62 - Math.random() * 0.25,
      radius: 0.022 + Math.random() * 0.011,
      depth: 0.16,
      speed: 0.014,
      kind: 'crescent',
      ringTilt: 0.28,
      lightAngle: -0.85,
    },
  ]
  private puffs: Array<CloudPuff> = []
  private rings: Array<ShockRing> = []
  private ufo: Ufo = { active: false, x: 0, y: 0.095, dir: 1, speed: 0.24 }

  private playerX = 0.5
  private playerY = 0.84
  private playerVx = 0
  private playerVy = 0
  private playerInvuln = 0
  private dualFighter = false
  private wingmanEnterProgress = 1
  private capturedFighter: {
    captorId: number
    phase: 'pulling' | 'docked' | 'rescuing'
    x: number
    y: number
    spin: number
    progress: number
  } | null = null
  private hasShield = false
  private slowTimer = 0
  private lastSlowHudSec = 0
  private invincibleTimer = 0
  private lastInvincibleHudSec = 0
  private invertTimer = 0
  private lastInvertHudSec = 0
  private rasterChaosTimer = 0
  private lastRasterChaosHudSec = 0
  private rasterSwapCooldown = 0
  private savedRasterIndex: number | null = null
  private fastTimer = 0
  private lastFastHudSec = 0
  private blackoutTimer = 0
  private lastBlackoutHudSec = 0
  private magnetTimer = 0
  private lastMagnetHudSec = 0
  private overclockTimer = 0
  private lastOverclockHudSec = 0
  private shootCooldown = 0
  private exhaustTimer = 0

  private weapon: WeaponKind = 'twin'
  private weaponAmmo = 0
  private weaponMaxAmmo = 0
  private lastWeaponHudVal = 0
  private rocketShotCounter = 0
  private dropCooldown = 0
  private stageWarp: 'none' | 'flyOut' | 'flyIn' = 'none'
  private warpTrail = 0
  private introTimer = 0
  private lastCountdownLabel: string | null = null

  // Combo multiplier & run stats
  private comboCount = 0
  private comboTimer = 0
  private comboMult = 1
  private maxCombo = 1
  private shotsFired = 0
  private shotsHit = 0
  private bossesDefeated = 0
  private bankAngle = 0

  // Bonus challenging stage tracking
  private bonusTotal = 0
  private bonusHits = 0
  private bonusTimer = 0

  // Barrel-roll flip dodge
  private dodgeTimer = 0
  private readonly dodgeDuration = 0.32
  private dodgeCooldown = 0
  private readonly dodgeCooldownMax = 0.75
  private dodgeDirX = 0
  private dodgeDirY = 0
  private lastTapKey = ''
  private lastTapAt = 0
  private lastDodgeHudPct = 100

  // Continuous phosphor laser beam
  private beamActive = false
  private beamTickTimer = 0

  private onExitRequest: (() => void) | null = null

  private formationTime = 0
  private animTimer = 0
  private animFrame: 0 | 1 = 0
  private marchStep = 0
  private diveCooldown = 1.6
  private enemyShootTimer = 0.9
  private ufoTimer = 11

  private score = 0
  private bestScore = 0
  private nextExtraLifeScore = 50000
  private stage = 1
  private subWave = 1 // 0 = bonus stage, 1..3 = waves, 4 = boss
  private lives = 3
  private degaussCharge = 45
  private phaseDelay = 0
  private bannerTimer = 0
  private nextEnemyId = 1

  private lastFrameMs = 0
  private keys = new Set<string>()
  private pointerActive = false
  private activePointerId: number | null = null
  private pointerNormX = 0.5
  private pointerNormY = 0.84
  private lastPointerClientX = 0
  private lastPointerClientY = 0
  private listenersAttached = false

  setOnExitRequest(cb: (() => void) | null) {
    this.onExitRequest = cb
  }

  private restoreRasterIfScrambled() {
    if (this.savedRasterIndex !== null) {
      setRasterIndex(this.savedRasterIndex, true)
      this.savedRasterIndex = null
    }
    this.rasterChaosTimer = 0
    this.lastRasterChaosHudSec = 0
    this.rasterSwapCooldown = 0
  }

  requestExit() {
    vhsAudio.setGameBeam(false)
    vhsAudio.setGameSlow(false)
    this.pointerActive = false
    this.activePointerId = null
    this.restoreRasterIfScrambled()
    if (this.onExitRequest) {
      this.onExitRequest()
    } else {
      exitGameMode()
    }
  }

  triggerDodge(dirX?: number, dirY?: number) {
    if (desktopStore.state.gameMode !== 'playing') return
    if (this.stageWarp !== 'none') return
    if (this.dodgeTimer > 0 || this.dodgeCooldown > 0) return

    let dx = dirX ?? 0
    let dy = dirY ?? 0
    if (dx === 0 && dy === 0) {
      const left = this.keys.has('arrowleft') || this.keys.has('a')
      const right = this.keys.has('arrowright') || this.keys.has('d')
      const up = this.keys.has('arrowup') || this.keys.has('w')
      const down = this.keys.has('arrowdown') || this.keys.has('s')
      dx = (right ? 1 : 0) - (left ? 1 : 0)
      dy = (down ? 1 : 0) - (up ? 1 : 0)
      if (dx === 0 && dy === 0) {
        dx = this.playerVx >= 0 ? 1 : -1
      }
    }
    const len = Math.hypot(dx, dy) || 1
    this.dodgeDirX = dx / len
    this.dodgeDirY = dy / len
    this.dodgeTimer = this.dodgeDuration
    this.dodgeCooldown = this.dodgeCooldownMax
    this.lastDodgeHudPct = 0
    vhsAudio.playGameDodge(this.playerX)
    this.rings.push({
      x: this.playerX,
      y: this.playerY,
      age: 0,
      life: 0.26,
      maxRadius: 0.06,
    })
    this.syncHud()
  }

  getShipState() {
    const speed = Math.hypot(this.playerVx, this.playerVy)
    return {
      x: this.playerX,
      y: this.playerY,
      vx: this.playerVx,
      vy: this.playerVy,
      speed,
      alive: this.lives > 0,
      warping: this.stageWarp !== 'none' || this.introTimer > 0.25,
      slowActive: this.slowTimer > 0,
      fastActive: this.fastTimer > 0,
      blackoutActive: this.blackoutTimer > 0,
    }
  }

  private addScore(basePoints: number, x?: number, y?: number, label?: string) {
    const pts = Math.round(basePoints * this.comboMult)
    this.score += pts
    if (this.score > this.bestScore) this.bestScore = this.score
    if (x !== undefined && y !== undefined) {
      this.spawnPopup(
        x,
        y,
        label ?? `+${pts}`,
        this.comboMult >= 3 || Boolean(label),
      )
    }

    // Classic arcade 1-UP score milestone every 50,000 points
    while (this.score >= this.nextExtraLifeScore) {
      this.nextExtraLifeScore += 50000
      if (this.lives < 5) {
        this.lives += 1
        this.spawnPopup(
          this.playerX,
          this.playerY - 0.055,
          '1-UP // +1 LIFE',
          true,
        )
        this.rings.push({
          x: this.playerX,
          y: this.playerY,
          age: 0,
          life: 0.45,
          maxRadius: 0.14,
        })
        vhsAudio.playGameExtraLife()
        this.bannerTimer = 1.5
        this.syncHud('SCORE MILESTONE // +1 LIFE')
      } else {
        this.score += 500
        if (this.score > this.bestScore) this.bestScore = this.score
        this.spawnPopup(
          this.playerX,
          this.playerY - 0.055,
          'MAX LIVES +500',
          true,
        )
      }
    }
  }

  private bumpCombo() {
    this.comboCount += 1
    this.comboTimer = 2.6
    this.comboMult = Math.min(8, 1 + Math.floor(this.comboCount / 3))
    if (this.comboMult > this.maxCombo) this.maxCombo = this.comboMult
  }

  private spawnPopup(x: number, y: number, text: string, accent = false) {
    if (this.popups.length > 8) this.popups.shift()
    this.popups.push({
      id: this.nextEnemyId++,
      x,
      y,
      text,
      age: 0,
      life: 0.85,
      accent,
    })
    this.syncHud()
  }

  private syncHud(
    waveBanner: string | null = spaceInvadersStore.state.waveBanner,
  ) {
    spaceInvadersStore.setState((s) => ({
      score: this.score,
      bestScore: Math.max(s.bestScore, this.bestScore, this.score),
      wave: this.stage,
      subWave: this.subWave,
      lives: this.lives,
      dualFighter: this.dualFighter,
      hasShield: this.hasShield,
      slowTimer: Math.ceil(this.slowTimer),
      invincibleTimer: Math.ceil(this.invincibleTimer),
      invertTimer: Math.ceil(this.invertTimer),
      rasterChaosTimer: Math.ceil(this.rasterChaosTimer),
      fastTimer: Math.ceil(this.fastTimer),
      blackoutTimer: Math.ceil(this.blackoutTimer),
      magnetTimer: Math.ceil(this.magnetTimer),
      overclockTimer: Math.ceil(this.overclockTimer),
      combo: this.comboMult,
      maxCombo: this.maxCombo,
      accuracy:
        this.shotsFired > 0
          ? Math.min(100, Math.round((this.shotsHit / this.shotsFired) * 100))
          : 0,
      bossesDefeated: this.bossesDefeated,
      degaussCharge: Math.round(this.degaussCharge),
      dodgeCharge: Math.round(
        Math.max(
          0,
          Math.min(100, (1 - this.dodgeCooldown / this.dodgeCooldownMax) * 100),
        ),
      ),
      weapon: this.weapon,
      weaponAmmo: Math.ceil(this.weaponAmmo),
      weaponMaxAmmo: this.weaponMaxAmmo,
      bossHp: this.boss.active ? Math.max(0, this.boss.hp) : 0,
      bossMaxHp: this.boss.active ? this.boss.maxHp : 0,
      bossName: this.boss.active
        ? BOSS_NAMES[(this.stage - 1) % BOSS_NAMES.length]
        : null,
      waveBanner,
      countdown: this.lastCountdownLabel,
      popups: this.popups.map((p) => ({
        id: p.id,
        x: p.x,
        y: p.y,
        text: p.text,
        accent: p.accent,
      })),
    }))
  }

  private spawnChallengingStage() {
    this.enemies = []
    this.subWave = 0
    this.bonusTotal = 24
    this.bonusHits = 0
    this.bonusTimer = 9.5
    this.ufo.active = false

    const patterns: ReadonlyArray<EntryPattern> = [
      'topLoop',
      'sideBarrel',
      'crossRibbon',
    ]
    for (let i = 0; i < this.bonusTotal; i++) {
      const squad = Math.floor(i / 8)
      const inSquad = i % 8
      const side: -1 | 1 = inSquad % 2 === 0 ? -1 : 1
      this.enemies.push({
        id: this.nextEnemyId++,
        row: squad,
        col: inSquad,
        kind: squad === 2 ? 'commander' : 'butterfly',
        hp: 1,
        maxHp: 1,
        homeX: 0.5 + side * 0.25,
        homeY: 0.25,
        x: side === -1 ? -0.1 : 1.1,
        y: -0.1,
        alive: true,
        points: 100,
        state: 'bonus',
        enterPattern: patterns[squad % patterns.length],
        enterDelay: squad * 2.1 + inSquad * 0.14,
        enterProgress: 0,
        enterSide: side,
        divePattern: 'corkscrew',
        diveTime: 0,
        diveStartX: 0.5,
        diveStartY: 0.1,
        diveTargetX: 0.5,
        diveSwoopSign: side,
        diveOffsetX: 0,
        diveShotCount: 0,
        hitFlash: 0,
      })
    }

    this.bannerTimer = 2.0
    this.syncHud('CHALLENGING STAGE // NO FIRE')
  }

  private spawnSquadron(stageNum: number, wavePart: 1 | 2 | 3) {
    this.enemies = []
    this.formationTime = 0
    this.animTimer = 0
    this.animFrame = 0
    this.marchStep = 0
    this.diveCooldown = Math.max(0.65, 1.75 - (stageNum - 1) * 0.16)
    this.enemyShootTimer = Math.max(0.36, 0.9 - (stageNum - 1) * 0.09)

    const cmdHp = 2 + Math.floor((stageNum - 1) / 2)
    const bflyHp = stageNum >= 3 ? 2 : 1
    const splitterHp = stageNum >= 2 ? 2 : 1
    // Progressive bullet-hell: introduce Splitter mobs in Wave 2+ of Stage 1, and ramp up every stage
    const splitterRow1 = stageNum >= 2 || wavePart >= 2
    const splitterRow2 = stageNum >= 3 || (stageNum >= 2 && wavePart >= 2)
    const splitterColsRow1 =
      stageNum >= 3
        ? 8
        : stageNum === 2
          ? wavePart === 1
            ? 4
            : 6
          : wavePart === 2
            ? 4
            : 6

    const rowConfigs: ReadonlyArray<{
      kind: EnemyKind
      cols: number
      hp: number
      points: number
      entry: EntryPattern
      squadOrder: number
    }> =
      wavePart === 1
        ? [
            {
              kind: 'commander',
              cols: 4,
              hp: cmdHp,
              points: 150,
              entry: 'topLoop',
              squadOrder: 0,
            },
            {
              kind: splitterRow1 ? 'splitter' : 'butterfly',
              cols: splitterRow1 ? splitterColsRow1 : 8,
              hp: splitterRow1 ? splitterHp : bflyHp,
              points: splitterRow1 ? 130 : 80,
              entry: 'sideBarrel',
              squadOrder: 1,
            },
            {
              kind: splitterRow2 ? 'splitter' : 'butterfly',
              cols: splitterRow2 ? 6 : 10,
              hp: splitterRow2 ? splitterHp : 1,
              points: splitterRow2 ? 130 : 80,
              entry: 'sideBarrel',
              squadOrder: 2,
            },
            {
              kind: 'bee',
              cols: 10,
              hp: 1,
              points: 50,
              entry: 'crossRibbon',
              squadOrder: 3,
            },
            {
              kind: 'bee',
              cols: 10,
              hp: 1,
              points: 50,
              entry: 'crossRibbon',
              squadOrder: 4,
            },
          ]
        : wavePart === 2
          ? [
              {
                kind: 'commander',
                cols: 6,
                hp: cmdHp,
                points: 170,
                entry: 'crossRibbon',
                squadOrder: 0,
              },
              {
                kind: 'splitter',
                cols: splitterColsRow1,
                hp: splitterHp,
                points: 140,
                entry: 'topLoop',
                squadOrder: 1,
              },
              {
                kind: splitterRow2 ? 'splitter' : 'butterfly',
                cols: splitterRow2 ? 6 : 10,
                hp: splitterRow2 ? splitterHp : 1,
                points: splitterRow2 ? 140 : 90,
                entry: 'sideBarrel',
                squadOrder: 2,
              },
              {
                kind: 'bee',
                cols: 10,
                hp: 1,
                points: 60,
                entry: 'sideBarrel',
                squadOrder: 3,
              },
              {
                kind: 'bee',
                cols: 10,
                hp: 1,
                points: 60,
                entry: 'crossRibbon',
                squadOrder: 4,
              },
            ]
          : [
              {
                kind: 'commander',
                cols: 8,
                hp: cmdHp,
                points: 200,
                entry: 'topLoop',
                squadOrder: 0,
              },
              {
                kind: 'splitter',
                cols: Math.min(10, splitterColsRow1 + 2),
                hp: splitterHp,
                points: 150,
                entry: 'crossRibbon',
                squadOrder: 1,
              },
              {
                kind: splitterRow2 ? 'splitter' : 'butterfly',
                cols: splitterRow2 ? 8 : 10,
                hp: splitterRow2 ? splitterHp : bflyHp,
                points: splitterRow2 ? 150 : 100,
                entry: 'sideBarrel',
                squadOrder: 2,
              },
              {
                kind: 'bee',
                cols: 10,
                hp: 1,
                points: 70,
                entry: 'topLoop',
                squadOrder: 3,
              },
              {
                kind: 'bee',
                cols: 10,
                hp: 1,
                points: 70,
                entry: 'crossRibbon',
                squadOrder: 4,
              },
            ]

    const spacingX = 0.072
    const spacingY = 0.062
    const startY = 0.14

    rowConfigs.forEach((cfg, r) => {
      const startX = 0.5 - ((cfg.cols - 1) * spacingX) / 2
      for (let c = 0; c < cfg.cols; c++) {
        const homeX = startX + c * spacingX
        const homeY = startY + r * spacingY
        const side: -1 | 1 = c < cfg.cols / 2 ? -1 : 1
        const seqIdx = side === -1 ? c : cfg.cols - 1 - c
        this.enemies.push({
          id: this.nextEnemyId++,
          row: r,
          col: c,
          kind: cfg.kind,
          hp: cfg.hp,
          maxHp: cfg.hp,
          homeX,
          homeY,
          x: side === -1 ? -0.12 : 1.12,
          y: -0.08,
          alive: true,
          points: cfg.points,
          state: 'entering',
          enterPattern: cfg.entry,
          enterDelay: cfg.squadOrder * 0.45 + seqIdx * 0.095,
          enterProgress: 0,
          enterSide: side,
          divePattern:
            cfg.kind === 'commander'
              ? 'escort'
              : cfg.kind === 'butterfly'
                ? 'corkscrew'
                : 'hairpin',
          diveTime: 0,
          diveStartX: homeX,
          diveStartY: homeY,
          diveTargetX: 0.5,
          diveSwoopSign: side,
          diveOffsetX: 0,
          diveShotCount: 0,
          hitFlash: 0,
        })
      }
    })

    this.bannerTimer = 1.65
    const label =
      wavePart === 1
        ? `STAGE ${String(stageNum).padStart(2, '0')}`
        : wavePart === 2
          ? `STAGE ${String(stageNum).padStart(2, '0')} // WAVE 02`
          : `STAGE ${String(stageNum).padStart(2, '0')} // ELITE WAVE`
    this.syncHud(label)
  }

  private spawnBoss(stageNum: number) {
    const maxHp = 40 + (stageNum - 1) * 20
    const turretHp = 10 + (stageNum - 1) * 5
    this.boss = {
      active: true,
      entering: true,
      x: 0.5,
      y: -0.15,
      targetY: 0.21,
      hp: maxHp,
      maxHp,
      leftTurretHp: turretHp,
      rightTurretHp: turretHp,
      movePhase: 0,
      attackTimer: 1.4,
      attackIndex: 0,
      chargeTimer: 0,
      beamTimer: 0,
      hitFlash: 0,
      deathTimer: 0,
    }
    this.ufo.active = false
    this.bannerTimer = 2.0
    vhsAudio.playGameBossAlarm()
    emitShake(0.45, 0.5)
    window.dispatchEvent(
      new CustomEvent('vhs:burst', { detail: { strength: 0.65 } }),
    )
    const name = BOSS_NAMES[(stageNum - 1) % BOSS_NAMES.length]
    this.syncHud(`WARNING // ${name}`)
  }

  startNewGame() {
    this.score = 0
    this.nextExtraLifeScore = 50000
    this.stage = 1
    this.subWave = 1
    this.lives = 3
    this.dualFighter = false
    this.wingmanEnterProgress = 1
    this.capturedFighter = null
    this.hasShield = false
    this.slowTimer = 0
    this.lastSlowHudSec = 0
    this.invincibleTimer = 0
    this.lastInvincibleHudSec = 0
    this.invertTimer = 0
    this.lastInvertHudSec = 0
    this.fastTimer = 0
    this.lastFastHudSec = 0
    this.blackoutTimer = 0
    this.lastBlackoutHudSec = 0
    this.magnetTimer = 0
    this.lastMagnetHudSec = 0
    this.overclockTimer = 0
    this.lastOverclockHudSec = 0
    this.restoreRasterIfScrambled()
    this.comboCount = 0
    this.comboTimer = 0
    this.comboMult = 1
    this.maxCombo = 1
    this.shotsFired = 0
    this.shotsHit = 0
    this.bossesDefeated = 0
    this.bankAngle = 0
    vhsAudio.setGameSlow(false)
    vhsAudio.setGameBeam(false)
    this.degaussCharge = 45
    this.weapon = 'twin'
    this.weaponAmmo = 0
    this.weaponMaxAmmo = 0
    this.lastWeaponHudVal = 0
    this.rocketShotCounter = 0
    this.dropCooldown = 4
    this.stageWarp = 'none'
    this.warpTrail = 1
    this.introTimer = 2.4
    this.lastCountdownLabel = '3'
    this.dodgeTimer = 0
    this.dodgeCooldown = 0
    this.lastDodgeHudPct = 100
    this.beamActive = false
    this.beamTickTimer = 0
    this.playerX = 0.5
    this.playerY = 1.12
    this.playerVx = 0
    this.playerVy = -0.75
    this.playerInvuln = 0
    this.shootCooldown = 0
    this.pointerActive = false
    this.activePointerId = null
    this.phaseDelay = 0
    this.boss.active = false
    this.enemies = []
    this.bullets = []
    this.drops = []
    this.popups = []
    this.puffs = []
    this.rings = []
    this.ufo.active = false
    this.ufoTimer = 10 + Math.random() * 6
    vhsAudio.playClick(760)
    this.syncHud(null)
    startGameMode()
  }

  triggerDegaussBomb() {
    if (desktopStore.state.gameMode !== 'playing') return
    if (this.degaussCharge < 100) return

    this.degaussCharge = 0
    vhsAudio.playDegauss()
    emitShake(0.9, 0.95)
    window.dispatchEvent(
      new CustomEvent('vhs:game-degauss', {
        detail: { x: this.playerX, y: this.playerY },
      }),
    )

    this.rings.push({
      x: this.playerX,
      y: this.playerY,
      age: 0,
      life: 0.9,
      maxRadius: 1.15,
    })

    for (const b of this.bullets) {
      if (!b.fromPlayer) {
        this.spawnExplosion(b.x, b.y, 6, 0.85)
      }
    }
    this.bullets = this.bullets.filter((b) => b.fromPlayer)

    if (this.boss.active && this.boss.deathTimer <= 0) {
      this.damageBoss(12, this.boss.x)
    }

    let lowestRow = -1
    for (const enemy of this.enemies) {
      if (!enemy.alive) continue
      if (enemy.state === 'diving' || enemy.state === 'returning') {
        enemy.alive = false
        this.bumpCombo()
        this.addScore(enemy.points, enemy.x, enemy.y)
        this.spawnExplosion(enemy.x, enemy.y, 11, 1)
      } else if (enemy.row > lowestRow) {
        lowestRow = enemy.row
      }
    }
    if (lowestRow >= 0) {
      for (const enemy of this.enemies) {
        if (enemy.alive && enemy.row === lowestRow) {
          enemy.alive = false
          this.bumpCombo()
          this.addScore(enemy.points, enemy.x, enemy.y)
          this.spawnExplosion(enemy.x, enemy.y, 10, 1)
        }
      }
    }
    this.syncHud()
  }

  attachInput() {
    if (this.listenersAttached || typeof window === 'undefined') return
    this.listenersAttached = true

    const onKeyDown = (e: KeyboardEvent) => {
      const mode = desktopStore.state.gameMode
      if (mode === 'off') return

      // Don't hijack typing into the 3-letter arcade initials input on Game Over!
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return
      }

      if (e.key === 'Escape') {
        e.preventDefault()
        this.requestExit()
        return
      }

      if (e.key === 'r' || e.key === 'R') {
        e.preventDefault()
        cycleRaster()
        return
      }

      if (mode === 'playing' && (e.key === 'p' || e.key === 'P')) {
        e.preventDefault()
        vhsAudio.setGameBeam(false)
        togglePaused()
        return
      }

      if (mode === 'title') {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault()
          this.startNewGame()
        }
        return
      }

      if (mode !== 'playing') return

      if (
        e.key === 'ArrowLeft' ||
        e.key === 'ArrowRight' ||
        e.key === 'ArrowUp' ||
        e.key === 'ArrowDown' ||
        e.key === ' '
      ) {
        e.preventDefault()
      }

      if (e.key === 'Shift' || e.key === 'e' || e.key === 'E') {
        this.triggerDegaussBomb()
      }

      const lower = e.key.toLowerCase()
      if (lower === 'c' || lower === 'k') {
        this.triggerDodge()
      }

      if (
        !e.repeat &&
        (lower === 'arrowleft' ||
          lower === 'arrowright' ||
          lower === 'a' ||
          lower === 'd')
      ) {
        const now = performance.now()
        if (lower === this.lastTapKey && now - this.lastTapAt < 240) {
          const dir = lower === 'arrowleft' || lower === 'a' ? -1 : 1
          this.triggerDodge(dir, 0)
          this.lastTapKey = ''
        } else {
          this.lastTapKey = lower
          this.lastTapAt = now
        }
      }

      this.keys.add(lower)
    }

    const onKeyUp = (e: KeyboardEvent) => {
      this.keys.delete(e.key.toLowerCase())
    }

    const onBlur = () => {
      this.keys.clear()
      this.pointerActive = false
      this.activePointerId = null
    }

    const mapClientPos = (clientX: number, clientY: number) => {
      const w = window.innerWidth || 1
      const h = window.innerHeight || 1
      const playW = Math.min(w, h * 1.45)
      const left = (w - playW) * 0.5
      return {
        nx: Math.max(0.06, Math.min(0.94, (clientX - left) / playW)),
        ny: Math.max(0.38, Math.min(0.92, clientY / h)),
      }
    }

    const onPointerDown = (e: PointerEvent) => {
      if (desktopStore.state.gameMode !== 'playing') return
      const target = e.target as HTMLElement | null
      if (target?.closest('button, a, input')) return
      if (e.button === 2) {
        this.triggerDegaussBomb()
        return
      }
      // Keep the primary steering finger locked even if a second finger touches the screen
      if (this.pointerActive && this.activePointerId !== null) return
      this.pointerActive = true
      this.activePointerId = e.pointerId
      this.lastPointerClientX = e.clientX
      this.lastPointerClientY = e.clientY
      if (e.pointerType === 'touch') {
        // Pure relative-delta steering on touch so your thumb never hides the ship
        this.pointerNormX = this.playerX
        this.pointerNormY = this.playerY
      } else {
        const pos = mapClientPos(e.clientX, e.clientY)
        this.pointerNormX = pos.nx
        this.pointerNormY = pos.ny
      }
      this.tryShoot()
    }

    const onPointerMove = (e: PointerEvent) => {
      if (desktopStore.state.gameMode !== 'playing') return
      if (!this.pointerActive || e.pointerId !== this.activePointerId) return
      const dClientX = e.clientX - this.lastPointerClientX
      const dClientY = e.clientY - this.lastPointerClientY
      this.lastPointerClientX = e.clientX
      this.lastPointerClientY = e.clientY
      if (this.dodgeTimer > 0) return
      const w = window.innerWidth || 1
      const h = window.innerHeight || 1
      const playW = Math.min(w, h * 1.45)
      const dirSign = this.invertTimer > 0 ? -1 : 1
      const gain = e.pointerType === 'touch' ? 1.18 : 1
      this.pointerNormX = Math.max(
        0.06,
        Math.min(0.94, this.pointerNormX + (dClientX * dirSign * gain) / playW),
      )
      this.pointerNormY = Math.max(
        0.38,
        Math.min(0.92, this.pointerNormY + (dClientY * dirSign * gain) / h),
      )
    }

    const onPointerUp = (e: PointerEvent) => {
      if (
        this.activePointerId !== null &&
        e.pointerId !== this.activePointerId
      ) {
        return
      }
      this.pointerActive = false
      this.activePointerId = null
    }

    const onTouchMove = (e: TouchEvent) => {
      if (desktopStore.state.gameMode !== 'playing') return
      const target = e.target as HTMLElement | null
      if (target?.closest('button, a, input')) return
      e.preventDefault()
    }

    const onContextMenu = (e: MouseEvent) => {
      if (desktopStore.state.gameMode === 'playing') {
        e.preventDefault()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onBlur)
    window.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('pointercancel', onPointerUp)
    window.addEventListener('touchmove', onTouchMove, { passive: false })
    window.addEventListener('contextmenu', onContextMenu)
  }

  private maybeSpawnDrop(
    x: number,
    y: number,
    chance: number,
    forcedKind?: DropKind,
  ) {
    if (!forcedKind && (this.drops.length >= 1 || this.dropCooldown > 0)) return
    if (!forcedKind && Math.random() > chance) return

    let kind: DropKind
    if (forcedKind) {
      kind = forcedKind
    } else {
      const missingLife = this.lives < 5
      const mysteryChance = 0.22
      const lifeChance = missingLife ? (this.lives === 1 ? 0.24 : 0.13) : 0
      const shieldChance = !this.hasShield ? 0.14 : 0
      const slowChance = this.slowTimer <= 0 ? 0.12 : 0
      const wingmanChance = !this.dualFighter ? 0.12 : 0
      const roll = Math.random()
      if (roll < mysteryChance) {
        kind = 'mystery'
      } else if (roll < mysteryChance + lifeChance) {
        kind = 'life'
      } else if (roll < mysteryChance + lifeChance + shieldChance) {
        kind = 'shield'
      } else if (
        roll <
        mysteryChance + lifeChance + shieldChance + slowChance
      ) {
        kind = 'slow'
      } else if (
        roll <
        mysteryChance + lifeChance + shieldChance + slowChance + wingmanChance
      ) {
        kind = 'wingman'
      } else {
        const pool: ReadonlyArray<Exclude<WeaponKind, 'twin'>> = [
          'spread',
          'beam',
          'rocket',
        ]
        kind = pool[Math.floor(Math.random() * pool.length)]
      }
    }

    this.dropCooldown = 10
    this.drops.push({
      x,
      y,
      vy: 0.19,
      kind,
      phase: Math.random() * Math.PI * 2,
    })
  }

  private getShipPositions(): ReadonlyArray<{ x: number; y: number }> {
    if (this.dualFighter) {
      const t = Math.max(0, Math.min(1, this.wingmanEnterProgress))
      const ease = 1 - Math.pow(1 - t, 3)
      const leftX = this.playerX - 0.026 * ease
      const rightX = this.playerX + 0.026
      const wingY = 1.12 + (this.playerY - 1.12) * ease
      return [
        { x: leftX, y: this.playerY },
        { x: rightX, y: wingY },
      ]
    }
    return [{ x: this.playerX, y: this.playerY }]
  }

  private getShipOrigins(): ReadonlyArray<number> {
    return this.getShipPositions()
      .filter((p) => p.y < 0.99)
      .map((p) => p.x)
  }

  private tryShoot() {
    if (this.introTimer > 0 || this.stageWarp !== 'none') return
    if (this.shootCooldown > 0) return
    const activePlayerShots = this.bullets.filter((b) => b.fromPlayer).length
    const origins = this.getShipOrigins()
    // Permanent +10% fire-rate boost per stage cleared (up to +50% at Stage 6), stacking with Overclock 2x
    const stageTier = Math.min(5, Math.max(0, this.stage - 1))
    const stageCdScale = 1 / (1 + stageTier * 0.1)
    const shotSpeedBoost = 1 + stageTier * 0.04
    const capBonus = Math.floor(stageTier / 2) * 2
    const mult = origins.length * (this.overclockTimer > 0 ? 2 : 1)
    const cdScale = stageCdScale * (this.overclockTimer > 0 ? 0.5 : 1)

    if (this.weapon === 'spread') {
      if (activePlayerShots >= (10 + capBonus) * mult) return
      const angles = [-0.28, -0.14, 0, 0.14, 0.28]
      for (const ox of origins) {
        for (const a of angles) {
          this.bullets.push({
            x: ox + Math.sin(a) * 0.014,
            y: this.playerY - 0.028,
            vx: Math.sin(a) * 1.15 * shotSpeedBoost,
            vy: -Math.cos(a) * 1.32 * shotSpeedBoost,
            fromPlayer: true,
            kind: 'normal',
            pierce: 0,
            wobblePhase: 0,
            age: 0,
          })
        }
      }
      this.shootCooldown = 0.24 * cdScale
      this.shotsFired += origins.length * 5
      vhsAudio.playGameLaser(this.playerX, true)
      this.consumeWeaponAmmo(1)
    } else if (this.weapon === 'beam') {
      return
    } else if (this.weapon === 'rocket') {
      if (activePlayerShots >= (6 + capBonus) * mult) return
      const spread = 0.011
      const launchRocket = this.rocketShotCounter % 3 === 0
      this.rocketShotCounter += 1

      for (const ox of origins) {
        // Classic twin phosphor needles every shot
        this.bullets.push(
          {
            x: ox - spread,
            y: this.playerY - 0.028,
            vx: 0,
            vy: -1.38 * shotSpeedBoost,
            fromPlayer: true,
            kind: 'normal',
            pierce: 0,
            wobblePhase: 0,
            age: 0,
          },
          {
            x: ox + spread,
            y: this.playerY - 0.028,
            vx: 0,
            vy: -1.38 * shotSpeedBoost,
            fromPlayer: true,
            kind: 'normal',
            pierce: 0,
            wobblePhase: 0,
            age: 0,
          },
        )

        // Periodically launch a heavy accelerating rocket locked onto one random mob!
        if (launchRocket) {
          const target = this.pickRandomRocketTarget()
          this.bullets.push({
            x: ox,
            y: this.playerY - 0.014,
            vx: this.playerVx * 0.22,
            vy: -0.18,
            fromPlayer: true,
            kind: 'rocket',
            pierce: 0,
            wobblePhase: Math.random() * Math.PI * 2,
            age: 0,
            targetEnemyId: target.enemyId,
            targetBoss: target.boss,
          })
          this.puffs.push({
            x: ox,
            y: this.playerY + 0.012,
            vx: (Math.random() - 0.5) * 0.08,
            vy: 0.22,
            radius: 0.026,
            age: 0,
            life: 0.34,
            accent: 0.9,
          })
        }
      }
      this.shootCooldown = 0.2 * cdScale
      this.shotsFired += origins.length * (launchRocket ? 3 : 2)
      vhsAudio.playGameLaser(this.playerX, false)
      if (launchRocket) {
        vhsAudio.playGameRocketLaunch(this.playerX)
        emitShake(0.14, 0.08)
      }
      this.consumeWeaponAmmo(1)
    } else {
      if (activePlayerShots >= (4 + capBonus) * mult) return
      const spread = 0.011
      for (const ox of origins) {
        this.bullets.push(
          {
            x: ox - spread,
            y: this.playerY - 0.028,
            vx: 0,
            vy: -1.38 * shotSpeedBoost,
            fromPlayer: true,
            kind: 'normal',
            pierce: 0,
            wobblePhase: 0,
            age: 0,
          },
          {
            x: ox + spread,
            y: this.playerY - 0.028,
            vx: 0,
            vy: -1.38 * shotSpeedBoost,
            fromPlayer: true,
            kind: 'normal',
            pierce: 0,
            wobblePhase: 0,
            age: 0,
          },
        )
      }
      this.shootCooldown = 0.2 * cdScale
      this.shotsFired += origins.length * 2
      vhsAudio.playGameLaser(this.playerX, false)
    }

    for (const ox of origins) {
      this.puffs.push({
        x: ox,
        y: this.playerY - 0.032,
        vx: this.playerVx * 0.25,
        vy: -0.1,
        radius: 0.02,
        age: 0,
        life: 0.18,
        accent: 0.15,
      })
    }
  }

  private pickRandomRocketTarget(): { enemyId?: number; boss?: boolean } {
    const candidates = this.enemies.filter(
      (e) => e.alive && e.y > -0.02 && e.y < 0.96,
    )
    if (candidates.length > 0) {
      const picked = candidates[Math.floor(Math.random() * candidates.length)]
      return { enemyId: picked.id }
    }
    if (this.boss.active && this.boss.deathTimer <= 0) {
      return { boss: true }
    }
    return {}
  }

  private spawnExplosion(x: number, y: number, count: number, accent = 0.75) {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5
      const spd = 0.04 + Math.random() * 0.15
      this.puffs.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd + 0.04,
        radius: 0.018 + Math.random() * 0.026,
        age: 0,
        life: 0.42 + Math.random() * 0.36,
        accent,
      })
    }
    this.rings.push({
      x,
      y,
      age: 0,
      life: 0.38,
      maxRadius: 0.09,
    })
  }

  private damageBoss(dmg: number, hitX: number) {
    if (!this.boss.active || this.boss.deathTimer > 0) return

    // Check destructible left/right wing turrets first!
    const relX = hitX - this.boss.x
    if (relX < -0.042 && this.boss.leftTurretHp > 0) {
      this.boss.leftTurretHp = Math.max(0, this.boss.leftTurretHp - dmg)
      if (this.boss.leftTurretHp <= 0) {
        this.bumpCombo()
        this.addScore(
          400,
          this.boss.x - 0.065,
          this.boss.y + 0.02,
          'TURRET +400',
        )
        this.spawnExplosion(this.boss.x - 0.065, this.boss.y + 0.02, 14, 1)
        emitShake(0.55, 0.55)
        vhsAudio.playGameHit(true)
      }
    } else if (relX > 0.042 && this.boss.rightTurretHp > 0) {
      this.boss.rightTurretHp = Math.max(0, this.boss.rightTurretHp - dmg)
      if (this.boss.rightTurretHp <= 0) {
        this.bumpCombo()
        this.addScore(
          400,
          this.boss.x + 0.065,
          this.boss.y + 0.02,
          'TURRET +400',
        )
        this.spawnExplosion(this.boss.x + 0.065, this.boss.y + 0.02, 14, 1)
        emitShake(0.55, 0.55)
        vhsAudio.playGameHit(true)
      }
    }

    this.boss.hp = Math.max(0, this.boss.hp - dmg)
    this.boss.hitFlash = 1
    this.degaussCharge = Math.min(100, this.degaussCharge + 2.5)
    if (this.boss.hp <= 0) {
      this.bossesDefeated += 1
      this.boss.deathTimer = 1.35
      this.boss.beamTimer = 0
      this.boss.chargeTimer = 0
      this.addScore(1000 * this.stage, this.boss.x, this.boss.y)
      this.degaussCharge = 100
      this.bullets = this.bullets.filter((b) => b.fromPlayer)
      this.dropCooldown = 0
      this.maybeSpawnDrop(this.boss.x, this.boss.y, 0.75)
      vhsAudio.playDegauss()
      emitShake(0.95, 1.0)
      window.dispatchEvent(
        new CustomEvent('vhs:game-degauss', {
          detail: { x: this.boss.x, y: this.boss.y },
        }),
      )
      this.syncHud(`DREADNOUGHT DESTROYED`)
      this.bannerTimer = 1.6
    } else {
      vhsAudio.playGameArmorHit(hitX)
      this.syncHud()
    }
  }

  private consumeWeaponAmmo(amount: number) {
    if (this.weapon === 'twin') return
    this.weaponAmmo = Math.max(0, this.weaponAmmo - amount)
    const displayVal = Math.ceil(this.weaponAmmo)
    if (this.weaponAmmo <= 0) {
      this.weapon = 'twin'
      this.weaponMaxAmmo = 0
      this.lastWeaponHudVal = 0
      this.beamActive = false
      vhsAudio.playClick(420)
      this.syncHud()
    } else if (displayVal !== this.lastWeaponHudVal) {
      this.lastWeaponHudVal = displayVal
      this.syncHud()
    }
  }

  private damagePlayer() {
    if (
      this.playerInvuln > 0 ||
      this.dodgeTimer > 0 ||
      this.invincibleTimer > 0
    ) {
      return
    }

    // Infinite energy shield absorbs the hit first (protects lives & Dual Fighter!)
    if (this.hasShield) {
      this.hasShield = false
      this.playerInvuln = 1.4
      this.rings.push({
        x: this.playerX,
        y: this.playerY,
        age: 0,
        life: 0.45,
        maxRadius: 0.14,
      })
      this.spawnExplosion(this.playerX, this.playerY, 12, 0.95)
      this.spawnPopup(this.playerX, this.playerY - 0.04, 'SHIELD BROKEN', true)
      vhsAudio.playDegauss()
      emitShake(0.85, 0.5)
      this.syncHud()
      return
    }

    // Dual Fighter absorbs one hit by sacrificing the wingman!
    if (this.dualFighter) {
      this.dualFighter = false
      this.wingmanEnterProgress = 1
      this.playerInvuln = 1.6
      this.spawnExplosion(this.playerX + 0.025, this.playerY, 14, 1)
      this.spawnPopup(this.playerX, this.playerY - 0.04, 'WINGMAN LOST', true)
      vhsAudio.playGameHit(true)
      emitShake(1.1, 0.65)
      this.syncHud()
      return
    }

    this.lives -= 1
    this.playerInvuln = 2.0
    this.weapon = 'twin'
    this.weaponAmmo = 0
    this.weaponMaxAmmo = 0
    this.lastWeaponHudVal = 0
    this.rocketShotCounter = 0
    this.comboCount = 0
    this.comboMult = 1
    this.comboTimer = 0
    this.spawnExplosion(this.playerX, this.playerY, 18, 1)
    vhsAudio.playGamePlayerHit()
    emitShake(1.45, 0.9)
    window.dispatchEvent(
      new CustomEvent('vhs:burst', { detail: { strength: 0.75 } }),
    )
    if (this.lives <= 0) {
      this.triggerGameOver()
      return
    }
    this.syncHud()
  }

  private launchDiveSquad() {
    const ready = this.enemies.filter((e) => e.alive && e.state === 'formation')
    if (ready.length === 0) return

    const leader = ready[Math.floor(Math.random() * ready.length)]
    const sign: -1 | 1 = leader.x < 0.5 ? 1 : -1

    const startDive = (
      e: Enemy,
      pattern: DivePattern,
      targetX: number,
      offsetX: number,
    ) => {
      e.state = 'diving'
      e.divePattern = pattern
      e.diveTime = 0
      e.diveStartX = e.x
      e.diveStartY = e.y
      e.diveTargetX = targetX
      e.diveSwoopSign = sign
      e.diveOffsetX = offsetX
      e.diveShotCount = 0
    }

    if (leader.kind === 'commander') {
      const canTractor =
        !this.dualFighter &&
        this.lives > 1 &&
        !this.capturedFighter &&
        this.subWave > 0 &&
        !this.enemies.some(
          (e) => e.alive && e.state === 'diving' && e.divePattern === 'tractor',
        )
      const tractorChance = this.stage >= 2 ? 0.42 : 0.28
      if (canTractor && Math.random() < tractorChance) {
        const hoverX = Math.max(0.2, Math.min(0.8, this.playerX))
        startDive(leader, 'tractor', hoverX, 0)
        leader.tractorBeam = 0
        leader.tractorSoundTimer = 0
      } else {
        startDive(leader, 'escort', this.playerX, 0)
        const escorts = ready
          .filter((e) => e.kind === 'butterfly' && e.id !== leader.id)
          .sort(
            (a, b) =>
              Math.hypot(a.x - leader.x, a.y - leader.y) -
              Math.hypot(b.x - leader.x, b.y - leader.y),
          )
          .slice(0, 2)
        escorts.forEach((escort, idx) => {
          startDive(escort, 'escort', this.playerX, idx === 0 ? -0.062 : 0.062)
        })
      }
    } else if (leader.kind === 'butterfly') {
      startDive(leader, 'corkscrew', this.playerX, 0)
    } else {
      startDive(leader, 'hairpin', this.playerX, 0)
    }

    vhsAudio.playGameDive(leader.x, leader.kind === 'commander')
  }

  private evalEntryCurve(e: Enemy, slotX: number, slotY: number) {
    const t = e.enterProgress
    const s = e.enterSide

    if (e.enterPattern === 'topLoop') {
      const loopAngle = t * Math.PI * 2.2
      const loopWeight = Math.sin(t * Math.PI)
      const baseX = 0.5 + s * 0.06 * (1 - t)
      const baseY = -0.06 + (slotY + 0.06) * t
      const loopX = Math.sin(loopAngle) * 0.24 * s * loopWeight
      const loopY = (1 - Math.cos(loopAngle)) * 0.14 * loopWeight
      const snap = t * t * (3 - 2 * t)
      e.x = baseX * (1 - snap) + slotX * snap + loopX
      e.y = baseY * (1 - snap) + slotY * snap + loopY
    } else if (e.enterPattern === 'sideBarrel') {
      const startX = s === -1 ? -0.08 : 1.08
      const startY = 0.54
      const ease = t * t * (3 - 2 * t)
      const roll = Math.sin(t * Math.PI)
      const ang = t * Math.PI * 2.0
      e.x = startX + (slotX - startX) * ease + Math.cos(ang) * 0.14 * s * roll
      e.y = startY + (slotY - startY) * ease + Math.sin(ang) * 0.16 * roll
    } else {
      const startX = s === -1 ? 1.08 : -0.08
      const startY = -0.04
      const ease = 1 - Math.pow(1 - t, 2.4)
      const ribbon = Math.sin(t * Math.PI * 1.5) * 0.18 * s * (1 - t * 0.6)
      e.x = startX + (slotX - startX) * ease + ribbon
      e.y = startY + (slotY - startY) * ease + Math.sin(t * Math.PI) * 0.26
    }
  }

  private stepBoss(dt: number) {
    const b = this.boss
    if (!b.active) return

    if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - dt * 6)

    if (b.deathTimer > 0) {
      b.deathTimer -= dt
      if (Math.random() < dt * 9) {
        this.spawnExplosion(
          b.x + (Math.random() - 0.5) * 0.14,
          b.y + (Math.random() - 0.5) * 0.08,
          8,
          1,
        )
        emitShake(0.35, 0.25)
        vhsAudio.playGameHit(true)
      }
      if (b.deathTimer <= 0) {
        b.active = false
        this.enemies = []
        this.stageWarp = 'flyOut'
        this.bannerTimer = 1.8
        this.syncHud(`STAGE ${String(this.stage).padStart(2, '0')} CLEARED`)
      }
      return
    }

    if (b.entering) {
      b.y += (b.targetY - b.y) * Math.min(1, dt * 2.4)
      if (Math.abs(b.targetY - b.y) < 0.005) {
        b.y = b.targetY
        b.entering = false
      }
      return
    }

    const enraged = b.hp < b.maxHp * 0.5
    const swaySpeed = b.beamTimer > 0 ? 0.35 : enraged ? 1.55 : 1.0
    b.movePhase += dt * swaySpeed
    const targetX = 0.5 + Math.sin(b.movePhase) * 0.26
    const targetY = b.targetY + Math.sin(b.movePhase * 2.0) * 0.028
    b.x += (targetX - b.x) * Math.min(1, dt * 7)
    b.y += (targetY - b.y) * Math.min(1, dt * 7)

    // Direct hull collision
    if (
      this.playerInvuln <= 0 &&
      this.dodgeTimer <= 0 &&
      Math.abs(b.x - this.playerX) < 0.09 &&
      Math.abs(b.y - this.playerY) < 0.06
    ) {
      this.damagePlayer()
      if (this.lives <= 0) return
    }

    // Active sweeping vertical Boss Plasma Beam (player can barrel-roll straight through it!)
    if (b.beamTimer > 0) {
      b.beamTimer = Math.max(0, b.beamTimer - dt)
      if (this.playerY > b.y && Math.abs(this.playerX - b.x) < 0.042) {
        if (this.dodgeTimer > 0) {
          this.bumpCombo()
          this.addScore(50, this.playerX, this.playerY - 0.04, 'BEAM GRAZE')
          this.degaussCharge = Math.min(100, this.degaussCharge + 2)
        } else {
          this.damagePlayer()
          if (this.lives <= 0) return
        }
      }
      return
    }

    if (b.chargeTimer > 0) {
      b.chargeTimer -= dt
      if (b.chargeTimer <= 0) {
        // Fire the blazing vertical plasma beam + any surviving wing turret shots
        b.beamTimer = 0.72
        emitShake(0.45, 0.45)
        vhsAudio.playGameHit(true)

        const dx = this.playerX - b.x
        const dy = Math.max(0.15, this.playerY - b.y)
        const d = Math.hypot(dx, dy)
        const spd = 0.6 + Math.min(0.2, (this.stage - 1) * 0.04)
        if (b.leftTurretHp > 0) {
          this.bullets.push({
            x: b.x - 0.065,
            y: b.y + 0.045,
            vx: (dx / d) * spd * 0.72 - 0.04,
            vy: Math.max(0.38, (dy / d) * spd),
            fromPlayer: false,
            kind: 'orb',
            pierce: 0,
            wobblePhase: 0,
            age: 0,
          })
        }
        if (b.rightTurretHp > 0) {
          this.bullets.push({
            x: b.x + 0.065,
            y: b.y + 0.045,
            vx: (dx / d) * spd * 0.72 + 0.04,
            vy: Math.max(0.38, (dy / d) * spd),
            fromPlayer: false,
            kind: 'orb',
            pierce: 0,
            wobblePhase: 2,
            age: 0,
          })
        }
      }
      return
    }

    b.attackTimer -= dt
    if (b.attackTimer <= 0) {
      const patternCount = this.stage >= 2 ? 4 : 3
      const pattern = b.attackIndex % patternCount
      b.attackIndex += 1
      const cdBase = enraged ? 1.15 : 1.65
      b.attackTimer = Math.max(0.85, cdBase - (this.stage - 1) * 0.08)

      if (pattern === 3) {
        // Stage 2+: Rotating 8-orb spiral plasma ring
        const ringCount = enraged ? 10 : 8
        const baseRot = b.movePhase * 1.4
        const spd = 0.42 + Math.min(0.18, (this.stage - 1) * 0.03)
        for (let i = 0; i < ringCount; i++) {
          const ang = baseRot + (Math.PI * 2 * i) / ringCount
          this.bullets.push({
            x: b.x,
            y: b.y + 0.02,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd * 0.85 + 0.14,
            fromPlayer: false,
            kind: 'orb',
            pierce: 0,
            wobblePhase: i * 0.7,
            age: 0,
          })
        }
        vhsAudio.playClick(460)
      } else if (pattern === 0) {
        const baseCount = enraged ? 7 : 5
        const count = Math.min(
          11,
          baseCount + Math.floor((this.stage - 1) * 1.5),
        )
        for (let i = 0; i < count; i++) {
          const frac = i / (count - 1) - 0.5
          const ang = frac * 1.25
          const isSplitterShell =
            this.stage >= 2 && (i === 0 || i === count - 1)
          const spd = isSplitterShell
            ? 0.34 + Math.min(0.12, (this.stage - 1) * 0.03)
            : 0.48 + Math.min(0.22, (this.stage - 1) * 0.04)
          this.bullets.push({
            x: b.x,
            y: b.y + 0.055,
            vx: Math.sin(ang) * spd,
            vy: Math.cos(ang) * spd,
            fromPlayer: false,
            kind: isSplitterShell ? 'splitter' : 'orb',
            pierce: 0,
            wobblePhase: i * 0.9,
            age: 0,
            splitTimer: isSplitterShell ? 0.5 + Math.random() * 0.6 : undefined,
          })
        }
        vhsAudio.playClick(520)
      } else if (pattern === 1) {
        const liveEscorts = this.enemies.filter((e) => e.alive).length
        if (liveEscorts < 4) {
          const escortKind: EnemyKind = this.stage >= 2 ? 'butterfly' : 'bee'
          for (const side of [-1, 1] as const) {
            if (side === -1 && b.leftTurretHp <= 0) continue
            if (side === 1 && b.rightTurretHp <= 0) continue
            this.enemies.push({
              id: this.nextEnemyId++,
              row: 3,
              col: side === -1 ? 0 : 9,
              kind: escortKind,
              hp: 1,
              maxHp: 1,
              homeX: 0.5 + side * 0.25,
              homeY: 0.34,
              x: b.x + side * 0.07,
              y: b.y + 0.03,
              alive: true,
              points: 75,
              state: 'diving',
              enterPattern: 'topLoop',
              enterDelay: 0,
              enterProgress: 1,
              enterSide: side,
              divePattern: 'corkscrew',
              diveTime: 0,
              diveStartX: b.x + side * 0.07,
              diveStartY: b.y + 0.03,
              diveTargetX: this.playerX,
              diveSwoopSign: side,
              diveOffsetX: 0,
              diveShotCount: 0,
              hitFlash: 0,
            })
          }
          this.rings.push({
            x: b.x,
            y: b.y,
            age: 0,
            life: 0.45,
            maxRadius: 0.14,
          })
        }
      } else {
        b.chargeTimer = 0.62
        this.rings.push({
          x: b.x,
          y: b.y + 0.02,
          age: 0,
          life: 0.62,
          maxRadius: 0.14,
        })
      }
    }
  }

  private stepGameOverDrift(dt: number) {
    const slowDt = dt * 0.16
    this.formationTime += slowDt

    // Gentle wing-flap animation without march SFX
    this.animTimer += slowDt
    if (this.animTimer >= 0.36) {
      this.animTimer = 0
      this.animFrame = this.animFrame === 0 ? 1 : 0
    }

    // Slow-motion drift for any remaining mobs
    const formationSway = Math.sin(this.formationTime * 1.35) * 0.065
    const formationBreath = 1 + Math.sin(this.formationTime * 2.1) * 0.045
    for (const e of this.enemies) {
      if (!e.alive) continue
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt * 4)

      if (e.state === 'bonus') {
        if (e.enterDelay > 0) {
          e.enterDelay -= slowDt
          continue
        }
        e.enterProgress += slowDt * 0.42
        if (e.enterProgress >= 1.15) {
          e.alive = false
          continue
        }
        const t = e.enterProgress
        const s = e.enterSide
        e.x = 0.5 + Math.sin(t * Math.PI * 2.4) * 0.36 * s
        e.y = -0.06 + t * 1.05 + Math.cos(t * Math.PI * 3.0) * 0.08
        continue
      }

      const slotX = 0.5 + (e.homeX - 0.5) * formationBreath + formationSway
      const slotY =
        e.homeY + Math.sin(this.formationTime * 2.4 + e.col * 0.5) * 0.008

      if (e.state === 'entering') {
        if (e.enterDelay > 0) {
          e.enterDelay -= slowDt
          continue
        }
        e.enterProgress = Math.min(1, e.enterProgress + slowDt * 0.78)
        this.evalEntryCurve(e, slotX, slotY)
        if (e.enterProgress >= 1) {
          e.state = 'formation'
        }
      } else if (e.state === 'formation') {
        e.x += (slotX - e.x) * Math.min(1, slowDt * 8)
        e.y += (slotY - e.y) * Math.min(1, slowDt * 8)
      } else if (e.state === 'diving') {
        e.diveTime += slowDt * (0.95 + Math.min(0.45, (this.stage - 1) * 0.07))
        const t = e.diveTime
        if (e.divePattern === 'tractor') {
          e.tractorBeam = Math.max(0, (e.tractorBeam ?? 0) - slowDt * 0.8)
          e.x += Math.sin(t * 2.4) * 0.02 * slowDt
        } else if (e.divePattern === 'escort') {
          const curve =
            Math.sin(t * 2.8) * 0.14 * e.diveSwoopSign +
            (e.diveTargetX - e.diveStartX) * Math.min(1, t * 0.65)
          e.x = Math.max(
            0.05,
            Math.min(0.95, e.diveStartX + curve + e.diveOffsetX),
          )
          e.y = e.diveStartY + t * 0.48
        } else if (e.divePattern === 'corkscrew') {
          const weave = Math.sin(t * 6.4) * 0.13 * e.diveSwoopSign
          const track = (e.diveTargetX - e.diveStartX) * Math.min(1, t * 0.75)
          e.x = Math.max(0.05, Math.min(0.95, e.diveStartX + track + weave))
          e.y = e.diveStartY + t * 0.52
        } else {
          if (t < 1.35) {
            const p = t / 1.35
            const track = (e.diveTargetX - e.diveStartX) * p
            e.x = Math.max(
              0.05,
              Math.min(
                0.95,
                e.diveStartX +
                  track +
                  Math.sin(p * Math.PI) * 0.14 * e.diveSwoopSign,
              ),
            )
            e.y =
              e.diveStartY + Math.sin(p * Math.PI * 0.5) * (0.76 - e.diveStartY)
          } else {
            const u = t - 1.35
            e.x = Math.max(
              0.05,
              Math.min(
                0.95,
                e.x + Math.cos(u * 3.4) * 0.32 * e.diveSwoopSign * slowDt,
              ),
            )
            e.y -= 0.44 * slowDt
            if (e.y <= slotY + 0.04) {
              e.state = 'returning'
            }
          }
        }
        if (e.y > 1.06) {
          if (this.boss.active) {
            e.alive = false
          } else {
            e.y = -0.06
            e.state = 'returning'
          }
        }
      } else {
        e.x += (slotX - e.x) * Math.min(1, slowDt * 4.2)
        e.y += (slotY - e.y) * Math.min(1, slowDt * 4.2)
        if (Math.hypot(slotX - e.x, slotY - e.y) < 0.015) {
          e.state = 'formation'
        }
      }
    }

    // Slow-motion boss hover if Game Over occurred during a boss fight
    const b = this.boss
    if (b.active && b.deathTimer <= 0) {
      if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - dt * 5)
      if (b.beamTimer > 0) b.beamTimer = Math.max(0, b.beamTimer - dt * 1.5)
      if (b.chargeTimer > 0) {
        b.chargeTimer = Math.max(0, b.chargeTimer - dt * 1.5)
      }
      if (b.entering) {
        b.y += (b.targetY - b.y) * Math.min(1, slowDt * 2.4)
        if (Math.abs(b.targetY - b.y) < 0.005) {
          b.y = b.targetY
          b.entering = false
        }
      } else {
        b.movePhase += slowDt
        const targetX = 0.5 + Math.sin(b.movePhase) * 0.26
        const targetY = b.targetY + Math.sin(b.movePhase * 2.0) * 0.028
        b.x += (targetX - b.x) * Math.min(1, slowDt * 7)
        b.y += (targetY - b.y) * Math.min(1, slowDt * 7)
      }
    }

    if (this.ufo.active) {
      this.ufo.x += this.ufo.dir * this.ufo.speed * slowDt
      if (this.ufo.x < -0.1 || this.ufo.x > 1.1) {
        this.ufo.active = false
      }
    }

    // Existing bullets and drops drift slowly off-screen
    this.bullets = this.bullets.filter((bul) => {
      bul.x += bul.vx * slowDt
      bul.y += bul.vy * slowDt
      bul.age += slowDt
      return bul.x >= -0.05 && bul.x <= 1.05 && bul.y >= -0.08 && bul.y <= 1.08
    })
    this.drops = this.drops.filter((drop) => {
      drop.y += drop.vy * slowDt
      drop.phase += slowDt * 7.5
      drop.x += Math.sin(drop.phase * 0.7) * 0.045 * slowDt
      return drop.y <= 1.04
    })
  }

  private stepSimulation(dt: number) {
    const mode = desktopStore.state.gameMode
    const worldScale =
      mode === 'playing'
        ? this.slowTimer > 0
          ? 0.34
          : this.fastTimer > 0
            ? 1.55
            : 1.0
        : 1.0
    const worldDt = dt * worldScale

    const isHyper = this.stageWarp !== 'none' || this.introTimer > 0.25
    const starSpeedMult =
      mode === 'playing'
        ? isHyper
          ? 3.8
          : (1.0 + Math.max(-0.2, Math.min(0.45, -this.playerVy * 0.5))) *
            worldScale
        : mode === 'gameover'
          ? 0.14
          : 0.35

    const targetWarpTrail = isHyper ? 1 : 0
    this.warpTrail += (targetWarpTrail - this.warpTrail) * Math.min(1, dt * 6)

    for (const s of this.stars) {
      const parallax = s.depth * s.depth
      s.y += s.speed * starSpeedMult * dt
      s.x -= this.playerVx * (0.02 + parallax * 0.16) * dt
      if (s.y > 1.05) {
        s.y = -0.05
        s.x = Math.random()
      }
      if (s.x < 0) s.x += 1
      if (s.x > 1) s.x -= 1
    }

    // Slow deep-space drift for distant planets
    for (const pl of this.planets) {
      pl.y += pl.speed * Math.min(2.2, starSpeedMult) * dt
      if (pl.y > 1.18) {
        pl.y = -0.25 - Math.random() * 0.45
        const leftSide = Math.random() < 0.5
        pl.x = leftSide
          ? 0.09 + Math.random() * 0.15
          : 0.76 + Math.random() * 0.15
        pl.radius = 0.021 + Math.random() * 0.016
        pl.kind = Math.random() < 0.45 ? 'ringed' : 'crescent'
        pl.ringTilt =
          (Math.random() < 0.5 ? -1 : 1) * (0.24 + Math.random() * 0.22)
      }
    }

    const driftY = mode === 'playing' ? 0.09 : 0.02
    for (const p of this.puffs) {
      p.age += dt
      p.x += p.vx * dt
      p.y += (p.vy + driftY) * dt
      p.vx *= Math.pow(0.25, dt)
      p.vy *= Math.pow(0.25, dt)
    }
    this.puffs = this.puffs.filter((p) => p.age < p.life)

    const prevPopupCount = this.popups.length
    for (const pop of this.popups) {
      pop.age += dt
      pop.y -= 0.055 * dt
    }
    this.popups = this.popups.filter((pop) => pop.age < pop.life)
    if (this.popups.length !== prevPopupCount) {
      this.syncHud()
    }

    for (const r of this.rings) {
      r.age += dt
    }
    this.rings = this.rings.filter((r) => r.age < r.life)

    if (mode === 'gameover') {
      this.stepGameOverDrift(dt)
      return
    }

    if (mode !== 'playing') return

    // High-speed launch intro countdown (3 -> 2 -> 1 -> Stage 01 launch!)
    if (this.introTimer > 0) {
      this.introTimer = Math.max(0, this.introTimer - dt)
      // Smoothly fly starfighter in from the bottom to launch position
      const targetY = 0.84
      this.playerY += (targetY - this.playerY) * Math.min(1, dt * 4.5)
      this.playerVx = 0
      this.playerVy = 0

      // Heavy hyper-speed afterburner puffs
      const targetBank = Math.max(-0.2, Math.min(0.2, this.playerVx * 0.3))
      this.bankAngle += (targetBank - this.bankAngle) * Math.min(1, dt * 12)

      this.exhaustTimer -= dt
      if (this.exhaustTimer <= 0) {
        this.exhaustTimer = 0.024
        this.puffs.push({
          x: this.playerX + (Math.random() - 0.5) * 0.014,
          y: this.playerY + 0.035,
          vx: (Math.random() - 0.5) * 0.035,
          vy: 0.34,
          radius: 0.02,
          age: 0,
          life: 0.3,
          accent: 0.55,
        })
      }

      const nextLabel =
        this.introTimer > 1.6
          ? '3'
          : this.introTimer > 0.8
            ? '2'
            : this.introTimer > 0
              ? '1'
              : null

      if (nextLabel !== this.lastCountdownLabel) {
        this.lastCountdownLabel = nextLabel
        if (nextLabel === '3' || nextLabel === '2' || nextLabel === '1') {
          vhsAudio.playGameCountdown(nextLabel)
        }
        if (nextLabel === null) {
          // Countdown finished — drop out of hyper-speed and launch Stage 01!
          this.playerY = targetY
          vhsAudio.playGameStinger('start')
          this.spawnSquadron(1, 1)
        } else {
          this.syncHud(null)
        }
      }
      return
    }

    // Chrono / Tape slow-down timer (real-time countdown; slows worldDt, not the player!)
    if (this.slowTimer > 0) {
      this.slowTimer = Math.max(0, this.slowTimer - dt)
      const ceilSec = Math.ceil(this.slowTimer)
      if (this.slowTimer <= 0) {
        this.lastSlowHudSec = 0
        vhsAudio.setGameSlow(false)
        vhsAudio.playClick(980)
        this.syncHud()
      } else if (ceilSec !== this.lastSlowHudSec) {
        this.lastSlowHudSec = ceilSec
        this.syncHud()
      }
    }

    // Mystery Bonus: short Overdrive Invincibility timer
    if (this.invincibleTimer > 0) {
      this.invincibleTimer = Math.max(0, this.invincibleTimer - dt)
      const ceilSec = Math.ceil(this.invincibleTimer)
      if (this.invincibleTimer <= 0) {
        this.lastInvincibleHudSec = 0
        vhsAudio.playClick(620)
        this.syncHud()
      } else if (ceilSec !== this.lastInvincibleHudSec) {
        this.lastInvincibleHudSec = ceilSec
        this.syncHud()
      }
    }

    // Mystery Malus: Inverted Controls timer
    if (this.invertTimer > 0) {
      this.invertTimer = Math.max(0, this.invertTimer - dt)
      const ceilSec = Math.ceil(this.invertTimer)
      if (this.invertTimer <= 0) {
        this.lastInvertHudSec = 0
        vhsAudio.playClick(940)
        this.syncHud()
      } else if (ceilSec !== this.lastInvertHudSec) {
        this.lastInvertHudSec = ceilSec
        this.syncHud()
      }
    }

    // Mystery Malus: Rapid CRT Raster Scramble timer (cleanly restores original raster when done)
    if (this.rasterChaosTimer > 0) {
      this.rasterChaosTimer = Math.max(0, this.rasterChaosTimer - dt)
      this.rasterSwapCooldown -= dt
      if (this.rasterChaosTimer <= 0) {
        this.restoreRasterIfScrambled()
        vhsAudio.playClick(940)
        this.syncHud()
      } else {
        if (this.rasterSwapCooldown <= 0) {
          this.rasterSwapCooldown = 0.44
          const cur = desktopStore.state.rasterIndex
          const next =
            (cur + 1 + Math.floor(Math.random() * (RASTER_MODES.length - 1))) %
            RASTER_MODES.length
          setRasterIndex(next, true)
          window.dispatchEvent(
            new CustomEvent('vhs:burst', { detail: { strength: 0.32 } }),
          )
        }
        const ceilSec = Math.ceil(this.rasterChaosTimer)
        if (ceilSec !== this.lastRasterChaosHudSec) {
          this.lastRasterChaosHudSec = ceilSec
          this.syncHud()
        }
      }
    }

    // Mystery Malus: Tape Fast-Forward timer
    if (this.fastTimer > 0) {
      this.fastTimer = Math.max(0, this.fastTimer - dt)
      const ceilSec = Math.ceil(this.fastTimer)
      if (this.fastTimer <= 0) {
        this.lastFastHudSec = 0
        vhsAudio.playClick(940)
        this.syncHud()
      } else if (ceilSec !== this.lastFastHudSec) {
        this.lastFastHudSec = ceilSec
        this.syncHud()
      }
    }

    // Mystery Malus: Signal Blackout spotlight timer
    if (this.blackoutTimer > 0) {
      this.blackoutTimer = Math.max(0, this.blackoutTimer - dt)
      const ceilSec = Math.ceil(this.blackoutTimer)
      if (this.blackoutTimer <= 0) {
        this.lastBlackoutHudSec = 0
        vhsAudio.playClick(940)
        this.syncHud()
      } else if (ceilSec !== this.lastBlackoutHudSec) {
        this.lastBlackoutHudSec = ceilSec
        this.syncHud()
      }
    }

    // Mystery Bonus: Magnet Pull + bullet repulsion timer
    if (this.magnetTimer > 0) {
      this.magnetTimer = Math.max(0, this.magnetTimer - dt)
      const ceilSec = Math.ceil(this.magnetTimer)
      if (this.magnetTimer <= 0) {
        this.lastMagnetHudSec = 0
        vhsAudio.playClick(620)
        this.syncHud()
      } else if (ceilSec !== this.lastMagnetHudSec) {
        this.lastMagnetHudSec = ceilSec
        this.syncHud()
      }
    }

    // Mystery Bonus: Overclock Fire (2x fire rate) timer
    if (this.overclockTimer > 0) {
      this.overclockTimer = Math.max(0, this.overclockTimer - dt)
      const ceilSec = Math.ceil(this.overclockTimer)
      if (this.overclockTimer <= 0) {
        this.lastOverclockHudSec = 0
        vhsAudio.playClick(620)
        this.syncHud()
      } else if (ceilSec !== this.lastOverclockHudSec) {
        this.lastOverclockHudSec = ceilSec
        this.syncHud()
      }
    }

    // Combo decay
    if (this.comboTimer > 0) {
      this.comboTimer = Math.max(0, this.comboTimer - dt)
      if (this.comboTimer === 0 && this.comboMult > 1) {
        this.comboCount = 0
        this.comboMult = 1
        this.syncHud()
      }
    }

    if (this.bannerTimer > 0) {
      this.bannerTimer = Math.max(0, this.bannerTimer - dt)
      if (this.bannerTimer === 0 && spaceInvadersStore.state.waveBanner) {
        this.syncHud(null)
      }
    }

    this.dropCooldown = Math.max(0, this.dropCooldown - dt)

    // Phase transitions run seamlessly without pausing player control
    if (this.phaseDelay > 0) {
      this.phaseDelay -= dt
      if (this.phaseDelay <= 0) {
        if (this.subWave === 0) {
          this.subWave = 1
          this.spawnSquadron(this.stage, 1)
          vhsAudio.playGameStinger('wave')
        } else if (this.subWave === 1) {
          this.subWave = 2
          this.spawnSquadron(this.stage, 2)
          vhsAudio.playGameStinger('wave')
        } else if (this.subWave === 2) {
          this.subWave = 3
          this.spawnSquadron(this.stage, 3)
          vhsAudio.playGameStinger('wave')
        } else if (this.subWave === 3) {
          this.subWave = 4
          this.spawnBoss(this.stage)
        }
      }
    }

    this.shootCooldown = Math.max(0, this.shootCooldown - dt)
    this.playerInvuln = Math.max(0, this.playerInvuln - dt)
    if (this.dualFighter && this.wingmanEnterProgress < 1) {
      this.wingmanEnterProgress = Math.min(
        1,
        this.wingmanEnterProgress + dt / 0.72,
      )
      const positions = this.getShipPositions()
      const wing = positions[1]
      if (wing.y <= 1.04) {
        this.puffs.push({
          x: wing.x + (Math.random() - 0.5) * 0.012,
          y: wing.y + 0.032,
          vx: (Math.random() - 0.5) * 0.03,
          vy: 0.28,
          radius: 0.017,
          age: 0,
          life: 0.28,
          accent: 0.65,
        })
      }
    }
    this.formationTime += worldDt
    this.beamActive = false

    if (this.dodgeTimer > 0) {
      this.dodgeTimer = Math.max(0, this.dodgeTimer - dt)
    }
    if (this.dodgeCooldown > 0) {
      this.dodgeCooldown = Math.max(0, this.dodgeCooldown - dt)
      const pct = Math.round(
        Math.max(
          0,
          Math.min(100, (1 - this.dodgeCooldown / this.dodgeCooldownMax) * 100),
        ),
      )
      if (Math.abs(pct - this.lastDodgeHudPct) >= 10 || pct === 100) {
        this.lastDodgeHudPct = pct
        this.syncHud()
      }
    }

    // End-of-stage hyper-flight: zooms off top, returns from bottom into Challenging Stage!
    if (this.stageWarp === 'flyOut') {
      this.playerVx = (0.5 - this.playerX) * 4.5
      this.playerVy = Math.min(-0.45, this.playerVy - dt * 2.4)
      this.playerX += this.playerVx * dt
      this.playerY += this.playerVy * dt

      const targetBank = Math.max(-0.2, Math.min(0.2, this.playerVx * 0.3))
      this.bankAngle += (targetBank - this.bankAngle) * Math.min(1, dt * 12)

      this.exhaustTimer -= dt
      if (this.exhaustTimer <= 0) {
        this.exhaustTimer = 0.02
        this.puffs.push({
          x: this.playerX + (Math.random() - 0.5) * 0.016,
          y: this.playerY + 0.035,
          vx: (Math.random() - 0.5) * 0.04,
          vy: 0.32,
          radius: 0.022,
          age: 0,
          life: 0.34,
          accent: 0.7,
        })
      }

      if (this.playerY < -0.14) {
        this.stage += 1
        this.playerX = 0.5
        this.playerY = 1.12
        this.playerVx = 0
        this.playerVy = -0.95
        this.stageWarp = 'flyIn'
        this.spawnChallengingStage()
        if (this.stage <= 6) {
          this.spawnPopup(0.5, 0.72, `FIRE RATE MK-${this.stage}`, true)
        }
        vhsAudio.playGameStinger('wave')
      }
    } else if (this.stageWarp === 'flyIn') {
      const targetY = 0.84
      const dy = targetY - this.playerY
      this.playerVy = dy * 4.8
      this.playerY += this.playerVy * dt

      const targetBank = Math.max(-0.2, Math.min(0.2, this.playerVx * 0.3))
      this.bankAngle += (targetBank - this.bankAngle) * Math.min(1, dt * 12)

      this.exhaustTimer -= dt
      if (this.exhaustTimer <= 0) {
        this.exhaustTimer = 0.03
        this.puffs.push({
          x: this.playerX + (Math.random() - 0.5) * 0.012,
          y: this.playerY + 0.035,
          vx: (Math.random() - 0.5) * 0.03,
          vy: 0.24,
          radius: 0.018,
          age: 0,
          life: 0.28,
          accent: 0.45,
        })
      }

      if (Math.abs(dy) < 0.012) {
        this.playerY = targetY
        this.playerVy = 0
        this.stageWarp = 'none'
      }
    } else {
      const maxSpeed = 0.72
      const left = this.keys.has('arrowleft') || this.keys.has('a')
      const right = this.keys.has('arrowright') || this.keys.has('d')
      const up = this.keys.has('arrowup') || this.keys.has('w')
      const down = this.keys.has('arrowdown') || this.keys.has('s')

      const invertSign = this.invertTimer > 0 ? -1 : 1
      let targetVx = ((right ? 1 : 0) - (left ? 1 : 0)) * invertSign
      let targetVy = ((down ? 1 : 0) - (up ? 1 : 0)) * invertSign
      const dirLen = Math.hypot(targetVx, targetVy)
      if (this.dodgeTimer > 0) {
        const flipProg = 1 - this.dodgeTimer / this.dodgeDuration
        const dashSpeed = 0.5 * Math.sin(flipProg * Math.PI)
        this.playerVx = this.dodgeDirX * dashSpeed
        this.playerVy = this.dodgeDirY * dashSpeed
      } else if (dirLen > 0) {
        targetVx = (targetVx / dirLen) * maxSpeed
        targetVy = (targetVy / dirLen) * maxSpeed
        this.playerVx += (targetVx - this.playerVx) * Math.min(1, dt * 15)
        this.playerVy += (targetVy - this.playerVy) * Math.min(1, dt * 15)
      } else if (this.pointerActive) {
        const dx = this.pointerNormX - this.playerX
        const dy = this.pointerNormY - this.playerY
        this.playerVx = dx * 12
        this.playerVy = dy * 12
      } else {
        this.playerVx *= Math.pow(0.002, dt)
        this.playerVy *= Math.pow(0.002, dt)
      }

      this.playerX = Math.max(
        0.06,
        Math.min(0.94, this.playerX + this.playerVx * dt),
      )
      this.playerY = Math.max(
        0.38,
        Math.min(0.92, this.playerY + this.playerVy * dt),
      )
      if (this.dodgeTimer > 0 && this.pointerActive) {
        this.pointerNormX = this.playerX
        this.pointerNormY = this.playerY
      }

      const targetBank = Math.max(-0.2, Math.min(0.2, this.playerVx * 0.3))
      this.bankAngle += (targetBank - this.bankAngle) * Math.min(1, dt * 12)

      this.exhaustTimer -= dt
      if (this.exhaustTimer <= 0 && this.lives > 0) {
        const thrustBoost = this.playerVy < -0.1 ? 1.55 : 1.0
        this.exhaustTimer = 0.045 / thrustBoost
        for (const ox of this.getShipOrigins()) {
          this.puffs.push({
            x: ox + (Math.random() - 0.5) * 0.01,
            y: this.playerY + 0.032,
            vx: -this.playerVx * 0.15 + (Math.random() - 0.5) * 0.025,
            vy: 0.16 * thrustBoost,
            radius: 0.012 + (thrustBoost - 1) * 0.008,
            age: 0,
            life: 0.24,
            accent: this.degaussCharge >= 100 ? 0.65 : 0.12,
          })
        }
      }

      const firing = this.keys.has(' ') || this.pointerActive
      if (firing && this.weapon === 'beam' && this.dodgeTimer <= 0) {
        this.beamActive = true
        this.consumeWeaponAmmo(dt * (this.overclockTimer > 0 ? 11 : 22))
        if ((this.weapon as string) !== 'beam') {
          this.beamActive = false
        }
        this.beamTickTimer -= dt
        if (this.beamTickTimer <= 0 && this.beamActive) {
          this.beamTickTimer = this.overclockTimer > 0 ? 0.04 : 0.075
          this.shotsFired += 1
          let beamHitSomething = false
          const beamHalfW = 0.036
          const origins = this.getShipOrigins()

          for (const ox of origins) {
            if (
              this.boss.active &&
              this.boss.deathTimer <= 0 &&
              this.boss.y < this.playerY &&
              Math.abs(this.boss.x - ox) < 0.098
            ) {
              beamHitSomething = true
              this.damageBoss(1.35, ox)
              this.spawnExplosion(
                ox + (Math.random() - 0.5) * 0.02,
                this.boss.y + 0.04,
                3,
                0.9,
              )
            }

            if (
              this.ufo.active &&
              this.ufo.y < this.playerY &&
              Math.abs(this.ufo.x - ox) < 0.05
            ) {
              beamHitSomething = true
              this.ufo.active = false
              this.ufoTimer = 14 + Math.random() * 8
              const bonus = [150, 250, 400][Math.floor(Math.random() * 3)]
              this.bumpCombo()
              this.addScore(bonus, this.ufo.x, this.ufo.y)
              this.degaussCharge = Math.min(100, this.degaussCharge + 35)
              this.spawnExplosion(this.ufo.x, this.ufo.y, 14, 1)
              this.maybeSpawnDrop(this.ufo.x, this.ufo.y, 0.6)
              emitShake(0.35, 0.3)
              vhsAudio.playGameHit(true)
              this.syncHud()
            }

            for (const e of this.enemies) {
              if (!e.alive || e.y >= this.playerY) continue
              if (Math.abs(e.x - ox) < beamHalfW) {
                beamHitSomething = true
                this.hitEnemy(e, 1)
              }
            }
          }
          if (beamHitSomething) this.shotsHit += 1
        }
      } else if (firing) {
        this.tryShoot()
      }
      vhsAudio.setGameBeam(this.beamActive)
    }

    // Update drops (slowed during chrono slow-down; pulled toward ship during Magnet Pull!)
    const survivingDrops: Array<WeaponDrop> = []
    for (const drop of this.drops) {
      drop.y += drop.vy * worldDt
      drop.phase += dt * 7.5
      drop.x += Math.sin(drop.phase * 0.7) * 0.045 * worldDt
      if (this.magnetTimer > 0) {
        const dx = this.playerX - drop.x
        const dy = this.playerY - drop.y
        const d = Math.max(0.01, Math.hypot(dx, dy))
        const pull = 0.85 * dt
        drop.x += (dx / d) * pull
        drop.y += (dy / d) * pull
      }
      if (drop.y > 1.04) continue

      const pickupHitW = this.dualFighter ? 0.068 : 0.048
      if (
        Math.abs(drop.x - this.playerX) < pickupHitW &&
        Math.abs(drop.y - this.playerY) < 0.044
      ) {
        emitShake(0.25, 0.35)
        if (drop.kind === 'mystery') {
          this.applyMysteryDrop(drop.x, drop.y)
        } else if (drop.kind === 'life') {
          this.lives = Math.min(5, this.lives + 1)
          this.addScore(150, drop.x, drop.y, '+1 LIFE')
          this.spawnExplosion(drop.x, drop.y, 14, 1)
          vhsAudio.playGameExtraLife()
          this.bannerTimer = 1.35
          this.syncHud('+1 LIFE')
        } else if (drop.kind === 'shield') {
          if (!this.hasShield) {
            this.hasShield = true
            this.addScore(150, drop.x, drop.y, 'SHIELD ON')
            this.bannerTimer = 1.3
            this.syncHud('ENERGY SHIELD ONLINE')
          } else {
            this.addScore(150, drop.x, drop.y, '+150')
          }
          this.spawnExplosion(drop.x, drop.y, 14, 1)
          vhsAudio.playGameStinger('wave')
        } else if (drop.kind === 'slow') {
          this.slowTimer = 6.5
          this.lastSlowHudSec = 7
          vhsAudio.setGameSlow(true)
          this.addScore(150, drop.x, drop.y, 'SLOW TIME')
          this.spawnExplosion(drop.x, drop.y, 14, 1)
          vhsAudio.playDegauss()
          this.bannerTimer = 1.35
          this.syncHud('TAPE SLOW // 0.34×')
        } else if (drop.kind === 'wingman') {
          if (!this.dualFighter) {
            this.dualFighter = true
            this.wingmanEnterProgress = 0
          }
          this.addScore(250, drop.x, drop.y, 'DUAL FIGHTER')
          this.spawnExplosion(drop.x, drop.y, 16, 1)
          vhsAudio.playGameWingman()
          this.bannerTimer = 1.4
          this.syncHud('DUAL FIGHTER ONLINE')
        } else {
          this.weapon = drop.kind
          const cap = WEAPON_AMMO[drop.kind]
          this.weaponAmmo = cap
          this.weaponMaxAmmo = cap
          this.lastWeaponHudVal = cap
          const label =
            drop.kind === 'spread'
              ? '+SPREAD SHOT'
              : drop.kind === 'beam'
                ? '+PHOSPHOR BEAM'
                : '+ROCKET POD'
          if (drop.kind === 'rocket') {
            this.rocketShotCounter = 0
          }
          this.addScore(100, drop.x, drop.y, label)
          this.spawnExplosion(drop.x, drop.y, 12, 1)
          vhsAudio.playGameStinger('wave')
          this.bannerTimer = 1.25
          this.syncHud(label)
        }
        continue
      }
      survivingDrops.push(drop)
    }
    this.drops = survivingDrops

    // Step boss (affected by slow-down!)
    this.stepBoss(worldDt)

    // Challenging stage timer & completion
    if (this.subWave === 0 && this.stageWarp === 'none') {
      this.bonusTimer -= dt
      const aliveBonus = this.enemies.filter((e) => e.alive).length
      if ((aliveBonus === 0 || this.bonusTimer <= 0) && this.phaseDelay <= 0) {
        const perfect = this.bonusHits >= this.bonusTotal
        if (perfect) {
          this.addScore(2000, 0.5, 0.38, 'PERFECT +2000')
          this.maybeSpawnDrop(0.5, 0.25, 1, 'wingman')
          emitShake(0.6, 0.7)
          vhsAudio.playGameStinger('start')
          this.syncHud('PERFECT // +2000 BONUS')
        } else {
          const bonusPts = this.bonusHits * 50
          if (bonusPts > 0) {
            this.addScore(bonusPts, 0.5, 0.38, `BONUS +${bonusPts}`)
          }
          this.syncHud(`HITS ${this.bonusHits}/${this.bonusTotal}`)
        }
        this.enemies = []
        this.phaseDelay = 1.4
      }
    }

    let aliveCount = 0
    for (const e of this.enemies) {
      if (e.alive) aliveCount++
    }
    if (
      this.subWave > 0 &&
      !this.boss.active &&
      this.stageWarp === 'none' &&
      aliveCount === 0 &&
      this.phaseDelay <= 0
    ) {
      this.phaseDelay = 0.85
      this.syncHud(this.subWave < 3 ? 'INCOMING WAVE' : 'BOSS APPROACHING')
    }

    const ratio = this.enemies.length > 0 ? aliveCount / this.enemies.length : 1
    const animInterval = Math.max(0.16, 0.22 + ratio * 0.24)
    this.animTimer += worldDt
    if (this.animTimer >= animInterval) {
      this.animTimer = 0
      this.animFrame = this.animFrame === 0 ? 1 : 0
      this.marchStep += 1
      if (this.subWave > 0) vhsAudio.playGameMarch(this.marchStep)
    }

    if (!this.boss.active && this.subWave > 0) {
      this.diveCooldown -= worldDt
      const activeDivers = this.enemies.filter(
        (e) => e.alive && (e.state === 'diving' || e.state === 'returning'),
      ).length
      const maxDivers = Math.min(5, 2 + Math.floor(this.stage * 0.75))
      if (this.diveCooldown <= 0 && activeDivers < maxDivers) {
        this.launchDiveSquad()
        this.diveCooldown = Math.max(
          0.6,
          (1.75 - (this.stage - 1) * 0.12) * (0.6 + ratio * 0.6),
        )
      }
    }

    // Update enemies
    const formationSway = Math.sin(this.formationTime * 1.35) * 0.065
    const formationBreath = 1 + Math.sin(this.formationTime * 2.1) * 0.045

    for (const e of this.enemies) {
      if (!e.alive) continue
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt * 4)

      if (e.state === 'bonus') {
        if (e.enterDelay > 0) {
          e.enterDelay -= worldDt
          continue
        }
        e.enterProgress += worldDt * 0.42
        if (e.enterProgress >= 1.15) {
          e.alive = false
          continue
        }
        const t = e.enterProgress
        const s = e.enterSide
        e.x = 0.5 + Math.sin(t * Math.PI * 2.4) * 0.36 * s
        e.y = -0.06 + t * 1.05 + Math.cos(t * Math.PI * 3.0) * 0.08
        continue
      }

      const slotX = 0.5 + (e.homeX - 0.5) * formationBreath + formationSway
      const slotY =
        e.homeY + Math.sin(this.formationTime * 2.4 + e.col * 0.5) * 0.008

      if (e.state === 'entering') {
        if (e.enterDelay > 0) {
          e.enterDelay -= worldDt
          continue
        }
        e.enterProgress = Math.min(1, e.enterProgress + worldDt * 0.78)
        this.evalEntryCurve(e, slotX, slotY)
        if (e.enterProgress >= 1) {
          e.state = 'formation'
        }
      } else if (e.state === 'formation') {
        e.x += (slotX - e.x) * Math.min(1, worldDt * 8)
        e.y += (slotY - e.y) * Math.min(1, worldDt * 8)
      } else if (e.state === 'diving') {
        e.diveTime += worldDt * (0.95 + Math.min(0.45, (this.stage - 1) * 0.07))
        const t = e.diveTime

        if (e.divePattern === 'tractor') {
          const hoverY = 0.54
          if (t < 1.15) {
            // Swoop smoothly down to hover point
            const p = t / 1.15
            const ease = 1 - Math.pow(1 - p, 2.2)
            e.x =
              e.diveStartX +
              (e.diveTargetX - e.diveStartX) * ease +
              Math.sin(p * Math.PI) * 0.09 * e.diveSwoopSign
            e.y = e.diveStartY + (hoverY - e.diveStartY) * ease
            e.tractorBeam = 0
          } else if (t < 4.35) {
            // Hover and project pulsing Galaga tractor beam cone
            const beamElapsed = t - 1.15
            e.x = e.diveTargetX + Math.sin(beamElapsed * 5.2) * 0.008
            e.y = hoverY + Math.sin(beamElapsed * 3.8) * 0.005
            const openProg = Math.min(1, beamElapsed / 0.42)
            const closeProg = Math.min(1, (3.2 - beamElapsed) / 0.36)
            e.tractorBeam = Math.max(0, Math.min(openProg, closeProg))

            e.tractorSoundTimer = (e.tractorSoundTimer ?? 0) - worldDt
            if (e.tractorBeam > 0.35 && e.tractorSoundTimer <= 0) {
              e.tractorSoundTimer = 0.34
              vhsAudio.playGameTractorPulse(e.x)
            }

            // Check if player starfighter enters the tractor beam cone
            if (
              e.tractorBeam > 0.45 &&
              !this.capturedFighter &&
              !this.dualFighter &&
              this.lives > 1 &&
              this.playerInvuln <= 0 &&
              this.dodgeTimer <= 0 &&
              this.invincibleTimer <= 0 &&
              this.playerY > e.y + 0.03 &&
              Math.abs(this.playerX - e.x) < 0.072
            ) {
              if (this.hasShield) {
                this.hasShield = false
                this.playerInvuln = 1.25
                this.spawnExplosion(this.playerX, this.playerY, 10, 0.9)
                this.spawnPopup(
                  this.playerX,
                  this.playerY - 0.05,
                  'BEAM DEFLECTED',
                  true,
                )
                vhsAudio.playGameGraze(this.playerX)
                emitShake(0.35, 0.25)
                this.syncHud('SHIELD DEFLECTED TRACTOR BEAM')
              } else {
                this.capturedFighter = {
                  captorId: e.id,
                  phase: 'pulling',
                  x: this.playerX,
                  y: this.playerY,
                  spin: 0,
                  progress: 0,
                }
                this.lives = Math.max(1, this.lives - 1)
                this.playerInvuln = 2.6
                this.playerX = 0.5
                this.beamActive = false
                vhsAudio.setGameBeam(false)
                vhsAudio.playGameCapture()
                emitShake(0.55, 0.5)
                this.spawnPopup(e.x, e.y + 0.08, 'FIGHTER CAPTURED!', true)
                this.bannerTimer = 1.65
                this.syncHud('FIGHTER CAPTURED // SHOOT COMMANDER!')
                // Retract beam and return to formation with captured ship
                e.diveTime = Math.max(e.diveTime, 3.95)
              }
            }
          } else {
            e.tractorBeam = 0
            e.state = 'returning'
          }
        } else if (e.divePattern === 'escort') {
          const curve =
            Math.sin(t * 2.8) * 0.14 * e.diveSwoopSign +
            (e.diveTargetX - e.diveStartX) * Math.min(1, t * 0.65)
          e.x = Math.max(
            0.05,
            Math.min(0.95, e.diveStartX + curve + e.diveOffsetX),
          )
          e.y = e.diveStartY + t * 0.48
        } else if (e.divePattern === 'corkscrew') {
          const weave = Math.sin(t * 6.4) * 0.13 * e.diveSwoopSign
          const track = (e.diveTargetX - e.diveStartX) * Math.min(1, t * 0.75)
          e.x = Math.max(0.05, Math.min(0.95, e.diveStartX + track + weave))
          e.y = e.diveStartY + t * 0.52
        } else {
          if (t < 1.35) {
            const p = t / 1.35
            const track = (e.diveTargetX - e.diveStartX) * p
            e.x = Math.max(
              0.05,
              Math.min(
                0.95,
                e.diveStartX +
                  track +
                  Math.sin(p * Math.PI) * 0.14 * e.diveSwoopSign,
              ),
            )
            e.y =
              e.diveStartY + Math.sin(p * Math.PI * 0.5) * (0.76 - e.diveStartY)
          } else {
            const u = t - 1.35
            e.x = Math.max(
              0.05,
              Math.min(
                0.95,
                e.x + Math.cos(u * 3.4) * 0.32 * e.diveSwoopSign * worldDt,
              ),
            )
            e.y -= 0.44 * worldDt
            if (e.y <= slotY + 0.04) {
              e.state = 'returning'
            }
          }
        }

        if (
          e.divePattern !== 'tractor' &&
          ((e.diveShotCount === 0 && e.y > 0.3) ||
            (e.diveShotCount === 1 && e.y > 0.54 && this.stage >= 2))
        ) {
          e.diveShotCount += 1
          const dx = this.playerX - e.x
          const dy = this.playerY - e.y
          const d = Math.max(0.001, Math.hypot(dx, dy))
          const isSplitter = e.kind === 'splitter'
          const spd = isSplitter
            ? 0.36 + Math.min(0.12, (this.stage - 1) * 0.03)
            : 0.5 + Math.min(0.22, (this.stage - 1) * 0.04)
          this.bullets.push({
            x: e.x,
            y: e.y + 0.02,
            vx: (dx / d) * spd * (isSplitter ? 0.38 : 0.55),
            vy: Math.max(0.28, (dy / d) * spd),
            fromPlayer: false,
            kind: isSplitter ? 'splitter' : 'orb',
            pierce: 0,
            wobblePhase: Math.random() * Math.PI * 2,
            age: 0,
            splitTimer: isSplitter ? 0.42 + Math.random() * 0.68 : undefined,
          })
        }

        if (e.y > 1.06) {
          if (this.boss.active) {
            e.alive = false
          } else {
            e.y = -0.06
            e.state = 'returning'
          }
        }
      } else {
        e.tractorBeam = 0
        e.x += (slotX - e.x) * Math.min(1, worldDt * 4.2)
        e.y += (slotY - e.y) * Math.min(1, worldDt * 4.2)
        if (Math.hypot(slotX - e.x, slotY - e.y) < 0.015) {
          e.state = 'formation'
        }
      }

      const hullHitW = this.dualFighter ? 0.055 : 0.036
      if (
        Math.abs(e.x - this.playerX) < hullHitW &&
        Math.abs(e.y - this.playerY) < 0.032
      ) {
        if (this.invincibleTimer > 0) {
          this.hitEnemy(e, e.hp)
          this.addScore(150, e.x, e.y, 'RAM +150')
          emitShake(0.24, 0.2)
          continue
        }
        if (this.playerInvuln <= 0 && this.dodgeTimer <= 0) {
          e.alive = false
          this.spawnExplosion(e.x, e.y, 10, 0.9)
          this.damagePlayer()
          if (this.lives <= 0) return
        }
      }
    }

    // Step captured fighter (pulling into Commander -> docked overhead -> spinning down to Dual Fighter rescue)
    if (this.capturedFighter) {
      const cf = this.capturedFighter
      if (cf.phase === 'pulling' || cf.phase === 'docked') {
        const captor = this.enemies.find((e) => e.id === cf.captorId && e.alive)
        if (!captor) {
          // Captor destroyed — initiate Dual Fighter Rescue!
          cf.phase = 'rescuing'
          cf.progress = 0
          const rescueBonus = 1000
          this.addScore(rescueBonus, cf.x, cf.y, 'RESCUED +1000')
          vhsAudio.playGameRescue()
          emitShake(0.4, 0.35)
          this.bannerTimer = 1.6
          this.syncHud('FIGHTER RESCUED // DUAL FIGHTER!')
        } else if (cf.phase === 'pulling') {
          cf.progress = Math.min(1, cf.progress + dt / 0.85)
          cf.spin += dt * 16
          const targetX = captor.x
          const targetY = captor.y - 0.046
          cf.x += (targetX - cf.x) * Math.min(1, dt * 6.5)
          cf.y += (targetY - cf.y) * Math.min(1, dt * 6.5)
          if (cf.progress >= 1) {
            cf.phase = 'docked'
            cf.spin = 0
            cf.x = targetX
            cf.y = targetY
          }
        } else {
          // Docked piggyback right above the captor Commander
          cf.x = captor.x
          cf.y = captor.y - 0.046
        }
      } else {
        // Rescuing: spin smoothly down and dock side-by-side with player ship
        cf.progress = Math.min(1, cf.progress + dt / 0.92)
        cf.spin += dt * 11
        const dockX = Math.min(0.92, this.playerX + 0.038)
        const dockY = this.playerY
        const ease = 1 - Math.pow(1 - cf.progress, 2.4)
        cf.x += (dockX - cf.x) * Math.min(1, dt * (5.5 + ease * 8))
        cf.y += (dockY - cf.y) * Math.min(1, dt * (5.5 + ease * 8))
        if (Math.random() < 0.45) {
          this.puffs.push({
            x: cf.x + (Math.random() - 0.5) * 0.015,
            y: cf.y + 0.02,
            vx: (Math.random() - 0.5) * 0.05,
            vy: 0.12 + Math.random() * 0.08,
            radius: 0.012 + Math.random() * 0.01,
            age: 0,
            life: 0.24,
            accent: 0.85,
          })
        }
        if (cf.progress >= 1) {
          this.dualFighter = true
          this.wingmanEnterProgress = 1
          this.spawnExplosion(dockX, dockY, 12, 0.9)
          this.capturedFighter = null
          this.syncHud()
        }
      }
    }

    // UFO & formation fire during squadron waves (slowed during chrono slow-down!)
    if (!this.boss.active && this.subWave > 0) {
      if (!this.ufo.active) {
        this.ufoTimer -= worldDt
        if (this.ufoTimer <= 0) {
          this.ufo.active = true
          this.ufo.dir = Math.random() < 0.5 ? 1 : -1
          this.ufo.x = this.ufo.dir === 1 ? -0.06 : 1.06
          this.ufo.speed = 0.22 + Math.min(0.12, (this.stage - 1) * 0.02)
        }
      } else {
        this.ufo.x += this.ufo.dir * this.ufo.speed * worldDt
        if (this.ufo.x < -0.1 || this.ufo.x > 1.1) {
          this.ufo.active = false
          this.ufoTimer = 11 + Math.random() * 8
        }
      }

      this.enemyShootTimer -= worldDt
      if (this.enemyShootTimer <= 0) {
        const shooters = this.enemies.filter(
          (e) => e.alive && e.state === 'formation',
        )
        if (shooters.length > 0) {
          // Progressive bullet-hell: volley size grows as stages & waves advance
          const hellLevel = (this.stage - 1) * 3 + (this.subWave - 1)
          const volleyCount = Math.min(
            shooters.length,
            hellLevel >= 6 ? 3 : hellLevel >= 2 && Math.random() < 0.55 ? 2 : 1,
          )
          const used = new Set<number>()
          for (let v = 0; v < volleyCount; v++) {
            const chosen = shooters[Math.floor(Math.random() * shooters.length)]
            if (used.has(chosen.id)) continue
            used.add(chosen.id)
            const dx = this.playerX - chosen.x
            const dy = Math.max(0.2, this.playerY - chosen.y)
            const d = Math.hypot(dx, dy)
            const isSplitter = chosen.kind === 'splitter'
            const spd = isSplitter
              ? 0.35 + Math.min(0.14, (this.stage - 1) * 0.03)
              : 0.44 + Math.min(0.22, (this.stage - 1) * 0.04)
            this.bullets.push({
              x: chosen.x,
              y: chosen.y + 0.025,
              vx: (dx / d) * spd * (isSplitter ? 0.28 : 0.35),
              vy: (dy / d) * spd,
              fromPlayer: false,
              kind: isSplitter ? 'splitter' : 'orb',
              pierce: 0,
              wobblePhase: Math.random() * Math.PI * 2,
              age: 0,
              splitTimer: isSplitter ? 0.45 + Math.random() * 0.72 : undefined,
            })
          }
        }
        const baseCd = Math.max(
          0.24,
          0.94 - (this.stage - 1) * 0.12 - (this.subWave - 1) * 0.06,
        )
        this.enemyShootTimer = baseCd * (0.65 + Math.random() * 0.65)
      }
    }

    // Update bullets
    const spawnedBullets: Array<Bullet> = []
    const survivingBullets: Array<Bullet> = []
    for (const b of this.bullets) {
      const bDt = b.fromPlayer ? dt : worldDt
      b.age += bDt

      if (b.fromPlayer && b.kind === 'rocket') {
        // Resolve locked random target (re-acquire if it died mid-flight)
        let targetX: number | null = null
        let targetY: number | null = null
        if (b.targetEnemyId !== undefined) {
          const locked = this.enemies.find(
            (e) => e.id === b.targetEnemyId && e.alive,
          )
          if (locked) {
            targetX = locked.x
            targetY = locked.y
          } else {
            const next = this.pickRandomRocketTarget()
            b.targetEnemyId = next.enemyId
            b.targetBoss = next.boss
          }
        }
        if (
          targetX === null &&
          b.targetBoss &&
          this.boss.active &&
          this.boss.deathTimer <= 0
        ) {
          targetX = this.boss.x
          targetY = this.boss.y
        }

        // 2-stage rocket ignition: brief hang/drop off rail, then hard guided booster acceleration
        if (b.age < 0.09) {
          b.vy -= dt * 1.4
        } else if (targetX !== null && targetY !== null) {
          const dx = targetX - b.x
          const dy = targetY - b.y
          const d = Math.max(0.001, Math.hypot(dx, dy))
          const spd = Math.min(1.8, 0.6 + (b.age - 0.09) * 4.4)
          const turn = Math.min(1, dt * 8.5)
          b.vx += ((dx / d) * spd - b.vx) * turn
          b.vy += ((dy / d) * spd - b.vy) * turn
        } else {
          b.vy = Math.max(-2.05, b.vy - dt * 5.4)
          b.vx *= Math.pow(0.15, dt)
        }
        if (b.age > 0.04) {
          const spd = Math.max(0.001, Math.hypot(b.vx, b.vy))
          const tailX = -(b.vx / spd) * 0.022
          const tailY = -(b.vy / spd) * 0.022
          this.puffs.push({
            x: b.x + tailX + (Math.random() - 0.5) * 0.006,
            y: b.y + tailY + (Math.random() - 0.5) * 0.006,
            vx: -b.vx * 0.14 + (Math.random() - 0.5) * 0.04,
            vy: -b.vy * 0.14 + (Math.random() - 0.5) * 0.04,
            radius: b.age < 0.16 ? 0.018 : 0.014,
            age: 0,
            life: 0.28 + Math.random() * 0.14,
            accent: b.age < 0.16 ? 0.9 : 0.55,
          })
        }
      }

      // Splitter enemy shells randomly split mid-flight into slower bullet-hell orbs!
      if (
        !b.fromPlayer &&
        b.kind === 'splitter' &&
        b.splitTimer !== undefined
      ) {
        b.splitTimer -= bDt
        if (b.splitTimer <= 0 && b.y < 0.84) {
          const splitCount = Math.min(
            7,
            3 + (this.stage - 1) + (Math.random() < 0.4 ? 1 : 0),
          )
          const childSpeed = 0.2 + Math.random() * 0.055
          const baseAngle = Math.PI * 0.5 + (Math.random() - 0.5) * 0.35
          const fanArc = Math.min(Math.PI * 1.65, 1.35 + splitCount * 0.24)
          for (let i = 0; i < splitCount; i++) {
            const frac = splitCount > 1 ? i / (splitCount - 1) - 0.5 : 0
            const ang = baseAngle + frac * fanArc
            spawnedBullets.push({
              x: b.x,
              y: b.y,
              vx: Math.cos(ang) * childSpeed,
              vy: Math.sin(ang) * childSpeed,
              fromPlayer: false,
              kind: 'splitOrb',
              pierce: 0,
              wobblePhase: Math.random() * Math.PI * 2,
              age: 0,
            })
          }
          this.rings.push({
            x: b.x,
            y: b.y,
            age: 0,
            life: 0.26,
            maxRadius: 0.055,
          })
          this.puffs.push({
            x: b.x,
            y: b.y,
            vx: 0,
            vy: 0.02,
            radius: 0.018,
            age: 0,
            life: 0.22,
            accent: 0.95,
          })
          vhsAudio.playGameSplitterPop(b.x)
          continue
        }
      }

      // Magnet Pull bonus: gently bends nearby enemy bullets away from the ship!
      if (!b.fromPlayer && this.magnetTimer > 0) {
        const dx = b.x - this.playerX
        const dy = b.y - this.playerY
        const dist = Math.hypot(dx, dy)
        if (dist > 0.005 && dist < 0.24) {
          const strength = (1 - dist / 0.24) * 1.65 * bDt
          b.vx += (dx / dist) * strength
          b.vy += (dy / dist) * strength * 0.45
        }
      }

      b.x += b.vx * bDt
      b.y += b.vy * bDt
      b.wobblePhase += bDt * 14
      if (b.y < -0.04 || b.y > 1.04 || b.x < -0.05 || b.x > 1.05) continue

      if (b.fromPlayer) {
        const isRocket = b.kind === 'rocket'
        if (
          this.boss.active &&
          this.boss.deathTimer <= 0 &&
          Math.abs(b.x - this.boss.x) < (isRocket ? 0.105 : 0.095) &&
          Math.abs(b.y - this.boss.y) < (isRocket ? 0.066 : 0.058)
        ) {
          this.shotsHit += 1
          if (isRocket) {
            this.damageBoss(3.5, b.x)
            this.detonateRocket(b.x, b.y)
          } else {
            this.damageBoss(1, b.x)
            this.spawnExplosion(b.x, b.y, 4, 0.85)
          }
          continue
        }

        if (
          this.ufo.active &&
          Math.abs(b.x - this.ufo.x) < (isRocket ? 0.056 : 0.046) &&
          Math.abs(b.y - this.ufo.y) < (isRocket ? 0.036 : 0.028)
        ) {
          this.shotsHit += 1
          this.ufo.active = false
          this.ufoTimer = 14 + Math.random() * 8
          const bonus = [150, 250, 400][Math.floor(Math.random() * 3)]
          this.bumpCombo()
          this.addScore(bonus, b.x, b.y)
          this.degaussCharge = Math.min(100, this.degaussCharge + 35)
          this.spawnExplosion(b.x, b.y, 14, 1)
          if (isRocket) this.detonateRocket(b.x, b.y)
          this.maybeSpawnDrop(b.x, b.y, 0.6)
          emitShake(0.35, 0.3)
          vhsAudio.playGameHit(true)
          window.dispatchEvent(
            new CustomEvent('vhs:burst', { detail: { strength: 0.35 } }),
          )
          this.syncHud()
          continue
        }

        let consumed = false
        // Friendly fire check: shooting your own docked captured fighter destroys it!
        if (
          this.capturedFighter &&
          this.capturedFighter.phase === 'docked' &&
          Math.abs(b.x - this.capturedFighter.x) < 0.028 &&
          Math.abs(b.y - this.capturedFighter.y) < 0.026
        ) {
          this.spawnExplosion(
            this.capturedFighter.x,
            this.capturedFighter.y,
            16,
            1,
          )
          this.spawnPopup(
            this.capturedFighter.x,
            this.capturedFighter.y - 0.04,
            'CAPTURED SHIP LOST',
            true,
          )
          vhsAudio.playGameCapturedLost()
          emitShake(0.45, 0.4)
          this.capturedFighter = null
          this.bannerTimer = 1.4
          this.syncHud('CAPTURED FIGHTER DESTROYED')
          continue
        }

        for (const e of this.enemies) {
          if (!e.alive) continue
          if (
            Math.abs(b.x - e.x) < (isRocket ? 0.038 : 0.03) &&
            Math.abs(b.y - e.y) < (isRocket ? 0.034 : 0.026)
          ) {
            this.shotsHit += 1
            this.hitEnemy(e, isRocket ? 3 : 1)
            if (isRocket) {
              this.detonateRocket(b.x, b.y, e.id)
            }
            consumed = true
            break
          }
        }
        if (consumed) continue
      } else {
        const hitW = this.dualFighter ? 0.052 : 0.032
        if (
          Math.abs(b.x - this.playerX) < hitW &&
          Math.abs(b.y - this.playerY) < 0.028
        ) {
          if (this.invincibleTimer > 0) {
            this.bumpCombo()
            this.addScore(25, b.x, b.y, 'DEFLECT +25')
            this.spawnExplosion(b.x, b.y, 6, 0.95)
            vhsAudio.playGameGraze(b.x)
            this.syncHud()
            continue
          }
          if (this.dodgeTimer > 0) {
            this.bumpCombo()
            this.addScore(25, b.x, b.y, 'GRAZE +25')
            this.degaussCharge = Math.min(100, this.degaussCharge + 5)
            this.spawnExplosion(b.x, b.y, 6, 0.95)
            vhsAudio.playGameGraze(b.x)
            this.syncHud()
            continue
          }
          if (this.playerInvuln <= 0) {
            this.damagePlayer()
            if (this.lives <= 0) return
            continue
          }
        }
      }

      survivingBullets.push(b)
    }
    this.bullets =
      spawnedBullets.length > 0
        ? survivingBullets.concat(spawnedBullets)
        : survivingBullets
  }

  private detonateRocket(x: number, y: number, directEnemyId?: number) {
    this.spawnExplosion(x, y, 14, 1)
    this.rings.push({
      x,
      y,
      age: 0,
      life: 0.36,
      maxRadius: 0.11,
    })
    emitShake(0.32, 0.24)
    vhsAudio.playGameRocketBoom(x)
    const blastR = 0.105
    for (const other of this.enemies) {
      if (!other.alive || other.id === directEnemyId) continue
      if (Math.hypot(other.x - x, other.y - y) <= blastR) {
        this.hitEnemy(other, 2)
      }
    }
  }

  private hitEnemy(e: Enemy, dmg: number) {
    e.hp -= dmg
    if (e.hp <= 0) {
      e.alive = false
      if (e.state === 'bonus') {
        this.bonusHits += 1
      }
      this.bumpCombo()
      const diveBonus = e.state === 'diving' ? 2 : 1
      this.addScore(e.points * diveBonus, e.x, e.y)
      this.degaussCharge = Math.min(
        100,
        this.degaussCharge + (e.kind === 'commander' ? 18 : 10),
      )
      this.spawnExplosion(e.x, e.y, e.kind === 'commander' ? 13 : 9, 0.9)
      if (e.kind === 'commander') emitShake(0.22, 0.18)
      if (e.state !== 'bonus') {
        const dropChance =
          e.kind === 'commander' ? 0.18 : e.state === 'diving' ? 0.07 : 0.015
        this.maybeSpawnDrop(e.x, e.y, dropChance)
      }
      vhsAudio.playGameHit(
        e.kind === 'commander' || e.kind === 'splitter',
        this.comboMult,
        e.x,
      )
      this.syncHud()
    } else {
      e.hitFlash = 1
      this.spawnExplosion(e.x, e.y, 5, 1)
      vhsAudio.playGameArmorHit(e.x)
    }
  }

  private applyMysteryDrop(x: number, y: number) {
    // ~62% Bonus (7 outcomes) / ~38% Malus (4 outcomes) mystery roulette
    const roll = Math.random()
    if (roll < 0.09) {
      // Bonus: Shield
      if (!this.hasShield) {
        this.hasShield = true
        this.addScore(150, x, y, '? SHIELD ON')
        this.bannerTimer = 1.35
        this.syncHud('MYSTERY // ENERGY SHIELD')
      } else {
        this.addScore(300, x, y, '? +300')
        this.bannerTimer = 1.2
        this.syncHud('MYSTERY // +300 BONUS')
      }
      this.spawnExplosion(x, y, 14, 1)
      vhsAudio.playGameMystery(true)
    } else if (roll < 0.18) {
      // Bonus: Extra Life
      if (this.lives < 5) {
        this.lives += 1
        this.addScore(150, x, y, '? +1 LIFE')
        this.bannerTimer = 1.35
        this.syncHud('MYSTERY // +1 LIFE')
      } else {
        this.addScore(400, x, y, '? +400')
        this.bannerTimer = 1.2
        this.syncHud('MYSTERY // +400 BONUS')
      }
      this.spawnExplosion(x, y, 14, 1)
      vhsAudio.playGameMystery(true)
    } else if (roll < 0.28) {
      // Bonus: Random Weapon
      const weapons: ReadonlyArray<Exclude<WeaponKind, 'twin'>> = [
        'spread',
        'beam',
        'rocket',
      ]
      const chosen = weapons[Math.floor(Math.random() * weapons.length)]
      this.weapon = chosen
      const cap = WEAPON_AMMO[chosen]
      this.weaponAmmo = cap
      this.weaponMaxAmmo = cap
      this.lastWeaponHudVal = cap
      if (chosen === 'rocket') this.rocketShotCounter = 0
      const label =
        chosen === 'spread'
          ? '? +SPREAD'
          : chosen === 'beam'
            ? '? +BEAM'
            : '? +ROCKET'
      this.addScore(100, x, y, label)
      this.spawnExplosion(x, y, 14, 1)
      vhsAudio.playGameMystery(true)
      this.bannerTimer = 1.35
      this.syncHud(`MYSTERY // ${chosen.toUpperCase()} POD`)
    } else if (roll < 0.37) {
      // Bonus: Short Overdrive Invincibility (ram enemies & deflect bullets!)
      this.invincibleTimer = 6.0
      this.lastInvincibleHudSec = 6
      this.addScore(150, x, y, '? INVINCIBLE')
      this.spawnExplosion(x, y, 16, 1)
      this.rings.push({ x, y, age: 0, life: 0.5, maxRadius: 0.16 })
      vhsAudio.playGameMystery(true)
      this.bannerTimer = 1.45
      this.syncHud('MYSTERY // INVINCIBLE 06S')
    } else if (roll < 0.44) {
      // Bonus: Instant Full Degauss Charge
      this.degaussCharge = 100
      this.addScore(150, x, y, '? DEGAUSS FULL')
      this.spawnExplosion(x, y, 14, 1)
      vhsAudio.playDegauss()
      this.bannerTimer = 1.35
      this.syncHud('MYSTERY // DEGAUSS CHARGED')
    } else if (roll < 0.53) {
      // Bonus: Magnet Pull (pulls drops in & bends enemy bullets away)
      this.magnetTimer = 6.5
      this.lastMagnetHudSec = 7
      this.addScore(150, x, y, '? MAGNET FIELD')
      this.spawnExplosion(x, y, 14, 1)
      this.rings.push({ x, y, age: 0, life: 0.45, maxRadius: 0.15 })
      vhsAudio.playGameMystery(true)
      this.bannerTimer = 1.4
      this.syncHud('MYSTERY // MAGNET FIELD')
    } else if (roll < 0.62) {
      // Bonus: Overclock Fire (2x fire rate!)
      this.overclockTimer = 6.0
      this.lastOverclockHudSec = 6
      this.addScore(150, x, y, '? OVERCLOCK 2×')
      this.spawnExplosion(x, y, 14, 1)
      vhsAudio.playGameMystery(true)
      this.bannerTimer = 1.4
      this.syncHud('MYSTERY // OVERCLOCK 2× FIRE')
    } else if (roll < 0.72) {
      // Malus: Inverted Controls (6s)
      this.invertTimer = 6.0
      this.lastInvertHudSec = 6
      this.spawnPopup(x, y, '? INVERTED', true)
      this.spawnExplosion(x, y, 12, 1)
      vhsAudio.playGameMystery(false)
      emitShake(0.45, 0.35)
      window.dispatchEvent(
        new CustomEvent('vhs:burst', { detail: { strength: 0.55 } }),
      )
      this.bannerTimer = 1.5
      this.syncHud('MALUS // CONTROLS INVERTED')
    } else if (roll < 0.82) {
      // Malus: Rapid CRT Raster Scramble (6s, restores original raster after)
      if (this.savedRasterIndex === null) {
        this.savedRasterIndex = desktopStore.state.rasterIndex
      }
      this.rasterChaosTimer = 6.0
      this.lastRasterChaosHudSec = 6
      this.rasterSwapCooldown = 0
      this.spawnPopup(x, y, '? RASTER GLITCH', true)
      this.spawnExplosion(x, y, 12, 1)
      vhsAudio.playGameMystery(false)
      emitShake(0.45, 0.35)
      window.dispatchEvent(
        new CustomEvent('vhs:burst', { detail: { strength: 0.65 } }),
      )
      this.bannerTimer = 1.5
      this.syncHud('MALUS // RASTER SCRAMBLE')
    } else if (roll < 0.91) {
      // Malus: Tape Fast-Forward (5.5s, 1.55x world speed!)
      this.slowTimer = 0
      this.lastSlowHudSec = 0
      vhsAudio.setGameSlow(false)
      this.fastTimer = 5.5
      this.lastFastHudSec = 6
      this.spawnPopup(x, y, '? FAST-FORWARD', true)
      this.spawnExplosion(x, y, 12, 1)
      vhsAudio.playGameMystery(false)
      emitShake(0.4, 0.3)
      window.dispatchEvent(
        new CustomEvent('vhs:burst', { detail: { strength: 0.5 } }),
      )
      this.bannerTimer = 1.5
      this.syncHud('MALUS // TAPE FAST-FORWARD')
    } else {
      // Malus: Signal Blackout (4.5s spotlight around ship!)
      this.blackoutTimer = 4.5
      this.lastBlackoutHudSec = 5
      this.spawnPopup(x, y, '? BLACKOUT', true)
      this.spawnExplosion(x, y, 12, 1)
      vhsAudio.playGameMystery(false)
      emitShake(0.45, 0.35)
      window.dispatchEvent(
        new CustomEvent('vhs:burst', { detail: { strength: 0.6 } }),
      )
      this.bannerTimer = 1.5
      this.syncHud('MALUS // SIGNAL BLACKOUT')
    }
  }

  private triggerGameOver() {
    vhsAudio.setGameBeam(false)
    vhsAudio.setGameSlow(false)
    this.invincibleTimer = 0
    this.invertTimer = 0
    this.fastTimer = 0
    this.blackoutTimer = 0
    this.magnetTimer = 0
    this.overclockTimer = 0
    this.pointerActive = false
    this.activePointerId = null
    this.restoreRasterIfScrambled()
    this.syncHud(null)
    vhsAudio.playGameStinger('gameover')
    setGameOverMode()
  }

  private drawBitmap(
    ctx: CanvasRenderingContext2D,
    bitmap: ReadonlyArray<string>,
    cx: number,
    cy: number,
    pxSize: number,
    r: number,
    g: number,
    b: number,
    alpha = 1,
  ) {
    const rows = bitmap.length
    const cols = bitmap[0]?.length ?? 0
    const startX = cx - cols * pxSize * 0.5
    const startY = cy - rows * pxSize * 0.5

    if (g > 0.02) {
      const auraR = Math.max(cols, rows) * pxSize * 0.62
      const grad = ctx.createRadialGradient(cx, cy, pxSize * 0.5, cx, cy, auraR)
      grad.addColorStop(
        0,
        `rgba(0, ${Math.round(g * 255)}, ${Math.round(b * 120)}, ${alpha * 0.28})`,
      )
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)')
      ctx.fillStyle = grad
      ctx.beginPath()
      ctx.arc(cx, cy, auraR, 0, Math.PI * 2)
      ctx.fill()
    }

    ctx.fillStyle = `rgba(${Math.round(r * 255)}, ${Math.round(g * 90)}, ${Math.round(b * 255)}, ${alpha})`
    const pad = Math.max(0.5, pxSize * 0.08)
    for (let row = 0; row < rows; row++) {
      const line = bitmap[row]
      for (let col = 0; col < cols; col++) {
        if (line[col] === '#') {
          ctx.fillRect(
            startX + col * pxSize - pad * 0.5,
            startY + row * pxSize - pad * 0.5,
            pxSize + pad,
            pxSize + pad,
          )
        }
      }
    }
  }

  render(
    canvas: HTMLCanvasElement,
    width: number,
    height: number,
    nowMs: number,
  ) {
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width
      canvas.height = height
    }
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const paused =
      typeof document !== 'undefined' &&
      document.documentElement.dataset.vhs === 'paused'

    const dt =
      this.lastFrameMs > 0
        ? Math.min(0.05, Math.max(0, (nowMs - this.lastFrameMs) / 1000))
        : 0.016
    this.lastFrameMs = nowMs

    if (!paused) {
      this.stepSimulation(dt)
    } else {
      vhsAudio.setGameBeam(false)
    }

    ctx.globalCompositeOperation = 'source-over'
    ctx.clearRect(0, 0, width, height)
    ctx.globalCompositeOperation = 'lighter'

    const mode = desktopStore.state.gameMode
    const playW = Math.min(width, height * 1.45)
    const offsetX = (width - playW) * 0.5
    const toX = (nx: number) => offsetX + nx * playW
    const toY = (ny: number) => ny * height
    const unit = Math.min(playW, height)

    // 0. 3-layer parallax starfield: far stars are smaller & dimmer, near stars sweep faster with ship motion
    const baseDotSize = Math.max(1.5, Math.min(width, height) * 0.0031)
    const camShiftX = mode === 'playing' ? (this.playerX - 0.5) * 0.14 : 0
    const camShiftY = mode === 'playing' ? (this.playerY - 0.78) * 0.08 : 0
    for (const s of this.stars) {
      const depthSq = s.depth * s.depth
      const pxNorm = (((s.x - camShiftX * depthSq) % 1) + 1) % 1
      const pyNorm = ((((s.y - camShiftY * depthSq) % 1.1) + 1.1) % 1.1) - 0.05
      const sx = pxNorm * width
      const sy = pyNorm * height
      const dotSize = Math.max(1, baseDotSize * s.size)
      const twinkle =
        0.74 + 0.26 * Math.sin(nowMs * (0.0025 + s.depth * 0.004) + s.phase)
      // Farthest stars fade to soft low opacity; near stars stay bright and crisp
      const depthOpacity = 0.22 + depthSq * 0.78
      const alpha = s.bright * depthOpacity * twinkle * 0.85
      const rCol = Math.round(s.bright * (110 + s.depth * 135))
      const gCol = Math.round(s.bright * (135 + s.depth * 120))

      if (this.warpTrail > 0.04) {
        const trailLen = dotSize + s.len * height * 5.6 * this.warpTrail
        const grad = ctx.createLinearGradient(sx, sy - trailLen, sx, sy)
        grad.addColorStop(0, 'rgba(0, 0, 0, 0)')
        grad.addColorStop(1, `rgba(${rCol}, ${gCol}, 0, ${alpha})`)
        ctx.fillStyle = grad
        ctx.fillRect(
          sx - dotSize * 0.45,
          sy - trailLen,
          dotSize * 0.9,
          trailLen,
        )
      }

      ctx.fillStyle = `rgba(${rCol}, ${gCol}, 0, ${alpha})`
      ctx.fillRect(sx - dotSize * 0.5, sy - dotSize * 0.5, dotSize, dotSize)
    }

    // 0.5. Subtle distant planets (low-luminance airy Bayer crescents & ringed orbs in outer sky)
    const minDim = Math.min(width, height)
    for (const pl of this.planets) {
      if (pl.y < -0.14 || pl.y > 1.14) continue
      const depthSq = pl.depth * pl.depth
      const px = (pl.x - camShiftX * depthSq * 1.4) * width
      const py = (pl.y - camShiftY * depthSq * 1.4) * height
      const r = Math.max(7, pl.radius * minDim)

      // Back half of planetary ring (drawn behind sphere)
      if (pl.kind === 'ringed') {
        ctx.save()
        ctx.translate(px, py)
        ctx.rotate(pl.ringTilt)
        ctx.strokeStyle = 'rgba(54, 72, 0, 0.55)'
        ctx.lineWidth = Math.max(1.2, r * 0.11)
        ctx.beginPath()
        ctx.ellipse(0, 0, r * 1.95, r * 0.44, 0, Math.PI, Math.PI * 2)
        ctx.stroke()
        ctx.restore()
      }

      // Soft directional crescent lighting (low R so it rasterizes into delicate sparse dither)
      const lx = px + Math.cos(pl.lightAngle) * r * 0.42
      const ly = py + Math.sin(pl.lightAngle) * r * 0.42
      const pGrad = ctx.createRadialGradient(lx, ly, r * 0.08, px, py, r)
      pGrad.addColorStop(0, 'rgba(72, 92, 0, 0.72)')
      pGrad.addColorStop(0.55, 'rgba(34, 48, 0, 0.52)')
      pGrad.addColorStop(1, 'rgba(8, 14, 0, 0.18)')
      ctx.fillStyle = pGrad
      ctx.beginPath()
      ctx.arc(px, py, r, 0, Math.PI * 2)
      ctx.fill()

      // Subtle lit crescent rim on the sun-facing edge
      ctx.strokeStyle = 'rgba(82, 100, 0, 0.45)'
      ctx.lineWidth = Math.max(1, r * 0.07)
      ctx.beginPath()
      ctx.arc(px, py, r * 0.96, pl.lightAngle - 1.05, pl.lightAngle + 1.05)
      ctx.stroke()

      // Front half of planetary ring (drawn over sphere)
      if (pl.kind === 'ringed') {
        ctx.save()
        ctx.translate(px, py)
        ctx.rotate(pl.ringTilt)
        ctx.strokeStyle = 'rgba(70, 92, 0, 0.68)'
        ctx.lineWidth = Math.max(1.2, r * 0.11)
        ctx.beginPath()
        ctx.ellipse(0, 0, r * 1.95, r * 0.44, 0, 0, Math.PI)
        ctx.stroke()
        ctx.restore()
      }
    }

    if (mode === 'title' || mode === 'entering') {
      const t = nowMs * 0.001
      const px = Math.max(2.2, unit * 0.0046)
      const cols = 7
      for (let r = 0; r < 3; r++) {
        const sprite =
          r === 0 ? SPRITE_COMMANDER : r === 1 ? SPRITE_BUTTERFLY : SPRITE_BEE
        const frame = Math.floor(t * 2.2 + r) % 2
        for (let c = 0; c < cols; c++) {
          const nx =
            0.2 + (c * 0.6) / (cols - 1) + Math.sin(t * 0.85 + r) * 0.045
          const ny = 0.2 + r * 0.095 + Math.cos(t * 1.1 + c * 0.6) * 0.018
          const pulse = 0.28 + 0.16 * Math.sin(t * 1.6 + c * 0.7 + r)
          this.drawBitmap(
            ctx,
            sprite[frame],
            toX(nx),
            toY(ny),
            px,
            pulse,
            0.78,
            r === 0 ? 0.65 : 0.15,
            0.75,
          )
        }
      }
      return
    }

    const pxSize = Math.max(2, unit * 0.0041)

    // 1. Boss Dreadnought + destructible wing turrets + telegraphed plasma beam
    if (this.boss.active) {
      const bx = toX(this.boss.x)
      const by = toY(this.boss.y)
      const charging = this.boss.chargeTimer > 0
      const firingBeam = this.boss.beamTimer > 0
      const flash =
        this.boss.hitFlash > 0.15 ||
        (charging && Math.floor(nowMs / 65) % 2 === 0)

      const bossSpritePair =
        BOSS_SPRITES[(this.stage - 1) % BOSS_SPRITES.length]
      this.drawBitmap(
        ctx,
        bossSpritePair[this.animFrame],
        bx,
        by,
        pxSize * 1.65,
        1.0,
        flash || firingBeam ? 0.55 : 0.22,
        flash ? 0.7 : 0.32,
        1,
      )

      // Glowing wing turret beacons while intact
      for (const side of [-1, 1] as const) {
        const intact =
          side === -1 ? this.boss.leftTurretHp > 0 : this.boss.rightTurretHp > 0
        if (!intact) continue
        const tx = toX(this.boss.x + side * 0.065)
        const ty = toY(this.boss.y + 0.025)
        const tr = pxSize * 3.8
        const tg = ctx.createRadialGradient(tx, ty, 1, tx, ty, tr)
        tg.addColorStop(0, 'rgba(255, 220, 255, 0.9)')
        tg.addColorStop(1, 'rgba(0, 0, 0, 0)')
        ctx.fillStyle = tg
        ctx.beginPath()
        ctx.arc(tx, ty, tr, 0, Math.PI * 2)
        ctx.fill()
      }

      // Telegraph warning line before Boss fires vertical plasma beam
      if (charging) {
        const strobe = Math.floor(nowMs / 55) % 2 === 0 ? 0.9 : 0.35
        ctx.fillStyle = `rgba(255, 140, 255, ${strobe})`
        ctx.fillRect(bx - 1.5, by + pxSize * 7, 3, height - by)
      }

      // Active Boss vertical plasma beam
      if (firingBeam) {
        const pulse = 0.85 + 0.15 * Math.sin(nowMs * 0.05)
        const coreW = Math.max(8, unit * 0.024 * pulse)
        const auraW = coreW * 3.8
        const bGrad = ctx.createLinearGradient(
          bx - auraW * 0.5,
          0,
          bx + auraW * 0.5,
          0,
        )
        bGrad.addColorStop(0, 'rgba(0, 0, 0, 0)')
        bGrad.addColorStop(0.5, 'rgba(180, 255, 255, 0.95)')
        bGrad.addColorStop(1, 'rgba(0, 0, 0, 0)')
        ctx.fillStyle = bGrad
        ctx.fillRect(bx - auraW * 0.5, by + pxSize * 6, auraW, height - by)

        ctx.fillStyle = 'rgb(255, 190, 255)'
        ctx.fillRect(bx - coreW * 0.5, by + pxSize * 6, coreW, height - by)
      }
    }

    // 2. Squadron enemies
    for (const e of this.enemies) {
      if (!e.alive) continue
      const pair =
        e.kind === 'commander'
          ? SPRITE_COMMANDER
          : e.kind === 'splitter'
            ? SPRITE_SPLITTER
            : e.kind === 'butterfly'
              ? SPRITE_BUTTERFLY
              : SPRITE_BEE
      const isDiving = e.state === 'diving'
      const damaged = e.hp < e.maxHp
      // Keep mob glow & B-channel restrained so silhouettes stay razor-crisp without red/blue RGB bleed
      const accent =
        e.hitFlash > 0.1
          ? 0.65
          : isDiving || e.state === 'bonus'
            ? 0.42
            : e.kind === 'splitter'
              ? 0.36
              : damaged || e.kind === 'commander'
                ? 0.28
                : 0.06
      // Pulsing Galaga Tractor Beam cone when Commander is beaming
      if (e.tractorBeam && e.tractorBeam > 0.02) {
        const bx = toX(e.x)
        const topY = toY(e.y + 0.028)
        const botY = toY(0.92)
        const coneH = Math.max(10, botY - topY) * e.tractorBeam
        const halfTop = unit * 0.014
        const halfBot = unit * 0.088 * e.tractorBeam

        // Soft volumetric beam cone glow (G + B channels)
        const beamGrad = ctx.createLinearGradient(bx, topY, bx, topY + coneH)
        beamGrad.addColorStop(0, `rgba(110, 210, 255, ${0.42 * e.tractorBeam})`)
        beamGrad.addColorStop(
          0.65,
          `rgba(60, 175, 255, ${0.28 * e.tractorBeam})`,
        )
        beamGrad.addColorStop(1, 'rgba(30, 110, 255, 0.02)')
        ctx.fillStyle = beamGrad
        ctx.beginPath()
        ctx.moveTo(bx - halfTop, topY)
        ctx.lineTo(bx + halfTop, topY)
        ctx.lineTo(bx + halfBot, topY + coneH)
        ctx.lineTo(bx - halfBot, topY + coneH)
        ctx.closePath()
        ctx.fill()

        // Scrolling horizontal tractor wave bands (iconic 1981 Galaga rings)
        const ringCount = 7
        const scrollPhase = (nowMs * 0.0042) % 1
        ctx.lineWidth = Math.max(1.8, pxSize * 0.65)
        for (let i = 0; i < ringCount; i++) {
          const frac = (i + scrollPhase) / ringCount
          const ry = topY + frac * coneH
          const rw = halfTop + (halfBot - halfTop) * frac
          const alpha = Math.sin(frac * Math.PI) * 0.88 * e.tractorBeam
          ctx.strokeStyle =
            i % 2 === 0
              ? `rgba(165, 255, 255, ${alpha})`
              : `rgba(110, 190, 255, ${alpha})`
          ctx.beginPath()
          ctx.moveTo(bx - rw, ry)
          ctx.lineTo(bx + rw, ry)
          ctx.stroke()
        }
      }

      this.drawBitmap(
        ctx,
        pair[this.animFrame],
        toX(e.x),
        toY(e.y),
        pxSize,
        0.98,
        isDiving ? 0.24 : e.kind === 'splitter' ? 0.2 : 0.14,
        accent,
        1,
      )
    }

    // 2b. Captured / Rescuing Starfighter
    if (this.capturedFighter) {
      const cf = this.capturedFighter
      const cx = toX(cf.x)
      const cy = toY(cf.y)
      const isRescuing = cf.phase === 'rescuing'
      ctx.save()
      ctx.translate(cx, cy)
      if (cf.spin !== 0) ctx.rotate(cf.spin)
      this.drawBitmap(
        ctx,
        SPRITE_PLAYER,
        0,
        0,
        pxSize * 0.96,
        isRescuing ? 1.0 : 0.72,
        isRescuing ? 0.9 : 0.22,
        isRescuing ? 0.5 : 1.0,
        1,
      )
      ctx.restore()
    }

    // 3. Mystery UFO
    if (this.ufo.active) {
      this.drawBitmap(
        ctx,
        SPRITE_UFO,
        toX(this.ufo.x),
        toY(this.ufo.y),
        pxSize * 0.92,
        1.0,
        0.85,
        1.0,
        1,
      )
    }

    // 4. Distinct power-up drop silhouettes:
    //    - Heart (life): pulsing heartbeat silhouette (no box)
    //    - Shield: glowing circular energy bubble with crest
    //    - Slow: rotating dashed clock ring with open hourglass
    //    - Weapons / Wingman: crisp arcade bracket crate [ S ] / [ B ] / [ H ] / [ 2x ]
    for (const drop of this.drops) {
      const dx = toX(drop.x)
      const dy = toY(drop.y)
      const strobe = Math.sin(drop.phase * 3.0) > -0.2 ? 1 : 0.45

      if (drop.kind === 'life') {
        const beat = 1 + 0.16 * Math.max(0, Math.sin(drop.phase * 2.2))
        this.drawBitmap(
          ctx,
          SPRITE_PICKUP_LIFE,
          dx,
          dy,
          pxSize * 1.22 * beat,
          1.0,
          0.55 * beat,
          0.75,
          0.7 + 0.3 * strobe,
        )
      } else if (drop.kind === 'shield') {
        const r = pxSize * 6.0
        ctx.strokeStyle = `rgba(255, 255, 255, ${0.9 * strobe})`
        ctx.lineWidth = Math.max(1.6, pxSize * 0.55)
        ctx.beginPath()
        ctx.arc(dx, dy, r, 0, Math.PI * 2)
        ctx.stroke()

        ctx.strokeStyle = `rgba(120, 230, 255, ${0.55 * strobe})`
        ctx.lineWidth = Math.max(1.1, pxSize * 0.35)
        ctx.beginPath()
        ctx.arc(dx, dy, r * 1.25, 0, Math.PI * 2)
        ctx.stroke()

        this.drawBitmap(
          ctx,
          SPRITE_PICKUP_SHIELD,
          dx,
          dy,
          pxSize * 1.05,
          1.0,
          0.5 * strobe,
          0.65,
          1,
        )
      } else if (drop.kind === 'slow') {
        const r = pxSize * 6.2
        ctx.save()
        ctx.translate(dx, dy)
        ctx.rotate(drop.phase * 0.4)
        ctx.strokeStyle = `rgba(255, 255, 255, ${0.88 * strobe})`
        ctx.lineWidth = Math.max(1.5, pxSize * 0.5)
        ctx.setLineDash([pxSize * 2.1, pxSize * 1.6])
        ctx.beginPath()
        ctx.arc(0, 0, r, 0, Math.PI * 2)
        ctx.stroke()
        ctx.setLineDash([])
        ctx.restore()

        this.drawBitmap(
          ctx,
          SPRITE_PICKUP_SLOW,
          dx,
          dy,
          pxSize * 1.05,
          1.0,
          0.55 * strobe,
          0.6,
          1,
        )
      } else if (drop.kind === 'mystery') {
        // Mystery Bonus/Malus: pulsing rotating diamond frame with "?" emblem
        const r = pxSize * 6.5
        ctx.save()
        ctx.translate(dx, dy)
        ctx.rotate(Math.PI * 0.25 + Math.sin(drop.phase * 1.4) * 0.14)
        ctx.strokeStyle = `rgba(255, 220, 255, ${0.95 * strobe})`
        ctx.lineWidth = Math.max(1.6, pxSize * 0.55)
        ctx.strokeRect(-r * 0.72, -r * 0.72, r * 1.44, r * 1.44)
        ctx.restore()

        this.drawBitmap(
          ctx,
          SPRITE_PICKUP_MYSTERY,
          dx,
          dy,
          pxSize * 1.08,
          1.0,
          0.65 * strobe,
          0.92,
          0.7 + 0.3 * strobe,
        )
      } else {
        // Weapon / Wingman: crisp arcade corner-bracket crate [ S ] / [ B ] / [ R ] / [ 2x ]
        const half = pxSize * 5.6
        const tick = pxSize * 2.4
        ctx.strokeStyle = `rgba(255, 255, 255, ${0.95 * strobe})`
        ctx.lineWidth = Math.max(1.6, pxSize * 0.55)
        ctx.beginPath()
        // Top-left & bottom-left bracket
        ctx.moveTo(dx - half + tick, dy - half)
        ctx.lineTo(dx - half, dy - half)
        ctx.lineTo(dx - half, dy + half)
        ctx.lineTo(dx - half + tick, dy + half)
        // Top-right & bottom-right bracket
        ctx.moveTo(dx + half - tick, dy - half)
        ctx.lineTo(dx + half, dy - half)
        ctx.lineTo(dx + half, dy + half)
        ctx.lineTo(dx + half - tick, dy + half)
        ctx.stroke()

        const sprite =
          drop.kind === 'wingman'
            ? SPRITE_PICKUP_WINGMAN
            : drop.kind === 'spread'
              ? SPRITE_PICKUP_SPREAD
              : drop.kind === 'beam'
                ? SPRITE_PICKUP_BEAM
                : SPRITE_PICKUP_ROCKET
        this.drawBitmap(
          ctx,
          sprite,
          dx,
          dy,
          pxSize * 1.1,
          1.0,
          0.55 * strobe,
          0.7,
          0.65 + 0.35 * strobe,
        )
      }
    }

    // 5. Player starfighter(s) + continuous beam
    if (this.lives > 0) {
      const ships = this.getShipPositions()
      const py = toY(this.playerY)
      const invulnFlashSpeed = this.playerInvuln < 0.5 ? 55 : 85
      const invulnVisible =
        this.playerInvuln <= 0 || Math.floor(nowMs / invulnFlashSpeed) % 2 === 0

      for (const ship of ships) {
        const px = toX(ship.x)
        const sy = toY(ship.y)
        if (this.dodgeTimer > 0) {
          const flipProg = 1 - this.dodgeTimer / this.dodgeDuration
          const flipScaleX = Math.max(
            0.14,
            Math.abs(Math.cos(flipProg * Math.PI * 2)),
          )
          ctx.save()
          ctx.translate(px, sy)
          ctx.scale(flipScaleX, 1.08)
          this.drawBitmap(
            ctx,
            SPRITE_PLAYER,
            0,
            0,
            pxSize * 1.08,
            1.0,
            1.0,
            1.0,
            1,
          )
          ctx.restore()

          ctx.strokeStyle = 'rgba(200, 255, 255, 0.85)'
          ctx.lineWidth = Math.max(1.5, pxSize * 0.5)
          ctx.beginPath()
          ctx.ellipse(
            px,
            sy,
            pxSize * 7.5 * (0.4 + 0.6 * flipScaleX),
            pxSize * 5.2,
            0,
            0,
            Math.PI * 2,
          )
          ctx.stroke()
        } else if (invulnVisible) {
          const isFlashing = this.playerInvuln > 0
          ctx.save()
          ctx.translate(px, sy)
          if (Math.abs(this.bankAngle) > 0.005) {
            ctx.rotate(this.bankAngle)
          }
          this.drawBitmap(
            ctx,
            SPRITE_PLAYER,
            0,
            0,
            pxSize * 1.05,
            1.0,
            isFlashing ? 0.9 : 0.78,
            isFlashing
              ? 0.8
              : this.degaussCharge >= 100 || this.weapon !== 'twin'
                ? 0.92
                : 0.22,
            1,
          )
          ctx.restore()
        }

        if (this.beamActive && ship.y < 0.99) {
          const beamYStart = sy - pxSize * 4.5
          const pulse = 0.82 + 0.18 * Math.sin(nowMs * 0.04)
          const coreW = Math.max(4, unit * 0.011 * pulse)
          const auraW = coreW * 4.8

          const corridor = ctx.createLinearGradient(
            px - auraW * 0.5,
            0,
            px + auraW * 0.5,
            0,
          )
          corridor.addColorStop(0, 'rgba(0, 0, 0, 0)')
          corridor.addColorStop(0.5, `rgba(140, 255, 80, ${0.88 * pulse})`)
          corridor.addColorStop(1, 'rgba(0, 0, 0, 0)')
          ctx.fillStyle = corridor
          ctx.fillRect(px - auraW * 0.5, 0, auraW, Math.max(0, beamYStart))

          ctx.fillStyle = 'rgb(255, 240, 40)'
          ctx.fillRect(px - coreW * 0.5, 0, coreW, Math.max(0, beamYStart))

          const flareR = coreW * 2.5
          const flare = ctx.createRadialGradient(
            px,
            beamYStart,
            1,
            px,
            beamYStart,
            flareR,
          )
          flare.addColorStop(0, 'rgba(255, 255, 180, 1)')
          flare.addColorStop(1, 'rgba(0, 0, 0, 0)')
          ctx.fillStyle = flare
          ctx.beginPath()
          ctx.arc(px, beamYStart, flareR, 0, Math.PI * 2)
          ctx.fill()
        }
      }

      // Infinite energy shield bubble around player starfighter(s)
      if (this.hasShield) {
        const sx = toX(this.playerX)
        const sy = py
        const shieldRx = this.dualFighter ? pxSize * 16.5 : pxSize * 9.8
        const shieldRy = pxSize * 8.4
        const pulse = 0.78 + 0.22 * Math.sin(nowMs * 0.009)

        const sGrad = ctx.createRadialGradient(
          sx,
          sy,
          shieldRy * 0.55,
          sx,
          sy,
          shieldRx * 1.15,
        )
        sGrad.addColorStop(0, 'rgba(0, 0, 0, 0)')
        sGrad.addColorStop(0.75, `rgba(60, 210, 255, ${0.42 * pulse})`)
        sGrad.addColorStop(1, 'rgba(0, 0, 0, 0)')
        ctx.fillStyle = sGrad
        ctx.beginPath()
        ctx.ellipse(sx, sy, shieldRx * 1.15, shieldRy * 1.15, 0, 0, Math.PI * 2)
        ctx.fill()

        ctx.strokeStyle = `rgba(220, 255, 255, ${0.88 * pulse})`
        ctx.lineWidth = Math.max(1.6, pxSize * 0.55)
        ctx.beginPath()
        ctx.ellipse(sx, sy, shieldRx, shieldRy, 0, 0, Math.PI * 2)
        ctx.stroke()
      }

      // Overdrive Invincibility pulsing double aura around player starfighter(s)
      if (this.invincibleTimer > 0) {
        const sx = toX(this.playerX)
        const sy = py
        const fastPulse = 0.72 + 0.28 * Math.sin(nowMs * 0.028)
        const invRx =
          (this.dualFighter ? pxSize * 18.5 : pxSize * 11.2) *
          (0.94 + 0.08 * fastPulse)
        const invRy = pxSize * 9.6 * (0.94 + 0.08 * fastPulse)

        ctx.save()
        ctx.translate(sx, sy)
        ctx.strokeStyle = `rgba(255, 255, 200, ${0.92 * fastPulse})`
        ctx.lineWidth = Math.max(2, pxSize * 0.65)
        ctx.setLineDash([pxSize * 3.2, pxSize * 2.0])
        ctx.beginPath()
        ctx.ellipse(0, 0, invRx, invRy, 0, 0, Math.PI * 2)
        ctx.stroke()
        ctx.setLineDash([])
        ctx.restore()
      }

      // Magnet Pull rotating field arc around player starfighter(s)
      if (this.magnetTimer > 0) {
        const sx = toX(this.playerX)
        const sy = py
        const magR =
          (this.dualFighter ? pxSize * 20 : pxSize * 14) +
          Math.sin(nowMs * 0.012) * pxSize * 1.5
        ctx.save()
        ctx.translate(sx, sy)
        ctx.rotate(nowMs * 0.004)
        ctx.strokeStyle = 'rgba(130, 235, 255, 0.68)'
        ctx.lineWidth = Math.max(1.4, pxSize * 0.45)
        ctx.beginPath()
        ctx.arc(0, 0, magR, 0, Math.PI * 0.65)
        ctx.stroke()
        ctx.beginPath()
        ctx.arc(0, 0, magR, Math.PI, Math.PI * 1.65)
        ctx.stroke()
        ctx.restore()
      }

      // Diegetic inverted-controls flicker chevrons beside the ship while INVERT malus is active
      if (this.invertTimer > 0 && Math.floor(nowMs / 110) % 2 === 0) {
        const sx = toX(this.playerX)
        const sy = py
        const off = this.dualFighter ? pxSize * 17 : pxSize * 10.5
        const ch = pxSize * 2.8
        ctx.strokeStyle = 'rgba(255, 110, 255, 0.85)'
        ctx.lineWidth = Math.max(1.4, pxSize * 0.45)
        ctx.beginPath()
        // Left outward chevron
        ctx.moveTo(sx - off, sy - ch)
        ctx.lineTo(sx - off - ch, sy)
        ctx.lineTo(sx - off, sy + ch)
        // Right outward chevron
        ctx.moveTo(sx + off, sy - ch)
        ctx.lineTo(sx + off + ch, sy)
        ctx.lineTo(sx + off, sy + ch)
        ctx.stroke()
      }
    }

    // 6. Bullets (+ 4-corner lock-on aim reticles for launched rockets)
    for (const b of this.bullets) {
      if (!b.fromPlayer || b.kind !== 'rocket') continue
      let tx: number | null = null
      let ty: number | null = null
      let baseHalf = pxSize * 7.6
      if (b.targetEnemyId !== undefined) {
        const locked = this.enemies.find(
          (e) => e.id === b.targetEnemyId && e.alive,
        )
        if (locked) {
          tx = toX(locked.x)
          ty = toY(locked.y)
        }
      } else if (
        b.targetBoss &&
        this.boss.active &&
        this.boss.deathTimer <= 0
      ) {
        tx = toX(this.boss.x)
        ty = toY(this.boss.y)
        baseHalf = pxSize * 16.5
      }
      if (tx === null || ty === null) continue

      // Snaps tightly inward around the mob right as the rocket launches
      const snap = 1 - Math.min(1, b.age / 0.18)
      const pulse = 1 + 0.06 * Math.sin(nowMs * 0.024 + b.wobblePhase)
      const half = baseHalf * (1 + snap * 0.65) * pulse
      const arm = Math.max(4, half * 0.36)
      const reticleAlpha = 0.78 + 0.22 * Math.sin(nowMs * 0.035)

      ctx.strokeStyle = `rgba(255, 190, 255, ${reticleAlpha})`
      ctx.lineWidth = Math.max(1.5, pxSize * 0.52)
      ctx.beginPath()
      // Top-left corner
      ctx.moveTo(tx - half, ty - half + arm)
      ctx.lineTo(tx - half, ty - half)
      ctx.lineTo(tx - half + arm, ty - half)
      // Top-right corner
      ctx.moveTo(tx + half - arm, ty - half)
      ctx.lineTo(tx + half, ty - half)
      ctx.lineTo(tx + half, ty - half + arm)
      // Bottom-right corner
      ctx.moveTo(tx + half, ty + half - arm)
      ctx.lineTo(tx + half, ty + half)
      ctx.lineTo(tx + half - arm, ty + half)
      // Bottom-left corner
      ctx.moveTo(tx - half + arm, ty + half)
      ctx.lineTo(tx - half, ty + half)
      ctx.lineTo(tx - half, ty + half - arm)
      ctx.stroke()
    }

    const needleW = Math.max(2.4, unit * 0.0048)
    const needleH = Math.max(14, unit * 0.036)
    const orbR = Math.max(4.5, unit * 0.0115)

    for (const b of this.bullets) {
      const x = toX(b.x)
      const y = toY(b.y)

      if (b.fromPlayer) {
        if (b.kind === 'rocket') {
          // Animated heavy rocket rotated along its flight vector toward the locked mob
          const ignited = b.age >= 0.09
          const spd = Math.hypot(b.vx, b.vy)
          const speedRatio = Math.min(1, Math.max(0.25, spd / 1.65))
          const flicker = 0.78 + 0.28 * Math.sin(nowMs * 0.085 + b.wobblePhase)
          const flameLen =
            pxSize * (ignited ? 11.5 * speedRatio : 4.2) * flicker
          const flameW = pxSize * (ignited ? 3.2 : 2.0)
          const angle = Math.atan2(b.vx, -b.vy)

          ctx.save()
          ctx.translate(x, y)
          ctx.rotate(angle)

          // Booster exhaust halo (illuminates surrounding Bayer clouds)
          const haloR = pxSize * (ignited ? 11.5 : 6.5)
          const haloGrad = ctx.createRadialGradient(
            0,
            pxSize * 4.5,
            1,
            0,
            pxSize * 4.5,
            haloR,
          )
          haloGrad.addColorStop(
            0,
            `rgba(255, ${ignited ? 255 : 180}, 190, ${ignited ? 0.92 : 0.6})`,
          )
          haloGrad.addColorStop(1, 'rgba(0, 0, 0, 0)')
          ctx.fillStyle = haloGrad
          ctx.beginPath()
          ctx.arc(0, pxSize * 4.5, haloR, 0, Math.PI * 2)
          ctx.fill()

          // Tapered flickering thruster flame plume
          const flameGrad = ctx.createLinearGradient(
            0,
            pxSize * 3.8,
            0,
            pxSize * 3.8 + flameLen,
          )
          flameGrad.addColorStop(0, 'rgba(255, 255, 220, 1)')
          flameGrad.addColorStop(0.45, 'rgba(255, 195, 120, 0.9)')
          flameGrad.addColorStop(1, 'rgba(0, 140, 0, 0)')
          ctx.fillStyle = flameGrad
          ctx.beginPath()
          ctx.moveTo(-flameW * 0.6, pxSize * 3.8)
          ctx.lineTo(flameW * 0.6, pxSize * 3.8)
          ctx.lineTo(
            Math.sin(nowMs * 0.12 + b.wobblePhase) * pxSize * 0.9,
            pxSize * 3.8 + flameLen,
          )
          ctx.closePath()
          ctx.fill()

          // Crisp pixel-art rocket hull
          this.drawBitmap(
            ctx,
            SPRITE_ROCKET,
            0,
            0,
            pxSize * 0.95,
            1.0,
            0.55,
            0.78,
            1,
          )
          ctx.restore()
        } else {
          const tailGrad = ctx.createLinearGradient(
            x,
            y - needleH * 0.5,
            x,
            y + needleH * 1.15,
          )
          tailGrad.addColorStop(0, 'rgba(255, 220, 0, 1)')
          tailGrad.addColorStop(0.45, 'rgba(255, 190, 0, 0.85)')
          tailGrad.addColorStop(1, 'rgba(0, 180, 0, 0)')
          ctx.fillStyle = tailGrad
          ctx.fillRect(
            x - needleW * 0.5,
            y - needleH * 0.5,
            needleW,
            needleH * 1.65,
          )

          ctx.fillStyle = 'rgb(255, 255, 0)'
          ctx.fillRect(
            x - needleW * 0.75,
            y - needleH * 0.55,
            needleW * 1.5,
            needleW * 1.8,
          )
        }
      } else if (b.kind === 'splitter') {
        // Chunky pulsing splitter shell with warning ring (telegraphs upcoming split!)
        const pulse = 0.88 + 0.24 * Math.sin(b.wobblePhase * 1.4)
        const r = orbR * 1.38 * pulse

        const glowGrad = ctx.createRadialGradient(x, y, 1, x, y, r * 2.4)
        glowGrad.addColorStop(0, 'rgba(180, 210, 255, 0.95)')
        glowGrad.addColorStop(1, 'rgba(0, 0, 0, 0)')
        ctx.fillStyle = glowGrad
        ctx.beginPath()
        ctx.arc(x, y, r * 2.4, 0, Math.PI * 2)
        ctx.fill()

        ctx.strokeStyle = 'rgba(255, 220, 255, 0.82)'
        ctx.lineWidth = Math.max(1.3, pxSize * 0.42)
        ctx.beginPath()
        ctx.arc(x, y, r * 1.35, 0, Math.PI * 2)
        ctx.stroke()

        ctx.save()
        ctx.translate(x, y)
        ctx.rotate(-b.wobblePhase * 0.3)
        ctx.fillStyle = 'rgb(255, 150, 255)'
        ctx.beginPath()
        ctx.moveTo(0, -r)
        ctx.lineTo(r, 0)
        ctx.lineTo(0, r)
        ctx.lineTo(-r, 0)
        ctx.closePath()
        ctx.fill()
        ctx.restore()
      } else if (b.kind === 'splitOrb') {
        // Compact, high-contrast slow danmaku pellets (easy to read gaps in bullet-hell patterns)
        const r = orbR * 0.78
        const glowGrad = ctx.createRadialGradient(x, y, 0.5, x, y, r * 2.1)
        glowGrad.addColorStop(0, 'rgba(140, 175, 255, 0.85)')
        glowGrad.addColorStop(1, 'rgba(0, 0, 0, 0)')
        ctx.fillStyle = glowGrad
        ctx.beginPath()
        ctx.arc(x, y, r * 2.1, 0, Math.PI * 2)
        ctx.fill()

        ctx.fillStyle = 'rgb(255, 110, 255)'
        ctx.beginPath()
        ctx.arc(x, y, r, 0, Math.PI * 2)
        ctx.fill()
      } else {
        const pulse = 0.85 + 0.2 * Math.sin(b.wobblePhase)
        const r = orbR * pulse

        const glowGrad = ctx.createRadialGradient(x, y, 1, x, y, r * 2.3)
        glowGrad.addColorStop(0, 'rgba(120, 160, 255, 0.9)')
        glowGrad.addColorStop(1, 'rgba(0, 0, 0, 0)')
        ctx.fillStyle = glowGrad
        ctx.beginPath()
        ctx.arc(x, y, r * 2.3, 0, Math.PI * 2)
        ctx.fill()

        ctx.save()
        ctx.translate(x, y)
        ctx.rotate(b.wobblePhase * 0.25)
        ctx.fillStyle = 'rgb(255, 90, 255)'
        ctx.beginPath()
        ctx.moveTo(0, -r * 1.25)
        ctx.lineTo(r * 0.48, -r * 0.48)
        ctx.lineTo(r * 1.25, 0)
        ctx.lineTo(r * 0.48, r * 0.48)
        ctx.lineTo(0, r * 1.25)
        ctx.lineTo(-r * 0.48, r * 0.48)
        ctx.lineTo(-r * 1.25, 0)
        ctx.lineTo(-r * 0.48, -r * 0.48)
        ctx.closePath()
        ctx.fill()
        ctx.restore()
      }
    }

    // 7. Explosion & thruster puffs
    for (const p of this.puffs) {
      const k = 1 - p.age / p.life
      const x = toX(p.x)
      const y = toY(p.y)
      const r = p.radius * unit * (0.65 + (1 - k) * 1.35)
      const grad = ctx.createRadialGradient(x, y, 0, x, y, r)
      grad.addColorStop(
        0,
        `rgba(${Math.round(k * 215)}, ${Math.round(k * 255)}, ${Math.round(k * p.accent * 255)}, ${k * 0.88})`,
      )
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)')
      ctx.fillStyle = grad
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.fill()
    }

    // 8. Shock rings
    for (const ring of this.rings) {
      const progress = ring.age / ring.life
      const k = (1 - progress) * (1 - progress)
      const r = progress * ring.maxRadius * unit
      ctx.strokeStyle = `rgba(${Math.round(k * 220)}, ${Math.round(k * 255)}, ${Math.round(k * 255)}, ${k})`
      ctx.lineWidth = Math.max(2, unit * 0.012 * (1 - progress * 0.5))
      ctx.beginPath()
      ctx.arc(toX(ring.x), toY(ring.y), Math.max(1, r), 0, Math.PI * 2)
      ctx.stroke()
    }

    // Floating popups are rendered cleanly at full resolution in SpaceInvadersOverlay.tsx
  }
}

export const spaceInvaders = new GalagaEngine()
