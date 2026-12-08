"use client"

import type { RemixiconComponentType } from "@remixicon/react"
import {
  RiAncientPavilionLine,
  RiArrowLeftSLine,
  RiCloseLine,
  RiBankLine,
  RiBookOpenLine,
  RiCake3Line,
  RiCalculatorLine,
  RiCarLine,
  RiFilmLine,
  RiHotelLine,
  RiLeafLine,
  RiLinkM,
  RiMap2Line,
  RiPaletteLine,
  RiRestaurantLine,
  RiRunLine,
  RiSailboatLine,
  RiSettings3Line,
  RiSuitcaseLine,
  RiTaxiLine,
  RiTicketLine,
  RiTrophyLine,
} from "@remixicon/react"
import { cn } from "cn"
import { useSearchParams } from "next/navigation"
import { useQueryStates } from "nuqs"
import type { ReactNode } from "react"
import { Suspense, useState, useSyncExternalStore } from "react"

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
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { Slider } from "@/components/ui/slider"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useIsMobile } from "@/hooks/use-mobile"
import { copyToClipboard } from "@/lib/clipboard"

import type { Breakdown, CommissionGstMode, Scenario, TaxMode, TdsCase } from "./calculate"
import {
  calculate,
  kindOf,
  normalizeMix,
  parseAmount,
  rateGap,
  sharesOf,
  taxModes,
  tdsCases,
} from "./calculate"
import type { Settings } from "./params"
import {
  bookingParsers,
  linkOf,
  opensCalculator,
  parsers,
  readStored,
  resolveSettings,
  serializeSettings,
  settingKeys,
  settingParsers,
} from "./params"
import type { Evidence, Gateway, Kind, KindId, SourceId } from "./rates"
import { gateways, rules } from "./rates"
import { register } from "./register"

const AMOUNT_MAX = 1_00_00_000
const CUT_MAX = 50
const NIGHTS_MAX = 365
const UNITS_MAX = 1000

// WHY: below md every control is 44 px tall and every field takes 16 px text, so a tap lands and iOS does not zoom.
const tall = "h-11 md:h-8"
const tabsList =
  "w-full p-0 group-data-horizontal/tabs:h-11 md:p-[3px] md:group-data-horizontal/tabs:h-8"
const tabsTrigger = "h-full md:h-[calc(100%-1px)]"
const selectTrigger =
  "w-full text-base data-[size=default]:h-11 md:text-sm md:data-[size=default]:h-8"
const selectItem = "min-h-11 text-base md:min-h-0 md:text-sm"
const accordionTrigger = "min-h-11 items-center"

const modeLabels: Record<TaxMode, { description: string; tab: string }> = {
  exclusive: {
    description: "Taxes go on top of the price.",
    tab: "Exclusive",
  },
  inclusive: {
    description: "Taxes are inside the price.",
    tab: "Inclusive",
  },
}

const commissionGstLabels: Record<CommissionGstMode, string> = {
  inside: "Inside the cut (like Airbnb)",
  onTop: "Added on top (like MakeMyTrip)",
}

const tdsLabels: Record<TdsCase, string> = {
  nil: "Nil: small host with PAN",
  noPan: "5%: no PAN",
  pan: "0.1%: PAN on file",
}

const commissionGstItems = (["onTop", "inside"] as const).map((value) => ({
  label: commissionGstLabels[value],
  value,
}))
const gatewayItems = gateways.map((gateway) => ({ label: gateway.name, value: gateway.id }))
const tdsItems = tdsCases.map((value) => ({ label: tdsLabels[value], value }))
const tdsShort: Record<TdsCase, string> = { nil: "Nil TDS", noPan: "No PAN", pan: "PAN on file" }
const queryOptions = { clearOnDefault: false, history: "replace" } as const

