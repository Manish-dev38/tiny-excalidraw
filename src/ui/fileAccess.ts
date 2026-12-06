/**
 * Small wrappers around the File System Access API.
 *
 * Only Chromium desktop (Chrome, Edge, Brave) exposes the pickers and writable
 * handles. Everything here degrades to `null`/`false`, so callers can fall back
 * to a normal `<input type="file">` and a download.
 */

export interface WritableFileStream {
  write(contents: string): Promise<void>
  close(): Promise<void>
  abort?(): Promise<void>
}

export interface WritableFileHandle {
  readonly name: string
  getFile(): Promise<File>
  createWritable(): Promise<WritableFileStream>
  queryPermission?(descriptor?: { mode?: 'read' | 'readwrite' }): Promise<PermissionState>
  requestPermission?(descriptor?: { mode?: 'read' | 'readwrite' }): Promise<PermissionState>
}

export interface PickedBoardFile {
  file: File
  handle: WritableFileHandle
}

interface FilePickerType {
  description?: string
  accept: Record<string, string[]>
}

export interface FilePickerOptions {
  multiple?: boolean
  excludeAcceptAllOption?: boolean
  types?: FilePickerType[]
}

export interface SaveFilePickerOptions extends FilePickerOptions {
  suggestedName?: string
}

export interface FilePickerScope {
  showOpenFilePicker?(options?: FilePickerOptions): Promise<WritableFileHandle[]>
  showSaveFilePicker?(options?: SaveFilePickerOptions): Promise<WritableFileHandle>
}

const BOARD_PICKER_TYPES: FilePickerType[] = [
  {
    description: 'Tiny Excalidraw board',
    accept: { 'application/json': ['.whiteboard', '.json'] },
  },
]

/** Returns the browser picker scope, or null when the API is unavailable. */
export function fileAccessScope(): FilePickerScope | null {
  if (typeof window === 'undefined') return null
  const scope = window as unknown as FilePickerScope
  return typeof scope.showOpenFilePicker === 'function' &&
    typeof scope.showSaveFilePicker === 'function'
    ? scope
    : null
}

export function supportsFileAccess(): boolean {
  return fileAccessScope() !== null
}

function errorName(error: unknown): string | null {
  if (typeof error !== 'object' || error === null || !('name' in error)) return null
  const name = (error as { name?: unknown }).name
  return typeof name === 'string' ? name : null
}

export function isAbortError(error: unknown): boolean {
  return errorName(error) === 'AbortError'
}

export function isNotFoundError(error: unknown): boolean {
  return errorName(error) === 'NotFoundError'
}

export function isPermissionError(error: unknown): boolean {
  const name = errorName(error)
  return name === 'NotAllowedError' || name === 'SecurityError'
}

/**
 * Opens the native file picker and reads the chosen board. Returns `null` when
 * the picker is unavailable or the user cancels.
 */
export async function pickBoardToOpen(
  scope: FilePickerScope | null = fileAccessScope(),
): Promise<PickedBoardFile | null> {
  if (!scope?.showOpenFilePicker) return null
  try {
    const [handle] = await scope.showOpenFilePicker({
      multiple: false,
      excludeAcceptAllOption: false,
      types: BOARD_PICKER_TYPES,
    })
    if (!handle) return null
    return { file: await handle.getFile(), handle }
  } catch (error) {
    if (isAbortError(error)) return null
    throw error
  }
}

/**
 * Opens the native save picker. Returns `null` when unavailable or cancelled.
 * The chosen handle is also the writable target for later saves.
 */
export async function pickBoardSaveTarget(
  suggestedName: string,
  scope: FilePickerScope | null = fileAccessScope(),
): Promise<WritableFileHandle | null> {
  if (!scope?.showSaveFilePicker) return null
  try {
    return await scope.showSaveFilePicker({
      suggestedName,
      excludeAcceptAllOption: false,
      types: BOARD_PICKER_TYPES,
    })
  } catch (error) {
    if (isAbortError(error)) return null
    throw error
  }
}

/**
 * Asks for read/write access to an existing handle. Handles without permission
 * methods (test doubles, older implementations) are treated as writable.
 */
export async function ensureWritePermission(
  handle: WritableFileHandle,
): Promise<boolean> {
  const descriptor = { mode: 'readwrite' as const }
  try {
    if (handle.queryPermission) {
      const state = await handle.queryPermission(descriptor)
      if (state === 'granted') return true
      if (state === 'denied') return false
    }
    if (handle.requestPermission) {
      return (await handle.requestPermission(descriptor)) === 'granted'
    }
    return true
  } catch {
    return false
  }
}

/** Writes text through a writable stream and closes it, aborting on failure. */
export async function writeBoardFile(
  handle: WritableFileHandle,
  text: string,
): Promise<void> {
  const writable = await handle.createWritable()
  try {
    await writable.write(text)
    await writable.close()
  } catch (error) {
    try {
      await writable.abort?.()
    } catch {
      /* The original write error is more useful. */
    }
    throw error
  }
}
