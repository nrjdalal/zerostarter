import { connection } from "next/server"

// WHY: a trial route, never merged; connection() keeps the build from drawing it, so it names the running Bun
export const GET = async () => {
  await connection()
  return new Response(process.versions.bun ?? "not bun")
}
