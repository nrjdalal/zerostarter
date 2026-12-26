"use client"

import { RiArrowRightSLine } from "@remixicon/react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useState } from "react"

import { WarmLink } from "@/components/common/warm-link"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  useSidebar,
} from "@/components/ui/sidebar"
import { isNavItem } from "@/lib/nav"
import type { NavGroup, NavItem, NavNode } from "@/lib/nav"
import { isActive } from "@/lib/utils"

export const useSidebarClose = () => {
  const { isMobile, setOpenMobile } = useSidebar()
  return () => {
    if (isMobile) setOpenMobile(false)
  }
}

const collectItems = (nodes: NavNode[]): NavItem[] =>
  nodes.flatMap((node) => (isNavItem(node) ? [node] : collectItems(node.items)))

type NodeProps = {
  active: (item: NavItem) => boolean
  close: () => void
  sub: boolean
  warm: boolean
}

export const SidebarNav = ({ groups, warm }: { groups: NavGroup[]; warm?: boolean }) => {
  return (
    <>
      {groups.map((group) => (
        <SidebarGroup key={group.label}>
          <SidebarGroupLabel className="pl-2.5">{group.label}</SidebarGroupLabel>
          <SidebarNavMenu items={group.items} warm={warm} />
        </SidebarGroup>
      ))}
    </>
  )
}

export const SidebarNavMenu = ({ items, warm = false }: { items: NavNode[]; warm?: boolean }) => {
  const pathname = usePathname()
  const close = useSidebarClose()
  const active = (item: NavItem) => isActive(pathname, item.url, { exact: item.exact })

  return (
    <SidebarMenu className={items.every(isNavItem) ? "space-y-0.5" : "space-y-0"}>
      {items.map((node) => (
        <NavTreeNode
          key={isNavItem(node) ? node.url : node.label}
          node={node}
          active={active}
          close={close}
          sub={false}
          warm={warm}
        />
      ))}
    </SidebarMenu>
  )
}

const NavTreeNode = ({ node, ...props }: NodeProps & { node: NavNode }) => {
  if (!isNavItem(node)) return <NavTreeGroup group={node} {...props} />

  const NavLink = props.warm ? WarmLink : Link

  if (props.sub) {
    return (
      <SidebarMenuSubItem>
        <SidebarMenuSubButton
          isActive={props.active(node)}
          render={<NavLink href={node.url} onClick={props.close} />}
        >
          <span>{node.title}</span>
        </SidebarMenuSubButton>
      </SidebarMenuSubItem>
    )
  }

  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        isActive={props.active(node)}
        tooltip={node.title}
        className={node.outline ? "border data-active:font-normal" : "data-active:font-normal"}
        render={<NavLink href={node.url} onClick={props.close} />}
      >
        {node.icon && <node.icon />}
        <span>{node.title}</span>
      </SidebarMenuButton>
    </SidebarMenuItem>
  )
}

const NavTreeGroup = ({ group, ...props }: NodeProps & { group: NavGroup }) => {
  const active = collectItems(group.items).some(props.active)
  const [open, setOpen] = useState(active)
  const [wasActive, setWasActive] = useState(active)
  if (active !== wasActive) {
    setWasActive(active)
    if (active) setOpen(true)
  }

  const Trigger = props.sub ? SidebarMenuSubButton : SidebarMenuButton
  const Item = props.sub ? SidebarMenuSubItem : SidebarMenuItem

  return (
    <Collapsible open={open} onOpenChange={setOpen} className="group" render={<Item />}>
      <CollapsibleTrigger render={<Trigger {...(props.sub ? {} : { tooltip: group.label })} />}>
        <span>{group.label}</span>
        <RiArrowRightSLine className="ml-auto transition-transform duration-200 group-data-[open]:rotate-90" />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <SidebarMenuSub className="mr-0 gap-y-0.5 pr-0 pl-2">
          {group.items.map((node) => (
            <NavTreeNode
              key={isNavItem(node) ? node.url : node.label}
              node={node}
              {...props}
              sub={true}
            />
          ))}
        </SidebarMenuSub>
      </CollapsibleContent>
    </Collapsible>
  )
}
