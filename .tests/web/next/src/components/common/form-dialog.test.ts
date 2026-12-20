import { describe, expect, test } from "bun:test"

import { join } from "pathe"

const src = join(import.meta.dir, "../../../../../../web/next/src")
const read = (path: string) => Bun.file(join(src, path)).text()

const DIALOG_FORMS = [
  "components/dashboard/create-org-dialog.tsx",
  "app/(console)/console/(access)/allowlist/components/add-rule-dialog.tsx",
]

describe("FormDialog", () => {
  test("catches a failed submit into its one error line and reads pending from the form", async () => {
    const dialog = await read("components/common/form-dialog.tsx")
    expect(dialog).toContain("const failed = await submitError(form)")
    expect(dialog).toContain("{error && <FieldError>{error}</FieldError>}")
    expect(dialog).toContain("useStore(form.store, (state) => state.isSubmitting)")
    expect(dialog).not.toContain("useEffect")
  })

  test("stays open while a submit runs, since a reset on close clears isSubmitting and a reopened dialog would send again", async () => {
    const dialog = await read("components/common/form-dialog.tsx")
    expect(dialog).toMatch(
      /onOpenChange=\{\(next\) => \{\s*(\/\/[^\n]*\s*)?if \(next \|\| !pending\) onOpenChange\(next\)/,
    )
    expect(dialog).toContain("<DialogClose disabled={pending}")
  })

  test("closes with an outline Cancel beside the primary submit, as shadcn's dialog demo", async () => {
    const dialog = await read("components/common/form-dialog.tsx")
    const footer = dialog.slice(dialog.indexOf("<DialogFooter>"), dialog.indexOf("</DialogFooter>"))
    expect(footer.indexOf("<DialogClose")).toBeLessThan(footer.indexOf('<Button type="submit"'))
    expect(footer).toContain('render={<Button variant="outline" type="button" />}')
  })

  test("is the only submit path of every dialog form, so no submit error escapes", async () => {
    for (const path of DIALOG_FORMS) {
      const form = await read(path)
      expect(form).toContain("<FormDialog")
      expect(form).not.toContain("handleSubmit")
      expect(form).not.toContain("mutateAsync")
    }
  })
})

test("a submit's error lands only in the opening that sent it", async () => {
  for (const path of ["components/common/form-dialog.tsx", "components/common/access-dialog.tsx"]) {
    const source = await read(path)
    expect(source).toMatch(/if \(next\) return\s*opening\.current \+= 1/)
    expect(source).toContain("const at = opening.current")
    expect(source).toContain("if (at === opening.current) setError(failed)")
  }
})

test("the allowlist rule input refuses an over-long paste with a message, never a silent cut", async () => {
  const form = await read(DIALOG_FORMS[1]!)
  expect(form).not.toMatch(/maxLength=/)
  expect(form).toContain("z.maxLength(MAX_EMAIL_LENGTH, { abort: true })")
})

test("the sign-in panel sends its email form through submitError, so a thrown request lands in its error line", async () => {
  const panel = await read("components/common/access-dialog.tsx")
  expect(panel).toContain("const failed = await submitError(form)")
  expect(panel).not.toContain("form.handleSubmit()")
  expect(panel).toMatch(/finally \{\s*setLoader\(null\)/)
  expect(panel).toContain('throw new Error(res.error.message || "Provider Not Found")')
  expect(panel).toMatch(
    /onOpenChangeComplete=\{\(next\) => \{\s*if \(next\) return\s*opening\.current \+= 1\s*form\.reset\(\)\s*setError\(null\)/,
  )
})

test("the organization name states both length limits in plain words", async () => {
  expect(await read("components/dashboard/create-org-dialog.tsx")).toContain(
    "z.minLength(MIN_ORG_NAME_LENGTH), z.maxLength(MAX_ORG_NAME_LENGTH)",
  )
})

test("the waitlist and sign-in forms share one email field", async () => {
  for (const path of ["app/waitlist/page.tsx", "components/common/access-dialog.tsx"])
    expect(await read(path)).toContain("email: emailField")
})

test("the waitlist row keeps its errors out of its height from sm up, and an edit clears the submit error, so two never share the spot below it", async () => {
  const page = await read("app/waitlist/page.tsx")
  expect(page).toContain('<Field data-invalid={isInvalid} className="relative sm:flex-1">')
  expect(page).toContain(
    'className="mt-1 text-center sm:absolute sm:top-full sm:left-0 sm:text-left"',
  )
  const pageForm = await read("components/common/page-form.tsx")
  expect(pageForm).toContain('className="relative flex w-full flex-col gap-2"')
  expect(pageForm).toContain('<FieldError className="sm:absolute sm:top-full sm:left-0 sm:mt-1">')
  expect(pageForm).toContain("onChange={() => setError(null)}")
})

test("the fields disable on a deferred pending, so a refused submit, which validates while TanStack Form reads as submitting, keeps focus in its field", async () => {
  for (const path of ["components/common/form-dialog.tsx", "components/common/page-form.tsx"]) {
    const source = await read(path)
    expect(source).toContain("const sending = useDeferredValue(pending)")
    expect(source).toContain("<FieldSet disabled={sending}")
  }
})
