import defaultMdxComponents from "fumadocs-ui/mdx"
import type { MDXComponents } from "mdx/types"

import { BlogPostList } from "@/components/blog/post-list"

const srcSets = import.meta.glob<string>("../public/**/*.png", {
  eager: true,
  import: "default",
  query: "?w=640;750;828;1080;1200;1920&format=webp&quality=75&as=srcset",
})

export function getMDXComponents(components?: MDXComponents): MDXComponents {
  return {
    ...defaultMdxComponents,
    BlogPostList,
    img: (props) => (
      <defaultMdxComponents.img
        {...props}
        loading="lazy"
        width={props.width && Math.round(+props.width)}
        height={props.height && Math.round(+props.height)}
        srcSet={srcSets[`../public${props.src}`]}
      />
    ),
    ...components,
  }
}
