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
import type { ReactNode } from "react"
import { Suspense, useState } from "react"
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
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Slider } from "@/components/ui/slider"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { copyToClipboard } from "@/lib/clipboard"

import type { Breakdown, CommissionGstMode, Scenario, TaxMode, TdsCase } from "./calculate"
import {
  calculate,
  commissionGstModes,
  kindOf,
  normalizeMix,
  parseAmount,
  taxModes,
  tdsCases,
} from "./calculate"
import type { Evidence, Gateway, Kind, KindId, SourceId } from "./rates"
import { gateways, kinds, rules, sources } from "./rates"

const AMOUNT_MAX = 1_00_00_000
const SLIDER_MAX = 50_000
const CUT_MAX = 50
const NIGHTS_MAX = 365
const UNITS_MAX = 1000

const modeLabels: Record<TaxMode, { description: string; suffix: string; tab: string }> = {
  exclusive: {
    description: "Taxes are added on top of the price.",
    suffix: "before tax",
    tab: "Exclusive",
  },
  inclusive: {
    description: "The guest pays the price, with taxes inside it.",
    suffix: "taxes inside",
    tab: "Inclusive",
  },
}

const commissionGstLabels: Record<CommissionGstMode, { description: string; tab: string }> = {
  inside: {
    description: "The platform absorbs the 18% GST inside its cut, as Airbnb does.",
    tab: "Inside the cut",
  },
  onTop: {
    description: "The platform bills the host its cut plus 18% GST.",
    tab: "On top, to the host",
  },
}

const tdsLabels: Record<TdsCase, string> = {
  nil: "Nil: individual or HUF with PAN, under ₹5 lakh this year",
  noPan: "5%: the host gave no PAN",
  pan: "0.1%: the host gave PAN",
}

const kindIds = kinds.map((kind) => kind.id)

// WHY: nuqs caches parsed values per parser identity, so the parsers live outside the component.
const parsers = {
  amount: parseAsFloat.withDefault(10_000),
  card: parseAsFloat.withDefault(0),
  commissionGst: parseAsStringLiteral(commissionGstModes).withDefault("inside"),
  cut: parseAsFloat.withDefault(10),
  extra: parseAsFloat.withDefault(0),
  guestFee: parseAsBoolean.withDefault(false),
  hostLiable: parseAsBoolean.withDefault(false),
  hostRegistered: parseAsBoolean.withDefault(false),
  kind: parseAsStringLiteral(kindIds).withDefault("stay"),
  mode: parseAsStringLiteral(taxModes).withDefault("inclusive"),
  nights: parseAsInteger.withDefault(1),
  split: parseAsBoolean.withDefault(true),
  tds: parseAsStringLiteral(tdsCases).withDefault("pan"),
  units: parseAsInteger.withDefault(1),
  upi: parseAsFloat.withDefault(100),
}

type NumberKey = "amount" | "cut" | "extra" | "nights" | "units"

const flow = [
  { color: "var(--chart-2)", key: "hostGets", label: "Host gets" },
  { color: "var(--success)", key: "platformKeeps", label: "Platform keeps" },
  { color: "var(--muted-foreground)", key: "government", label: "Government gets" },
  { color: "var(--destructive)", key: "gatewayFee", label: "Gateway fee" },
] as const

const chartConfig = Object.fromEntries(
  flow.map(({ color, key, label }) => [key, { color, label }]),
) satisfies ChartConfig

const inr = (rupees: number) =>
  `${rupees < 0 ? "−" : ""}₹${Math.abs(rupees).toLocaleString("en-IN", { maximumFractionDigits: 2, minimumFractionDigits: 2 })}`

const percent = (value: number) => `${value.toLocaleString("en-IN", { maximumFractionDigits: 2 })}%`

const bound = (value: number, min: number, max: number) =>
  Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min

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

