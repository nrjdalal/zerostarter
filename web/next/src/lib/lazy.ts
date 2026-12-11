// WHY: a deploy removes the old build's chunks and the bundler keeps a failed chunk load, so retrying the import cannot succeed; one reload picks up the new build, and the pending promise keeps the error page from showing meanwhile.
export const withChunkReload =
  <T>(load: () => Promise<T>, reload = () => window.location.reload()) =>
  () =>
    load().catch((error: unknown): Promise<T> => {
      if (!(error instanceof Error) || error.name !== "ChunkLoadError") throw error
      reload()
      return new Promise(() => {})
    })
