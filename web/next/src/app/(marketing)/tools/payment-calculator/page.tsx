"use client"

import { RiCalculatorLine, RiLinkM } from "@remixicon/react"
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

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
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
import { gateways, kinds, rules } from "./rates"
import { register } from "./register"

const AMOUNT_MAX = 1_00_00_000
const CUT_MAX = 50
const NIGHTS_MAX = 365
const UNITS_MAX = 1000

// WHY: below md every control is 44 px tall with 16 px text, so a tap lands and iOS does not zoom.
const tall = "h-11 md:h-8"
const tabsList = "w-full group-data-horizontal/tabs:h-auto md:group-data-horizontal/tabs:h-8"
const tabsTrigger = "h-11 text-base md:h-[calc(100%-1px)] md:text-sm"
const selectTrigger =
  "w-full text-base data-[size=default]:h-11 md:text-sm md:data-[size=default]:h-8"
const selectItem = "min-h-11 text-base md:min-h-0 md:text-sm"
const accordionTrigger = "min-h-11 items-center"

const modeLabels: Record<TaxMode, { description: string; suffix: string; tab: string }> = {
  exclusive: {
    description: "Taxes go on top of the price.",
    suffix: "before tax",
    tab: "Exclusive",
  },
  inclusive: {
    description: "Taxes are inside the price.",
    suffix: "taxes inside",
    tab: "Inclusive",
  },
}

const commissionGstLabels: Record<CommissionGstMode, string> = {
  inside: "Inside the cut",
  onTop: "On top, to the host",
}

const tdsLabels: Record<TdsCase, string> = {
  nil: "Nil: small host with PAN",
  noPan: "5%: no PAN",
  pan: "0.1%: PAN on file",
}

const gatewayIds = ["cashfree", "razorpay"] as const satisfies readonly Gateway["id"][]
const kindIds = kinds.map((kind) => kind.id)
const kindItems = kinds.map((kind) => ({ label: kind.label, value: kind.id }))
const gatewayItems = gateways.map((gateway) => ({ label: gateway.name, value: gateway.id }))
const tdsItems = tdsCases.map((value) => ({ label: tdsLabels[value], value }))

// WHY: nuqs caches parsed values per parser identity, so the parsers live outside the component.
const parsers = {
  amount: parseAsFloat.withDefault(10_000),
  card: parseAsFloat.withDefault(0),
  commissionGst: parseAsStringLiteral(commissionGstModes).withDefault("inside"),
  cut: parseAsFloat.withDefault(10),
  extra: parseAsFloat.withDefault(0),
  gateway: parseAsStringLiteral(gatewayIds).withDefault("cashfree"),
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

const segments = [
  { color: "bg-chart-2", key: "hostPayout", label: "Host gets" },
  { color: "bg-success", key: "platformKeeps", label: "You keep" },
  { color: "bg-muted-foreground", key: "taxes", label: "Taxes" },
  { color: "bg-destructive", key: "gatewayFee", label: "Gateway fee" },
] as const

const inr = (rupees: number) =>
  `${rupees < 0 ? "−" : ""}₹${Math.abs(rupees).toLocaleString("en-IN", { maximumFractionDigits: 2, minimumFractionDigits: 2 })}`

const percent = (value: number) => `${value.toLocaleString("en-IN", { maximumFractionDigits: 2 })}%`

const bound = (value: number, min: number, max: number) =>
  Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min

// WHY: a long amount steps down a size so it never wraps or pushes the 2 by 2 grid wider than a 375 px screen.
const amountSize = (text: string) =>
  text.length <= 12 ? "text-xl" : text.length <= 16 ? "text-base" : "text-xs"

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
  // WHY: a shared link moves the value; the typed text follows it only when it no longer reads as that value.
  if (value !== seen) {
    setSeen(value)
    if (parseAmount(text) !== value) setText(String(value))
  }

  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input
        autoComplete="off"
        className={tall}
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
    </Field>
  )
}