function SourceBadges({ evidence, refs }: { evidence: Evidence; refs: readonly SourceId[] }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <Badge variant={evidence === "confirmed" ? "secondary" : "outline"}>{evidence}</Badge>
      {refs.map((id) => (
        <Badge
          key={id}
          render={
            <a href={sources[id].url} rel="noreferrer" target="_blank" title={sources[id].title} />
          }
          variant="outline"
        >
          {id}
          <RiExternalLinkLine />
        </Badge>
      ))}
    </span>
  )
}

function NumberField({
  children,
  id,
  integer,
  label,
  max,
  min,
  onValue,
  value,
}: {
  children?: ReactNode
  id: string
  integer?: boolean
  label: string
  max: number
  min: number
  onValue: (value: number | null) => void
  value: number
}) {
  const [text, setText] = useState(String(value))
  const [seen, setSeen] = useState(value)
  // WHY: a slider or a shared link moves the value; the typed text follows it only when it no longer reads as that value.
  if (value !== seen) {
    setSeen(value)
    if (parseAmount(text) !== value) setText(String(value))
  }

  return (
    <>
      <FieldLabel htmlFor={id} id={`${id}-label`}>
        {label}
      </FieldLabel>
      <Input
        autoComplete="off"
        id={id}
        inputMode={integer ? "numeric" : "decimal"}
        onBlur={() => {
          const parsed = parseAmount(text)
          if (parsed === null) return
          const next = bound(integer ? Math.floor(parsed) : parsed, min, max)
          setText(String(next))
          onValue(next)
        }}
        onChange={(event) => {
          const next = event.target.value
          if (!(integer ? /^[\d,]*$/ : /^[\d,]*\.?\d*$/).test(next)) return
          setText(next)
          onValue(parseAmount(next))
        }}
        type="text"
        value={text}
      />
      {children}
    </>
  )
}

