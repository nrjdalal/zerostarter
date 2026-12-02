import { createRouter } from "@tanstack/react-router"

import { routeTree } from "@/routeTree.gen"

export function getRouter() {
  return createRouter({
    routeTree,
    scrollRestoration: true,
    rewrite: {
      input: ({ url }) => {
        url.pathname = url.pathname.replace(/^\/(blog|docs)(\/.*)?\.(md|txt)$/, "/llms.txt/$1$2")
        return url
      },
    },
  })
}
