import { cn } from "cn"

import { SidebarTrigger } from "@/components/ui/sidebar"

// Shared floating sidebar trigger. In the docs area the sidebar is offcanvas, so on desktop this becomes an edge tab; elsewhere the in-sidebar header trigger covers desktop and this stays hidden. On mobile it's always a labeled button bottom-right. Label: "Docs" in docs, "Menu" elsewhere.
export const SidebarFloatingTrigger = ({ docs }: { docs: boolean }) => {
  return (
    <SidebarTrigger
      variant="secondary"
      size="default"
      className={cn(
        "fixed right-0 bottom-0 z-20 mr-6 mb-16 h-8 border bg-sidebar",
        docs ? "md:right-auto md:mb-48 md:size-7 md:rounded-l-none md:border-l-0" : "md:hidden",
      )}
    >
      <span className={cn(docs && "md:hidden")}>{docs ? "Docs" : "Menu"}</span>
    </SidebarTrigger>
  )
}
