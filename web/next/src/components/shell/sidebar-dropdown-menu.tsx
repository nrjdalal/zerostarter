"use client"

import { RiExpandUpDownLine } from "@remixicon/react"
import { cn } from "cn"
import type { ReactNode, Ref } from "react"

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
  header,
  align,
  mobileSide,
  children,
}: {
  align: "end" | "start"
  children: ReactNode
  header: Identity
  mobileSide: "bottom" | "top"
  trigger: Identity
  triggerRef?: Ref<HTMLButtonElement>
}) => {
  const { isMobile } = useSidebar()

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        ref={triggerRef}
        render={
          <SidebarMenuButton
            className="border data-[popup-open]:bg-sidebar-accent data-[popup-open]:text-sidebar-accent-foreground"
            size="lg"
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
        align={align}
        className={cn(
          "w-(--anchor-width) min-w-56 rounded-lg",
          isMobile ? (mobileSide === "top" ? "mb-1" : "mt-1") : "ml-3",
        )}
        side={isMobile ? mobileSide : "right"}
        sideOffset={4}
      >
        <DropdownMenuGroup>
          <DropdownMenuLabel className="p-0 font-normal">
            <Item className="gap-2 px-1 py-1.5" size="xs">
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
