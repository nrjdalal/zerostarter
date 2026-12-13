"use client"

import { Menu as MenuPrimitive } from "@base-ui/react/menu"
import { Menubar as MenubarPrimitive } from "@base-ui/react/menubar"
import { RiCheckLine } from "@remixicon/react"
import { cn } from "cn"
import type { ComponentProps } from "react"

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuPortal,
  DropdownMenuRadioGroup,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

const Menubar = ({ className, ...props }: MenubarPrimitive.Props) => {
  return (
    <MenubarPrimitive
      className={cn("flex h-8 items-center gap-0.5 rounded-lg border p-[3px]", className)}
      data-slot="menubar"
      {...props}
    />
  )
}

const MenubarMenu = ({ ...props }: ComponentProps<typeof DropdownMenu>) => {
  return <DropdownMenu data-slot="menubar-menu" {...props} />
}

const MenubarGroup = ({ ...props }: ComponentProps<typeof DropdownMenuGroup>) => {
  return <DropdownMenuGroup data-slot="menubar-group" {...props} />
}

const MenubarPortal = ({ ...props }: ComponentProps<typeof DropdownMenuPortal>) => {
  return <DropdownMenuPortal data-slot="menubar-portal" {...props} />
}

const MenubarTrigger = ({ className, ...props }: ComponentProps<typeof DropdownMenuTrigger>) => {
  return (
    <DropdownMenuTrigger
      className={cn(
        "flex items-center rounded-sm px-1.5 py-[2px] text-sm font-medium outline-hidden select-none hover:bg-muted aria-expanded:bg-muted",
        className,
      )}
      data-slot="menubar-trigger"
      {...props}
    />
  )
}

const MenubarContent = ({
  className,
  align = "start",
  alignOffset = -4,
  sideOffset = 8,
  ...props
}: ComponentProps<typeof DropdownMenuContent>) => {
  return (
    <DropdownMenuContent
      align={align}
      alignOffset={alignOffset}
      className={cn(
        "min-w-36 rounded-lg bg-popover p-1 text-popover-foreground shadow-md ring-1 ring-foreground/10 duration-100 data-[side=bottom]:slide-in-from-top-2 data-[side=inline-end]:slide-in-from-left-2 data-[side=inline-start]:slide-in-from-right-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95",
        className,
      )}
      data-slot="menubar-content"
      sideOffset={sideOffset}
      {...props}
    />
  )
}

const MenubarItem = ({
  className,
  inset,
  variant = "default",
  ...props
}: ComponentProps<typeof DropdownMenuItem>) => {
  return (
    <DropdownMenuItem
      className={cn(
        "group/menubar-item gap-1.5 rounded-md px-1.5 py-1 text-sm focus:bg-accent focus:text-accent-foreground not-data-[variant=destructive]:focus:**:text-accent-foreground data-inset:pl-7 data-[variant=destructive]:text-destructive data-[variant=destructive]:focus:bg-destructive/10 data-[variant=destructive]:focus:text-destructive dark:data-[variant=destructive]:focus:bg-destructive/20 data-disabled:opacity-50 [&_svg:not([class*='size-'])]:size-4 data-[variant=destructive]:*:[svg]:text-destructive!",
        className,
      )}
      data-inset={inset}
      data-slot="menubar-item"
      data-variant={variant}
      {...props}
    />
  )
}

const MenubarCheckboxItem = ({
  className,
  children,
  checked,
  inset,
  ...props
}: {
  inset?: boolean
} & MenuPrimitive.CheckboxItem.Props) => {
  return (
    <MenuPrimitive.CheckboxItem
      checked={checked}
      className={cn(
        "relative flex cursor-default items-center gap-1.5 rounded-md py-1 pr-1.5 pl-7 text-sm outline-hidden select-none focus:bg-accent focus:text-accent-foreground focus:**:text-accent-foreground data-inset:pl-7 data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0",
        className,
      )}
      data-inset={inset}
      data-slot="menubar-checkbox-item"
      {...props}
    >
      <span className="pointer-events-none absolute left-1.5 flex size-4 items-center justify-center [&_svg:not([class*='size-'])]:size-4">
        <MenuPrimitive.CheckboxItemIndicator>
          <RiCheckLine />
        </MenuPrimitive.CheckboxItemIndicator>
      </span>
      {children}
    </MenuPrimitive.CheckboxItem>
  )
}

