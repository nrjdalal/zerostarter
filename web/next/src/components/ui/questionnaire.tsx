"use client"

import { RiCheckLine } from "@remixicon/react"
import { Questionnaire as QuestionnairePrimitive } from "@shadcn/react/questionnaire"
import { cn } from "cn"
import type { ComponentProps } from "react"

import { buttonVariants } from "@/components/ui/button"
import type { Button } from "@/components/ui/button"

const Questionnaire = ({
  className,
  ...props
}: ComponentProps<typeof QuestionnairePrimitive.Root>) => {
  return (
    <QuestionnairePrimitive.Root
      className={cn("flex w-full min-w-0 flex-col gap-4", className)}
      data-slot="questionnaire"
      {...props}
    />
  )
}

const QuestionnaireProgress = ({
  className,
  ...props
}: ComponentProps<typeof QuestionnairePrimitive.Progress>) => {
  return (
    <QuestionnairePrimitive.Progress
      className={cn(
        "min-h-[1lh] w-fit min-w-[14ch] text-xs font-medium text-muted-foreground tabular-nums",
        className,
      )}
      data-slot="questionnaire-progress"
      {...props}
    />
  )
}

const QuestionnaireItem = ({
  className,
  ...props
}: ComponentProps<typeof QuestionnairePrimitive.Item>) => {
  return (
    <QuestionnairePrimitive.Item
      className={cn("flex min-w-0 flex-col gap-4 border-0 p-0 outline-none", className)}
      data-slot="questionnaire-item"
      {...props}
    />
  )
}

const QuestionnaireTitle = ({
  className,
  ...props
}: ComponentProps<typeof QuestionnairePrimitive.Title>) => {
  return (
    <QuestionnairePrimitive.Title
      className={cn(
        "font-heading text-base leading-snug font-medium text-pretty [&:not(:has(~[data-slot=questionnaire-description]))]:mb-4",
        className,
      )}
      data-slot="questionnaire-title"
      {...props}
    />
  )
}

const QuestionnaireDescription = ({
  className,
  ...props
}: ComponentProps<typeof QuestionnairePrimitive.Description>) => {
  return (
    <QuestionnairePrimitive.Description
      className={cn("text-sm text-pretty text-muted-foreground", className)}
      data-slot="questionnaire-description"
      {...props}
    />
  )
}

const QuestionnaireChoices = ({
  className,
  ...props
}: ComponentProps<typeof QuestionnairePrimitive.Choices>) => {
  return (
    <QuestionnairePrimitive.Choices
      className={cn("group/questionnaire-choices grid min-w-0 gap-2", className)}
      data-slot="questionnaire-choices"
      {...props}
    />
  )
}

const QuestionnaireChoice = ({
  children,
  className,
  ...props
}: ComponentProps<typeof QuestionnairePrimitive.Choice>) => {
  return (
    <QuestionnairePrimitive.Choice
      className={cn(
        "group/questionnaire-choice relative flex min-h-11 cursor-pointer items-start gap-2.5 rounded-lg border border-input bg-transparent px-3 py-2.5 text-start text-sm transition-colors outline-none select-none hover:bg-muted/50 has-[>input:focus-visible]:border-ring has-[>input:focus-visible]:ring-3 has-[>input:focus-visible]:ring-ring/50 data-invalid:border-destructive dark:bg-input/20 data-checked:border-primary/40 data-checked:bg-muted dark:data-checked:bg-muted",
        "data-disabled:pointer-events-none data-disabled:cursor-not-allowed data-disabled:opacity-50",
        className,
      )}
      data-slot="questionnaire-choice"
      {...props}
    >
      <QuestionnairePrimitive.ChoiceInput
        className="absolute inset-0 z-10 size-full cursor-pointer opacity-0"
        data-slot="questionnaire-choice-input"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none relative flex size-4 shrink-0 translate-y-[--spacing(0.45)] items-center justify-center rounded-[4px] border border-input group-has-data-[slot=questionnaire-choice-description]/questionnaire-choice:translate-y-0.5 group-data-[type=radio]/questionnaire-choice:rounded-full group-data-checked/questionnaire-choice:border-primary group-data-checked/questionnaire-choice:bg-primary group-data-checked/questionnaire-choice:text-primary-foreground dark:bg-input/30 dark:group-data-checked/questionnaire-choice:bg-primary"
        data-slot="questionnaire-choice-indicator"
      >
        <span
          className="hidden size-2 rounded-full bg-primary-foreground group-data-[type=checkbox]/questionnaire-choice:hidden group-data-checked/questionnaire-choice:block"
          data-slot="questionnaire-choice-indicator-dot"
        />
        <RiCheckLine
          className="hidden size-3.5 group-data-[type=radio]/questionnaire-choice:hidden group-data-checked/questionnaire-choice:block"
          data-slot="questionnaire-choice-indicator-check"
        />
      </span>
      <QuestionnairePrimitive.ChoiceLabel
        className="flex min-w-0 flex-1 flex-col gap-0.5 leading-snug"
        data-slot="questionnaire-choice-label"
      >
        {children}
      </QuestionnairePrimitive.ChoiceLabel>
      <QuestionnairePrimitive.ChoiceShortcut
        className="pointer-events-none ms-auto hidden size-5 shrink-0 translate-y-[--spacing(0.45)] items-center justify-center rounded-md border border-input bg-background font-mono text-[0.625rem] leading-none font-medium text-muted-foreground group-has-data-[slot=questionnaire-choice-description]/questionnaire-choice:translate-y-0.5 group-data-[shortcut]/questionnaire-choice:inline-flex"
        data-slot="questionnaire-choice-shortcut"
      />
    </QuestionnairePrimitive.Choice>
  )
}

