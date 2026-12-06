import { describe, expect, it } from 'vitest'
import {
  clampZoom,
  fitViewport,
  panBy,
  sceneToScreen,
  screenToScene,
  zoomAt,
} from './viewport'

describe('sceneToScreen / screenToScene', () => {
  it('are inverses of each other', () => {
    const vp = { x: 120, y: -40, zoom: 1.5 }
    const p = { x: 37, y: 82 }
    expect(screenToScene(vp, sceneToScreen(vp, p))).toEqual(p)
  })
  it('identity viewport maps 1:1', () => {
    const vp = { x: 0, y: 0, zoom: 1 }
    expect(sceneToScreen(vp, { x: 10, y: 20 })).toEqual({ x: 10, y: 20 })
  })
})

describe('zoomAt', () => {
  it('keeps the anchor scene point fixed on screen', () => {
    const vp = { x: 50, y: 50, zoom: 1 }
    const anchor = { x: 300, y: 200 }
    const next = zoomAt(vp, anchor, 2)
    expect(sceneToScreen(next, screenToScene(vp, anchor))).toEqual(anchor)
  })
  it('respects zoom bounds', () => {
    const vp = { x: 0, y: 0, zoom: 1 }
    expect(zoomAt(vp, { x: 0, y: 0 }, 100).zoom).toBe(4)
    expect(zoomAt(vp, { x: 0, y: 0 }, 0.001).zoom).toBe(0.1)
  })
})

describe('panBy', () => {
  it('shifts the viewport translation', () => {
    const vp = { x: 0, y: 0, zoom: 1 }
    expect(panBy(vp, 15, -9)).toEqual({ x: 15, y: -9, zoom: 1 })
  })
})

describe('clampZoom', () => {
  it('clamps to the allowed range', () => {
    expect(clampZoom(0.01)).toBe(0.1)
    expect(clampZoom(4)).toBe(4)
    expect(clampZoom(9)).toBe(4)
    expect(clampZoom(1)).toBe(1)
  })
})

describe('fitViewport', () => {
  it('centres the bounds inside the padding', () => {
    const bounds = { minX: 100, minY: 200, maxX: 300, maxY: 560 }
    const vp = fitViewport(bounds, 1000, 800, 40)
    const topLeft = sceneToScreen(vp, { x: bounds.minX, y: bounds.minY })
    const bottomRight = sceneToScreen(vp, { x: bounds.maxX, y: bounds.maxY })

    expect(vp.zoom).toBe(2)
    expect(topLeft).toEqual({ x: 300, y: 40 })
    expect(bottomRight).toEqual({ x: 700, y: 760 })
    expect(1000 - bottomRight.x).toBe(topLeft.x)
    expect(800 - bottomRight.y).toBe(topLeft.y)
  })

  it('fits the constraining axis when the board is tall', () => {
    const bounds = { minX: 0, minY: 0, maxX: 100, maxY: 1000 }
    const vp = fitViewport(bounds, 1000, 720, 40)
    // Height is the constraint: (720 - 80) / 1000 = 0.64.
    expect(vp.zoom).toBeCloseTo(0.64)
    expect(sceneToScreen(vp, { x: 0, y: 0 }).y).toBeCloseTo(40)
  })

  it('clamps very large and very small boards to the zoom range', () => {
    expect(fitViewport({ minX: 0, minY: 0, maxX: 1, maxY: 1 }, 1000, 800).zoom).toBe(4)
    expect(
      fitViewport({ minX: 0, minY: 0, maxX: 100000, maxY: 100000 }, 1000, 800).zoom,
    ).toBe(0.1)
  })

  it('does not divide by zero for a single-point bounds', () => {
    const vp = fitViewport({ minX: 7, minY: 9, maxX: 7, maxY: 9 }, 1000, 800)
    expect(vp.zoom).toBe(4)
    expect(sceneToScreen(vp, { x: 7, y: 9 })).toEqual({ x: 500, y: 400 })
  })
})
