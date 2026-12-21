import { join, resolve } from "pathe"

const root = resolve(import.meta.dir, "../../..")
const dir = resolve(process.argv[2] ?? root)
const target = join(dir, ".env")

if (await Bun.file(target).exists()) {
  console.error(`${target} already exists; e2e-env never overwrites a .env`)
  process.exit(1)
}

const values: Record<string, string> = {
  AGENT_SIGNIN_ENABLED: "true",
  BETTER_AUTH_SECRET: `${crypto.randomUUID()}${crypto.randomUUID()}`,
  CRON_SECRET: crypto.randomUUID(),
  GITHUB_CLIENT_ID: "e2e-github-id",
  GITHUB_CLIENT_SECRET: "e2e-github-secret",
  GOOGLE_CLIENT_ID: "e2e-google-id",
  GOOGLE_CLIENT_SECRET: "e2e-google-secret",
  NODE_ENV: "local",
  POSTGRES_URL: "postgres://postgres@localhost:5432/postgres",
}

const example = await Bun.file(join(root, ".env.example")).text()
const env = example
  .split("\n")
  .map((line) => {
    const key = line.split("=")[0] ?? ""
    return key in values ? `${key}=${values[key]}` : line
  })
  .join("\n")

await Bun.write(target, env)
console.log(`wrote ${target}`)