function SwitchField({
  checked,
  description,
  disabled,
  id,
  label,
  onChange,
}: {
  checked: boolean
  description: string
  disabled?: boolean
  id: string
  label: string
  onChange: (checked: boolean) => void
}) {
  return (
    <Field className="min-h-11" orientation="horizontal">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
        <FieldDescription>{description}</FieldDescription>
      </div>
      <Switch
        checked={checked}
        className="after:-inset-y-3.5 md:after:-inset-y-2"
        disabled={disabled}
        id={id}
        onCheckedChange={onChange}
      />
    </Field>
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
  const gateway = gateways.find((option) => option.id === query.gateway) ?? gateways[0]
  const other = gateways.find((option) => option.id !== gateway.id) ?? gateways[1]
  const result = calculate(gateway, scenario)
  const otherKeeps = calculate(other, scenario).platformKeeps
  const missing = blank.amount || blank.cut || blank.units || (kind.perDay && blank.nights)
  const count = units * nights
  const set = (key: NumberKey) => (value: number | null) => {
    setBlank((current) => ({ ...current, [key]: value === null }))
    if (value !== null) void setQuery({ [key]: value })
  }

  return (
    <main className="mx-auto flex min-h-svh w-full max-w-5xl flex-col gap-6 px-4 py-12 md:px-6 md:py-24 lg:grid lg:grid-cols-[22rem_minmax(0,1fr)] lg:grid-rows-[auto_auto_1fr_auto] lg:items-start lg:gap-8">
      <header className="flex flex-col gap-2 lg:col-span-2">
        <h1 className="text-2xl font-bold md:text-3xl">Payment calculator</h1>
        <p className="text-muted-foreground">
          See what a guest pays for a booking, and who gets each rupee.
        </p>
      </header>

      <Card className="lg:row-span-2">
        <CardContent>
          <h2 className="sr-only">Your booking</h2>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="kind">Booking type</FieldLabel>
              <Select
                items={kindItems}
                onValueChange={(value) => value && void setQuery({ kind: value as KindId })}
                value={query.kind}
              >
                <SelectTrigger className={selectTrigger} id="kind">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {kindItems.map((item) => (
                    <SelectItem className={selectItem} key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <Field>
              <Tabs
                onValueChange={(mode) => void setQuery({ mode: mode as TaxMode })}
                value={query.mode}
              >
                <TabsList aria-label="Taxes in the price" className={tabsList}>
                  {taxModes.map((mode) => (
                    <TabsTrigger className={tabsTrigger} key={mode} value={mode}>
                      {modeLabels[mode].tab}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </Tabs>
              <FieldDescription>{modeLabels[query.mode].description}</FieldDescription>
            </Field>

            <NumberField
              id="amount"
              label={`Price per ${kind.perDay ? "night" : "person"} (₹)`}
              max={AMOUNT_MAX}
              min={0}
              onValue={set("amount")}
              value={query.amount}
            />

            <div className="grid gap-4 md:grid-cols-2">
              {kind.perDay && (
                <NumberField
                  id="nights"
                  integer
                  label="Nights"
                  max={NIGHTS_MAX}
                  min={1}
                  onValue={set("nights")}
                  value={query.nights}
                />
              )}
              <NumberField
                id="cut"
                label="Platform cut (%)"
                max={CUT_MAX}
                min={0}
                onValue={set("cut")}
                value={query.cut}
              />
            </div>

            <Accordion>
              <AccordionItem value="more">
                <AccordionTrigger className={accordionTrigger}>More options</AccordionTrigger>
                <AccordionContent>
                  <FieldGroup className="pt-2">
                    <NumberField
                      id="units"
                      integer
                      label={kind.perDay ? "Rooms" : "People"}
                      max={UNITS_MAX}
                      min={1}
                      onValue={set("units")}
                      value={query.units}
                    />
                    {kind.perDay && (
                      <NumberField
                        id="extra"
                        label="Extra guest or bed, per room per night (₹)"
                        max={AMOUNT_MAX}
                        min={0}
                        onValue={set("extra")}
                        value={query.extra}
                      />
                    )}

                    <Field>
                      <FieldLabel htmlFor="gateway">Payment gateway</FieldLabel>
                      <Select
                        items={gatewayItems}
                        onValueChange={(value) =>
                          value && void setQuery({ gateway: value as Gateway["id"] })
                        }
                        value={gateway.id}
                      >
                        <SelectTrigger className={selectTrigger} id="gateway">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {gatewayItems.map((item) => (
                            <SelectItem className={selectItem} key={item.value} value={item.value}>
                              {item.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </Field>

                    <Field>
                      <FieldLabel id="mix-label">How guests pay</FieldLabel>
                      <Slider
                        aria-labelledby="mix-label"
                        className="**:data-[slot=slider-thumb]:after:-inset-4 md:**:data-[slot=slider-thumb]:after:-inset-2"
                        onValueChange={(value) => {
                          const [upi, upiAndCard] = value as number[]
                          void setQuery({ card: upiAndCard - upi, upi })
                        }}
                        value={[mix.upi, mix.upi + mix.card]}
                      />
                      <FieldDescription className="tabular-nums">
                        UPI {percent(mix.upi)} · Card {percent(mix.card)} · Foreign card{" "}
                        {percent(mix.foreign)}
                      </FieldDescription>
                    </Field>

                    <SwitchField
                      checked={query.split}
                      description="The gateway pays each host their share."
                      id="split"
                      label="Gateway splits the payment"
                      onChange={(checked) => void setQuery({ split: checked })}
                    />
                    <SwitchField
                      checked={query.hostLiable}
                      description="Turnover above ₹20 lakh, or ₹10 lakh in special category States."
                      id="hostLiable"
                      label="Host is liable to register for GST"
                      onChange={(checked) => void setQuery({ hostLiable: checked })}
                    />
                    <SwitchField
                      checked={scenario.hostRegistered}
                      description="GSTIN on file."
                      disabled={query.hostLiable}
                      id="hostRegistered"
                      label="Host is GST-registered"
                      onChange={(checked) => void setQuery({ hostRegistered: checked })}
                    />

                    <Field>
                      <FieldLabel htmlFor="tds">TDS on the host</FieldLabel>
                      <Select
                        items={tdsItems}
                        onValueChange={(value) => value && void setQuery({ tds: value as TdsCase })}
                        value={query.tds}
                      >
                        <SelectTrigger className={selectTrigger} id="tds">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {tdsItems.map((item) => (
                            <SelectItem className={selectItem} key={item.value} value={item.value}>
                              {item.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </Field>

                    <Field>
                      <FieldLabel>GST on the platform cut</FieldLabel>
                      <Tabs
                        onValueChange={(mode) =>
                          void setQuery({ commissionGst: mode as CommissionGstMode })
                        }
                        value={query.commissionGst}
                      >
                        <TabsList aria-label="GST on the platform cut" className={tabsList}>
                          {commissionGstModes.map((mode) => (
                            <TabsTrigger className={tabsTrigger} key={mode} value={mode}>
                              {commissionGstLabels[mode]}
                            </TabsTrigger>
                          ))}
                        </TabsList>
                      </Tabs>
                    </Field>

                    <SwitchField
                      checked={query.guestFee}
                      description={
                        query.mode === "exclusive"
                          ? `${percent(rules.guestFee.percent)} of the price, plus GST.`
                          : "Counts only when exclusive."
                      }
                      disabled={query.mode !== "exclusive"}
                      id="guestFee"
                      label="Guest service fee"
                      onChange={(checked) => void setQuery({ guestFee: checked })}
                    />
                  </FieldGroup>
                </AccordionContent>
              </AccordionItem>
            </Accordion>

            <Button
              className={cn(tall, "w-full")}
              onClick={() => void copyToClipboard(window.location.href, "Link copied")}
              variant="outline"
            >
              <RiLinkM />
              Copy link
            </Button>
          </FieldGroup>
        </CardContent>
      </Card>

      <section
        aria-labelledby="result-heading"
        className="sticky bottom-0 z-10 -mx-4 bg-background px-4 pt-2 pb-4 md:-mx-6 md:px-6 lg:static lg:mx-0 lg:p-0"
      >
        <h2 className="sr-only" id="result-heading">
          Result on {gateway.name}
        </h2>
        {!missing && result.guestPays > 0 ? (
          <Results result={result} />
        ) : (
          <Empty className="border p-4">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <RiCalculatorLine />
              </EmptyMedia>
              <EmptyTitle>Type a price to begin</EmptyTitle>
              <EmptyDescription>Fill in the price, nights and platform cut.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        )}
      </section>

      {!missing && result.guestPays > 0 && (
        <div className="flex min-w-0 flex-col gap-4 lg:col-start-2">
          <p className="text-sm text-muted-foreground">
            On {other.name} you keep{" "}
            <span className="whitespace-nowrap text-foreground tabular-nums">
              {inr(otherKeeps)}
            </span>
            .
          </p>
          {result.platformKeeps < 0 && (
            <p className="text-sm text-destructive">
              The gateway fee and the GST you cannot take back are more than your share, so you pay
              to take this booking.
            </p>
          )}
          <Accordion>
            <AccordionItem value="breakdown">
              <AccordionTrigger className={accordionTrigger}>See the breakdown</AccordionTrigger>
              <AccordionContent>
                <Breakdowns
                  count={count}
                  gateway={gateway}
                  inclusive={scenario.mode === "inclusive"}
                  inside={query.commissionGst === "inside"}
                  kind={kind}
                  result={result}
                  split={scenario.split}
                  tds={query.tds}
                />
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        </div>
      )}

      <Accordion className="lg:col-span-2">
        <AccordionItem value="sources">
          <AccordionTrigger className={accordionTrigger}>Sources</AccordionTrigger>
          <AccordionContent>
            <Sources />
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </main>
  )
}

function Results({ result }: { result: Breakdown }) {
  const taxes = result.government + result.tcs + result.tds
  const values = { ...result, taxes }
  const numbers = [
    { color: "", label: "Guest pays", value: result.guestPays },
    ...segments.slice(0, 3).map(({ color, key, label }) => ({ color, label, value: values[key] })),
  ]

  return (
    <Card className="py-4 shadow-md lg:shadow-none">
      <CardContent className="flex flex-col gap-3 px-4">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 md:grid-cols-4">
          {numbers.map(({ color, label, value }) => (
            <div className="flex min-w-0 flex-col" key={label}>
              <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
                {color && <span className={cn("size-2 rounded-full", color)} />}
                {label}
              </dt>
              <dd
                className={cn(
                  "font-semibold whitespace-nowrap tabular-nums",
                  amountSize(inr(value)),
                  value < 0 && "text-destructive",
                )}
              >
                {inr(value)}
              </dd>
            </div>
          ))}
        </dl>
        <div aria-hidden className="flex h-3 w-full overflow-hidden rounded-full bg-muted">
          {segments.map(({ color, key }) => (
            <div
              className={color}
              key={key}
              style={{ width: `${(Math.max(0, values[key]) / result.guestPays) * 100}%` }}
            />
          ))}
        </div>
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <span className="size-2 rounded-full bg-destructive" />
          Gateway fee <span className="tabular-nums">{inr(result.gatewayFee)}</span>
        </p>
      </CardContent>
    </Card>
  )
}

function Row({ label, strong, value }: { label: string; strong?: boolean; value: number }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className={cn("min-w-0", strong ? "font-medium" : "text-muted-foreground")}>{label}</dt>
      <dd
        className={cn(
          "whitespace-nowrap tabular-nums",
          strong && "font-medium",
          strong && value < 0 && "text-destructive",
        )}
      >
        {inr(value)}
      </dd>
    </div>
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

function Breakdowns({
  count,
  gateway,
  inclusive,
  inside,
  kind,
  result,
  split,
  tds,
}: {
  count: number
  gateway: Gateway
  inclusive: boolean
  inside: boolean
  kind: Kind
  result: Breakdown
  split: boolean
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
    <div className="flex flex-col gap-6 pt-2">
      <dl className="flex flex-col gap-1">
        <Row label="Guest pays" strong value={result.guestPays} />
        <Row label="GST on the booking" value={-result.supplyGst} />
        {result.guestFeeAmount > 0 && (
          <Row
            label="Guest service fee and its GST"
            value={-(result.guestFeeAmount + result.guestFeeGst)}
          />
        )}
        <Row label="Value before tax" strong value={result.supplyValue} />
        <Row label="Platform cut" value={-result.commission} />
        {!inside && (
          <Row label="18% GST on the cut, billed to the host" value={-result.commissionGst} />
        )}
        <Row label="Host gets" strong value={result.hostGets} />
        <Row label="TCS and TDS held back" value={-(result.tcs + result.tds)} />
        <Row label="Host is paid" strong value={result.hostPayout} />
      </dl>

      <dl className="flex flex-col gap-1">
        <Row label="Platform cut" value={result.commission} />
        {result.guestFeeAmount > 0 && (
          <Row label="Guest service fee" value={result.guestFeeAmount} />
        )}
        {inside && <Row label="18% GST inside the cut" value={-result.commissionGst} />}
        <Row label={`${gateway.name} payment fee`} value={-result.methodFee} />
        {split && <Row label={`${gateway.split.product} fee`} value={-result.splitFee} />}
        {result.unusedCredit > 0 && (
          <Row label="Gateway GST you cannot take back" value={-result.unusedCredit} />
        )}
        <Row label="You keep" strong value={result.platformKeeps} />
      </dl>

      <section aria-labelledby="taxes-heading" className="flex flex-col gap-3">
        <h4 className="font-semibold" id="taxes-heading">
          How taxes work
        </h4>
        <ol className="flex flex-col gap-3">
          {lines.map((line) => (
            <li className="flex flex-col gap-1" key={line.label}>
              <div className="flex items-baseline justify-between gap-4">
                <span className="min-w-0 font-medium">{line.label}</span>
                {line.amount > 0 && (
                  <span className="whitespace-nowrap tabular-nums">{inr(line.amount)}</span>
                )}
              </div>
              <span className="text-muted-foreground">
                Paid by {line.paidBy}. Paid over to the government by {line.remittedBy}. (
                {line.evidence}, {line.refs.join(", ")})
              </span>
            </li>
          ))}
        </ol>
        {result.unusedCredit > 0 && (
          <p className="text-destructive">
            The gateway&apos;s {inr(result.gatewayGst)} GST is more than your own{" "}
            {inr(result.outputGst)} GST on the cut and fee. The other {inr(result.unusedCredit)} has
            nothing to set against, and credit never pays GST under s.9(5), so it counts as a cost
            (R41).
          </p>
        )}
        {inclusive && kind.bands.length > 1 && (
          <p className="text-muted-foreground">
            Inclusive solves the band: the lower rate holds while the price less that rate fits its
            band; above that, the higher rate comes out of the price.
          </p>
        )}
      </section>

      <ul className="flex list-disc flex-col gap-1 pl-4 text-muted-foreground">
        {result.splitBlocked && (
          <li className="text-destructive">
            {gateway.split.product} takes INR payments only, so foreign card bookings go to your own
            account first and then to the host by payout.
          </li>
        )}
        {gateway.notes.map((note) => (
          <li key={note}>{note}</li>
        ))}
        <li>
          RBI lets a gateway pay hosts straight from its account only for a platform with more than
          ₹40 lakh yearly turnover. Below that, turn the split off and pay each host by payout.
        </li>
      </ul>
    </div>
  )
}

const openItems = [
  ...kinds.filter((kind) => kind.evidence === "open").map((kind) => `${kind.label}: the 18% rate`),
  "Extra guest or bed: whether it adds to the room's value for the band",
  "TDS: whether GST shown apart counts in the base",
  "Card settlement up to ₹2,000: whether a gateway applies the exemption",
  `Guest service fee: ${percent(rules.guestFee.percent)} is an estimate`,
  "Cashfree Easy Split: whether its fee is on the full payment",
]

function Sources() {
  return (
    <div className="flex min-w-0 flex-col gap-6 pt-2">
      <div className="grid gap-6 md:grid-cols-2 md:gap-x-8">
        {[...register, { rows: [], title: "Still open" }].map((group, index) => (
          <section
            aria-labelledby={`sources-${index}`}
            className="flex min-w-0 flex-col gap-1"
            key={group.title}
          >
            <h4 className="font-semibold" id={`sources-${index}`}>
              {group.title}
            </h4>
            {group.rows.length > 0 ? (
              <ul className="flex flex-col">
                {group.rows.map((row) => (
                  <li key={`${row.url} ${row.title}`}>
                    <a
                      className="flex min-h-11 flex-col justify-center py-1.5 break-words no-underline!"
                      href={row.url}
                      rel="noopener noreferrer"
                      target="_blank"
                    >
                      <span className="underline underline-offset-3">
                        {row.id && `${row.id} `}
                        {row.title}
                      </span>
                      <span className="text-muted-foreground">{row.backs}</span>
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <ul className="flex list-disc flex-col gap-1 pl-4 text-muted-foreground">
                {openItems.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
      <p className="text-muted-foreground">
        Rules in force on 8 December 2026. Every link was checked that day. Not tax or legal advice.
      </p>
    </div>
  )
}

export default function PaymentCalculatorPage() {
  return (
    <Suspense>
      <Calculator />
    </Suspense>
  )
}