const icons: Record<KindId, RemixiconComponentType> = {
  activity: RiRunLine,
  "art-class": RiPaletteLine,
  "cab-5": RiTaxiLine,
  "cab-18": RiCarLine,
  casino: RiTrophyLine,
  catering: RiCake3Line,
  cinema: RiFilmLine,
  class: RiBookOpenLine,
  event: RiTicketLine,
  meal: RiRestaurantLine,
  museum: RiBankLine,
  park: RiSailboatLine,
  "religious-stay": RiAncientPavilionLine,
  stay: RiHotelLine,
  tour: RiMap2Line,
  "tour-package": RiSuitcaseLine,
  wellness: RiLeafLine,
}

const tileNames: Record<KindId, string> = {
  activity: "Activity or sport",
  "art-class": "Art class",
  "cab-5": "Cab, 5%",
  "cab-18": "Cab, 18%",
  casino: "IPL or casino",
  catering: "Catering",
  cinema: "Cinema",
  class: "Other class",
  event: "Event ticket",
  meal: "Restaurant meal",
  museum: "Museum or zoo",
  park: "Theme park",
  "religious-stay": "Religious stay",
  stay: "Stay",
  tour: "Tour or guide",
  "tour-package": "Tour package",
  wellness: "Wellness",
}

const groups: { ids: KindId[]; title: string }[] = [
  { ids: ["stay", "religious-stay"], title: "Stays" },
  {
    ids: ["tour-package", "tour", "activity", "park", "wellness", "class", "art-class"],
    title: "Tours and activities",
  },
  { ids: ["event", "museum", "cinema", "casino"], title: "Tickets" },
  { ids: ["meal", "catering", "cab-5", "cab-18"], title: "Food and transport" },
]

type NumberKey = "amount" | "nights" | "rooms"

const segments = [
  { color: "bg-chart-2", key: "hostPayout", label: "Host gets", short: "Host" },
  { color: "bg-success", key: "platformKeeps", label: "You keep", short: "You" },
  { color: "bg-muted-foreground", key: "taxes", label: "Taxes", short: "Taxes" },
  { color: "bg-destructive", key: "gatewayFee", label: "Gateway fee", short: "Gateway" },
] as const

const inr = (rupees: number) =>
  `${rupees < 0 ? "−" : ""}₹${Math.abs(rupees).toLocaleString("en-IN", { maximumFractionDigits: 2, minimumFractionDigits: 2 })}`

const price = (rupees: number) =>
  `₹${rupees.toLocaleString("en-IN", { maximumFractionDigits: 2, minimumFractionDigits: 0 })}`

const share = (value: number) => `${value < 0 ? "−" : ""}${Math.abs(value).toFixed(1)}%`

const percent = (value: number) => `${value.toLocaleString("en-IN", { maximumFractionDigits: 2 })}%`

// WHY: a tile reads at a glance, so its line names the rates and the one price that splits them.
function gstLine({ bands }: Kind) {
  const [first, second] = bands
  if (!second) return first.percent === 0 ? "No GST" : `${first.percent}% GST`
  if (bands.length > 2) return `${bands.map((band) => band.percent).join(", ")}% by price`
  const limit = (first.upTo ?? first.below ?? 0).toLocaleString("en-IN")
  return `${first.percent}% to ₹${limit}, then ${second.percent}%`
}

const bound = (value: number, min: number, max: number) =>
  Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min

// WHY: a long amount steps down a size so it never wraps or pushes the 2 by 2 grid wider than a 375 px screen.
const amountSize = (text: string) =>
  text.length <= 12 ? "text-xl" : text.length <= 16 ? "text-base" : "text-xs"

