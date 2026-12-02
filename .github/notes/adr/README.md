# Architecture decision records

An ADR keeps a decision that spans files, with the reason, so no comment has to. One file per decision, `NNNN-<slug>.md`, numbered next after the highest.

```markdown
# NNNN. Title

Status: accepted

## Context

What forced the choice.

## Decision

What the code does, and where (the files it governs).

## Consequences

What it costs, and what it rules out.
```

A decision that changes takes a new ADR whose Status of the old one reads `superseded by NNNN`. A one-line why that explains a single line stays in the code as `// WHY: <fact>` (see the `delete-comment` skill).
