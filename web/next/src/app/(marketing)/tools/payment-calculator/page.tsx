"use client"

import { RiCalculatorLine, RiExternalLinkLine, RiLinkM } from "@remixicon/react"
import { cn } from "cn"
import {
  parseAsBoolean,
  parseAsFloat,
  parseAsInteger,
  parseAsStringLiteral,
  useQueryStates,
} from "nuqs"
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
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Slider } from "@/components/ui/slider"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { copyToClipboard } from "@/lib/clipboard"

import type { Breakdown, Scenario, TaxMode } from "./calculate"
import { calculate, normalizeMix, taxModes } from "./calculate"
import type { Evidence, Gateway } from "./rates"
import { gateways, rules } from "./rates"

const AMOUNT_MAX = 1_00_00_000
const SLIDER_MAX = 50_000
const CUT_MAX = 50
const NIGHTS_MAX = 365

const modeLabels: Record<TaxMode, { amount: string; description: string; tab: string }> = {
  exclusive: {
    amount: "Price per night, before tax (₹)",
    description: "Taxes are added on top of the price.",
    tab: "Exclusive",
  },
  inclusive: {
    amount: "Price per night, taxes inside (₹)",
    description: "The guest pays the amount, with taxes inside it.",
    tab: "Inclusive",
  },
}

// WHY: nuqs caches parsed values per parser identity, so the parsers live outside the component.
const parsers = {
  amount: parseAsFloat.withDefault(10_000),
  card: parseAsFloat.withDefault(0),
  cut: parseAsFloat.withDefault(10),
  guestFee: parseAsBoolean.withDefault(false),
  hostGst: parseAsBoolean.withDefault(false),
  mode: parseAsStringLiteral(taxModes).withDefault("inclusive"),
  nights: parseAsInteger.withDefault(1),
  split: parseAsBoolean.withDefault(true),
  upi: parseAsFloat.withDefault(100),
}

