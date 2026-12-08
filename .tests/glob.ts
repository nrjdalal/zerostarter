export const posix = (path: string) => path.replaceAll("\\", "/")

export async function* scan(pattern: string, cwd: string) {
  for await (const path of new Bun.Glob(pattern).scan({ cwd })) yield posix(path)
}
