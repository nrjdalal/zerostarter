export const git = (cwd: string, ...args: string[]): string => {
  const proc = Bun.spawnSync(["git", ...args], {
    cwd,
    env: {
      ...process.env,
      GIT_AUTHOR_EMAIL: "test@example.com",
      GIT_AUTHOR_NAME: "test",
      GIT_COMMITTER_EMAIL: "test@example.com",
      GIT_COMMITTER_NAME: "test",
      GIT_CONFIG_GLOBAL: "/dev/null",
    },
  })
  if (proc.exitCode !== 0) throw new Error(new TextDecoder().decode(proc.stderr))
  return new TextDecoder().decode(proc.stdout).trim()
}