const flow = [
  { color: "var(--chart-2)", key: "hostGets", label: "Host gets" },
  { color: "oklch(0.696 0.17 162.48)", key: "platformKeeps", label: "Platform keeps" },
  { color: "oklch(0.769 0.188 70.08)", key: "government", label: "Government gets" },
  { color: "oklch(0.645 0.246 16.439)", key: "gatewayFee", label: "Gateway fee" },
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
  const amount = Number.isFinite(query.amount) ? Math.min(AMOUNT_MAX, Math.max(0, query.amount)) : 0
  const cut = Number.isFinite(query.cut) ? Math.min(CUT_MAX, Math.max(0, query.cut)) : 0
  const nights = Number.isFinite(query.nights) ? Math.min(NIGHTS_MAX, Math.max(1, query.nights)) : 1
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
          A stay on Cashfree and Razorpay: what the guest pays, and where every rupee goes. Rates
          are from each gateway&apos;s own pricing page and the tax rules, read on 8 December 2026;
          each badge links its source and marks the figure measured or estimated. Not tax or legal
          advice.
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
              <Field>
                <Tabs
                  onValueChange={(mode) => void setQuery({ mode: mode as TaxMode })}
                  value={query.mode}
                >
                  <TabsList className="w-full">
                    {taxModes.map((mode) => (
                      <TabsTrigger key={mode} value={mode}>
                        {modeLabels[mode].tab}
                      </TabsTrigger>
                    ))}
                  </TabsList>
                </Tabs>
                <FieldDescription>{modeLabels[query.mode].description}</FieldDescription>
              </Field>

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
                  placeholder="10000"
                  type="number"
                  value={amount || ""}
                />
                <Slider
                  aria-labelledby="amount-label"
                  largeStep={5000}
                  max={SLIDER_MAX}
                  onValueChange={(value) => void setQuery({ amount: (value as number[])[0] })}
                  step={500}
                  value={[Math.min(amount, SLIDER_MAX)]}
                />
                <FieldDescription>
                  Stay GST is {percent(rules.stayGst.below.percent)} when one night is{" "}
                  {inr(rules.stayGst.nightly)} or less before tax,{" "}
                  {percent(rules.stayGst.above.percent)} above, whatever the nights.
                </FieldDescription>
              </Field>

              <Field>
                <FieldLabel htmlFor="nights">Nights</FieldLabel>
                <Input
                  id="nights"
                  inputMode="numeric"
                  max={NIGHTS_MAX}
                  min={1}
                  onChange={(event) =>
                    void setQuery({ nights: Number.parseInt(event.target.value, 10) || 0 })
                  }
                  placeholder="1"
                  step={1}
                  type="number"
                  value={query.nights || ""}
                />
                <FieldDescription>
                  {inr(amount)} × {nights} {nights === 1 ? "night" : "nights"} ={" "}
                  {inr(Math.round(amount * nights * 100) / 100)} for the stay
                  {query.mode === "inclusive" ? ", taxes inside" : ", before tax"}.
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
                  largeStep={5}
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
                    query.mode === "exclusive"
                      ? `${percent(rules.guestFee.percent)} of the price, plus GST (estimated).`
                      : "Counts only when exclusive.",
                  ],
                ] as const
              ).map(([key, label, description]) => (
                <Field key={key} orientation="horizontal">
                  <Switch
                    checked={query[key]}
                    disabled={key === "guestFee" && query.mode !== "exclusive"}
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

        {best.result.guestPays > 0 ? (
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
                />
              ))}
            </div>

            <HowTaxesWork
              gateway={best.gateway}
              inclusive={scenario.mode === "inclusive"}
              nights={nights}
              result={best.result}
            />

            <p className="text-sm text-muted-foreground">
              RBI lets a gateway pay hosts straight from its account only for a platform with more
              than ₹40 lakh yearly turnover. Below that, the money settles to your own account and
              you pay each host by payout, so turn the split off.{" "}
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
                <CardDescription>
                  Where the guest&apos;s money goes on each gateway.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ChartContainer className="aspect-auto h-48 w-full" config={chartConfig}>
                  <BarChart data={chartData} layout="vertical" margin={{ left: 8, right: 8 }}>
                    <CartesianGrid horizontal={false} />
                    <XAxis tickFormatter={(value: number) => inr(value)} type="number" />
                    <YAxis dataKey="name" type="category" width={80} />
                    <ChartTooltip
                      content={
                        <ChartTooltipContent
                          formatter={(value, name) => (
                            <span className="flex w-full justify-between gap-4">
                              <span className="text-muted-foreground">
                                {chartConfig[name as keyof typeof chartConfig].label}
                              </span>
                              <span className="tabular-nums">{inr(Number(value))}</span>
                            </span>
                          )}
                        />
                      }
                    />
                    <ChartLegend content={<ChartLegendContent />} itemSorter={null} />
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
        ) : (
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <RiCalculatorLine />
              </EmptyMedia>
              <EmptyTitle>Type a price to begin</EmptyTitle>
              <EmptyDescription>
                Enter what one night costs and how many nights, and the split between host,
                platform, government and gateway shows here.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        )}
      </div>
    </main>
  )
}

