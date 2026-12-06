import './style.css'
import { generateRoomId, parseRoomFromHash } from './core/room'
import { serializeScene } from './core/serialize'
import {
  defaultFileName,
  fileNameFromSource,
  MAX_FILE_BYTES,
  parseBoardFile,
} from './core/boardFile'
import { openBoardRepository, type BoardRepository } from './ui/storage'
import { renderHome } from './ui/home'
import { CanvasApp } from './ui/canvas'
import { showBoardLoadError, showImportError } from './ui/dialogs'
import { pickBoardToOpen, supportsFileAccess, type WritableFileHandle } from './ui/fileAccess'
import { restoreStoredBoard } from './ui/restore'
import type { Scene } from './core/scene'

const app = document.querySelector<HTMLDivElement>('#app')!
const legacyStore = localStorage
let repo: BoardRepository

const homeImportInput = document.createElement('input')
homeImportInput.type = 'file'
homeImportInput.accept = '.whiteboard,.json,application/json'
homeImportInput.hidden = true
homeImportInput.addEventListener('change', () => {
  const file = homeImportInput.files?.[0]
  homeImportInput.value = ''
  if (file) void importBoardFromHome(file)
})
document.body.appendChild(homeImportInput)

/** Chromium opens the native picker; everything else uses the hidden input. */
function chooseBoardFromHome(): void {
  if (!supportsFileAccess()) {
    homeImportInput.click()
    return
  }
  void importBoardFromHomeViaPicker()
}

async function importBoardFromHomeViaPicker(): Promise<void> {
  let picked: Awaited<ReturnType<typeof pickBoardToOpen>>
  try {
    picked = await pickBoardToOpen()
  } catch {
    picked = null
  }
  if (picked) await importBoardFromHome(picked.file, picked.handle)
}

async function importBoardFromHome(
  file: File,
  fileHandle: WritableFileHandle | null = null,
) {
  if (file.size > MAX_FILE_BYTES) {
    await showImportError('This file is too large (max 5 MB).')
    return
  }
  let parsed: ReturnType<typeof parseBoardFile>
  try {
    parsed = parseBoardFile(await file.text())
  } catch (error) {
    await showImportError(
      error instanceof Error ? error.message : "This isn't a Tiny Excalidraw board file.",
    )
    return
  }

  const roomId = generateRoomId()
  const fileName = fileNameFromSource(file.name, defaultFileName(roomId))
  await repo.save({
    roomId,
    data: serializeScene(parsed.scene),
    updatedAt: Date.now(),
    fileName,
    fileHandle: fileHandle ?? undefined,
  })
  await navigateToRoom(roomId)
}

async function navigateToRoom(roomId: string) {
  history.replaceState(null, '', `#room=${encodeURIComponent(roomId)}`)
  await repo.setMeta('lastRoomId', roomId).catch(() => {})
  let initialScene: Scene | undefined
  let fileHandle: WritableFileHandle | undefined
  let fileName: string | undefined
  const saved = await repo.get(roomId)
  if (saved) {
    const restored = restoreStoredBoard(saved.data)
    if (!restored.scene) {
      // Never mount an empty editor over a board that failed to load.
      history.replaceState(null, '', window.location.pathname + window.location.search)
      await renderHomeScreen()
      if (restored.error) await showBoardLoadError(restored.error)
      return
    }
    initialScene = restored.scene
    fileHandle = saved.fileHandle
    fileName = saved.fileName
  }
  const canvas = new CanvasApp({
    roomId,
    repo,
    initialScene,
    fileName,
    fileHandle,
    onHome: () => {
      void renderHomeScreen()
    },
  })
  app.replaceChildren(canvas.el)
}

async function renderHomeScreen() {
  await repo.setMeta('lastRoomId', null).catch(() => {})
  const boards = await repo.list()
  app.replaceChildren(
    renderHome(boards, {
      onNewRoom: () => {
        void navigateToRoom(generateRoomId())
      },
      onImport: () => chooseBoardFromHome(),
      onOpenRoom: (id) => {
        void navigateToRoom(id)
      },
      onDelete: (id) => {
        void repo.delete(id).then(() => renderHomeScreen())
      },
    }),
  )
}

function showStorageWarning(message: string) {
  const warning = document.createElement('div')
  warning.className = 'storage-warning'
  warning.setAttribute('role', 'status')
  warning.textContent = message
  warning.addEventListener('click', () => warning.remove())
  document.body.appendChild(warning)
  window.setTimeout(() => warning.remove(), 8000)
}

async function boot() {
  const opened = await openBoardRepository(legacyStore)
  repo = opened.repo
  if (opened.warning) showStorageWarning(opened.warning)

  window.addEventListener('popstate', () => {
    const id = parseRoomFromHash(location.hash)
    if (id) void navigateToRoom(id)
    else void renderHomeScreen()
  })

  const roomId = parseRoomFromHash(location.hash)
  if (roomId) {
    await navigateToRoom(roomId)
  } else {
    const lastRoomId = await repo.getMeta<string>('lastRoomId')
    if (lastRoomId) await navigateToRoom(lastRoomId)
    else await renderHomeScreen()
  }
}

void boot()