const QuestionnaireChoiceDescription = ({ className, ...props }: ComponentProps<"span">) => {
  return (
    <span
      className={cn("text-muted-foreground", className)}
      data-slot="questionnaire-choice-description"
      {...props}
    />
  )
}

const QuestionnaireInput = ({
  className,
  ...props
}: ComponentProps<typeof QuestionnairePrimitive.Input>) => {
  return (
    <div
      className="group/questionnaire-input relative w-full min-w-0"
      data-slot="questionnaire-input-wrapper"
    >
      <QuestionnairePrimitive.Input
        className={cn(
          "h-8 min-h-11 w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 py-1 text-base transition-[color,box-shadow,background-color] outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 sm:min-h-0 md:text-sm dark:bg-input/30 dark:disabled:bg-input/80 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40",
          "selection:bg-primary selection:text-primary-foreground placeholder:text-muted-foreground",
          className,
        )}
        data-slot="questionnaire-input"
        {...props}
      />
    </div>
  )
}

const QuestionnaireError = ({
  className,
  ...props
}: ComponentProps<typeof QuestionnairePrimitive.Error>) => {
  return (
    <QuestionnairePrimitive.Error
      className={cn("mt-2 text-sm text-destructive", className)}
      data-slot="questionnaire-error"
      {...props}
    />
  )
}

const QuestionnaireActions = ({ className, ...props }: ComponentProps<"div">) => {
  return (
    <div
      className={cn(
        "grid min-h-11 w-full grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2 sm:min-h-8",
        className,
      )}
      data-slot="questionnaire-actions"
      {...props}
    />
  )
}

const QuestionnairePrevious = ({
  children,
  className,
  size = "default",
  variant = "outline",
  ...props
}: ComponentProps<typeof QuestionnairePrimitive.Previous> &
  Pick<ComponentProps<typeof Button>, "size" | "variant">) => {
  return (
    <QuestionnairePrimitive.Previous
      className={cn(
        buttonVariants({ size, variant }),
        "col-start-1 row-start-1 min-h-11 justify-self-start sm:min-h-0",
        className,
      )}
      data-size={size}
      data-slot="questionnaire-previous"
      data-variant={variant}
      {...props}
    >
      {children ?? "Previous"}
    </QuestionnairePrimitive.Previous>
  )
}

const QuestionnaireSkip = ({
  children,
  className,
  size = "default",
  variant = "outline",
  ...props
}: ComponentProps<typeof QuestionnairePrimitive.Skip> &
  Pick<ComponentProps<typeof Button>, "size" | "variant">) => {
  return (
    <QuestionnairePrimitive.Skip
      className={cn(
        buttonVariants({ size, variant }),
        "col-start-2 row-start-1 min-h-11 justify-self-end sm:min-h-0",
        className,
      )}
      data-size={size}
      data-slot="questionnaire-skip"
      data-variant={variant}
      {...props}
    >
      {children ?? "Skip"}
    </QuestionnairePrimitive.Skip>
  )
}

const QuestionnaireNext = ({
  children,
  className,
  size = "default",
  variant = "default",
  ...props
}: ComponentProps<typeof QuestionnairePrimitive.Next> &
  Pick<ComponentProps<typeof Button>, "size" | "variant">) => {
  return (
    <QuestionnairePrimitive.Next
      className={cn(
        buttonVariants({ size, variant }),
        "col-start-3 row-start-1 min-h-11 justify-self-end sm:min-h-0",
        className,
      )}
      data-size={size}
      data-slot="questionnaire-next"
      data-variant={variant}
      {...props}
    >
      {children ?? "Next"}
    </QuestionnairePrimitive.Next>
  )
}

const QuestionnaireSubmit = ({
  children,
  className,
  size = "default",
  variant = "default",
  ...props
}: ComponentProps<typeof QuestionnairePrimitive.Submit> &
  Pick<ComponentProps<typeof Button>, "size" | "variant">) => {
  return (
    <QuestionnairePrimitive.Submit
      className={cn(
        buttonVariants({ size, variant }),
        "col-start-3 row-start-1 min-h-11 justify-self-end sm:min-h-0",
        className,
      )}
      data-size={size}
      data-slot="questionnaire-submit"
      data-variant={variant}
      {...props}
    >
      {children ?? "Submit"}
    </QuestionnairePrimitive.Submit>
  )
}

export {
  Questionnaire,
  QuestionnaireActions,
  QuestionnaireChoice,
  QuestionnaireChoiceDescription,
  QuestionnaireChoices,
  QuestionnaireDescription,
  QuestionnaireError,
  QuestionnaireInput,
  QuestionnaireItem,
  QuestionnaireNext,
  QuestionnairePrevious,
  QuestionnaireProgress,
  QuestionnaireSkip,
  QuestionnaireSubmit,
  QuestionnaireTitle,
}
