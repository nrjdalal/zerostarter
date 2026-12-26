const {
  default: FileSystemCache,
} = require("next/dist/server/lib/incremental-cache/file-system-cache")

// WHY: only a page's own address is stored on the server; the memory cache answers the rest. A page that is gone replaces its stored copy.
module.exports = class CacheHandler extends FileSystemCache {
  set(key, data, ctx) {
    const target =
      (data?.status === 404 || key.includes("%")) &&
      !this.fs.existsSync(this.getFilePath(`${key}.meta`, "APP_PAGE"))
        ? Object.create(this, { flushToDisk: { value: false } })
        : this
    return super.set.call(target, key, data, ctx)
  }
}
