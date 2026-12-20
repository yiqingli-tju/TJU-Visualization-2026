<script setup lang="ts">
import { onMounted, ref, watchPostEffect } from 'vue'
import { basemap } from '../../shared/data'
import network from '../../../data/clean/roads.json'
import { project, type Camera, type MapScene, type Screen, lerp } from './geometry'
const props = defineProps<{ scene: MapScene; screen: Screen; amount: number; night: boolean }>()
const canvas = ref<HTMLCanvasElement>()
let land: Path2D, road: Path2D
const nodes = network.nodes.map(([, lon, lat]) => project(+lon, +lat))
onMounted(() => {
  land = new Path2D()
  for (const f of basemap.features) {
    if (f.properties.kind !== 'Island' || f.geometry.type !== 'Polygon') continue
    for (const ring of f.geometry.coordinates) {
      ring.forEach(([lon, lat], i) => {
        const { x, y } = project(lon, lat)
        if (!i) land.moveTo(x, y)
        else land.lineTo(x, y)
      })
      land.closePath()
    }
  }
  road = new Path2D()
  for (const [from, to] of network.links) {
    const start = nodes[from],
      end = nodes[to]
    road.moveTo(start.x, start.y)
    road.lineTo(end.x, end.y)
  }
  draw()
})
function draw() {
  const { scene, screen, amount, night } = props
  const c = canvas.value,
    ctx = c?.getContext('2d')
  if (!c || !ctx || !land) return
  const { w, h } = screen
  const ratio = Math.min(2, window.devicePixelRatio || 1)
  if (c.width !== Math.round(w * ratio) || c.height !== Math.round(h * ratio)) {
    c.width = Math.round(w * ratio)
    c.height = Math.round(h * ratio)
  }
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
  ctx.clearRect(0, 0, w, h)
  function drawMap(context: CanvasRenderingContext2D, view: Camera, zoom: boolean) {
    const { x, y, k } = view
    context.save()
    context.translate(x, y)
    context.scale(k, k)
    context.fillStyle = night ? (zoom ? '#1b303c' : '#14232e') : zoom ? '#bccfc9' : '#d9e0d7'
    context.fill(land, 'evenodd')
    context.lineJoin = 'round'
    context.strokeStyle = night ? (zoom ? '#9fb8c6' : '#728898') : '#789188'
    context.lineWidth = (zoom ? 1.15 : 1.03) / k
    context.stroke(land)
    context.strokeStyle = night ? (zoom ? '#91b8c59f' : '#a6c6d475') : zoom ? '#537871ba' : '#567a7359'
    context.lineWidth = (zoom ? 0.93 : 0.72) / k
    context.stroke(road)
    context.fillStyle = night ? (zoom ? '#d6e8e9cd' : '#d2e3ee8a') : '#33524f95'
    const size = (zoom ? 2.3 : k > 25 ? 1.8 : 1.04) / k
    for (const p of nodes) {
      const px = x + k * p.x,
        py = y + k * p.y
      if (px < 0 || py < 0 || px > w || py > h) continue
      if (zoom && Math.hypot(px - scene.anchor.x, py - scene.anchor.y) > scene.r + 2) continue
      context.fillRect(p.x - size / 2, p.y - size / 2, size, size)
    }
    context.restore()
  }
  drawMap(ctx, scene.camera, false)
  // Only modulate the existing basemap for label contrast.
  ctx.globalCompositeOperation = 'destination-in'
  const fade = ctx.createLinearGradient(0, 0, 0, h)
  fade.addColorStop(0, '#0001')
  fade.addColorStop(0.12, '#000')
  fade.addColorStop(lerp(0.475, 0.22, amount), '#000')
  fade.addColorStop(lerp(0.69, 0.4, amount), '#0000')
  ctx.fillStyle = fade
  ctx.fillRect(0, 0, w, h)
  const sides = ctx.createLinearGradient(0, 0, w, 0)
  sides.addColorStop(0, '#0000')
  sides.addColorStop(0.19, '#0003')
  sides.addColorStop(0.37, '#000')
  sides.addColorStop(0.92, '#000')
  sides.addColorStop(1, '#0005')
  ctx.fillStyle = sides
  ctx.fillRect(0, 0, w, h)
  ctx.globalCompositeOperation = 'source-over'
  if (scene.r > 1) {
    ctx.save()
    ctx.globalAlpha = scene.phase
    if (scene.target) {
      const { x, y, radius } = scene.target
      ctx.save()
      ctx.strokeStyle = night ? '#b7ced4' : '#456a65'
      ctx.beginPath()
      ctx.arc(x, y, radius, 0, Math.PI * 2)
      ctx.stroke()
      ctx.beginPath()
      const direction = Math.atan2(scene.anchor.y - y, scene.anchor.x - x)
      ctx.moveTo(x + radius * Math.cos(direction), y + radius * Math.sin(direction))
      ctx.lineTo(scene.anchor.x, scene.anchor.y)
      ctx.setLineDash([3, 3])
      ctx.stroke()
      ctx.restore()
    }
    ctx.beginPath()
    ctx.arc(scene.anchor.x, scene.anchor.y, scene.r, 0, Math.PI * 2)
    ctx.fillStyle = night ? '#081019' : '#f1f1e9'
    ctx.fill()
    ctx.save()
    ctx.clip()
    drawMap(ctx, scene.lens, true)
    ctx.restore()
    ctx.strokeStyle = night ? '#b7ced4' : '#456a65'
    ctx.lineWidth = 1
    ctx.stroke()
    ctx.restore()
  }
}
watchPostEffect(draw)
</script>
<template>
  <canvas ref="canvas" class="waterfront" aria-hidden="true" />
</template>
<style scoped>
.waterfront {
  width: 100%;
  height: 100%;
  position: absolute;
  inset: 0;
  pointer-events: none;
}
</style>
