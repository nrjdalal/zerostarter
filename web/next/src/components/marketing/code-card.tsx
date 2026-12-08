import { CodeRegion } from "@/components/marketing/code-region"

export const CodeCard = ({ html, label }: { html: string; label: string }) => {
  return (
    <CodeRegion
      html={html}
      label={label}
      className="flex min-w-0 flex-col justify-center rounded-lg border bg-background [&_pre]:leading-loose!"
    />
  )
}