function NumberField({
  blankAs,
  children,
  id,
  integer,
  label,
  max,
  min,
  onValue,
  value,
}: {
  blankAs?: number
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
    if ((parseAmount(text) ?? blankAs) !== value) setText(String(value))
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

function SelectField<T extends string>({
  description,
  id,
  items,
  label,
  onChange,
  value,
}: {
  description?: string
  id: string
  items: { label: string; value: T }[]
  label: string
  onChange: (value: T) => void
  value: T
}) {
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Select
        items={items}
        onValueChange={(next) => {
          if (next) onChange(next as T)
        }}
        value={value}
      >
        <SelectTrigger className={selectTrigger} id={id}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {items.map((item) => (
            <SelectItem className={selectItem} key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {description && <FieldDescription>{description}</FieldDescription>}
    </Field>
  )
}

function TypeGrid({ onPick }: { onPick: () => void }) {
  const [, setQuery] = useQueryStates(bookingParsers, queryOptions)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const { settings, update } = useSettings(false)
  return (
    <main className="mx-auto flex min-h-svh w-full max-w-5xl flex-col gap-3 px-4 pt-20 pb-12 md:gap-6 md:px-6 md:py-24">
      <header className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="text-2xl font-bold md:text-3xl">Payment calculator</h1>
          <p className="text-muted-foreground">Pick what the guest is booking.</p>
        </div>
        <SettingsButton onClick={() => setSettingsOpen(true)} />
      </header>
      <SettingsSheet
        onOpenChange={setSettingsOpen}
        open={settingsOpen}
        settings={settings}
        update={update}
      />
      {groups.map((group, index) => (
        <section
          aria-labelledby={`group-${index}`}
          className="flex flex-col gap-1.5"
          key={group.title}
        >
          <h2 className="text-sm font-semibold text-muted-foreground" id={`group-${index}`}>
            {group.title}
          </h2>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-3 lg:grid-cols-4">
            {group.ids.map((id) => {
              const kind = kindOf(id)
              const Icon = icons[id]
              return (
                <button
                  className="flex min-h-11 items-start gap-2 rounded-xl border bg-card px-2.5 py-2 text-left transition-colors hover:bg-muted"
                  key={id}
                  title={kind.label}
                  onClick={() => {
                    onPick()
                    void setQuery({ type: id }, { history: "push", scroll: true })
                  }}
                  type="button"
                >
                  <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="text-sm leading-tight font-medium">{tileNames[id]}</span>
                    <span className="text-xs text-muted-foreground">{gstLine(kind)}</span>
                  </span>
                </button>
              )
            })}
          </div>
        </section>
      ))}
    </main>
  )
}

function PaymentCalculator() {
  const search = useSearchParams()
  const [fromGrid, setFromGrid] = useState(false)
  return opensCalculator(new URLSearchParams(search.toString())) ? (
    <Calculator fromGrid={fromGrid} />
  ) : (
    <TypeGrid onPick={() => setFromGrid(true)} />
  )
}

const storageKey = "payment-calculator:settings"

const subscribeStorage = (onChange: () => void) => {
  window.addEventListener("storage", onChange)
  window.addEventListener(storageKey, onChange)
  return () => {
    window.removeEventListener("storage", onChange)
    window.removeEventListener(storageKey, onChange)
  }
}

// WHY: settings live on this device and in the link at once; a step 2 change also goes in the link, so the page and a copied link show the same figures.
function useSettings(inLink: boolean) {
  const [link, setLink] = useQueryStates(settingParsers, queryOptions)
  const text = useSyncExternalStore(
    subscribeStorage,
    () => window.localStorage.getItem(storageKey),
    () => null,
  )
  const stored = readStored(text)
  const settings = resolveSettings(link, stored)
  const update = (patch: Partial<Settings>) => {
    window.localStorage.setItem(
      storageKey,
      JSON.stringify({ ...stored, ...serializeSettings(patch) }),
    )
    window.dispatchEvent(new Event(storageKey))
    if (inLink) void setLink(linkOf({ ...settings, ...patch }))
  }
  return { settings, update }
}

function SettingsButton({ onClick }: { onClick: () => void }) {
  return (
    <Button
      aria-label="Settings"
      className="size-11 shrink-0 md:size-8"
      onClick={onClick}
      size="icon"
      title="Settings"
      variant="ghost"
    >
      <RiSettings3Line />
    </Button>
  )
}

function SettingsSheet({
  onOpenChange,
  open,
  settings,
  update,
}: {
  onOpenChange: (open: boolean) => void
  open: boolean
  settings: Settings
  update: (patch: Partial<Settings>) => void
}) {
  const isMobile = useIsMobile()
  const mix = normalizeMix(settings.upi, settings.card)
  return (
    <Sheet onOpenChange={onOpenChange} open={open}>
      <SheetContent
        className="gap-0 data-[side=bottom]:max-h-[85svh] data-[side=bottom]:rounded-t-xl"
        showCloseButton={false}
        side={isMobile ? "bottom" : "right"}
      >
        <SheetHeader className="flex-row items-start justify-between gap-3">
          <div className="flex flex-col gap-0.5">
            <SheetTitle>Settings</SheetTitle>
            <SheetDescription>For every booking type. Saved on this device.</SheetDescription>
          </div>
          <SheetClose
            render={
              <Button
                aria-label="Close settings"
                className="-mt-1 -mr-1 size-11 md:size-8"
                size="icon"
                variant="ghost"
              />
            }
          >
            <RiCloseLine />
          </SheetClose>
        </SheetHeader>
        <FieldGroup className="min-h-0 flex-1 gap-5 overflow-y-auto px-4 pb-6">
          <NumberField
            id="cut"
            label="Platform cut (%)"
            max={CUT_MAX}
            min={0}
            onValue={(value) => {
              if (value !== null) update({ cut: value })
            }}
            value={settings.cut}
          >
            <FieldDescription>
              Your commission on the booking value before GST; 18% GST applies to it (R11).
            </FieldDescription>
          </NumberField>
          <SelectField
            description="Charged to the host either way; a GST-registered host in the 18% band can claim it back."
            id="commissionGst"
            items={commissionGstItems}
            label="GST on your cut"
            onChange={(value) => update({ commissionGst: value })}
            value={settings.commissionGst}
          />
          <Field>
            <FieldLabel id="mode-label">Prices you type</FieldLabel>
            <Tabs onValueChange={(mode) => update({ mode: mode as TaxMode })} value={settings.mode}>
              <TabsList aria-labelledby="mode-label" className={tabsList}>
                {taxModes.map((mode) => (
                  <TabsTrigger
                    className={tabsTrigger}
                    key={mode}
                    title={modeLabels[mode].description}
                    value={mode}
                  >
                    {modeLabels[mode].tab}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
            <FieldDescription>
              Inclusive: the price holds the GST. Exclusive: GST goes on top. The rate reads one
              room for one night before GST (R12).
            </FieldDescription>
          </Field>
          <SelectField
            description="GST on its fee is credit against your 18% on the cut, never against a stay's s.9(5) GST (R41)."
            id="gateway"
            items={gatewayItems}
            label="Payment gateway"
            onChange={(value) => update({ gateway: value })}
            value={settings.gateway}
          />
          <Field>
            <FieldLabel id="mix-label">How guests pay</FieldLabel>
            <Slider
              aria-labelledby="mix-label"
              className="**:data-[slot=slider-thumb]:after:-inset-4 md:**:data-[slot=slider-thumb]:after:-inset-2"
              onValueChange={(value) => {
                const [upi, upiAndCard] = value as number[]
                update({ card: upiAndCard - upi, upi })
              }}
              value={[mix.upi, mix.upi + mix.card]}
            />
            <FieldDescription className="tabular-nums">
              UPI {percent(mix.upi)} · Card {percent(mix.card)} · Foreign card{" "}
              {percent(mix.foreign)}. A card payment up to ₹2,000 has no GST on its fee (R42).
            </FieldDescription>
          </Field>
          <SwitchField
            checked={settings.split}
            description="The gateway pays each host their share, for its split fee."
            id="split"
            label="Gateway splits the payment"
            onChange={(checked) => update({ split: checked })}
          />
          <SwitchField
            checked={settings.hostLiable}
            description="Turnover above ₹20 lakh, or ₹10 lakh in special category States. If not, you pay a stay's GST under CGST Act s.9(5)."
            id="hostLiable"
            label="Host is liable to register for GST"
            onChange={(checked) => update({ hostLiable: checked })}
          />
          <SwitchField
            checked={settings.hostLiable || settings.hostRegistered}
            description="GSTIN on file: you collect TCS of 0.5% under CGST Act s.52 (R8, R33)."
            disabled={settings.hostLiable}
            id="hostRegistered"
            label="Host is GST-registered"
            onChange={(checked) => update({ hostRegistered: checked })}
          />
          <SelectField
            description="0.1% with PAN, 5% without, nil for a small individual host: Income-tax Act, 2025 s.393 (R47)."
            id="tds"
            items={tdsItems}
            label="TDS on the host"
            onChange={(value) => update({ tds: value })}
            value={settings.tds}
          />
          <SwitchField
            checked={settings.guestFee}
            description={`${percent(rules.guestFee.percent)} of the price plus GST, your own supply apart from the booking (R41). Counts only when exclusive.`}
            disabled={settings.mode !== "exclusive"}
            id="guestFee"
            label="Guest service fee"
            onChange={(checked) => update({ guestFee: checked })}
          />
        </FieldGroup>
      </SheetContent>
    </Sheet>
  )
}

function Calculator({ fromGrid }: { fromGrid: boolean }) {
  const [query, setQuery] = useQueryStates(bookingParsers, queryOptions)
  const { settings, update } = useSettings(true)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [blank, setBlank] = useState<Partial<Record<NumberKey, boolean>>>({})
  const kindId = query.type ?? "stay"
  const kind = kindOf(kindId)
  const KindIcon = icons[kindId]
  const [perDay, setPerDay] = useState(kind.perDay)
  // WHY: the nights field remounts with the link's value when a stay type comes back, so its empty flag goes with it.
  if (kind.perDay !== perDay) {
    setPerDay(kind.perDay)
    setBlank(({ nights: _nights, ...rest }) => rest)
  }
  const mix = normalizeMix(settings.upi, settings.card)
  const amount = bound(query.amount, 0, AMOUNT_MAX)
  const cut = bound(settings.cut, 0, CUT_MAX)
  const extra = kind.perDay ? bound(query.extra, 0, AMOUNT_MAX) : 0
  const nights = kind.perDay ? bound(query.nights, 1, NIGHTS_MAX) : 1
  const units = bound(query.rooms, 1, UNITS_MAX)
  const scenario: Scenario = {
    amount,
    commissionGst: settings.commissionGst,
    cut,
    extra,
    guestFee: settings.guestFee,
    hostLiable: settings.hostLiable,
    hostRegistered: settings.hostLiable || settings.hostRegistered,
    kind: kindId,
    mix,
    mode: settings.mode,
    nights,
    split: settings.split,
    tds: settings.tds,
    units,
  }
  const gateway = gateways.find((option) => option.id === settings.gateway) ?? gateways[0]
  const other = gateways.find((option) => option.id !== gateway.id) ?? gateways[1]
  const result = calculate(gateway, scenario)
  const gap = rateGap({ amount: amount + extra, kind: kindId, mode: settings.mode })
  const otherKeeps = calculate(other, scenario).platformKeeps
  const missing = blank.amount || blank.rooms || (kind.perDay && blank.nights)
  const count = units * nights
  const set = (key: NumberKey) => (value: number | null) => {
    setBlank((current) => ({ ...current, [key]: value === null }))
    if (value !== null) void setQuery({ [key]: value })
  }
  // WHY: after a tile, Back steps the history back to the grid's own entry, so the phone's back gesture then leaves the page; a link opened straight on the calculator swaps itself for the grid instead.
  const back = () => {
    if (fromGrid) return window.history.back()
    void setQuery(Object.fromEntries(Object.keys(parsers).map((key) => [key, null])), {
      scroll: true,
    })
  }
  const copyLink = () => {
    const url = new URL(window.location.href)
    const link = linkOf(settings)
    for (const key of settingKeys) {
      const value = link[key]
      if (value === null) url.searchParams.delete(key)
      else url.searchParams.set(key, String(value))
    }
    void copyToClipboard(url.toString(), "Link copied")
  }
  const summary = [
    `${percent(cut)} cut`,
    gateway.name,
    modeLabels[settings.mode].tab,
    tdsShort[settings.tds],
  ].join(" · ")

  return (
    <main className="mx-auto flex min-h-svh w-full max-w-5xl flex-col gap-3 px-4 pt-20 pb-12 md:gap-6 md:px-6 md:py-24 lg:grid lg:min-h-0 lg:grid-cols-[22rem_minmax(0,1fr)] lg:grid-rows-[auto_auto_1fr_auto] lg:items-start lg:gap-8">
      <header className="flex items-center gap-3 lg:col-span-2">
        <Button
          aria-label="Back to booking types"
          className="size-11 md:size-8"
          onClick={back}
          size="icon"
          title="Back to booking types"
          variant="ghost"
        >
          <RiArrowLeftSLine />
        </Button>
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted">
          <KindIcon className="size-5" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <h1 className="truncate text-lg leading-tight font-bold md:text-2xl">
            {tileNames[kindId]}
          </h1>
          <p className="truncate text-sm leading-tight text-muted-foreground">{gstLine(kind)}</p>
        </div>
        <SettingsButton onClick={() => setSettingsOpen(true)} />
        <Button
          aria-label="Share"
          className="size-11 sm:w-auto sm:px-2.5 md:h-8"
          onClick={copyLink}
          title="Copy a link to this calculation"
          variant="ghost"
        >
          <RiLinkM />
          <span className="hidden sm:inline">Share</span>
        </Button>
      </header>
      <SettingsSheet
        onOpenChange={setSettingsOpen}
        open={settingsOpen}
        settings={settings}
        update={update}
      />

      <Card className="py-4 lg:row-span-2">
        <CardContent className="px-4">
          <h2 className="sr-only">Your booking</h2>
          <FieldGroup className="gap-3">
            <div className="grid grid-cols-2 items-end gap-3">
              <NumberField
                id="rooms"
                integer
                label={kind.perDay ? "Rooms" : "People"}
                max={UNITS_MAX}
                min={1}
                onValue={set("rooms")}
                value={query.rooms}
              />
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
            </div>
            <div className={cn("grid items-end gap-3", kind.perDay && "grid-cols-2")}>
              <NumberField
                id="amount"
                label={`Price per ${kind.perDay ? "night" : "person"} (₹)`}
                max={AMOUNT_MAX}
                min={0}
                onValue={set("amount")}
                value={query.amount}
              />
              {kind.perDay && (
                <NumberField
                  blankAs={0}
                  id="extra"
                  label="Extra guest or bed (₹)"
                  max={AMOUNT_MAX}
                  min={0}
                  onValue={(value) => void setQuery({ extra: value })}
                  value={query.extra}
                />
              )}
            </div>
            {gap && (
              <p className="text-sm text-muted-foreground">
                No GST rate fits {price(amount + extra)} inclusive: list at {price(gap.lowTo)} or
                less ({gap.low}%) or {price(gap.highFrom)} or more ({gap.high}%). The rate reads the
                price before GST (R4, R12), so this uses {gap.high}%.
              </p>
            )}
            <Button
              className="-mx-2 h-auto min-h-11 justify-between gap-3 px-2 text-left font-normal whitespace-normal md:min-h-8"
              onClick={() => setSettingsOpen(true)}
              variant="ghost"
            >
              <span className="min-w-0 text-muted-foreground tabular-nums">{summary}</span>
              <span className="flex shrink-0 items-center gap-1.5">
                <RiSettings3Line />
                Settings
              </span>
            </Button>
          </FieldGroup>
        </CardContent>
      </Card>

      <section aria-labelledby="result-heading">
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
              <EmptyDescription>Fill in the rooms, nights and price.</EmptyDescription>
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
                  inside={settings.commissionGst === "inside"}
                  kind={kind}
                  result={result}
                  split={scenario.split}
                  tds={settings.tds}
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
  const shares = sharesOf(result)
  // WHY: a loss draws as nothing, so the bar shares out only the parts above zero and still fills its width.
  const whole = segments.reduce((sum, { key }) => sum + Math.max(0, values[key]), 0)
  const numbers = [
    { color: "", key: "guestPays", label: "Guest pays", value: result.guestPays },
    ...segments
      .slice(0, 3)
      .map(({ color, key, label }) => ({ color, key, label, value: values[key] })),
  ] as const

  return (
    <Card className="py-3 md:py-4">
      <CardContent className="flex flex-col gap-2 px-4 md:gap-3">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 md:grid-cols-4">
          {numbers.map(({ color, key, label, value }) => (
            <div className="flex min-w-0 flex-col" key={label}>
              <dt className="flex items-center gap-1.5 text-xs whitespace-nowrap text-muted-foreground">
                {color && <span className={cn("size-2 shrink-0 rounded-full", color)} />}
                {label}
                {key !== "guestPays" && (
                  <span className="tabular-nums">· {share(shares[key])}</span>
                )}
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
        <div className="flex h-3 w-full overflow-hidden rounded-full bg-muted">
          {segments
            .filter(({ key }) => values[key] > 0)
            .map(({ color, key, label }) => (
              <div
                aria-label={`${label} ${share(shares[key])}`}
                className={color}
                key={key}
                role="img"
                style={{ width: `${(values[key] / whole) * 100}%` }}
                title={`${label} ${share(shares[key])}`}
              />
            ))}
        </div>
        <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
          {segments.map(({ color, key, short }) => (
            <li
              className={cn(
                "flex items-center gap-1.5 whitespace-nowrap",
                values[key] < 0 && "text-destructive",
              )}
              key={key}
            >
              <span className={cn("size-2 rounded-full", color)} />
              {short}
              {key === "gatewayFee" && <span className="tabular-nums">{inr(values[key])} ·</span>}
              <span className="tabular-nums">{share(shares[key])}</span>
            </li>
          ))}
        </ul>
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
            label: `GST on the ${inr(result.guestFeeAmount)} guest service fee, ${percent(rules.feeGst.percent)}: the platform's own supply, apart from the booking's GST`,
            paidBy: "the guest",
            refs: ["R11", "R41"] as const,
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
          refs: [...rules.tcs.refs, "R53"] as const,
          remittedBy:
            "the platform, on a TCS registration of its own in each State with a listed registered host, apart from its s.9(5) registration",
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
      evidence: "confirmed",
      label: `TDS, ${percent(rules.tds[tds])} of the value before tax${tdsNote}, held at credit to the host: GST shown apart stays out of the base`,
      paidBy: "the host: held back from the payout and claimed back against income tax",
      refs: [...rules.tds.refs, "R51"] as const,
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

const notes = [
  {
    items: [
      "Extra guest or bed charges likely count toward the room's value for the band (R39, R56)",
      "A whole villa let only whole is likely one room here (R55)",
      "A guided walk, trek or water sport sold alone is likely 18% (R57, R58)",
      "A cooking class is likely 18%; an art or craft class by an individual is exempt (R23, R59)",
    ],
    title: "Likely, not yet settled",
  },
  {
    items: [
      "Nightly prices that differ in one booking: each night is tested on its own price here",
      "Guest fee to a foreign guest: kept at 18% until a CA or a circular says it is an export",
      "Local entertainment tax on events, which differs by city",
      "What proof backs a credit note for a full refund to a guest",
      "The 57th Council's planned s.9(5) and s.17(5) changes, not yet law",
      "Card settlement up to ₹2,000: whether a gateway applies the exemption",
      `Guest service fee: ${percent(rules.guestFee.percent)} is an estimate`,
      "Cashfree Easy Split: whether its fee is on the full payment",
    ],
    title: "Still open",
  },
]

function Sources() {
  return (
    <div className="flex min-w-0 flex-col gap-6 pt-2">
      <div className="grid gap-6 md:grid-cols-2 md:gap-x-8">
        {register.map((group, index) => (
          <section
            aria-labelledby={`sources-${index}`}
            className="flex min-w-0 flex-col gap-1"
            key={group.title}
          >
            <h4 className="font-semibold" id={`sources-${index}`}>
              {group.title}
            </h4>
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
          </section>
        ))}
        {notes.map((note, index) => (
          <section
            aria-labelledby={`notes-${index}`}
            className="flex min-w-0 flex-col gap-1"
            key={note.title}
          >
            <h4 className="font-semibold" id={`notes-${index}`}>
              {note.title}
            </h4>
            <ul className="flex list-disc flex-col gap-1 pl-4 text-muted-foreground">
              {note.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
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
      <PaymentCalculator />
    </Suspense>
  )
}
