import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { Devices } from "@/app/(protected)/dashboard/user/settings/devices/components/devices"
import { PageShell } from "@/components/shell/page-shell"
import { auth } from "@/lib/auth"
import { assertDashboardAccess } from "@/lib/auth/dashboard"
import { relativeTime } from "@/lib/time"

// WHY: allowed to block, since the page awaits the session gate, as the dashboard page does (design skill, Loading).
export const instant = false

export const metadata: Metadata = {
  title: "Devices",
  alternates: { canonical: "/dashboard/user/settings/devices" },
}

// KEEP ORDER: Edge and Opera also say Chrome, and Chrome also says Safari
const BROWSERS: [string, RegExp][] = [
  ["Edge", /Edg/],
  ["Opera", /OPR/],
  ["Firefox", /Firefox|FxiOS/],
  ["Chrome", /Chrome|CriOS/],
  ["Safari", /Safari/],
]

// KEEP ORDER: an iPhone and an iPad also say Mac OS X, and Android also says Linux
const SYSTEMS: [string, RegExp][] = [
  ["iPhone", /iPhone/],
  ["iPad", /iPad/],
  ["Android", /Android/],
  ["ChromeOS", /CrOS/],
  ["macOS", /Mac OS X/],
  ["Windows", /Windows/],
  ["Linux", /Linux/],
]

const deviceName = (userAgent?: string | null) =>
  [BROWSERS, SYSTEMS]
    .map((list) => list.find(([, pattern]) => pattern.test(userAgent ?? ""))?.[0])
    .filter(Boolean)
    .join(" on ") || "Unknown device"

const Page = async () => {
  const { session } = await assertDashboardAccess()
  const listed = await auth.api.listSessions()
  if (!listed) redirect("/?error=signed_out")

  const now = new Date()
  const others = listed.data.sessions.map(({ id, updatedAt, userAgent }) => ({
    id,
    name: deviceName(userAgent),
    lastUsed: relativeTime(updatedAt, now, "en"),
  }))

  return (
    <PageShell>
      <Devices current={deviceName(session.userAgent)} more={listed.data.more} others={others} />
    </PageShell>
  )
}

export default Page