function MoneyFlow({ name, result }: { name: string; result: Breakdown }) {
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
                width: `${(Math.max(0, result[key]) / result.guestPays) * 100}%`,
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
}: {
  best: boolean
  gateway: Gateway
  result: Breakdown
  split: boolean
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
          <Row label="18% GST on the platform cut" value={-result.commissionGst} />
          <Row label="Gateway fee" value={-result.gatewayFee} />
          <Row label="Platform keeps" strong value={result.platformKeeps} />
        </dl>
        <dl className="flex flex-col gap-1 border-t pt-4">
          <Row label="Government gets" strong value={result.government} />
          <Row label="Host gets" strong value={result.hostGets} />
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

function HowTaxesWork({
  gateway,
  inclusive,
  nights,
  result,
}: {
  gateway: Gateway
  inclusive: boolean
  nights: number
  result: Breakdown
}) {
  const remitter = result.stayGstPaidBy === "host" ? "the host" : "the platform, under section 9(5)"
  const lines: {
    amount: number
    label: string
    paidBy: string
    remittedBy: string
    source: { evidence: Evidence; source: string }
  }[] = [
    {
      amount: result.stayGst,
      label:
        nights === 1
          ? `Stay GST, ${percent(result.stayGstPercent)} of the ${inr(result.stayValue)} price before tax`
          : `Stay GST, ${percent(result.stayGstPercent)} of each night's price before tax, rounded per night, over ${nights} nights (${inr(result.stayValue)} before tax)`,
      paidBy: inclusive ? "the guest, inside the amount" : "the guest, on top of the price",
      remittedBy: remitter,
      source:
        result.stayGstPercent === rules.stayGst.below.percent
          ? rules.stayGst.below
          : rules.stayGst.above,
    },
    ...(result.guestFeeGst > 0
      ? [
          {
            amount: result.guestFeeGst,
            label: `GST on the ${inr(result.guestFeeAmount)} guest service fee, ${percent(rules.feeGst.percent)}`,
            paidBy: "the guest",
            remittedBy: "the platform",
            source: rules.feeGst,
          },
        ]
      : []),
    {
      amount: result.commissionGst,
      label: `GST on the platform's commission, ${percent(rules.feeGst.percent)}`,
      paidBy: "the platform, from its cut",
      remittedBy: "the platform",
      source: rules.feeGst,
    },
    {
      amount: result.gatewayFee,
      label: `${gateway.name} fee with its ${percent(rules.feeGst.percent)} GST`,
      paidBy: "the platform, from its cut",
      remittedBy: `${gateway.name}, for the GST part`,
      source: rules.feeGst,
    },
    result.stayGstPaidBy === "host"
      ? {
          amount: result.tcs,
          label: `TCS, ${percent(rules.tcs.percent)} of the price before tax`,
          paidBy: "the host: held back from the payout and claimed back as tax credit",
          remittedBy: "the platform",
          source: rules.tcs,
        }
      : {
          amount: 0,
          label: "No TCS",
          paidBy:
            "nobody: the host is not GST-registered, and section 52 leaves out a stay taxed under section 9(5)",
          remittedBy: "nobody",
          source: rules.tcs,
        },
    {
      amount: result.tds,
      label: `TDS, ${percent(rules.tds.percent)} of the price before tax`,
      paidBy: "the host: held back from the payout and claimed back as tax credit",
      remittedBy: "the platform",
      source: rules.tds,
    },
  ]

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>How taxes work</h2>
        </CardTitle>
        <CardDescription>
          This booking, line by line, on {gateway.name}. TCS and TDS sit inside what the host gets.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 text-sm">
        <ol className="flex flex-col gap-4">
          {lines.map((line) => (
            <li className="flex flex-col gap-1" key={line.label}>
              <div className="flex items-baseline justify-between gap-2">
                <span className="flex flex-wrap items-center gap-2 font-medium">
                  {line.label}
                  <EvidenceBadge evidence={line.source.evidence} source={line.source.source} />
                </span>
                {line.amount > 0 && <span className="tabular-nums">{inr(line.amount)}</span>}
              </div>
              <span className="text-muted-foreground">
                Paid by {line.paidBy}. Paid over to the government by {line.remittedBy}.
              </span>
            </li>
          ))}
        </ol>
        {inclusive && (
          <p className="text-muted-foreground">
            Inclusive reads the band on the per-night price less 5% GST, so 5% holds up to{" "}
            {inr(rules.stayGst.nightly * 1.05)}. From there to {inr(rules.stayGst.nightly * 1.18)},
            neither rate leaves a price before tax in its own band; this takes 18%.
          </p>
        )}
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
