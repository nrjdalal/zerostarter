import { site } from "@packages/config/site"
import { getBuildVersion } from "@packages/env/web-next-client"
import { findNeighbour } from "fumadocs-core/page-tree"
import { DocsLayout } from "fumadocs-ui/layouts/docs"
import { DocsBody, DocsDescription, DocsPage, DocsTitle } from "fumadocs-ui/layouts/docs/page"
import { RootProvider } from "fumadocs-ui/provider/next"
import type { RootProviderProps } from "fumadocs-ui/provider/next"
import type { Metadata } from "next"
import type { ReactNode } from "react"

import { CopyAsMarkdown } from "@/components/docs/copy-as-markdown"
import { formatBlogDate, toBlogDate } from "@/lib/blog-policy"
import { config } from "@/lib/config"
import type { ContentKind, ContentSource, PageOf } from "@/lib/content"
import { leanTree } from "@/lib/page-tree"
import { getMDXComponents } from "@/mdx-components"

// WHY: Fumadocs looks a text up by its English and, in brackets, the place it shows.
const searchWords = {
  "Search failed, showing results for {query}(search dialog)":
    "Search is not working. These are old results.",
  "Search failed(search dialog)": "Search is not working. Try again.",
}

export const ContentLayout = <K extends ContentKind>({
  source,
  search,
  children,
}: {
  source: ContentSource<K>
  search?: RootProviderProps["search"]
  children: ReactNode
}) => {
  return (
    <RootProvider i18n={{ translations: searchWords }} theme={{ enabled: false }} search={search}>
      <DocsLayout
        nav={{ enabled: false }}
        sidebar={{ enabled: false }}
        tree={leanTree(source.tree())}
      >
        {children}
      </DocsLayout>
    </RootProvider>
  )
}

const blogArticle = <K extends ContentKind>(cs: ContentSource<K>, page: PageOf<K>) => {
  if (cs.kind !== "blog" || page.url === "/blog") return null
  return page as PageOf<"blog">
}

export const renderPageContent = async <K extends ContentKind>(
  cs: ContentSource<K>,
  page: PageOf<K>,
) => {
  const { body: MDX, toc } = await page.data.load()
  const isDocsPage = cs.kind === "docs"
  const isBlogMainPage = cs.kind === "blog" && page.url === "/blog"
  const article = blogArticle(cs, page)
  const publishedAt = article?.data.publishedAt

  return (
    <>
      {/* WHY: Fumadocs reserves the right column from the column's own element, which the HTML holds after the article, so this reserves it first */}
      {!page.data.full && <div className="hidden xl:layout:[--fd-toc-width:268px]" />}
      <DocsPage
        toc={isBlogMainPage ? undefined : toc}
        full={page.data.full}
        footer={isBlogMainPage ? { enabled: false } : { items: findNeighbour(cs.tree(), page.url) }}
      >
        <DocsTitle>
          {page.data.title} {isDocsPage && <CopyAsMarkdown url={page.url} />}
        </DocsTitle>
        <DocsDescription>{page.data.description}</DocsDescription>
        <DocsBody>
          <MDX
            components={getMDXComponents({
              a: cs.relativeLink(page),
            })}
          />
        </DocsBody>
        {article && publishedAt && (
          <div className="not-prose mt-4 flex flex-wrap justify-end gap-x-3 gap-y-1 text-right text-sm text-muted-foreground">
            <time dateTime={publishedAt}>Published {formatBlogDate(publishedAt)}</time>
            {article.data.updatedAt && article.data.updatedAt !== publishedAt && (
              <time dateTime={article.data.updatedAt}>
                Updated {formatBlogDate(article.data.updatedAt)}
              </time>
            )}
          </div>
        )}
      </DocsPage>
    </>
  )
}

export const generatePageMetadata = async <K extends ContentKind>(
  cs: ContentSource<K>,
  page: PageOf<K>,
): Promise<Metadata> => {
  const pageUrl = `${config.app.url}${page.url}`
  // page.url always starts with cs.baseUrl (the loader prefixes it), so slicing the base off yields the slug path. This assumes no frontmatter slug override makes page.url diverge from the route param slug; none exists in the starter.
  const slugPath = page.url.slice(cs.baseUrl.length).replace(/^\//, "")
  // Only kinds with an /og route (docs, blog) get an OG image; console has none, so omit it rather than link a nonexistent /og/console/docs.
  // Intentional cache-bust: the commit version ties the OG URL to each deployed commit so social and CDN scrapers refetch the regenerated image instead of serving a stale one; not a bug.
  const imageUrl = cs.og
    ? `${config.app.url}/og${cs.baseUrl}${slugPath ? `/${slugPath}` : ""}?v=${getBuildVersion()}`
    : undefined
  const article = blogArticle(cs, page)
  const publishedTime = article?.data.publishedAt
    ? toBlogDate(article.data.publishedAt).toISOString()
    : undefined
  const modifiedTime = article?.data.publishedAt
    ? toBlogDate(article.data.updatedAt ?? article.data.publishedAt).toISOString()
    : undefined
  const images = imageUrl
    ? [{ alt: page.data.title, height: 630, url: imageUrl, width: 1200 }]
    : undefined
  const openGraph = article
    ? {
        title: page.data.title,
        authors: article.data.author ? [article.data.author] : undefined,
        description: page.data.description,
        images,
        modifiedTime,
        publishedTime,
        siteName: site.name,
        tags: article.data.tags,
        type: "article" as const,
        url: pageUrl,
      }
    : {
        title: page.data.title,
        description: page.data.description,
        images,
        siteName: site.name,
        type: "website" as const,
        url: pageUrl,
      }

  return {
    title: page.data.title,
    alternates: { canonical: page.url },
    description: page.data.description,
    openGraph,
    other: {
      "og:logo": `${config.app.url}/favicon.ico`,
    },
    twitter: {
      card: "summary_large_image",
      images: imageUrl ? [imageUrl] : undefined,
    },
  }
}
