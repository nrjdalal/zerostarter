import { site } from "@packages/config/site"
import { DocsBody, DocsDescription, DocsPage, DocsTitle } from "fumadocs-ui/layouts/docs/page"
import type { BaseLayoutProps } from "fumadocs-ui/layouts/shared"
import type { MDXProps } from "mdx/types"

import { CopyAsMarkdown } from "@/components/docs/copy-as-markdown"
import { formatBlogDate, toBlogDate } from "@/lib/blog-policy"
import { config } from "@/lib/config"
import type { ContentKind, ContentSource, PageOf } from "@/lib/content"
import { getMDXComponents } from "@/mdx-components"

export function baseOptions(): BaseLayoutProps {
  return {
    nav: {
      title: site.name,
    },
  }
}

function blogArticle(cs: Pick<ContentSource<ContentKind>, "kind">, page: { url: string }) {
  if (cs.kind !== "blog" || page.url === "/blog") return null
  return page as PageOf<"blog">
}

export function renderPageContent(
  cs: Pick<ContentSource<ContentKind>, "kind">,
  page: Pick<PageOf<ContentKind>, "url"> & {
    data: Pick<PageOf<ContentKind>["data"], "description" | "full" | "title" | "toc"> & {
      body: React.FC<MDXProps>
    }
  },
) {
  const MDX = page.data.body
  const isDocsPage = cs.kind === "docs"
  const isBlogMainPage = cs.kind === "blog" && page.url === "/blog"
  const article = blogArticle(cs, page)
  const publishedAt = article?.data.publishedAt

  return (
    <DocsPage
      toc={isBlogMainPage ? undefined : page.data.toc}
      full={page.data.full}
      footer={isBlogMainPage ? { enabled: false } : undefined}
    >
      <DocsTitle>
        {page.data.title} {isDocsPage && <CopyAsMarkdown url={page.url} />}
      </DocsTitle>
      <DocsDescription>{page.data.description}</DocsDescription>
      <DocsBody>
        <MDX components={getMDXComponents()} />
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
  )
}

export async function generatePageMetadata<K extends ContentKind>(
  cs: ContentSource<K>,
  page: PageOf<K>,
) {
  const pageUrl = `${config.app.url}${page.url}`
  // page.url always starts with cs.baseUrl (the loader prefixes it), so slicing the base off yields the slug path. This assumes no frontmatter slug override makes page.url diverge from the route param slug; none exists in the starter.
  const slugPath = page.url.slice(cs.baseUrl.length).replace(/^\//, "")
  // Only kinds with an /og route (docs, blog) get an OG image; console has none, so omit it rather than link a nonexistent /og/console/docs.
  // Intentional cache-bust: the build/revalidation timestamp ties the OG URL to each deploy so social and CDN scrapers refetch the regenerated image instead of serving a stale one; not a bug.
  const imageUrl = cs.og
    ? `${config.app.url}/og${cs.baseUrl}${slugPath ? `/${slugPath}` : ""}?t=${Date.now()}`
    : undefined
  const article = blogArticle(cs, page)
  const publishedTime = article?.data.publishedAt
    ? toBlogDate(article.data.publishedAt).toISOString()
    : undefined
  const modifiedTime = article?.data.publishedAt
    ? toBlogDate(article.data.updatedAt ?? article.data.publishedAt).toISOString()
    : undefined

  return {
    meta: [
      { title: `${page.data.title} | ${site.name}` },
      { content: page.data.description, name: "description" },
      { content: page.data.title, property: "og:title" },
      { content: page.data.description, property: "og:description" },
      { content: pageUrl, property: "og:url" },
      { content: imageUrl, property: "og:image" },
      { content: page.data.title, property: "og:image:alt" },
      { content: article ? "article" : "website", property: "og:type" },
      { content: publishedTime, property: "article:published_time" },
      { content: modifiedTime, property: "article:modified_time" },
      { content: article?.data.author, property: "article:author" },
      ...(article?.data.tags ?? []).map((content) => ({ content, property: "article:tag" })),
      { content: page.data.title, name: "twitter:title" },
      { content: page.data.description, name: "twitter:description" },
      { content: imageUrl, name: "twitter:image" },
    ].filter((tag) => "title" in tag || tag.content),
  }
}
