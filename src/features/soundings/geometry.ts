import { millis } from '../../shared/data'
import type { Passage, Waypoint } from './model'

export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export interface XY {
  x: number
  y: number
}
export const distance = (a: XY, b: XY) => Math.hypot(a.x - b.x, a.y - b.y)
// Local equirectangular projection in km, north up, same scale on both axes throughout.
const km = (Math.PI * 6371) / 180,
  parallel = Math.cos((39.36 * Math.PI) / 180)
export const project = (lon: number, lat: number) => ({
  x: (lon + 165.7) * km * parallel,
  y: (39.5 - lat) * km,
})
const center = (p: XY[]) => ({
  x: p.reduce((a, b) => a + b.x, 0) / p.length,
  y: p.reduce((a, b) => a + b.y, 0) / p.length,
})
const bound = (p: XY[]) => {
  const x = p.map((z) => z.x),
    y = p.map((z) => z.y)
  const l = Math.min(...x),
    r = Math.max(...x),
    t = Math.min(...y),
    b = Math.max(...y)
  return { w: r - l, h: b - t, x: (l + r) / 2, y: (t + b) / 2 }
}
export interface Screen {
  w: number
  h: number
}
export const isCompact = (w: number) => w < 715
export const margin = (w: number) => clamp(w * 0.041, 16, 76)
export const headerY = (h: number, a: number) => h * lerp(0.56, 0.448, a)
export interface GroundPoint extends XY {
  point: Waypoint
  group: number
  lane: number
}
export function chartPositions(trip: Passage) {
  const marks: GroundPoint[] = trip.moments.flatMap((g, group) =>
    g.points.map((p, k) => ({
      ...project(p.lon, p.lat),
      point: p,
      group,
      lane: k - (g.points.length - 1) / 2,
    })),
  )
  const bounds = bound(marks)
  const targets = trip.moments.map((_, i) => {
    const selected = marks.filter((m) => m.group === i)
    const site = center(selected)
    const adjacent = marks.filter((m) => distance(m, site) < 2.25 || m.group === i)
    const aim = center(adjacent)
    const span = Math.max(...adjacent.map((m) => distance(m, aim)))
    // A local magnifier is useful only for nearby locations; a tie can also span two islands.
    const lensKm =
      span < 3 && Math.max(bounds.w, bounds.h) > 4 && (adjacent.length > 1 || marks.length > 1)
        ? Math.max(adjacent.length > 1 ? 0.31 : 0.78, span * 1.25)
        : 0
    return { site, lensKm, aim }
  })
  return { bounds, marks, targets }
}
export type Positions = ReturnType<typeof chartPositions>
export interface Camera {
  x: number
  y: number
  k: number
}
export function screenPoint(cam: Camera, p: XY): XY {
  return { x: cam.x + cam.k * p.x, y: cam.y + cam.k * p.y }
}
export function chartCameras({ w, h }: Screen, positions: Positions) {
  const compact = isCompact(w)
  const { marks, targets, bounds: b } = positions
  const maxScale = Math.min(
    (w * (compact ? 0.455 : 0.504)) / Math.max(0.1, b.w),
    (h * 0.414) / Math.max(0.1, b.h),
    h * 0.169,
  )
  const upperRight = w <= 540 ? w + 2 : w - margin(w) - clamp(w * 0.29, w >= 715 ? 224 : 182, 392) - 16
  const belowCalendar = h * 0.044 + clamp(h * 0.083, 52, 76) + 83
  const radius = Math.min(w * 0.133, h * 0.182)
  const minX = w * (w < 480 ? 0.47 : compact ? 0.386 : 0.321)
  const maxX = w - margin(w) * 0.63,
    minY = 12,
    maxY = h * 0.599 - 4
  const openScale = Math.min(
    (w * (compact ? 0.29 : 0.319)) / Math.max(0.1, b.w),
    (h * 0.228) / Math.max(0.1, b.h),
    h * 0.142,
  )
  const open: Camera = {
    x: (compact ? 0.485 : 0.506) * w - openScale * b.x,
    y: h * 0.162 - openScale * b.y,
    k: openScale,
  }
  const frames = targets.map(({ aim, lensKm }) => {
    // Translate every mark together. Compare permissible camera positions rather
    // than shifting a pin or bending geography to avoid legends.
    const hasLens = !!lensKm && maxScale * lensKm < radius * 0.84
    type Choice = { x: number; y: number; k: number; radius: number; score: number }
    let best: Choice | undefined
    const sizes = hasLens ? [radius, radius * 0.86, radius * 0.71, radius * 0.54, 0] : [0]
    for (const r of sizes) {
      for (let i = 0; i < 22; i++) {
        const ratio = 1 - i * 0.038
        const k = maxScale * ratio
        if (r && k * lensKm >= r * 0.89) continue
        const locations = marks.filter((p) => !r || distance(p, aim) > lensKm)
        if (r && locations.some((m) => distance(m, aim) * k < r + 7)) continue
        const checks = locations.map((p) => ({ dx: (p.x - aim.x) * k, dy: (p.y - aim.y) * k, r: 6 }))
        checks.push({ dx: 0, dy: 0, r })
        const x0 = Math.max(...checks.map((p) => minX - p.dx + p.r))
        const x1 = Math.min(...checks.map((p) => maxX - p.dx - p.r))
        const y1 = Math.min(...checks.map((p) => maxY - p.dy - p.r))
        if (x1 < x0) continue
        const desiredX = clamp(w * (compact ? 0.669 : 0.623) + (aim.x - b.x) * k * 0.52, x0, x1)
        const desiredY = h * 0.29 + (aim.y - b.y) * k * 0.58
        const cuts = [desiredX, x0, ...checks.map((p) => upperRight - p.dx - p.r - 1)]
        for (const x of cuts) {
          if (x < x0 || x > x1) continue
          const y0 = Math.max(
            ...checks.map((p) => (x + p.dx + p.r < upperRight ? minY : belowCalendar) - p.dy + p.r),
          )
          if (y1 < y0) continue
          const y = clamp(desiredY, y0, y1)
          const score =
            ratio + (r / radius) * 0.82 - Math.hypot((x - desiredX) / w, (y - desiredY) / h) * 0.54
          if (!best || score > best.score) best = { x: x - aim.x * k, y: y - aim.y * k, k, radius: r, score }
        }
        if (best && best.score > ratio + (r / radius) * 0.82 - 0.03) break
      }
    }
    const frame = best ?? { ...open, radius: 0, score: 0 }
    const inset =
      frame.radius || !hasLens
        ? null
        : freeInset({ w, h }, frame, marks, aim, lensKm, {
            left: minX,
            right: maxX,
            top: minY,
            bottom: maxY,
            calendarX: upperRight,
            calendarY: belowCalendar,
            radius,
          })
    return { ...frame, inset, radius: inset?.r ?? frame.radius }
  })
  return { open, frames }
}
// For inter-island trips a lens at the original site can hide other real pins.
// Move the magnified window into free water, never the geographic points underneath.
function freeInset(
  screen: Screen,
  cam: Camera,
  marks: GroundPoint[],
  aim: XY,
  km: number,
  box: {
    left: number
    right: number
    top: number
    bottom: number
    calendarX: number
    calendarY: number
    radius: number
  },
) {
  if (marks.filter((p) => distance(p, aim) <= km).length < 2) return null
  const origin = screenPoint(cam, aim)
  const projected = marks.map((p) => screenPoint(cam, p))
  for (const r of [box.radius, box.radius * 0.8, box.radius * 0.64]) {
    if (r < km * cam.k * 1.4) continue
    let best: { x: number; y: number; r: number; cost: number } | undefined
    for (let row = 0; row <= 6; row++)
      for (let col = 0; col <= 12; col++) {
        const p = {
          x: lerp(box.left + r, box.right - r, col / 12),
          y: lerp(box.top + r, box.bottom - r, row / 6),
        }
        if (p.x + r > box.calendarX && p.y - r < box.calendarY) continue
        if (projected.some((q) => distance(p, q) < r + 9)) continue
        const dist = distance(origin, p)
        if (dist < r + km * cam.k + 12) continue
        const cost = dist + Math.abs(p.y - origin.y) * 0.28 + Math.abs(p.x - screen.w * 0.5) * 0.13
        if (!best || cost < best.cost) best = { ...p, r, cost }
      }
    if (best) return best
  }
  return null
}
export function mapScene(
  plan: ReturnType<typeof chartCameras>,
  positions: Positions,
  active: number,
  weights: number[],
  a: number,
  flight?: { start: Camera; progress: number },
) {
  const { marks, targets } = positions
  const { frames, open } = plan
  const blend = (key: keyof Camera) =>
    lerp(
      frames.reduce((sum, c, i) => sum + c[key] * weights[i], 0),
      open[key],
      a,
    )
  const goal = { x: blend('x'), y: blend('y'), k: blend('k') }
  const camera = flight
    ? {
        x: lerp(flight.start.x, goal.x, flight.progress),
        y: lerp(flight.start.y, goal.y, flight.progress),
        k: lerp(flight.start.k, goal.k, flight.progress),
      }
    : goal
  // A lens closes at its old coordinate before a different one opens. Keep
  // magnification in place when two instants share a local cluster.
  const dominant = weights.reduce((best, n, i) => (n > weights[best] ? i : best), active)
  const selected = targets[dominant]
  const origin = screenPoint(camera, selected.aim)
  const { inset, radius: baseR } = frames[dominant]
  const share = targets.reduce(
    (sum, t, i) =>
      sum + (t.lensKm === selected.lensKm && distance(t.aim, selected.aim) < 1e-7 ? weights[i] : 0),
    0,
  )
  const phase = baseR
    ? clamp((share - 0.5) * 2, 0, 1) *
      clamp(1 - a * 1.66, 0, 1) *
      clamp(((flight?.progress ?? 1) - 0.54) / 0.46, 0, 1)
    : 0
  const anchor = inset ? { x: lerp(origin.x, inset.x, phase), y: lerp(origin.y, inset.y, phase) } : origin
  const zoom = baseR ? lerp(camera.k, baseR / selected.lensKm, phase) : camera.k
  const lens = { x: anchor.x - zoom * selected.aim.x, y: anchor.y - zoom * selected.aim.y, k: zoom }
  const r = baseR * phase
  const pins = marks.map((m) => {
    const inLens = baseR > 0 && distance(m, selected.aim) <= selected.lensKm
    const xy = screenPoint(inLens ? lens : camera, m)
    return { ...m, ...xy, weight: weights[m.group] }
  })
  const target = inset && phase > 0.01 ? { ...origin, radius: selected.lensKm * camera.k } : undefined
  return { camera, anchor, r, lens, pins, phase, target }
}
export type MapScene = ReturnType<typeof mapScene>

