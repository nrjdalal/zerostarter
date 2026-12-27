import type { Template } from "../new"
import { consolePage } from "./console-page"

export const page: Template = ({ kebab, title }) =>
  consolePage({ title, description: `${title}: a page to edit.`, icon: "RiFileLine", kebab })
