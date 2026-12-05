"use client"

import { RiArrowLeftSLine, RiArrowRightSLine } from "@remixicon/react"
import * as CarouselPrimitive from "@ui-sdk/react/carousel"
import { cn } from "cn"
import * as React from "react"

import { Button } from "@/components/ui/button"

function Carousel({
  orientation = "horizontal",
  className,
  ...props
}: React.ComponentProps<typeof CarouselPrimitive.Carousel>) {
  return (
    <CarouselPrimitive.Carousel
      orientation={orientation}
      className={cn("group/carousel relative", className)}
      {...props}
    />
  )
}

function CarouselContent({
  className,
  ...props
}: React.ComponentProps<typeof CarouselPrimitive.CarouselContent>) {
  return (
    <CarouselPrimitive.CarouselViewport className="overflow-hidden outline-none">
      <CarouselPrimitive.CarouselContent
        className={cn(
          "flex group-data-horizontal/carousel:-ml-4 group-data-vertical/carousel:-mt-4 group-data-vertical/carousel:flex-col",
          className,
        )}
        {...props}
      />
    </CarouselPrimitive.CarouselViewport>
  )
}

function CarouselItem({
  className,
  ...props
}: React.ComponentProps<typeof CarouselPrimitive.CarouselItem>) {
  return (
    <CarouselPrimitive.CarouselItem
      className={cn(
        "min-w-0 shrink-0 grow-0 basis-full group-data-horizontal/carousel:pl-4 group-data-vertical/carousel:pt-4",
        className,
      )}
      {...props}
    />
  )
}

function CarouselPrevious({
  className,
  variant = "outline",
  size = "icon-sm",
  ...props
}: React.ComponentProps<typeof CarouselPrimitive.CarouselPrevious> &
  Pick<React.ComponentProps<typeof Button>, "variant" | "size">) {
  return (
    <CarouselPrimitive.CarouselPrevious
      render={<Button variant={variant} size={size} />}
      className={cn(
        "absolute touch-manipulation rounded-full group-data-horizontal/carousel:inset-y-0 group-data-horizontal/carousel:-left-12 group-data-horizontal/carousel:my-auto group-data-vertical/carousel:-top-12 group-data-vertical/carousel:left-1/2 group-data-vertical/carousel:-translate-x-1/2 group-data-vertical/carousel:rotate-90 data-disabled:pointer-events-none data-disabled:opacity-50",
        className,
      )}
      {...props}
    >
      <RiArrowLeftSLine />
      <span className="sr-only">Previous slide</span>
    </CarouselPrimitive.CarouselPrevious>
  )
}

function CarouselNext({
  className,
  variant = "outline",
  size = "icon-sm",
  ...props
}: React.ComponentProps<typeof CarouselPrimitive.CarouselNext> &
  Pick<React.ComponentProps<typeof Button>, "variant" | "size">) {
  return (
    <CarouselPrimitive.CarouselNext
      render={<Button variant={variant} size={size} />}
      className={cn(
        "absolute touch-manipulation rounded-full group-data-horizontal/carousel:inset-y-0 group-data-horizontal/carousel:-right-12 group-data-horizontal/carousel:my-auto group-data-vertical/carousel:-bottom-12 group-data-vertical/carousel:left-1/2 group-data-vertical/carousel:-translate-x-1/2 group-data-vertical/carousel:rotate-90 data-disabled:pointer-events-none data-disabled:opacity-50",
        className,
      )}
      {...props}
    >
      <RiArrowRightSLine />
      <span className="sr-only">Next slide</span>
    </CarouselPrimitive.CarouselNext>
  )
}

const createCarouselController = CarouselPrimitive.createCarouselController

export {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselPrevious,
  CarouselNext,
  createCarouselController,
}
