"use client"

import dynamic from "next/dynamic"

// WHY: a home with the waitlist off then loads none of the form's scripts, and only a client file can split them off.
export const WaitlistPage = dynamic(() => import("@/app/waitlist/page"))
