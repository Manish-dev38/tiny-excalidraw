import { deserializeScene } from '../core/serialize'
import type { Scene } from '../core/scene'

export interface RestoreResult {
  scene: Scene | null
  error: string | null
}

/**
 * Restores a stored board without ever handing back an empty scene.
 *
 * Callers must treat `scene === null` as "do not mount the editor": mounting an
 * empty canvas would let autosave overwrite the damaged board.
 */
export function restoreStoredBoard(data: string): RestoreResult {
  try {
    return { scene: deserializeScene(data), error: null }
  } catch {
    return {
      scene: null,
      error: "This board's saved drawing is damaged or unreadable. It was left unchanged.",
    }
  }
}
