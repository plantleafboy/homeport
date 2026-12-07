---
name: Conventional Commits
description: Write Conventional Commits for this repo. Use when committing work, splitting changes into commits, or reviewing commit messages.
---

# Conventional Commits

## Format

```
<type>(<scope>): <subject>

<body>

<footer>
```

## Types

| Type | Use for |
| --- | --- |
| `feat` | A user-visible feature or capability |
| `fix` | A bug fix |
| `refactor` | Code change with no behaviour change |
| `perf` | Performance improvement |
| `docs` | Documentation or skills |
| `test` | Tests only |
| `build` | Build system or dependencies |
| `ci` | CI configuration |
| `style` | Formatting only, no logic change |
| `chore` | Tooling, housekeeping |
| `revert` | Reverts a previous commit |

## Subject

- Imperative mood: "add", not "added" or "adds".
- Lowercase after the colon, no trailing period.
- 72 characters or fewer.
- Say what changed, specifically. Avoid "update stuff" or "fixes".
- Optional scope names the area: `sync`, `ai`, `feed`, `ui`, `db`, `settings`, `search`, `newsletters`, `themes`, `auth`, `prototype`.

## Body

- Explain **why** and **what**, not how.
- Use short bullets when several areas changed.
- Wrap around 72 characters.
- Call out migrations, config changes and user-visible behaviour.
- Reference issues when relevant: `Refs #12`, `Closes #34`.

## Breaking changes

Mark with `!` after the type or scope, and add a footer:

```
feat(api)!: drop the v1 sync endpoint

BREAKING CHANGE: clients must call /api/v2/sync.
```

## Repo rules

- One logical change per commit. Split unrelated work.
- Run `npx tsc --noEmit` before committing.
- Never commit secrets, `.env*`, `data/`, tokens or keys.
- Review `git status` before staging; prefer explicit paths over `git add -A`.
- Do not rewrite history that has already been pushed.

## Examples

```
feat(sync): add configurable period and per-source error reporting
```

```
fix(ai): keep stored tags when a sync re-inserts an existing newsletter

Refs #41
```

```
docs(skills): add conventional commits skill
```

```
refactor(feed): split source hydration from newsletter loading

BREAKING CHANGE: loadSources no longer returns the active source ids.
```
