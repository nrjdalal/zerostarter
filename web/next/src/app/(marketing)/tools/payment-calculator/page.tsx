"use client"

import { RiExternalLinkLine, RiLinkM } from "@remixicon/react"
import { cn } from "cn"
import { parseAsBoolean, parseAsFloat, parseAsStringLiteral, useQueryStates } from "nuqs"
import { Suspense } from "react"
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import type { ChartConfig } from "@/components/ui/chart"
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Slider } from "@/components/ui/slider"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { copyToClipboard } from "@/lib/clipboard"

import type { Breakdown, Scenario, TaxMode } from "./calculate"
import { calculate, normalizeMix, taxModes } from "./calculate"
import type { Evidence } from "./rates"
import { gateways, rules } from "./rates"

const AMOUNT_MAX = 1_00_00_000
const SLIDER_MAX = 1_00_000
const CUT_MAX = 50
const NIGHTS_MAX = 30

const modeLabels: Record<TaxMode, { amount: string; tab: string }> = {
  before: { amount: "Booking amount (₹)", tab: "Before taxes" },
  included: { amount: "Guest pays, tax included (₹)", tab: "Tax included" },
  "on-top": { amount: "Stay price, before tax (₹)", tab: "Tax on top" },
}

// WHY: nuqs caches parsed values per parser identity, so the parsers live outside the component.
const parsers = {
  amount: parseAsFloat.withDefault(10_000),
  card: parseAsFloat.withDefault(0),
  cut: parseAsFloat.withDefault(10),
  guestFee: parseAsBoolean.withDefault(false),
  hostGst: parseAsBoolean.withDefault(false),
  mode: parseAsStringLiteral(taxModes).withDefault("included"),
  nights: parseAsFloat.withDefault(2),
  split: parseAsBoolean.withDefault(true),
  upi: parseAsFloat.withDefault(100),
}

const flow = [
  { color: "var(--chart-1)", key: "hostGets", label: "Host gets" },
  { color: "var(--chart-2)", key: "platformKeeps", label: "Platform keeps" },
  { color: "var(--chart-3)", key: "government", label: "Government gets" },
  { color: "var(--chart-5)", key: "gatewayFee", label: "Gateway fee" },
] as const

const chartConfig = Object.fromEntries(
  flow.map(({ color, key, label }) => [key, { color, label }]),
) satisfies ChartConfig

const inr = (rupees: number) =>
  `${rupees < 0 ? "−" : ""}₹${Math.abs(rupees).toLocaleString("en-IN", { maximumFractionDigits: 2, minimumFractionDigits: 2 })}`

const percent = (value: number) => `${value.toLocaleString("en-IN", { maximumFractionDigits: 2 })}%`

function EvidenceBadge({ evidence, source }: { evidence: Evidence; source: string }) {
  return (
    <Badge
      render={<a href={source} rel="noreferrer" target="_blank" />}
      variant={evidence === "measured" ? "secondary" : "outline"}
    >
      {evidence}
      <RiExternalLinkLine />
    </Badge>
  )
}

function Row({ label, value, strong }: { label: string; value: number; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <dt className={cn(!strong && "text-muted-foreground", strong && "font-medium")}>{label}</dt>
      <dd
        className={cn(
          "tabular-nums",
          strong && "font-medium",
          strong && value < 0 && "text-destructive",
        )}
      >
        {inr(value)}
      </dd>
    </div>
  )
}

