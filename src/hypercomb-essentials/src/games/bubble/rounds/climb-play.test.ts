import { INTRO_TIME, STEP, TIDE_CLEAR_ROWS, TIDE_DELAY, TILE, WALK_SPEED } from '../engine/constants.js'
import { BubbleGame } from '../engine/game.js'
import { boxBottom, boxCenterX, clamp } from '../engine/geometry.js'
import { updatePlayer } from '../engine/player.js'
import { IDLE_INPUT, type Box, type Difficulty, type PlayerInput, type PlayerState, type World } from '../engine/types.js'
import { hopOf, standableSpans, spanRoute, type CellKind, type RoundDefinition, type Span } from './round-format.js'

const MAX_HOP_STEPS = 120
const MAX_ROUTE_STEPS = 300
const POSITION_EPSILON = WALK_SPEED * STEP / 2

function activeTerrain(world: World): CellKind[][] {
  return world.round.cells.map((row, y) => row.map((_, x) => world.terrain.cell(x, y)))
}

function onSpan(bee: PlayerState, span: Span): boolean {
  const x = boxCenterX(bee.body)
  return bee.grounded && Math.abs(boxBottom(bee.body) - span.row * TILE) < POSITION_EPSILON
    && x >= span.from * TILE && x <= (span.to + 1) * TILE
}

function spanUnder(spans: readonly Span[], box: Box): Span | undefined {
  return spans.find(span => Math.abs(boxBottom(box) - span.row * TILE) <= TILE / 2
    && (span.to + 1) * TILE >= box.x && span.from * TILE <= box.x + box.w)
}

function aimAt(bee: PlayerState, x: number, jump = false): PlayerInput {
  const delta = x - boxCenterX(bee.body)
  return { ...IDLE_INPUT, left: delta < -POSITION_EPSILON, right: delta > POSITION_EPSILON, jump }
}

function spanX(span: Span, x: number): number {
  return clamp(x, (span.from + 0.5) * TILE, (span.to + 0.5) * TILE)
}

function label(span: Span): string {
  return [span.row, span.from, span.to].join('/')
}

/** Find an input sequence with the game's actual body physics. Only the
 *  successful candidate is replayed through BubbleGame and its goal rules. */
function planHop(world: World, bee: PlayerState, cells: CellKind[][], from: Span, to: Span): PlayerInput[] | null {
  const launch = hopOf(cells, from, to)
  if (!launch) return null
  const here = boxCenterX(bee.body)
  const nearest = spanX(launch, spanX(to, here))
  const middle = (launch.from + launch.to + 1) * TILE / 2
  const end = spanX(to, nearest)
  const crossesGap = to.from > from.to || to.to < from.from
  const departing = to.row > from.row && !crossesGap
    ? [(from.from - 1) * TILE, (from.to + 2) * TILE]
    : [end]
  const jumps = to.row === from.row ? [false, true] : [to.row < from.row]

  for (const start of new Set([nearest, middle, spanX(launch, here)])) {
    for (const go of departing) {
      for (const jump of jumps) {
        const model = structuredClone(bee)
        const copy: World = { ...world, players: [model], events: [] }
        const inputs: PlayerInput[] = []
        const move = (input: PlayerInput) => {
          inputs.push(input)
          updatePlayer(copy, model, input, STEP)
        }
        while (Math.abs(boxCenterX(model.body) - start) > POSITION_EPSILON && inputs.length < MAX_HOP_STEPS) {
          move(aimAt(model, start))
          if (!model.grounded) break
        }
        if (inputs.length >= MAX_HOP_STEPS) continue
        if (jump && model.heldJump) move(IDLE_INPUT)
        const first = inputs.length
        for (let index = 0; index < MAX_HOP_STEPS; index++) {
          const goal = model.grounded && to.row > from.row ? go : end
          move(aimAt(model, goal, jump && inputs.length === first))
          if (onSpan(model, to)) return inputs
        }
      }
    }
  }
  return null
}