const MenubarRadioGroup = ({ ...props }: ComponentProps<typeof DropdownMenuRadioGroup>) => {
  return <DropdownMenuRadioGroup data-slot="menubar-radio-group" {...props} />
}

const MenubarRadioItem = ({
  className,
  children,
  inset,
  ...props
}: {
  inset?: boolean
} & MenuPrimitive.RadioItem.Props) => {
  return (
    <MenuPrimitive.RadioItem
      className={cn(
        "relative flex cursor-default items-center gap-1.5 rounded-md py-1 pr-1.5 pl-7 text-sm outline-hidden select-none focus:bg-accent focus:text-accent-foreground focus:**:text-accent-foreground data-inset:pl-7 data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className,
      )}
      data-inset={inset}
      data-slot="menubar-radio-item"
      {...props}
    >
      <span className="pointer-events-none absolute left-1.5 flex size-4 items-center justify-center [&_svg:not([class*='size-'])]:size-4">
        <MenuPrimitive.RadioItemIndicator>
          <RiCheckLine />
        </MenuPrimitive.RadioItemIndicator>
      </span>
      {children}
    </MenuPrimitive.RadioItem>
  )
}

const MenubarLabel = ({
  className,
  inset,
  ...props
}: {
  inset?: boolean
} & ComponentProps<typeof DropdownMenuLabel>) => {
  return (
    <DropdownMenuLabel
      className={cn("px-1.5 py-1 text-sm font-medium data-inset:pl-7", className)}
      data-inset={inset}
      data-slot="menubar-label"
      {...props}
    />
  )
}

const MenubarSeparator = ({
  className,
  ...props
}: ComponentProps<typeof DropdownMenuSeparator>) => {
  return (
    <DropdownMenuSeparator
      className={cn("-mx-1 my-1 h-px bg-border", className)}
      data-slot="menubar-separator"
      {...props}
    />
  )
}

const MenubarShortcut = ({ className, ...props }: ComponentProps<typeof DropdownMenuShortcut>) => {
  return (
    <DropdownMenuShortcut
      className={cn(
        "ml-auto text-xs tracking-widest text-muted-foreground group-focus/menubar-item:text-accent-foreground",
        className,
      )}
      data-slot="menubar-shortcut"
      {...props}
    />
  )
}

const MenubarSub = ({ ...props }: ComponentProps<typeof DropdownMenuSub>) => {
  return <DropdownMenuSub data-slot="menubar-sub" {...props} />
}

const MenubarSubTrigger = ({
  className,
  inset,
  ...props
}: {
  inset?: boolean
} & ComponentProps<typeof DropdownMenuSubTrigger>) => {
  return (
    <DropdownMenuSubTrigger
      className={cn(
        "gap-1.5 rounded-md px-1.5 py-1 text-sm focus:bg-accent focus:text-accent-foreground data-inset:pl-7 data-open:bg-accent data-open:text-accent-foreground [&_svg:not([class*='size-'])]:size-4",
        className,
      )}
      data-inset={inset}
      data-slot="menubar-sub-trigger"
      {...props}
    />
  )
}

const MenubarSubContent = ({
  className,
  ...props
}: ComponentProps<typeof DropdownMenuSubContent>) => {
  return (
    <DropdownMenuSubContent
      className={cn(
        "min-w-32 rounded-lg bg-popover p-1 text-popover-foreground shadow-lg ring-1 ring-foreground/10 duration-100 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95",
        className,
      )}
      data-slot="menubar-sub-content"
      {...props}
    />
  )
}

export {
  Menubar,
  MenubarCheckboxItem,
  MenubarContent,
  MenubarGroup,
  MenubarItem,
  MenubarLabel,
  MenubarMenu,
  MenubarPortal,
  MenubarRadioGroup,
  MenubarRadioItem,
  MenubarSeparator,
  MenubarShortcut,
  MenubarSub,
  MenubarSubContent,
  MenubarSubTrigger,
  MenubarTrigger,
}
