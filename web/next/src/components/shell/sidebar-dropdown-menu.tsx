"use client"

import type { Menu } from "@base-ui/react/menu"
import { RiExpandUpDownLine } from "@remixicon/react"
import { cn } from "cn"
import type { ReactNode, Ref } from "react"
import { useRef } from "react"

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Item, ItemContent, ItemDescription, ItemMedia, ItemTitle } from "@/components/ui/item"
import { SidebarMenuButton, useSidebar } from "@/components/ui/sidebar"

type Identity = {
  leading: ReactNode
  primary: ReactNode
  secondary: ReactNode
  secondaryClassName?: string
}

const SidebarIdentity = ({ primary, secondary, secondaryClassName }: Omit<Identity, "leading">) => {
  return (
    <div className="grid flex-1 text-left text-sm leading-tight">
      <span className="truncate font-medium">{primary}</span>
      <span className={cn("truncate text-xs", secondaryClassName)}>{secondary}</span>
    </div>
  )
}

// Shared sidebar footer dropdown used by the user menu and org switcher: a SidebarMenuButton trigger (leading visual + identity + expand chevron) over a content panel that repeats the identity as a header, then the consumer's items, keeping the trigger/content/identity markup in one place.
export const SidebarDropdownMenu = ({
  trigger,
  triggerRef,
  tooltip,
  header,
  align,
  mobileSide,
  children,
}: {
  trigger: Identity
  triggerRef?: Ref<HTMLButtonElement>
  tooltip: string
  header: Identity
  align: "start" | "end"
  mobileSide: "top" | "bottom"
  children: ReactNode
}) => {
  const { isMobile } = useSidebar()
  const actionsRef = useRef<Menu.Root.Actions>(null)

  return (
    <DropdownMenu
      actionsRef={actionsRef}
      onOpenChange={(open, { event, reason }) => {
        // WHY: a link can hide this layout mid-close, and the hidden popup would replay its close on return.
        if (
          !open &&
          reason === "item-press" &&
          event.target instanceof Element &&
          event.target.closest("a")
        )
          actionsRef.current?.unmount()
      }}
    >
      <DropdownMenuTrigger
        ref={triggerRef}
        render={
          <SidebarMenuButton
            size="lg"
            tooltip={tooltip}
            className="border data-[popup-open]:bg-sidebar-accent data-[popup-open]:text-sidebar-accent-foreground"
          />
        }
      >
        {trigger.leading}
        <SidebarIdentity
          primary={trigger.primary}
          secondary={trigger.secondary}
          secondaryClassName={trigger.secondaryClassName}
        />
        <RiExpandUpDownLine className="ml-auto size-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        className={cn(
          "w-(--anchor-width) min-w-56 rounded-lg",
          isMobile ? (mobileSide === "top" ? "mb-1" : "mt-1") : "ml-3",
        )}
        side={isMobile ? mobileSide : "right"}
        align={align}
        sideOffset={4}
      >
        <DropdownMenuGroup>
          <DropdownMenuLabel className="p-0 font-normal">
            <Item size="xs" className="gap-2 px-1 py-1.5">
              <ItemMedia>{header.leading}</ItemMedia>
              <ItemContent className="gap-0">
                <ItemTitle className="truncate">{header.primary}</ItemTitle>
                <ItemDescription className={cn("truncate", header.secondaryClassName)}>
                  {header.secondary}
                </ItemDescription>
              </ItemContent>
            </Item>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
