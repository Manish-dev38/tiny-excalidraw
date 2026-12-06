import type { Point } from '../core/types'

export interface Viewport {
  /** Screen-space translation of the scene origin, in px. */
  x: number
  y: number
  zoom: number
}

export const MIN_ZOOM = 0.1
export const MAX_ZOOM = 4

/** Scene-space bounding box, compatible with `BBox` from core/geometry. */
export interface Bounds {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

export function clampZoom(zoom: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom))
}

/**
 * Viewport that centres `bounds` in a `width`×`height` canvas with `padding`
 * screen pixels around it, clamped to the normal zoom range.
 */
export function fitViewport(
  bounds: Bounds,
  width: number,
  height: number,
  padding = 40,
): Viewport {
  const w = Math.max(0, bounds.maxX - bounds.minX)
  const h = Math.max(0, bounds.maxY - bounds.minY)
  const availableW = Math.max(1, width - padding * 2)
  const availableH = Math.max(1, height - padding * 2)
  const zoom = clampZoom(
    Math.min(availableW / (w || 1), availableH / (h || 1)),
  )
  return {
    zoom,
    x: (width - w * zoom) / 2 - bounds.minX * zoom,
    y: (height - h * zoom) / 2 - bounds.minY * zoom,
  }
}

export function sceneToScreen(vp: Viewport, p: Point): Point {
  return { x: p.x * vp.zoom + vp.x, y: p.y * vp.zoom + vp.y }
}

export function screenToScene(vp: Viewport, p: Point): Point {
  return { x: (p.x - vp.x) / vp.zoom, y: (p.y - vp.y) / vp.zoom }
}

/**
 * Zoom by `factor` keeping the scene point currently under screen point `c`
 * fixed on screen.
 */
export function zoomAt(vp: Viewport, c: Point, factor: number): Viewport {
  const zoom = clampZoom(vp.zoom * factor)
  const k = zoom / vp.zoom
  return {
    zoom,
    x: c.x - (c.x - vp.x) * k,
    y: c.y - (c.y - vp.y) * k,
  }
}

export function panBy(vp: Viewport, dx: number, dy: number): Viewport {
  return { x: vp.x + dx, y: vp.y + dy, zoom: vp.zoom }
}
