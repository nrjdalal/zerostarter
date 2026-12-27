import { fromRoot } from "./root"

// WHY: an app module reads process.env once, when it loads, so a probe runs in a child process of its own.
export const probe = async (
  source: string,
  env: Record<string, string> = {},
  folder = "api/hono",
) => {
  const proc = Bun.spawn([process.execPath, "-e", source], {
    cwd: fromRoot(folder),
    env: {
      ...process.env,
      BETTER_AUTH_SECRET: "test-only-made-up-secret-0123456789abcdef",
      NODE_ENV: "test",
      SKIP_ENV_VALIDATION: "true",
      VERCEL: "",
      ...env,
    },
    stderr: "pipe",
    stdout: "pipe",
  })
  const [out, err, code] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ])
  if (code !== 0) throw new Error(err)
  // WHY: logger() prints each request Hono sees to stdout, so the probe's answer is the last line.
  const lines = out.trim().split("\n")
  return { answer: JSON.parse(lines.pop()!), err, lines }
}