function Calculator() {
  const [query, setQuery] = useQueryStates(parsers, { clearOnDefault: false, history: "replace" })
  const mix = normalizeMix(query.upi, query.card)
  const amount = Math.min(AMOUNT_MAX, Math.max(0, query.amount))
  const cut = Math.min(CUT_MAX, Math.max(0, query.cut))
  const nights = Math.min(NIGHTS_MAX, Math.max(1, Math.round(query.nights)))
  const scenario: Scenario = {
    amount,
    cut,
    guestFee: query.guestFee,
    hostGst: query.hostGst,
    mix,
    mode: query.mode,
    nights,
    split: query.split,
  }
  const results = gateways.map((gateway) => ({ gateway, result: calculate(gateway, scenario) }))
  const best = results.reduce((a, b) => (b.result.platformKeeps > a.result.platformKeeps ? b : a))
  const chartData = results.map(({ gateway, result }) => ({ name: gateway.name, ...result }))

  return (
    <main className="mx-auto flex min-h-svh max-w-6xl flex-col gap-8 px-4 py-24 md:px-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-bold">Payment gateway fee calculator</h1>
        <p className="text-muted-foreground">
          One stay booking on Cashfree and Razorpay: what the guest pays, and where every rupee
          goes. Rates are from each gateway&apos;s own pricing page and the tax rules, read on 8
          December 2026; each badge links its source and marks the figure measured or estimated. Not
          tax or legal advice.
        </p>
      </header>

      <div className="grid gap-6 lg:grid-cols-[22rem_1fr]">
        <Card className="h-fit">
          <CardHeader>
            <CardTitle>
              <h2>Your booking</h2>
            </CardTitle>
            <CardDescription>Every change is saved in the link.</CardDescription>
          </CardHeader>
          <CardContent>
            <FieldGroup>
              <Tabs
                value={query.mode}
                onValueChange={(mode) => void setQuery({ mode: mode as TaxMode })}
              >
                <TabsList className="w-full">
                  {taxModes.map((mode) => (
                    <TabsTrigger key={mode} value={mode}>
                      {modeLabels[mode].tab}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </Tabs>

              <Field>
                <FieldLabel htmlFor="amount" id="amount-label">
                  {modeLabels[query.mode].amount}
                </FieldLabel>
                <Input
                  id="amount"
                  inputMode="decimal"
                  max={AMOUNT_MAX}
                  min={0}
                  onChange={(event) =>
                    void setQuery({ amount: Number.parseFloat(event.target.value) || 0 })
                  }
                  type="number"
                  value={amount}
                />
                <Slider
                  aria-labelledby="amount-label"
                  max={SLIDER_MAX}
                  onValueChange={(value) => void setQuery({ amount: (value as number[])[0] })}
                  step={500}
                  value={[Math.min(amount, SLIDER_MAX)]}
                />
              </Field>

              <Field>
                <FieldLabel htmlFor="nights">Nights</FieldLabel>
                <Input
                  id="nights"
                  inputMode="numeric"
                  max={NIGHTS_MAX}
                  min={1}
                  onChange={(event) =>
                    void setQuery({ nights: Number.parseInt(event.target.value, 10) || 1 })
                  }
                  type="number"
                  value={nights}
                />
                <FieldDescription>
                  Stay GST is {percent(rules.stayGst.below.percent)} at {inr(rules.stayGst.nightly)}{" "}
                  a night or less, {percent(rules.stayGst.above.percent)} above.
                </FieldDescription>
              </Field>

              <Field>
                <FieldLabel htmlFor="cut" id="cut-label">
                  Platform cut (%)
                </FieldLabel>
                <Input
                  id="cut"
                  inputMode="decimal"
                  max={CUT_MAX}
                  min={0}
                  onChange={(event) =>
                    void setQuery({ cut: Number.parseFloat(event.target.value) || 0 })
                  }
                  type="number"
                  value={cut}
                />
                <Slider
                  aria-labelledby="cut-label"
                  max={CUT_MAX}
                  onValueChange={(value) => void setQuery({ cut: (value as number[])[0] })}
                  step={0.5}
                  value={[cut]}
                />
              </Field>

              <Field>
                <FieldLabel id="mix-label">How guests pay</FieldLabel>
                <Slider
                  aria-labelledby="mix-label"
                  onValueChange={(value) => {
                    const [upi, upiAndCard] = value as number[]
                    void setQuery({ card: upiAndCard - upi, upi })
                  }}
                  value={[mix.upi, mix.upi + mix.card]}
                />
                <dl className="grid grid-cols-3 gap-2 text-sm">
                  {(
                    [
                      ["UPI", mix.upi],
                      ["Card", mix.card],
                      ["Foreign card", mix.foreign],
                    ] as const
                  ).map(([label, value]) => (
                    <div key={label}>
                      <dt className="text-muted-foreground">{label}</dt>
                      <dd className="tabular-nums">{percent(value)}</dd>
                    </div>
                  ))}
                </dl>
              </Field>

              {(
                [
                  [
                    "split",
                    "Gateway splits the payment",
                    "The gateway pays each host their share.",
                  ],
                  [
                    "hostGst",
                    "Host is GST-registered",
                    "The host pays over the stay GST, and the platform holds back TCS.",
                  ],
                  [
                    "guestFee",
                    "Guest service fee",
                    query.mode === "on-top"
                      ? `${percent(rules.guestFee.percent)} of the stay price, plus GST (estimated).`
                      : "Counts only with tax on top.",
                  ],
                ] as const
              ).map(([key, label, description]) => (
                <Field key={key} orientation="horizontal">
                  <Switch
                    checked={query[key]}
                    disabled={key === "guestFee" && query.mode !== "on-top"}
                    id={key}
                    onCheckedChange={(checked) => void setQuery({ [key]: checked })}
                  />
                  <div className="flex flex-col gap-0.5">
                    <FieldLabel htmlFor={key}>{label}</FieldLabel>
                    <FieldDescription>{description}</FieldDescription>
                  </div>
                </Field>
              ))}

              <Button
                onClick={() => void copyToClipboard(window.location.href, "Link copied")}
                variant="outline"
              >
                <RiLinkM />
                Copy link to this scenario
              </Button>
            </FieldGroup>
          </CardContent>
        </Card>

        <div className="flex min-w-0 flex-col gap-6">
          <MoneyFlow name={best.gateway.name} result={best.result} />

          <div className="grid gap-6 md:grid-cols-2">
            {results.map(({ gateway, result }) => (
              <GatewayCard
                best={gateway.id === best.gateway.id}
                gateway={gateway}
                key={gateway.id}
                result={result}
                split={scenario.split}
                taxed={scenario.mode !== "before"}
              />
            ))}
          </div>

          <p className="text-sm text-muted-foreground">
            RBI lets a gateway pay hosts straight from its account only for a platform with more
            than ₹40 lakh yearly turnover. Below that, the money settles to your own account and you
            pay each host by payout, so turn the split off.{" "}
            <a
              className="underline underline-offset-4"
              href="https://www.rbi.org.in/Scripts/BS_ViewMasDirections.aspx?id=12896"
              rel="noreferrer"
              target="_blank"
            >
              RBI directions
            </a>
          </p>

          <Card>
            <CardHeader>
              <CardTitle>
                <h2>Side by side</h2>
              </CardTitle>
              <CardDescription>Where the guest&apos;s money goes on each gateway.</CardDescription>
            </CardHeader>
            <CardContent>
              <ChartContainer className="aspect-auto h-48 w-full" config={chartConfig}>
                <BarChart data={chartData} layout="vertical" margin={{ left: 8, right: 8 }}>
                  <CartesianGrid horizontal={false} />
                  <XAxis tickFormatter={(value: number) => inr(value)} type="number" />
                  <YAxis dataKey="name" type="category" width={80} />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <ChartLegend content={<ChartLegendContent />} />
                  {flow.map(({ key }) => (
                    <Bar
                      dataKey={key}
                      fill={`var(--color-${key})`}
                      isAnimationActive={false}
                      key={key}
                      stackId="money"
                    />
                  ))}
                </BarChart>
              </ChartContainer>
            </CardContent>
          </Card>
        </div>
      </div>
    </main>
  )
}

function MoneyFlow({ name, result }: { name: string; result: Breakdown }) {
  const total = result.guestPays || 1
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>Guest pays {inr(result.guestPays)}</h2>
        </CardTitle>
        <CardDescription>
          The money flow on {name}, the gateway that leaves the platform more.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex h-4 w-full overflow-hidden rounded-full bg-muted">
          {flow.map(({ color, key }) => (
            <div
              key={key}
              style={{
                backgroundColor: color,
                width: `${(Math.max(0, result[key]) / total) * 100}%`,
              }}
            />
          ))}
        </div>
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {flow.map(({ color, key, label }) => (
            <div className="flex flex-col gap-1" key={key}>
              <dt className="flex items-center gap-2 text-sm text-muted-foreground">
                <span className="size-2 rounded-full" style={{ backgroundColor: color }} />
                {label}
              </dt>
              <dd
                className={cn(
                  "text-lg font-medium tabular-nums",
                  result[key] < 0 && "text-destructive",
                )}
              >
                {inr(result[key])}
              </dd>
            </div>
          ))}
        </dl>
        {result.platformKeeps < 0 && (
          <p className="text-sm text-destructive">
            The gateway fee is more than the platform&apos;s cut, so the platform pays to take this
            booking.
          </p>
        )}
      </CardContent>
    </Card>
  )
}

function GatewayCard({
  best,
  gateway,
  result,
  split,
  taxed,
}: {
  best: boolean
  gateway: (typeof gateways)[number]
  result: Breakdown
  split: boolean
  taxed: boolean
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <h2>{gateway.name}</h2>
          {best && <Badge>Leaves the platform more</Badge>}
        </CardTitle>
        <CardDescription>
          Gateway fee {inr(result.gatewayFee)}, platform keeps {inr(result.platformKeeps)}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 text-sm">
        <ul className="flex flex-col gap-2">
          {(
            [
              ["UPI", gateway.methods.upi],
              ["Card", gateway.methods.card],
              ["Foreign card", gateway.methods.foreign],
              [`${gateway.split.product} (split)`, gateway.split],
            ] as const
          ).map(([label, rate]) => (
            <li className="flex items-center justify-between gap-2" key={label}>
              <span className="text-muted-foreground">{label}</span>
              <span className="flex items-center gap-2 tabular-nums">
                {percent(rate.percent)}
                <EvidenceBadge evidence={rate.evidence} source={rate.source} />
              </span>
            </li>
          ))}
        </ul>
        <dl className="flex flex-col gap-1 border-t pt-4">
          <Row label="Payment fee, with 18% GST" value={result.methodFee} />
          {split && (
            <Row label={`${gateway.split.product} fee, with 18% GST`} value={result.splitFee} />
          )}
          <Row label="Gateway fee" strong value={result.gatewayFee} />
        </dl>
        <dl className="flex flex-col gap-1 border-t pt-4">
          <Row label="Platform cut" value={result.commission} />
          {result.guestFeeAmount > 0 && (
            <Row label="Guest service fee" value={result.guestFeeAmount} />
          )}
          {taxed && <Row label="18% GST on the platform cut" value={-result.commissionGst} />}
          <Row label="Gateway fee" value={-result.gatewayFee} />
          <Row label="Platform keeps" strong value={result.platformKeeps} />
        </dl>
        {taxed && (
          <dl className="flex flex-col gap-1 border-t pt-4">
            <Row
              label={`Stay GST at ${percent(result.stayGstPercent)}, paid over by the ${result.stayGstPaidBy}`}
              value={result.stayGst}
            />
            <Row label="18% GST on the platform cut" value={result.commissionGst} />
            {result.guestFeeGst > 0 && (
              <Row label="18% GST on the guest service fee" value={result.guestFeeGst} />
            )}
            <Row label="Government gets" strong value={result.government} />
          </dl>
        )}
        <dl className="flex flex-col gap-1 border-t pt-4">
          <Row label="Host gets" strong value={result.hostGets} />
          {taxed && (
            <>
              <Row label="of which TCS held back, claimed back by the host" value={result.tcs} />
              <Row label="of which TDS held back, claimed back by the host" value={result.tds} />
            </>
          )}
        </dl>
        {result.splitBlocked && (
          <p className="text-destructive">
            {gateway.split.product} takes INR payments only, so foreign card bookings go to your own
            account first and then to the host by payout.
          </p>
        )}
        <ul className="flex list-disc flex-col gap-1 pl-4 text-muted-foreground">
          {gateway.notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      </CardContent>
    </Card>
  )
}

export default function PaymentCalculatorPage() {
  return (
    <Suspense>
      <Calculator />
    </Suspense>
  )
}
