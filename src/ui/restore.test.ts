import { describe, expect, it } from 'vitest'
import { restoreStoredBoard } from './restore'

describe('restoreStoredBoard', () => {
  it('restores a valid stored scene', () => {
    const result = restoreStoredBoard(
      JSON.stringify({
        elements: [
          {
            id: 'el-1',
            type: 'rectangle',
            x: 10,
            y: 20,
            width: 30,
            height: 40,
            strokeColor: '#fff',
            background: 'transparent',
            strokeWidth: 2,
            dashed: false,
          },
        ],
      }),
    )

    expect(result.error).toBeNull()
    expect(result.scene?.elements).toHaveLength(1)
    expect(result.scene?.elements[0].id).toBe('el-1')
  })

  it('never returns an empty scene for damaged JSON', () => {
    const result = restoreStoredBoard('{ not json')

    expect(result.scene).toBeNull()
    expect(result.error).toContain('damaged')
  })

  it('never returns an empty scene for an invalid shape', () => {
    const result = restoreStoredBoard(JSON.stringify({ elements: [{ id: 'x' }] }))

    expect(result.scene).toBeNull()
    expect(result.error).not.toBeNull()
  })
})
