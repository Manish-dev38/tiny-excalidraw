import { describe, expect, it, vi } from 'vitest'
import {
  ensureWritePermission,
  isAbortError,
  isNotFoundError,
  isPermissionError,
  pickBoardSaveTarget,
  pickBoardToOpen,
  supportsFileAccess,
  writeBoardFile,
  type FilePickerScope,
  type WritableFileHandle,
} from './fileAccess'

function fakeHandle(options: {
  name?: string
  permission?: PermissionState
  request?: PermissionState
  writeError?: Error
  closeError?: Error
} = {}): {
  handle: WritableFileHandle
  writes: string[]
  aborted: () => boolean
  closed: () => boolean
} {
  const writes: string[] = []
  let aborted = false
  let closed = false
  const handle: WritableFileHandle = {
    name: options.name ?? 'board.whiteboard',
    async getFile() {
      return new File(['{"elements":[]}'], this.name)
    },
    async createWritable() {
      return {
        async write(contents: string) {
          if (options.writeError) throw options.writeError
          writes.push(contents)
        },
        async close() {
          if (options.closeError) throw options.closeError
          closed = true
        },
        async abort() {
          aborted = true
        },
      }
    },
    ...(options.permission
      ? { queryPermission: async () => options.permission! }
      : {}),
    ...(options.request
      ? { requestPermission: async () => options.request! }
      : {}),
  }
  return { handle, writes, aborted: () => aborted, closed: () => closed }
}

describe('file access support', () => {
  it('reports unsupported outside a browser', () => {
    expect(supportsFileAccess()).toBe(false)
  })
})

describe('pickBoardToOpen', () => {
  it('returns the chosen file and handle', async () => {
    const { handle } = fakeHandle({ name: 'picked.whiteboard' })
    const scope: FilePickerScope = {
      showOpenFilePicker: async () => [handle],
      showSaveFilePicker: async () => handle,
    }

    const picked = await pickBoardToOpen(scope)

    expect(picked?.handle).toBe(handle)
    expect(picked?.file.name).toBe('picked.whiteboard')
    expect(await picked?.file.text()).toContain('elements')
  })

  it('returns null when the picker is unavailable', async () => {
    expect(await pickBoardToOpen(null)).toBeNull()
  })

  it('returns null when the user cancels', async () => {
    const scope: FilePickerScope = {
      showOpenFilePicker: async () => {
        throw Object.assign(new Error('cancelled'), { name: 'AbortError' })
      },
    }
    expect(await pickBoardToOpen(scope)).toBeNull()
  })

  it('rethrows real failures', async () => {
    const scope: FilePickerScope = {
      showOpenFilePicker: async () => {
        throw Object.assign(new Error('blocked'), { name: 'NotAllowedError' })
      },
    }
    await expect(pickBoardToOpen(scope)).rejects.toThrow('blocked')
  })
})

describe('pickBoardSaveTarget', () => {
  it('passes the suggested name and returns the handle', async () => {
    const { handle } = fakeHandle()
    const picker = vi.fn(async () => handle)
    const scope: FilePickerScope = { showSaveFilePicker: picker }

    expect(await pickBoardSaveTarget('board.whiteboard', scope)).toBe(handle)
    expect(picker).toHaveBeenCalledWith(
      expect.objectContaining({ suggestedName: 'board.whiteboard' }),
    )
  })

  it('returns null on cancel or when unsupported', async () => {
    const scope: FilePickerScope = {
      showSaveFilePicker: async () => {
        throw Object.assign(new Error('cancelled'), { name: 'AbortError' })
      },
    }
    expect(await pickBoardSaveTarget('board.whiteboard', scope)).toBeNull()
    expect(await pickBoardSaveTarget('board.whiteboard', null)).toBeNull()
  })
})

describe('ensureWritePermission', () => {
  it('accepts an already granted handle without asking again', async () => {
    const requestPermission = vi.fn(async () => 'denied' as PermissionState)
    const { handle } = fakeHandle({ permission: 'granted' })
    handle.requestPermission = requestPermission

    expect(await ensureWritePermission(handle)).toBe(true)
    expect(requestPermission).not.toHaveBeenCalled()
  })

  it('asks when permission is still prompt', async () => {
    const { handle } = fakeHandle({ permission: 'prompt', request: 'granted' })
    expect(await ensureWritePermission(handle)).toBe(true)
  })

  it('refuses denied permission', async () => {
    const { handle } = fakeHandle({ permission: 'denied' })
    expect(await ensureWritePermission(handle)).toBe(false)
  })

  it('refuses when the permission request is denied', async () => {
    const { handle } = fakeHandle({ permission: 'prompt', request: 'denied' })
    expect(await ensureWritePermission(handle)).toBe(false)
  })

  it('treats handles without permission methods as writable', async () => {
    const { handle } = fakeHandle()
    expect(await ensureWritePermission(handle)).toBe(true)
  })

  it('treats a throwing permission check as denied', async () => {
    const { handle } = fakeHandle()
    handle.queryPermission = async () => {
      throw new Error('nope')
    }
    expect(await ensureWritePermission(handle)).toBe(false)
  })
})

describe('writeBoardFile', () => {
  it('writes and closes the stream', async () => {
    const fake = fakeHandle()
    await writeBoardFile(fake.handle, '{"format":"tiny-excalidraw"}')

    expect(fake.writes).toEqual(['{"format":"tiny-excalidraw"}'])
    expect(fake.closed()).toBe(true)
  })

  it('aborts and rethrows when the write fails', async () => {
    const error = Object.assign(new Error('gone'), { name: 'NotFoundError' })
    const fake = fakeHandle({ writeError: error })

    await expect(writeBoardFile(fake.handle, 'x')).rejects.toBe(error)
    expect(fake.aborted()).toBe(true)
    expect(fake.closed()).toBe(false)
  })

  it('aborts and rethrows when close fails', async () => {
    const error = new Error('disk full')
    const fake = fakeHandle({ closeError: error })

    await expect(writeBoardFile(fake.handle, 'x')).rejects.toBe(error)
    expect(fake.aborted()).toBe(true)
  })
})

describe('error classification', () => {
  it('recognises the errors the save flow reacts to', () => {
    expect(isAbortError({ name: 'AbortError' })).toBe(true)
    expect(isAbortError(new Error('x'))).toBe(false)
    expect(isNotFoundError({ name: 'NotFoundError' })).toBe(true)
    expect(isNotFoundError(null)).toBe(false)
    expect(isPermissionError({ name: 'NotAllowedError' })).toBe(true)
    expect(isPermissionError({ name: 'SecurityError' })).toBe(true)
    expect(isPermissionError({ name: 'TypeError' })).toBe(false)
  })
})