function targets(world: World): Box[] {
  const climb = world.climb!
  if (climb.goal === 'keys' && !climb.doorOpen) return climb.keys.filter((_, i) => !climb.keysTaken[i])
  if (climb.goal === 'levers' && climb.leversPulled.some(pulled => !pulled)) {
    return climb.levers.filter((_, i) => !climb.leversPulled[i])
  }
  if (climb.jar && climb.jar.holder === -1) return [climb.jar.body]
  return [climb.door]
}

export interface ClimbTrial {
  readonly faults: string[]
  readonly seconds: number
  readonly closestTideRows: number | null
}

/** Drive a single perkless bee across the climb using regular frame inputs. */
export function playClimb(round: RoundDefinition, difficulty: Difficulty = 'normal'): ClimbTrial {
  const game = new BubbleGame({ rounds: [round], seed: 1 })
  game.start(1, 0, { difficulty })
  for (let step = 0; step <= Math.ceil(INTRO_TIME / STEP) && game.state === 'intro'; step++) game.step([IDLE_INPUT])

  const world = game.world
  const bee = game.players[0]
  const climb = world.climb
  const faults: string[] = []
  let closestTideRows: number | null = null
  const result = (): ClimbTrial => ({ faults, seconds: world.playTime, closestTideRows })
  if (!climb || game.state !== 'playing') {
    faults.push(round.id + ' could not start as a goal climb')
    return result()
  }

  world.enemies = []
  world.powerUpDone = true
  world.letterTimer = Infinity
  world.specialTimer = Infinity
  // The bot measures layout traversal, with no pests or chase hazards.
  world.hurry.nextChaser = Infinity

  function drive(input: PlayerInput): boolean {
    game.step([input])
    if (climb?.goal === 'tide' && world.playTime > TIDE_DELAY) {
      const gap = (climb.tide - boxBottom(bee.body)) / TILE
      closestTideRows = Math.min(closestTideRows ?? Infinity, gap)
      if (gap < TIDE_CLEAR_ROWS) faults.push('the bee got within ' + gap.toFixed(2) + ' rows of the tide')
    }
    if (bee.phase !== 'playing' && !faults.length) faults.push('the bee lost a life')
    return faults.length === 0 && game.state === 'playing'
  }

  for (let step = 0; step < MAX_ROUTE_STEPS; step++) {
    const cells = activeTerrain(world)
    const spans = standableSpans(cells)
    const from = spans.find(span => onSpan(bee, span))
    if (!from) {
      if (drive(IDLE_INPUT)) continue
      break
    }

    const routes = targets(world).flatMap(target => {
      const landing = spanUnder(spans, target)
      const route = landing && spanRoute(cells, from, landing)
      return route ? [{ target, route }] : []
    }).sort((a, b) => a.route.length - b.route.length
      || Math.abs(boxCenterX(a.target) - boxCenterX(bee.body)) - Math.abs(boxCenterX(b.target) - boxCenterX(bee.body)))
    const chosen = routes[0]
    if (!chosen) {
      faults.push('no route to an unfinished goal from ' + label(from))
      break
    }

    const next = chosen.route[1]
    if (!next) {
      if (drive(aimAt(bee, boxCenterX(chosen.target)))) continue
      break
    }
    const inputs = planHop(world, bee, cells, from, next)
    if (!inputs) {
      faults.push('could not land the hop from ' + label(from) + ' to ' + label(next))
      break
    }
    for (const input of inputs) {
      if (!drive(input)) break
    }
    if (faults.length || world.climb?.entered !== -1) break
    if (!onSpan(bee, next)) {
      faults.push('missed the landing from ' + label(from) + ' to ' + label(next))
      break
    }
  }
  if (!faults.length && climb.entered === -1) faults.push('the bee did not enter the door')
  return result()
}

export function checkClimb(round: RoundDefinition, options: { difficulty?: Difficulty } = {}): string[] {
  return playClimb(round, options.difficulty).faults
}
