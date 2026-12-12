"use client"

import type { RemixiconComponentType } from "@remixicon/react"
import {
  RiAncientPavilionLine,
  RiArrowDownSLine,
  RiArrowLeftSLine,
  RiBankLine,
  RiBookOpenLine,
  RiCake3Line,
  RiCalculatorLine,
  RiCarLine,
  RiCloseLine,
  RiFilmLine,
  RiHotelLine,
  RiInformationLine,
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
import { useAtom } from "jotai"
import { RESET } from "jotai/utils"
import { useSearchParams } from "next/navigation"
import { useQueryStates } from "nuqs"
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
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { Slider } from "@/components/ui/slider"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useIsMobile } from "@/hooks/use-mobile"
import { copyToClipboard } from "@/lib/clipboard"

import type { Breakdown, CommissionGstMode, Scenario, TaxMode, TdsCase } from "./calculate"
import {
  calculate,
  costSplit,
  kindOf,
  normalizeMix,
  parseAmount,
  rateGap,
  partsOf,
  sharesOf,
  solvePrice,
  taxModes,
  tdsCases,
} from "./calculate"
import type { Goal, Values } from "./params"
import {
  linkOf,
  opensCalculator,
  parsers,
  readStored,
  resolveValues,
  serialize,
  valueKeys,
} from "./params"
import type { Evidence, Gateway, Kind, KindId, SourceId } from "./rates"
import { gateways, rules } from "./rates"
import { register } from "./register"
import { storedAtom } from "./store"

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
  nil: "Yes, a small host: nil TDS",
  noPan: "No: 5% TDS",
  pan: "Yes: 0.1% TDS",
}

const commissionGstItems = (["onTop", "inside"] as const).map((value) => ({
  label: commissionGstLabels[value],
  value,
}))
const gatewayItems = gateways.map((gateway) => ({ label: gateway.name, value: gateway.id }))
const tdsItems = tdsCases.map((value) => ({ label: tdsLabels[value], value }))
const tdsShort: Record<TdsCase, string> = {
  nil: "Nil TDS",
  noPan: "No host PAN",
  pan: "Host PAN on file",
}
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

type NumberKey = "amount" | "keep" | "nights" | "rooms"

const segments = [
  { color: "bg-chart-2", key: "host", label: "Host" },
  { color: "bg-success", key: "you", label: "You" },
  { color: "bg-muted-foreground", key: "govt", label: "Govt" },
  { color: "bg-destructive", key: "payment", label: "Payment" },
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

type NumberInputProps = {
  blankAs?: number
  id: string
  integer?: boolean
  max: number
  min: number
  onValue: (value: number | null) => void
  value: number
}

function NumberInput({ blankAs, id, integer, max, min, onValue, value }: NumberInputProps) {
  const [text, setText] = useState(String(value))
  const [seen, setSeen] = useState(value)
  // WHY: a shared link or the stored value moves the value; the typed text follows it only when it no longer reads as that value.
  if (value !== seen) {
    setSeen(value)
    if ((parseAmount(text) ?? blankAs) !== value) setText(String(value))
  }

  return (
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
  )
}

function NumberField({ label, ...input }: NumberInputProps & { label: string }) {
  return (
    <Field>
      <FieldLabel htmlFor={input.id}>{label}</FieldLabel>
      <NumberInput {...input} />
    </Field>
  )
}

function SelectInput<T extends string>({
  id,
  items,
  onChange,
  value,
}: {
  id: string
  items: { label: string; value: T }[]
  onChange: (value: T) => void
  value: T
}) {
  return (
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
  )
}

function Cite({ label, text }: { label: string; text: string }) {
  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            aria-label={`Source for ${label.toLowerCase()}`}
            className="relative size-6 text-muted-foreground after:absolute after:-inset-2.5 md:after:-inset-1"
            size="icon"
            variant="ghost"
          />
        }
      >
        <RiInformationLine />
      </PopoverTrigger>
      <PopoverContent className="w-72 text-sm">{text}</PopoverContent>
    </Popover>
  )
}