export function timeGeometry(screen: Screen, trip: Passage, a: number) {
  const { w, h } = screen,
    compact = isCompact(w)
  const moments = trip.moments
  const largest = Math.max(...moments.map((g) => g.points.length))
  const widthWeight = clamp((w - 566) / 152, 0, 1)
  const pitch = lerp(Math.min(12, w * 0.027), lerp(16, 20, a), widthWeight)
  const side = Math.max(((largest - 1) * pitch) / 2 + 8, lerp(21, 27, widthWeight))
  const collapsed = lerp(Math.max(88, w * 0.217), Math.max(142, w * 0.174), widthWeight)
  const spread = lerp(collapsed, w * 0.479, widthWeight)
  const left = lerp(collapsed, spread, a)
  const right = w - margin(w) - side
  const start = left + side
  const minSpan = right - spread - side
  const multiple = moments.length > 1
  // Use actual elapsed minutes, including the date. When glyphs would overlap,
  // use clearly labelled ordinal time groups across both open and closed positions.
  const ordinal =
    multiple &&
    moments.slice(1).some((group, i) => {
      const need =
        (group.points.length + moments[i].points.length - 2) * (compact ? 6 : 10) + (compact ? 21 : 30)
      return (group.fraction - moments[i].fraction) * minSpan < need
    })
  const n = trip.points.length,
    g = moments.length
  const gap = Math.min(pitch, (right - start) / Math.max(1, n + g - 2))
  const free = (right - start - gap * (n - g)) / Math.max(1, g - 1)
  let offset = 0
  const stamps = moments.map((m, i) => {
    const half = ((m.points.length - 1) * gap) / 2
    const target = ordinal ? start + i * free + offset + half : lerp(start, right, m.fraction)
    offset += half * 2
    return { time: m.time, x: target, half, day: m.day, group: i }
  })
  const curve = (x: number) => {
    const t = clamp((x - left) / (right + side - left), 0, 1)
    return 4 * t * (1 - t)
  }
  const bow = h * lerp(0.037, 0.02, a)
  const row = (index: number) => h * (lerp(0.656, 0.535, a) + index * lerp(0.068, 0.1285, a))
  const y = (index: number, x: number) => row(index) - bow * curve(x)
  const base = (x: number) => h * 0.851 - bow * curve(x)
  const end = right + side
  const path = (index: number) =>
    'M' +
    left +
    ',' +
    row(index) +
    'Q' +
    (left + end) / 2 +
    ',' +
    (row(index) - 2 * bow) +
    ' ' +
    end +
    ',' +
    row(index)
  const ticks: XY[] = []
  if (!ordinal && multiple) {
    const t0 = millis(moments[0].time),
      t1 = millis(moments.at(-1)!.time)
    const unit =
      [1, 5, 10, 15, 30, 60, 120].find((m) => (m * 60000 * (right - start)) / (t1 - t0) >= 8) ?? 180
    const step = unit * 60000
    for (let t = Math.ceil(t0 / step) * step; t < t1; t += step) {
      const x = lerp(start, right, (t - t0) / (t1 - t0))
      if (stamps.every((v) => Math.abs(v.x - x) > 4)) ticks.push({ x, y: t % 3600000 ? 3 : 8 })
    }
  }
  const labelSpacing = compact ? (w < 365 ? 36 : 40) : 50
  // Close neighbouring times alternate between two text baselines. The additional
  // width is reserved from both ends so the last label never runs into the frame.
  const stagger = stamps.some((p, i) => i > 0 && p.x - stamps[i - 1].x < labelSpacing)
  const laneEnd = [0, 0]
  const labels = stamps.map((p, i) => {
    const lane = stagger ? i % 2 : 0
    const rest = Math.floor((stamps.length - i - 1) / (stagger ? 2 : 1))
    const x = clamp(p.x, laneEnd[lane] + labelSpacing, w - labelSpacing * 0.58 - rest * labelSpacing)
    laneEnd[lane] = x
    const y = stagger ? h * 0.851 + 23 + lane * (compact ? 22 : 26) : base(p.x) + 26
    return { ...p, xShown: x, yShown: y, lane }
  })
  return { stamps, labels, stagger, ticks, path, ordinal, left, end, right, gap, base, row, y }
}
