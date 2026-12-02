"use client"

import { lazy } from "react"

export const LazyNavbar = lazy(() =>
  import("@/components/common/navbar").then((module) => ({ default: module.Navbar })),
)
