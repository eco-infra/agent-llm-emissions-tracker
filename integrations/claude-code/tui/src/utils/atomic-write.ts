import { randomUUID } from "node:crypto"
import { mkdir, open, rename, stat, unlink, writeFile } from "node:fs/promises"
import { dirname, join } from "node:path"

/**
 * Atomically writes `content` to `filePath` by writing to a temporary sibling file
 * and renaming it into place.
 */
export async function atomicWriteFile(filePath: string, content: string): Promise<void> {
  const dir = dirname(filePath)
  await mkdir(dir, { recursive: true })
  const tempPath = join(dir, `.tmp-${process.pid}-${randomUUID()}`)
  try {
    await writeFile(tempPath, content, "utf8")
    await rename(tempPath, filePath)
  } catch (error) {
    await unlink(tempPath).catch(() => {})
    throw error
  }
}

/**
 * Atomically serializes `data` as formatted JSON to `filePath`.
 */
export async function atomicWriteJson(filePath: string, data: unknown): Promise<void> {
  await atomicWriteFile(filePath, `${JSON.stringify(data, null, 2)}\n`)
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export interface FileLockOptions {
  timeoutMs?: number
  staleMs?: number
  retryDelayMs?: number
}

/**
 * Acquires an exclusive advisory lockfile (`<targetPath>.lock`) for coordinating
 * concurrent hook processes, runs `fn`, and always releases the lock.
 */
export async function withFileLock<T>(
  targetPath: string,
  fn: () => Promise<T>,
  options: FileLockOptions = {},
): Promise<T> {
  const lockPath = `${targetPath}.lock`
  const timeoutMs = options.timeoutMs ?? 3000
  const staleMs = options.staleMs ?? 15000
  const retryDelayMs = options.retryDelayMs ?? 15

  await mkdir(dirname(targetPath), { recursive: true })

  const deadline = Date.now() + timeoutMs
  let acquired = false

  while (!acquired) {
    try {
      const handle = await open(lockPath, "wx")
      await handle.writeFile(`${process.pid}\n`, "utf8")
      await handle.close()
      acquired = true
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code
      if (code !== "EEXIST") {
        throw error
      }

      try {
        const info = await stat(lockPath)
        if (Date.now() - info.mtimeMs > staleMs) {
          await unlink(lockPath).catch(() => {})
          continue
        }
      } catch {
        // Lock disappeared between open and stat; retry immediately.
        continue
      }

      if (Date.now() >= deadline) {
        throw new Error(`Timed out waiting for file lock: ${lockPath}`)
      }

      await sleep(retryDelayMs)
    }
  }

  try {
    return await fn()
  } finally {
    await unlink(lockPath).catch(() => {})
  }
}