function Calculator() {
  const [query, setQuery] = useQueryStates(parsers, { clearOnDefault: false, history: "replace" })
  const [blank, setBlank] = useState<Partial<Record<NumberKey, boolean>>>({})
  const kind = kindOf(query.kind)
  const [perDay, setPerDay] = useState(kind.perDay)
  // WHY: the nights and extra fields remount with the link's value when a stay type comes back, so their empty flags go with them.
  if (kind.perDay !== perDay) {
    setPerDay(kind.perDay)
    setBlank(({ extra: _extra, nights: _nights, ...rest }) => rest)
  }
  const mix = normalizeMix(query.upi, query.card)
  const amount = bound(query.amount, 0, AMOUNT_MAX)
  const cut = bound(query.cut, 0, CUT_MAX)
  const extra = kind.perDay && !blank.extra ? bound(query.extra, 0, AMOUNT_MAX) : 0
  const nights = kind.perDay ? bound(query.nights, 1, NIGHTS_MAX) : 1
  const units = bound(query.units, 1, UNITS_MAX)
  const scenario: Scenario = {
    amount,
    commissionGst: query.commissionGst,
    cut,
    extra,
    guestFee: query.guestFee,
    hostLiable: query.hostLiable,
    hostRegistered: query.hostLiable || query.hostRegistered,
    kind: query.kind,
    mix,
    mode: query.mode,
    nights,
    split: query.split,
    tds: query.tds,
    units,
  }
  const results = gateways.map((gateway) => ({ gateway, result: calculate(gateway, scenario) }))
  const best = results.reduce((a, b) => (b.result.platformKeeps > a.result.platformKeeps ? b : a))
  const chartData = results.map(({ gateway, result }) => ({ name: gateway.name, ...result }))
  const missing = blank.amount || blank.cut || blank.units || (kind.perDay && blank.nights)
  const unitWord = kind.perDay ? "room" : "person"
  const count = units * nights
  const countLabel = kind.perDay
    ? `${count} room-night${count === 1 ? "" : "s"}`
    : `${count} ${count === 1 ? "person" : "people"}`
  const set = (key: NumberKey) => (value: number | null) => {
    setBlank((current) => ({ ...current, [key]: value === null }))
    if (value !== null) void setQuery({ [key]: value })
  }

  return (
    <main className="mx-auto flex min-h-svh max-w-6xl flex-col gap-8 px-4 py-24 md:px-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-bold">Payment gateway fee calculator</h1>
        <p className="text-muted-foreground">
          A booking on Cashfree and Razorpay: what the guest pays, and where every rupee goes. Rates
          are from each gateway&apos;s own pricing page and the GST and income-tax rules in force on
          8 December 2026; each badge links its source and says if the rule is confirmed, open or
          estimated. Not tax or legal advice.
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
                <FieldLabel htmlFor="kind">Booking type</FieldLabel>
                <NativeSelect
                  className="w-full"
                  id="kind"
                  onChange={(event) => void setQuery({ kind: event.target.value as KindId })}
                  value={query.kind}
                >
                  {kinds.map((option) => (
                    <NativeSelectOption key={option.id} value={option.id}>
                      {option.label}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </Field>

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
                <NumberField
                  id="amount"
                  label={`Price per ${unitWord}${kind.perDay ? " per night" : ""}, ${modeLabels[query.mode].suffix} (₹)`}
                  max={AMOUNT_MAX}
                  min={0}
                  onValue={set("amount")}
                  value={query.amount}
                >
                  <Slider
                    aria-labelledby="amount-label"
                    largeStep={5000}
                    max={SLIDER_MAX}
                    onValueChange={(value) => set("amount")((value as number[])[0])}
                    step={500}
                    value={[Math.min(amount, SLIDER_MAX)]}
                  />
                  <FieldDescription>
                    The GST band reads one {unitWord}
                    {kind.perDay ? " for one night" : ""}, before GST.
                  </FieldDescription>
                </NumberField>
              </Field>

              <div className="grid grid-cols-2 gap-4">
                <Field>
                  <NumberField
                    id="units"
                    integer
                    label={kind.perDay ? "Rooms" : "People"}
                    max={UNITS_MAX}
                    min={1}
                    onValue={set("units")}
                    value={query.units}
                  />
                </Field>
                {kind.perDay && (
                  <Field>
                    <NumberField
                      id="nights"
                      integer
                      label="Nights"
                      max={NIGHTS_MAX}
                      min={1}
                      onValue={set("nights")}
                      value={query.nights}
                    />
                  </Field>
                )}
              </div>
              {!missing && (
                <p className="-mt-4 text-sm text-muted-foreground">
                  {inr(amount + extra)} × {countLabel} ={" "}
                  {inr(Math.round((amount + extra) * count * 100) / 100)},{" "}
                  {modeLabels[query.mode].suffix}.
                </p>
              )}

              {kind.perDay && (
                <Field>
                  <NumberField
                    id="extra"
                    label="Extra guest or bed, per room per night (₹)"
                    max={AMOUNT_MAX}
                    min={0}
                    onValue={(value) => {
                      setBlank((current) => ({ ...current, extra: value === null }))
                      void setQuery({ extra: value ?? 0 })
                    }}
                    value={query.extra}
                  >
                    <FieldDescription>
                      Adds to the room&apos;s value for the band; leave it empty for none. Open: a
                      question for a CA.
                    </FieldDescription>
                  </NumberField>
                </Field>
              )}

              <Field>
                <NumberField
                  id="cut"
                  label="Platform cut (%)"
                  max={CUT_MAX}
                  min={0}
                  onValue={set("cut")}
                  value={query.cut}
                >
                  <Slider
                    aria-labelledby="cut-label"
                    largeStep={5}
                    max={CUT_MAX}
                    onValueChange={(value) => set("cut")((value as number[])[0])}
                    step={0.5}
                    value={[cut]}
                  />
                </NumberField>
              </Field>

              <Field>
                <FieldLabel>GST on the platform cut</FieldLabel>
                <Tabs
                  onValueChange={(mode) =>
                    void setQuery({ commissionGst: mode as CommissionGstMode })
                  }
                  value={query.commissionGst}
                >
                  <TabsList className="w-full">
                    {commissionGstModes.map((mode) => (
                      <TabsTrigger key={mode} value={mode}>
                        {commissionGstLabels[mode].tab}
                      </TabsTrigger>
                    ))}
                  </TabsList>
                </Tabs>
                <FieldDescription>
                  {commissionGstLabels[query.commissionGst].description}
                </FieldDescription>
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
                    false,
                  ],
                  [
                    "hostLiable",
                    "Host is liable to register",
                    "Turnover above ₹20 lakh, or ₹10 lakh in special category States. The host then pays a stay's GST, and the platform holds back TCS.",
                    false,
                  ],
                  [
                    "hostRegistered",
                    "Host is GST-registered",
                    "GSTIN on file. The host owes GST on an experience, with TCS; the platform pays a meal's or a cab's, and a stay's unless the host is liable.",
                    query.hostLiable,
                  ],
                  [
                    "guestFee",
                    "Guest service fee",
                    query.mode === "exclusive"
                      ? `${percent(rules.guestFee.percent)} of the price, plus GST (estimated).`
                      : "Counts only when exclusive.",
                    query.mode !== "exclusive",
                  ],
                ] as const
              ).map(([key, label, description, disabled]) => (
                <Field key={key} orientation="horizontal">
                  <Switch
                    checked={key === "hostRegistered" ? scenario.hostRegistered : query[key]}
                    disabled={disabled}
                    id={key}
                    onCheckedChange={(checked) => void setQuery({ [key]: checked })}
                  />
                  <div className="flex flex-col gap-0.5">
                    <FieldLabel htmlFor={key}>{label}</FieldLabel>
                    <FieldDescription>{description}</FieldDescription>
                  </div>
                </Field>
              ))}

              <Field>
                <FieldLabel htmlFor="tds">TDS on the host</FieldLabel>
                <NativeSelect
                  className="w-full"
                  id="tds"
                  onChange={(event) => void setQuery({ tds: event.target.value as TdsCase })}
                  value={query.tds}
                >
                  {tdsCases.map((option) => (
                    <NativeSelectOption key={option} value={option}>
                      {tdsLabels[option]}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </Field>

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

        {!missing && best.result.guestPays > 0 ? (
          <div className="flex min-w-0 flex-col gap-6">
            <MoneyFlow name={best.gateway.name} result={best.result} />

            <div className="grid gap-6 md:grid-cols-2">
              {results.map(({ gateway, result }) => (
                <GatewayCard
                  best={gateway.id === best.gateway.id}
                  gateway={gateway}
                  inside={query.commissionGst === "inside"}
                  key={gateway.id}
                  result={result}
                  split={scenario.split}
                />
              ))}
            </div>

            <HowTaxesWork
              count={count}
              gateway={best.gateway}
              inclusive={scenario.mode === "inclusive"}
              inside={query.commissionGst === "inside"}
              kind={kind}
              result={best.result}
              tds={query.tds}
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
                Enter the price, how many, and the platform cut, and the split between host,
                platform, government and gateway shows here.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        )}
      </div>

      <Sources />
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
        <p className="text-sm text-muted-foreground">
          Host gets is before TCS and TDS, which the platform holds back and pays over as tax, so
          the host is paid {inr(result.hostPayout)}.
          {result.gatewayGst > 0 &&
            ` The gateway fee is before its ${inr(result.gatewayGst)} GST; the platform takes ${inr(result.creditUsed)} of it back as credit${result.unusedCredit > 0 ? `, and the ${inr(result.unusedCredit)} it cannot take back counts against what it keeps` : ""}.`}
        </p>
        {result.platformKeeps < 0 && (
          <p className="text-sm text-destructive">
            The gateway fee and the GST the platform cannot take back are more than its share of
            this booking, so the platform pays to take it.
          </p>
        )}
      </CardContent>
    </Card>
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

function GatewayCard({
  best,
  gateway,
  inside,
  result,
  split,
}: {
  best: boolean
  gateway: Gateway
  inside: boolean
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
          Gateway fee {inr(result.gatewayFee)} before GST, platform keeps{" "}
          {inr(result.platformKeeps)}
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
          <Row label="Payment fee" value={result.methodFee} />
          {split && <Row label={`${gateway.split.product} fee`} value={result.splitFee} />}
          <Row label="Gateway fee, before GST" strong value={result.gatewayFee} />
          <Row label="18% GST on it" value={result.gatewayGst} />
          <Row label="of which taken back as credit" value={result.creditUsed} />
        </dl>
        <dl className="flex flex-col gap-1 border-t pt-4">
          <Row label="Platform cut" value={result.commission} />
          {result.guestFeeAmount > 0 && (
            <Row label="Guest service fee" value={result.guestFeeAmount} />
          )}
          {inside && <Row label="18% GST inside the cut" value={-result.commissionGst} />}
          <Row label="Gateway fee, before GST" value={-result.gatewayFee} />
          {result.unusedCredit > 0 && (
            <Row label="Gateway GST it cannot use as credit" value={-result.unusedCredit} />
          )}
          <Row label="Platform keeps" strong value={result.platformKeeps} />
        </dl>
        <dl className="flex flex-col gap-1 border-t pt-4">
          <Row label="Government gets" strong value={result.government} />
          <Row label="Host gets" strong value={result.hostGets} />
          <Row label="less TCS and TDS" value={-(result.tcs + result.tds)} />
          <Row label="Host is paid" value={result.hostPayout} />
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

type Line = {
  amount: number
  evidence: Evidence
  label: string
  paidBy: string
  refs: readonly SourceId[]
  remittedBy: string
}

function supplyLine(kind: Kind, count: number, result: Breakdown): Line {
  if (result.supplyGstPaidBy === "exempt")
    return {
      amount: 0,
      evidence: kind.evidence,
      label: `No GST: ${kind.label.toLowerCase()} is exempt at this price`,
      paidBy: "nobody",
      refs: kind.refs,
      remittedBy: "nobody",
    }
  if (result.supplyGstPaidBy === "nobody")
    return {
      amount: 0,
      evidence: "confirmed",
      label: "No GST: the host is not registered",
      paidBy:
        "nobody: this is not a s.9(5) service, so the host would owe it, and a host under ₹20 lakh selling through a platform need not register",
      refs: ["R25", "R34"],
      remittedBy: "nobody",
    }
  const each =
    count > 1
      ? `, worked per ${kind.perDay ? "room per night" : "person"}, rounded, then times ${count}`
      : ""
  return {
    amount: result.supplyGst,
    evidence: kind.evidence,
    label: `GST on the ${kind.label.toLowerCase()}, ${percent(result.supplyGstPercent)} of ${inr(result.supplyValue)} before tax${each}`,
    paidBy: "the guest",
    refs: kind.refs,
    remittedBy:
      result.supplyGstPaidBy === "platform" ? "the platform, under s.9(5), in cash" : "the host",
  }
}

function HowTaxesWork({
  count,
  gateway,
  inclusive,
  inside,
  kind,
  result,
  tds,
}: {
  count: number
  gateway: Gateway
  inclusive: boolean
  inside: boolean
  kind: Kind
  result: Breakdown
  tds: TdsCase
}) {
  const tdsNote =
    tds === "noPan"
      ? ", as the host gave no PAN"
      : tds === "nil"
        ? ": an individual or HUF host with PAN under ₹5 lakh this year"
        : ""
  const lines: Line[] = [
    supplyLine(kind, count, result),
    ...(result.guestFeeGst > 0
      ? [
          {
            amount: result.guestFeeGst,
            evidence: rules.feeGst.evidence,
            label: `GST on the ${inr(result.guestFeeAmount)} guest service fee, ${percent(rules.feeGst.percent)}`,
            paidBy: "the guest",
            refs: rules.feeGst.refs,
            remittedBy: "the platform",
          },
        ]
      : []),
    {
      amount: result.commissionGst,
      evidence: rules.feeGst.evidence,
      label: `GST on the platform's ${inr(result.commission)} cut, ${percent(rules.feeGst.percent)}, ${inside ? "inside it" : "on top"}`,
      paidBy: `${inside ? "the platform, from its cut" : "the host, on top of the cut"}; ${result.hostCredit ? "the host, registered, takes it back as input credit" : "the host cannot take it back as credit, as it is not registered or sells without ITC"}`,
      refs: rules.feeGst.refs,
      remittedBy:
        result.creditUsed > 0 ? "the platform, less its gateway GST credit" : "the platform",
    },
    {
      amount: result.gatewayGst,
      evidence: result.cardGstExempt ? "open" : "confirmed",
      label: `GST on the ${gateway.name} fee, ${percent(rules.feeGst.percent)}${result.cardGstExempt ? ", none on the card part: settlement of a card payment of ₹2,000 or less is exempt, tech fees are not, and whether a gateway applies it is not published, so its invoice decides" : ""}`,
      paidBy: `the platform, which takes ${inr(result.creditUsed)} back as credit against its own ${inr(result.outputGst)} GST on its cut and fee${result.unusedCredit > 0 ? `; the other ${inr(result.unusedCredit)} it cannot take back` : ""}`,
      refs: result.cardGstExempt ? ["R41", "R42"] : ["R41"],
      remittedBy: gateway.name,
    },
    result.supplyGstPaidBy === "host"
      ? {
          amount: result.tcs,
          evidence: rules.tcs.evidence,
          label: `TCS, ${percent(rules.tcs.percent)} of the value before tax`,
          paidBy: "the host: held back from the payout and claimed back as tax credit",
          refs: rules.tcs.refs,
          remittedBy: "the platform",
        }
      : {
          amount: 0,
          evidence: rules.tcs.evidence,
          label: "No TCS",
          paidBy:
            result.supplyGstPaidBy === "platform"
              ? "nobody: section 52 leaves out a service taxed on the platform under s.9(5)"
              : "nobody: the host owes no GST on this booking",
          refs: result.supplyGstPaidBy === "platform" ? ["R8", "R25"] : rules.tcs.refs,
          remittedBy: "nobody",
        },
    {
      amount: result.tds,
      evidence: "open",
      label: `TDS, ${percent(rules.tds[tds])} of the value before tax${tdsNote}; whether GST shown apart counts in the base is open`,
      paidBy: "the host: held back from the payout and claimed back against income tax",
      refs: rules.tds.refs,
      remittedBy: "the platform",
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
                  <SourceBadges evidence={line.evidence} refs={line.refs} />
                </span>
                {line.amount > 0 && <span className="tabular-nums">{inr(line.amount)}</span>}
              </div>
              <span className="text-muted-foreground">
                Paid by {line.paidBy}. Paid over to the government by {line.remittedBy}.
              </span>
            </li>
          ))}
        </ol>
        {result.unusedCredit > 0 && (
          <p className="text-destructive">
            The gateway&apos;s {inr(result.gatewayGst)} GST is more than the platform&apos;s own{" "}
            {inr(result.outputGst)} GST on its cut and fee. The rest, {inr(result.unusedCredit)},
            has nothing to set against on this booking, and credit never pays GST under s.9(5),
            which goes in cash, so it counts as a cost here (R41).
          </p>
        )}
        {inclusive && kind.bands.length > 1 && (
          <p className="text-muted-foreground">
            Inclusive solves the band: the lower rate holds while the price less that rate fits its
            band; above that, the higher rate comes out of the price.
          </p>
        )}
      </CardContent>
    </Card>
  )
}

function Sources() {
  return (
    <footer className="flex flex-col gap-2 text-sm text-muted-foreground">
      <h2 className="font-medium text-foreground">Sources</h2>
      <ol className="flex flex-col gap-1">
        {(Object.keys(sources) as SourceId[]).map((id) => (
          <li key={id}>
            <span className="font-medium text-foreground">{id}</span>{" "}
            <a
              className="underline underline-offset-4"
              href={sources[id].url}
              rel="noreferrer"
              target="_blank"
            >
              {sources[id].title}
            </a>
          </li>
        ))}
      </ol>
    </footer>
  )
}

export default function PaymentCalculatorPage() {
  return (
    <Suspense>
      <Calculator />
    </Suspense>
  )
}
