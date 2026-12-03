---
spec_id: 001-task-list-and-create-form-on-the-home
shape: web-nextjs
spec_hash: 62e7027dc999
summary: Home page lists tasks from the Task API server-side and adds tasks through a Server Action
tasks:
- id: t1
  title: Add the shared title validation
  files: [lib/tasks/validation.ts, tests/tasks-validation.test.ts]
  covers: [AC-001.4]
  parallel_safe: true
  depends_on: []
  done: true
- id: t4
  title: Replace the landing page with the task page
  files: [app/page.tsx, app/_components/feature-card.tsx, tests/page.test.tsx, e2e/home.spec.ts, e2e/smoke.spec.ts, app/actions.ts,
    app/_components/task-board.tsx, app/_components/task-list.tsx, app/_components/icons.tsx, app/globals.css, tests/contract/adapter.ts,
    lib/tasks/api.ts, tests/tasks-api.test.ts, docs/env-vars.md]
  covers: [AC-001.1, AC-001.2, AC-001.3, AC-001.6, AC-001.4, AC-001.5, AC-001.7]
  parallel_safe: true
  depends_on: [t1]
  done: true
---

# Plan — 001 Task list and create form on the home page

Contract, DOM hooks and exact messages: [design.md](design.md). Screens and states: [ux.md](ux.md).

## t1 — Add the shared title validation

**Files:** lib/tasks/validation.ts, tests/tasks-validation.test.ts
**Covers:** AC-001.4
**Goal:** one pure module with the title rule, used by the form, the Server Action and the contract adapter.

**Implementation notes:**
- Export `TITLE_MAX`, `TITLE_ERROR`, `FieldErrors`, `validateTaskInput(body)` exactly as in design.md.
- Missing or non-string `title` → `{ title: TITLE_ERROR }`; otherwise trim, count code points, valid for 1..200.
- `due_date` is not checked here (contract prose).
- No imports from `next/*` or `@/lib/logger`: the module runs in the browser bundle.

**Done when:** unit tests cover "", "   ", 1 char, 200 chars, 201 chars, 200 chars with surrounding spaces, missing title; `devbox run quality` is clean.

## t4 — Replace the landing page with the task page

**Files:** app/page.tsx, app/_components/feature-card.tsx, tests/page.test.tsx, e2e/home.spec.ts, e2e/smoke.spec.ts, app/actions.ts, app/_components/task-board.tsx, app/_components/task-list.tsx, app/_components/icons.tsx, app/globals.css, tests/contract/adapter.ts, lib/tasks/api.ts, tests/tasks-api.test.ts, docs/env-vars.md
**Covers:** AC-001.1, AC-001.2, AC-001.3, AC-001.6, AC-001.4, AC-001.5, AC-001.7
**Goal:** `/` reads the list on every request and renders the task page of ux.md instead of the template landing content.

**Implementation notes:**
- `app/page.tsx`: `export const dynamic = "force-dynamic"`; async `HomePage` awaits `listTasks()`, renders `<main id="main-content">`, `h1` "Tasks", the lead line, and `<TaskBoard initialTasks={ok ? tasks : null} createTask={createTask} />`.
- Delete `app/_components/feature-card.tsx` (no other importer); keep `icons.tsx` and its notice.
- `tests/page.test.tsx`: drop the template landing assertions (hero, feature cards, "Get started"); keep main-landmark and heading-structure checks against the new page (`render(await HomePage())` with stubbed `fetch`).
- `e2e/home.spec.ts`: expect `h1` "Tasks" instead of "taskboard33-web"; replace the "Check health" link check with a direct `request.get("/api/health")`; keep the 404 and phone-width checks.
- `e2e/smoke.spec.ts`: keep the read-only page-loads check (all envs); add a `@smoke @writes` test that creates `smoke-<uuid>` through the form and sees it as the last row within 2 s.

**Done when:** the acceptance tests for AC-001.1, AC-001.2 and AC-001.6 that render the page pass, `devbox run test` (80% coverage) and `devbox run quality` are clean, and `devbox run e2e` passes without a Task API (the page shows the load-failure message and the form).

