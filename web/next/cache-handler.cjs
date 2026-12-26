const {
  default: FileSystemCache,
} = require("next/dist/server/lib/incremental-cache/file-system-cache")

// WHY: pages that do not exist are not stored on the server; the memory cache answers a repeat.
module.exports = class CacheHandler extends FileSystemCache {
  set(key, data, ctx) {
    const target =
      data?.status === 404 ? Object.create(this, { flushToDisk: { value: false } }) : this
    return super.set.call(target, key, data, ctx)
  }
}