// WHY: a switch sits beside its title and any wider control under it, and the helper always takes its own line, so no row can run into the next.
function SettingRow({
  children,
  cite,
  description,
  id,
  inline,
  label,
}: {
  children: ReactNode
  cite: string
  description: ReactNode
  id: string
  inline?: boolean
  label: string
}) {
  return (
    <div
      className={cn(
        "grid gap-x-3 gap-y-1.5",
        inline && "grid-cols-[minmax(0,1fr)_auto] items-center",
      )}
    >
      <div className="flex min-w-0 items-center gap-1">
        <Label htmlFor={id} id={`${id}-label`}>
          {label}
        </Label>
        <Cite label={label} text={cite} />
      </div>
      {children}
      <p className={cn("text-sm text-muted-foreground", inline && "col-span-2")}>{description}</p>
    </div>
  )
}

function TypeTiles({
  current,
  heading: Heading,
  onPick,
  wide,
}: {
  current?: KindId
  heading: "h2" | "h3"
  onPick: (id: KindId) => void
  wide?: boolean
}) {
  return groups.map((group) => {
    const headingId = `${Heading}-${group.title.toLowerCase().replaceAll(" ", "-")}`
    return (
      <section aria-labelledby={headingId} className="flex flex-col gap-1.5" key={group.title}>
        <Heading className="text-sm font-semibold text-muted-foreground" id={headingId}>
          {group.title}
        </Heading>
        <div className={cn("grid grid-cols-2 gap-2", wide && "md:grid-cols-3 lg:grid-cols-4")}>
          {group.ids.map((id) => {
            const kind = kindOf(id)
            const Icon = icons[id]
            return (
              <button
                aria-current={id === current ? "true" : undefined}
                className="flex min-h-11 items-start gap-2 rounded-xl border bg-card px-2.5 py-2 text-left transition-colors hover:bg-muted aria-[current=true]:border-foreground"
                key={id}
                onClick={() => onPick(id)}
                title={kind.label}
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
    )
  })
}

function TypeGrid({ onPick }: { onPick: () => void }) {
  const { reset, setLink, update, values } = useValues(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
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
        reset={reset}
        update={update}
        values={values}
      />
      <TypeTiles
        heading="h2"
        onPick={(id) => {
          onPick()
          void setLink({ type: id }, { history: "push", scroll: true })
        }}
        wide
      />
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

// WHY: one store holds what was last entered anywhere, and the link holds this view; a change on step 2 goes in both, so the page and a copied link show the same figures.
function useValues(inLink: boolean) {
  const [link, setLink] = useQueryStates(parsers, queryOptions)
  const [stored, setStored] = useAtom(storedAtom)
  const values = resolveValues(link, readStored(stored))
  const update = (patch: Partial<Values>) => {
    setStored((current) => ({ ...readStored(current), ...serialize(patch) }))
    if (inLink) void setLink(linkOf({ ...values, ...patch }))
  }
  const reset = () => {
    setStored(RESET)
    if (inLink) void setLink(Object.fromEntries(valueKeys.map((key) => [key, null])))
  }
  return { goal: link.goal ?? "price", reset, setLink, type: link.type, update, values }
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

function Panel({
  children,
  description,
  footer,
  onOpenChange,
  open,
  title,
}: {
  children: ReactNode
  description: string
  footer?: ReactNode
  onOpenChange: (open: boolean) => void
  open: boolean
  title: string
}) {
  const isMobile = useIsMobile()
  return (
    <Drawer
      onOpenChange={onOpenChange}
      open={open}
      showSwipeHandle={isMobile}
      swipeDirection={isMobile ? "down" : "right"}
    >
      <DrawerContent className="data-[swipe-direction=down]:max-h-[85dvh] data-[swipe-direction=right]:inset-y-0 data-[swipe-direction=right]:w-full data-[swipe-direction=right]:max-w-sm">
        <DrawerHeader className="flex-row items-start justify-between gap-3 border-b pb-3 text-left group-data-[swipe-axis=y]/drawer-popup:text-left">
          <div className="flex min-w-0 flex-col gap-0.5">
            <DrawerTitle>{title}</DrawerTitle>
            <DrawerDescription>{description}</DrawerDescription>
          </div>
          <DrawerClose
            render={
              <Button
                aria-label={`Close ${title.toLowerCase()}`}
                className="-mt-1 -mr-1 size-11 md:size-8"
                size="icon"
                variant="ghost"
              />
            }
          >
            <RiCloseLine />
          </DrawerClose>
        </DrawerHeader>
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">{children}</div>
        {footer && (
          <DrawerFooter className="flex-row gap-3 border-t pt-4 pb-10">{footer}</DrawerFooter>
        )}
      </DrawerContent>
    </Drawer>
  )
}

function SettingsGroup({ children, title }: { children: ReactNode; title: string }) {
  const id = `settings-${title.toLowerCase().replaceAll(" ", "-")}`
  return (
    <section aria-labelledby={id} className="flex flex-col gap-5">
      <h3 className="text-sm font-semibold text-muted-foreground" id={id}>
        {title}
      </h3>
      {children}
    </section>
  )
}

function SettingsSheet({
  onOpenChange,
  open,
  reset,
  update,
  values,
}: {
  onOpenChange: (open: boolean) => void
  open: boolean
  reset: () => void
  update: (patch: Partial<Values>) => void
  values: Values
}) {
  const mix = normalizeMix(values.upi, values.card)
  return (
    <Panel
      description="For every booking type. Saved on this device."
      footer={
        <>
          <Button className={cn(tall, "flex-1")} onClick={reset} variant="outline">
            Reset to defaults
          </Button>
          <DrawerClose render={<Button className={cn(tall, "flex-1")} />}>Done</DrawerClose>
        </>
      }
      onOpenChange={onOpenChange}
      open={open}
      title="Settings"
    >
      <SettingsGroup title="Your cut">
        <SettingRow
          cite="18% GST applies to the cut (R11)."
          description="Your commission on the booking, before GST."
          id="cut"
          label="Platform cut (%)"
        >
          <NumberInput
            id="cut"
            max={CUT_MAX}
            min={0}
            onValue={(value) => {
              if (value !== null) update({ cut: value })
            }}
            value={values.cut}
          />
        </SettingRow>
        <SettingRow
          cite="The host is the cut's customer in both cases (pack section 6, part 1; R11)."
          description="Charged to the host either way; a GST-registered host in the 18% band can claim it back."
          id="commissionGst"
          label="GST on your cut"
        >
          <SelectInput
            id="commissionGst"
            items={commissionGstItems}
            onChange={(value) => update({ commissionGst: value })}
            value={values.commissionGst}
          />
        </SettingRow>
        <SettingRow
          cite="The fee is your own supply, apart from the booking (R41)."
          description={`${percent(rules.guestFee.percent)} of the price plus GST, only when prices are exclusive.`}
          id="guestFee"
          inline
          label="Guest service fee"
        >
          <Switch
            checked={values.guestFee}
            className="after:-inset-y-3.5 md:after:-inset-y-2"
            disabled={values.mode !== "exclusive"}
            id="guestFee"
            onCheckedChange={(checked) => update({ guestFee: checked })}
          />
        </SettingRow>
      </SettingsGroup>
      <Separator />
      <SettingsGroup title="Payments">
        <SettingRow
          cite="GST on the gateway's fee is credit against your 18% on the cut, never against a stay's s.9(5) GST (R41)."
          description="Fees as each gateway's pricing page lists them."
          id="gateway"
          label="Payment gateway"
        >
          <SelectInput
            id="gateway"
            items={gatewayItems}
            onChange={(value) => update({ gateway: value })}
            value={values.gateway}
          />
        </SettingRow>
        <SettingRow
          cite="A card payment of ₹2,000 or less pays no GST on its settlement fee (R42)."
          description={`UPI ${percent(mix.upi)} · Card ${percent(mix.card)} · Foreign card ${percent(mix.foreign)}`}
          id="mix"
          label="How guests pay"
        >
          <div className="flex flex-col gap-2 pt-3">
            <Slider
              aria-labelledby="mix-label"
              className="**:data-[slot=slider-thumb]:after:-inset-4 md:**:data-[slot=slider-thumb]:after:-inset-2"
              id="mix"
              onValueChange={(value) => {
                const [upi, upiAndCard] = value as number[]
                update({ card: upiAndCard - upi, upi })
              }}
              value={[mix.upi, mix.upi + mix.card]}
            />
            <div aria-hidden className="flex justify-between text-xs text-muted-foreground">
              {[0, 25, 50, 75, 100].map((stop) => (
                <span key={stop}>{stop}%</span>
              ))}
            </div>
          </div>
        </SettingRow>
        <SettingRow
          cite={`${gateways.map((option) => `${option.split.product} ${percent(option.split.percent)}`).join(", ")}, as each pricing page lists it.`}
          description="The gateway pays each host their share, for a small fee."
          id="split"
          inline
          label="Gateway splits the payment"
        >
          <Switch
            checked={values.split}
            className="after:-inset-y-3.5 md:after:-inset-y-2"
            id="split"
            onCheckedChange={(checked) => update({ split: checked })}
          />
        </SettingRow>
      </SettingsGroup>
      <Separator />
      <SettingsGroup title="Host">
        <SettingRow
          cite="If not, you pay a stay's GST yourself under CGST Act s.9(5)."
          description="Turnover above ₹20 lakh, or ₹10 lakh in special category States."
          id="hostLiable"
          inline
          label="Host is liable to register for GST"
        >
          <Switch
            checked={values.hostLiable}
            className="after:-inset-y-3.5 md:after:-inset-y-2"
            id="hostLiable"
            onCheckedChange={(checked) => update({ hostLiable: checked })}
          />
        </SettingRow>
        <SettingRow
          cite="TCS under CGST Act s.52 (R8, R33)."
          description="The host has a GSTIN, so you collect TCS of 0.5%."
          id="hostRegistered"
          inline
          label="Host is GST-registered"
        >
          <Switch
            checked={values.hostLiable || values.hostRegistered}
            className="after:-inset-y-3.5 md:after:-inset-y-2"
            disabled={values.hostLiable}
            id="hostRegistered"
            onCheckedChange={(checked) => update({ hostRegistered: checked })}
          />
        </SettingRow>
        <SettingRow
          cite="Income-tax Act, 2025 s.393 (R47); nil for an individual or HUF host under ₹5 lakh a year."
          description="TDS on the host's sales: 0.1% if the host gave you their PAN, 5% if not."
          id="tds"
          label="Host PAN on file"
        >
          <SelectInput
            id="tds"
            items={tdsItems}
            onChange={(value) => update({ tds: value })}
            value={values.tds}
          />
        </SettingRow>
      </SettingsGroup>
      <Separator />
      <SettingsGroup title="Prices">
        <SettingRow
          cite="The rate reads one room for one night before GST (R4, R12)."
          description="Inclusive: the price holds the GST. Exclusive: GST goes on top."
          id="mode"
          label="Prices you type"
        >
          <Tabs onValueChange={(mode) => update({ mode: mode as TaxMode })} value={values.mode}>
            <TabsList aria-labelledby="mode-label" className={tabsList} id="mode">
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
        </SettingRow>
      </SettingsGroup>
    </Panel>
  )
}

function Calculator({ fromGrid }: { fromGrid: boolean }) {
  const { goal, reset, setLink, type, update, values } = useValues(true)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [typesOpen, setTypesOpen] = useState(false)
  const [blank, setBlank] = useState<Partial<Record<NumberKey, boolean>>>({})
  const kindId = type ?? "stay"
  const kind = kindOf(kindId)
  const KindIcon = icons[kindId]
  const unit = kind.perDay ? "night" : "person"
  const [perDay, setPerDay] = useState(kind.perDay)
  // WHY: the nights field remounts with the stored value when a stay type comes back, so its empty flag goes with it.
  if (kind.perDay !== perDay) {
    setPerDay(kind.perDay)
    setBlank(({ nights: _nights, ...rest }) => rest)
  }
  const extra = kind.perDay ? bound(values.extra, 0, AMOUNT_MAX) : 0
  const nights = kind.perDay ? bound(values.nights, 1, NIGHTS_MAX) : 1
  const units = bound(values.rooms, 1, UNITS_MAX)
  const typed: Scenario = {
    amount: bound(values.amount, 0, AMOUNT_MAX),
    commissionGst: values.commissionGst,
    cut: bound(values.cut, 0, CUT_MAX),
    extra,
    guestFee: values.guestFee,
    hostLiable: values.hostLiable,
    hostRegistered: values.hostLiable || values.hostRegistered,
    kind: kindId,
    mix: normalizeMix(values.upi, values.card),
    mode: values.mode,
    nights,
    split: values.split,
    tds: values.tds,
    units,
  }
  const gateway = gateways.find((option) => option.id === values.gateway) ?? gateways[0]
  const other = gateways.find((option) => option.id !== gateway.id) ?? gateways[1]
  const solved =
    goal === "keep" ? solvePrice(gateway, typed, bound(values.keep, 0, AMOUNT_MAX)) : null
  const scenario = solved ? { ...typed, amount: solved.amount } : typed
  const result = calculate(gateway, scenario)
  const gap = rateGap({ amount: scenario.amount + extra, kind: kindId, mode: values.mode })
  const otherKeeps = calculate(other, scenario).platformKeeps
  const missing =
    (goal === "keep" ? blank.keep : blank.amount) || blank.rooms || (kind.perDay && blank.nights)
  const count = units * nights
  const set = (key: NumberKey) => (value: number | null) => {
    setBlank((current) => ({ ...current, [key]: value === null }))
    if (value !== null) update({ [key]: value })
  }
  // WHY: after a tile, Back steps the history back to the grid's own entry, so the phone's back gesture then leaves the page; a link opened straight on the calculator swaps itself for the grid instead.
  const back = () => {
    if (fromGrid) return window.history.back()
    void setLink(Object.fromEntries(Object.keys(parsers).map((key) => [key, null])), {
      scroll: true,
    })
  }
  const copyLink = () => {
    const url = new URL(window.location.href)
    const link = linkOf(values)
    for (const key of valueKeys) {
      const value = link[key]
      if (value === null) url.searchParams.delete(key)
      else url.searchParams.set(key, String(value))
    }
    void copyToClipboard(url.toString(), "Link copied")
  }
  const chips = [
    { id: "cut", label: `${percent(typed.cut)} cut` },
    { id: "gateway", label: gateway.name },
    { id: "mode-label", label: modeLabels[values.mode].tab },
    { id: "tds", label: tdsShort[values.tds] },
  ]
  // WHY: the sheet mounts its fields as it opens, so the chip's field is scrolled to once it is there.
  const openSettings = (id: string) => {
    setSettingsOpen(true)
    window.setTimeout(() => document.getElementById(id)?.scrollIntoView({ block: "center" }), 300)
  }

  return (
    <main className="mx-auto flex min-h-svh w-full max-w-5xl flex-col gap-3 px-4 pt-20 pb-12 md:gap-6 md:px-6 md:py-24 lg:grid lg:min-h-0 lg:grid-cols-[22rem_minmax(0,1fr)] lg:grid-rows-[auto_auto_auto_1fr_auto] lg:items-start lg:gap-8">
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
        <h1 className="sr-only">{tileNames[kindId]}</h1>
        <button
          aria-label={`${tileNames[kindId]}: change booking type`}
          className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-lg text-left"
          onClick={() => setTypesOpen(true)}
          title="Change booking type"
          type="button"
        >
          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted">
            <KindIcon className="size-5" />
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="flex min-w-0 items-center gap-1">
              <span className="truncate text-lg leading-tight font-bold md:text-2xl">
                {tileNames[kindId]}
              </span>
              <RiArrowDownSLine className="size-4 shrink-0 text-muted-foreground" />
            </span>
            <span className="truncate text-sm leading-tight text-muted-foreground">
              {gstLine(kind)}
            </span>
          </span>
        </button>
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
      <ul aria-label="Settings in use" className="flex flex-wrap gap-x-2 gap-y-3 lg:col-span-2">
        {chips.map(({ id, label }) => (
          <li key={id}>
            <button
              className="relative rounded-full bg-muted px-2.5 py-1 text-xs whitespace-nowrap text-muted-foreground transition-colors after:absolute after:inset-x-0 after:-inset-y-2.5 hover:text-foreground md:after:-inset-y-1"
              aria-label={`Change ${label} in Settings`}
              onClick={() => openSettings(id)}
              title={`Change ${label} in Settings`}
              type="button"
            >
              {label}
            </button>
          </li>
        ))}
      </ul>
      <SettingsSheet
        onOpenChange={setSettingsOpen}
        open={settingsOpen}
        reset={reset}
        update={update}
        values={values}
      />
      <Panel
        description="Your price, rooms and settings stay as they are."
        onOpenChange={setTypesOpen}
        open={typesOpen}
        title="Booking type"
      >
        <TypeTiles
          current={kindId}
          heading="h3"
          onPick={(id) => {
            setTypesOpen(false)
            void setLink({ type: id })
          }}
        />
      </Panel>

      <Card className="py-4 lg:row-span-2">
        <CardContent className="px-4">
          <h2 className="sr-only">Your booking</h2>
          <FieldGroup className="gap-3">
            <Tabs onValueChange={(next) => void setLink({ goal: next as Goal })} value={goal}>
              <TabsList aria-label="Work out" className={tabsList}>
                <TabsTrigger className={tabsTrigger} value="price">
                  Price to list
                </TabsTrigger>
                <TabsTrigger className={tabsTrigger} value="keep">
                  What the host keeps
                </TabsTrigger>
              </TabsList>
            </Tabs>
            <div className="grid grid-cols-2 items-end gap-3">
              <NumberField
                id="rooms"
                integer
                label={kind.perDay ? "Rooms" : "People"}
                max={UNITS_MAX}
                min={1}
                onValue={set("rooms")}
                value={values.rooms}
              />
              {kind.perDay && (
                <NumberField
                  id="nights"
                  integer
                  label="Nights"
                  max={NIGHTS_MAX}
                  min={1}
                  onValue={set("nights")}
                  value={values.nights}
                />
              )}
            </div>
            <div className={cn("grid items-end gap-3", kind.perDay && "grid-cols-2")}>
              {goal === "keep" ? (
                <NumberField
                  id="keep"
                  label={`Host keeps a ${unit} (₹)`}
                  max={AMOUNT_MAX}
                  min={0}
                  onValue={set("keep")}
                  value={values.keep}
                />
              ) : (
                <NumberField
                  id="amount"
                  label={`Price per ${unit} (₹)`}
                  max={AMOUNT_MAX}
                  min={0}
                  onValue={set("amount")}
                  value={values.amount}
                />
              )}
              {kind.perDay && (
                <NumberField
                  blankAs={0}
                  id="extra"
                  label="Extra guest or bed (₹)"
                  max={AMOUNT_MAX}
                  min={0}
                  onValue={(value) => update({ extra: value ?? 0 })}
                  value={values.extra}
                />
              )}
            </div>
            {solved && !missing && (
              <p className="text-sm text-muted-foreground">
                {solved.exact ? (
                  <>
                    List at{" "}
                    <span className="text-foreground tabular-nums">{price(solved.amount)}</span> a{" "}
                    {unit}, {modeLabels[values.mode].tab.toLowerCase()}.
                  </>
                ) : (
                  <>
                    No price gives exactly {price(values.keep)}. The nearest is {price(solved.keep)}
                    , listing at{" "}
                    <span className="text-foreground tabular-nums">{price(solved.amount)}</span>.
                  </>
                )}
              </p>
            )}
            {gap && !missing && (
              <p className="text-sm text-muted-foreground">
                No GST rate fits {price(scenario.amount + extra)} inclusive: list at{" "}
                {price(gap.lowTo)} or less ({gap.low}%) or {price(gap.highFrom)} or more ({gap.high}
                %). The rate reads the price before GST (R4, R12), so this uses {gap.high}%.
              </p>
            )}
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
              Payment costs more than your cut, so you pay to take this booking.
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
                  inside={values.commissionGst === "inside"}
                  kind={kind}
                  result={result}
                  split={scenario.split}
                  tds={values.tds}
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
  const parts = partsOf(result)
  const shares = sharesOf(result)
  // WHY: a loss draws as nothing, so the bar shares out only the parts above zero and still fills its width.
  const whole = segments.reduce((sum, { key }) => sum + Math.max(0, parts[key]), 0)
  const tiles = [
    { color: "", key: "guest", label: "Guest", portion: "100%", value: result.guestPays },
    ...segments.map(({ color, key, label }) => ({
      color,
      key,
      label,
      portion: share(shares[key]),
      value: parts[key],
    })),
  ]

  return (
    <Card className="py-3 md:py-4">
      <CardContent className="flex flex-col gap-2 px-4 md:gap-3">
        <dl className="grid grid-cols-2 gap-2">
          {tiles.map(({ color, key, label, portion, value }) => (
            <div
              className={cn(
                "flex min-w-0 flex-col rounded-lg bg-muted/50 px-3 py-1.5",
                key === "guest" && "col-span-2",
              )}
              key={key}
            >
              <dt className="flex items-center gap-1.5 text-xs whitespace-nowrap text-muted-foreground">
                {color && <span className={cn("size-2 shrink-0 rounded-full", color)} />}
                {label}
                <span className={cn("tabular-nums", value < 0 && "text-destructive")}>
                  · {portion}
                </span>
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
            .filter(({ key }) => parts[key] > 0)
            .map(({ color, key, label }) => (
              <div
                aria-label={`${label} ${share(shares[key])}`}
                className={color}
                key={key}
                role="img"
                style={{ width: `${(parts[key] / whole) * 100}%` }}
                title={`${label} ${share(shares[key])}`}
              />
            ))}
        </div>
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
  const costs = costSplit(result, inside ? "inside" : "onTop")
  const real = [
    { label: "Platform cut, less its GST (R11)", value: costs.real.cut },
    { label: `Payment: ${gateway.name} fees, from its pricing page`, value: costs.real.gatewayFee },
    {
      label: `Govt: GST on the booking, which the guest bears (${kind.refs.join(", ")})`,
      value: costs.real.bookingGst,
    },
    {
      label: "Govt: GST on the cut the host cannot take back (R11, R15)",
      value: costs.real.cutGst,
    },
    { label: "Govt: GST on the guest fee, which the guest bears (R41)", value: costs.real.feeGst },
    {
      label: "Payment: gateway GST with nothing to set against (R41)",
      value: costs.real.gatewayGst,
    },
  ].filter(({ value }) => value > 0)
  const back = [
    { label: "Govt: GST on the cut, the host's input credit (R11)", value: costs.back.hostCredit },
    {
      label: "Payment: gateway GST set against your GST on the cut (R41)",
      value: costs.back.gatewayCredit,
    },
    { label: "Govt: TCS, credited to the host's GST cash ledger (R8, R33)", value: costs.back.tcs },
    { label: "Govt: TDS, credited against the host's income tax (R47)", value: costs.back.tds },
  ].filter(({ value }) => value > 0)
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
        <Row label="Govt: GST on the booking" value={-result.supplyGst} />
        {result.guestFeeAmount > 0 && (
          <Row
            label="Guest service fee and its GST"
            value={-(result.guestFeeAmount + result.guestFeeGst)}
          />
        )}
        <Row label="Value before tax" strong value={result.supplyValue} />
        <Row label="Platform cut" value={-result.commission} />
        {!inside && (
          <Row label="Govt: 18% GST on the cut, billed to the host" value={-result.commissionGst} />
        )}
        <Row label="Host gets" strong value={result.hostGets} />
        <Row label="Govt: TCS and TDS held back" value={-(result.tcs + result.tds)} />
        <Row label="Host is paid" strong value={result.hostPayout} />
      </dl>

      <dl className="flex flex-col gap-1">
        <Row label="Platform cut" value={result.commission} />
        {result.guestFeeAmount > 0 && (
          <Row label="Guest service fee" value={result.guestFeeAmount} />
        )}
        {inside && <Row label="Govt: 18% GST inside the cut" value={-result.commissionGst} />}
        <Row label={`Payment: ${gateway.name} fee`} value={-result.methodFee} />
        {split && <Row label={`Payment: ${gateway.split.product} fee`} value={-result.splitFee} />}
        {result.unusedCredit > 0 && (
          <Row label="Payment: gateway GST you cannot take back" value={-result.unusedCredit} />
        )}
        <Row label="You keep" strong value={result.platformKeeps} />
      </dl>

      <section aria-labelledby="real-heading" className="flex flex-col gap-2">
        <h4 className="font-semibold" id="real-heading">
          Real cost
        </h4>
        <dl className="flex flex-col gap-1">
          {real.map(({ label, value }) => (
            <Row key={label} label={label} value={value} />
          ))}
        </dl>
      </section>

      <section aria-labelledby="back-heading" className="flex flex-col gap-2">
        <h4 className="font-semibold" id="back-heading">
          Claimed back later
        </h4>
        {back.length > 0 ? (
          <dl className="flex flex-col gap-1">
            {back.map(({ label, value }) => (
              <Row key={label} label={label} value={value} />
            ))}
          </dl>
        ) : (
          <p className="text-muted-foreground">Nothing on this booking.</p>
        )}
      </section>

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