**Merged from t3 — Add the createTask Server Action and the TaskBoard client component** (tests/tasks-list.test.tsx renders HomePage (app/page.tsx, t4's file); t3's acceptance tests cannot pass until t4 lands):

**Files:** app/actions.ts, app/_components/task-board.tsx, app/_components/task-list.tsx, app/_components/icons.tsx, app/globals.css, tests/contract/adapter.ts, lib/tasks/api.ts, tests/tasks-api.test.ts, docs/env-vars.md
**Covers:** AC-001.1, AC-001.2, AC-001.3, AC-001.4, AC-001.5, AC-001.6, AC-001.7
**Goal:** the form, the list and the action as specified in design.md and ux.md, testable with a stub action, and the contract check wired.

**Implementation notes:**
- `app/actions.ts` (`"use server"`): `createTask({ title, dueDate })` validates with `validateTaskInput`, then calls `createTaskRequest` with the trimmed title and `dueDate || null`.
- `task-list.tsx`: `TaskList({ tasks, labelledBy })`, exports `EMPTY_TEXT`, `NO_DUE_DATE`; `null` → `LOAD_ERROR` with `role="alert"`, `[]` → "No tasks yet", else `<ol>` of title (bold) then due date or "No due date"; never `id`/`created_at`.
- `task-board.tsx` (`"use client"`): `TaskBoard({ initialTasks, createTask })`; controlled inputs; ids, roles and attributes exactly as in the DOM-hook table of design.md (`noValidate`, no `required`/`maxLength`).
- Submit flow and focus rules from design.md; clear previous messages on each submit; a rejected `createTask` promise counts as `SAVE_ERROR`.
- On success append the returned task (unless the list is in load failure), clear both fields, set the live region to `Task "<title>" added.`.
- `icons.tsx`: add a decorative `AlertIcon` (`aria-hidden`) shown before every error text.
- `globals.css`: field/form message styles (icon + text, thicker border on `aria-invalid` inputs, existing tokens only), task row layout wrapping under 40rem, a `.visually-hidden` utility, the new-row fade only under `prefers-reduced-motion: no-preference`; card without hover lift.
- `tests/contract/adapter.ts`: wire `base`, `validate`, `showResponse` as in design.md, so `tests/contract.test.ts` passes.

**Done when:** the acceptance tests for AC-001.3, AC-001.4, AC-001.5, AC-001.7 and the TaskList cases of AC-001.1, AC-001.2, AC-001.6 pass (those rendering `TaskBoard`/`TaskList` or calling `createTask`), `tests/contract.test.ts` passes, `devbox run quality` is clean.

**Merged from t2 — Add the server-side Task API client** (tests/tasks-api.test.ts imports @/app/actions (t3), so t2's tests cannot pass until t3 lands):

**Files:** lib/tasks/api.ts, tests/tasks-api.test.ts, docs/env-vars.md
**Covers:** AC-001.1, AC-001.2, AC-001.3, AC-001.5, AC-001.6, AC-001.7
**Goal:** the only code that talks to the Task API: list, create and map every response to the results in design.md.

**Implementation notes:**
- Export `Task`, `ListResult`, `CreateTaskResult`, `TIMEOUT_MS`, `SAVE_ERROR`, `LOAD_ERROR`, `isTask`, `listTasks`, `createTaskRequest`, `interpretCreateResponse`; import `FieldErrors` type only (`import type`) from `lib/tasks/validation.ts` or redeclare the same alias, so t1 and t2 stay independent.
- Read `process.env.TASK_API_URL` per call, strip a trailing `/`; unset/empty → failure result plus `logger.error`.
- `fetch` with `cache: "no-store"` and `signal: AbortSignal.timeout(TIMEOUT_MS)`; no retry.
- `listTasks`: `200` + array of `isTask` → ok in API order; everything else → `{ ok: false }` with one `logger.warn`.
- `createTaskRequest`: JSON body with both `title` and `due_date` keys; parse the body (parse failure → save failure); delegate to `interpretCreateResponse`.
- `interpretCreateResponse`: the table in design.md (201 shape check, 422 `loc` string or last element, `title`/`due_date` to fields, other fields to `formError`, join duplicates with a space, anything else `SAVE_ERROR`).
- Never log the title. Log through `@/lib/logger`.
- Add `TASK_API_URL` to `docs/env-vars.md` (Core table: default unset, server-only, base URL of the Task API).

**Done when:** unit tests with a stubbed `global.fetch` cover each row of the mapping table, timeout (fake abort), refused connection and unset `TASK_API_URL`; `devbox run quality` is clean.

