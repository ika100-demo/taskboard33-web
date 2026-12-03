# Design — 001 Task list and create form on the home page

## Decisions

- The page `/` is an async Server Component with `export const dynamic = "force-dynamic"`; it reads the list through `listTasks()` with `fetch(..., { cache: "no-store" })` on every request (AC-001.2). Follows the system note.
- The create form is one client component, `TaskBoard`, that owns both the form and the list state. It starts from the list the server read and appends the task the Server Action returns on `201` (AC-001.3). No `revalidatePath`/`router.refresh()`: appending the returned task is exactly what AC-001.3 asks for, costs no second `GET /tasks`, and cannot replace a good list with a load failure after a successful save.
- The Server Action is passed to `TaskBoard` as a prop (`createTask`), so Vitest renders the board with a stub action and the contract adapter answers a submit with any raw response through the same mapping the action uses (`interpretCreateResponse`).
- Inputs are controlled React state, not `FormData`/`useActionState`: values must survive every error (AC-001.4, AC-001.5, AC-001.7) and clear only on success.
- One title rule module (`lib/tasks/validation.ts`) is used by the form before sending, by the Server Action again before calling the API, and by the contract adapter. Both checks trim first (contract prose rule).
- Every outcome of the API other than the listed ones (`200`/`201` with the listed shape, `422` with the listed shape) maps to the one failure message of the context, including timeouts (`AbortSignal.timeout(2500)`), refused connections, unlisted statuses, bodies of the wrong shape and an unset `TASK_API_URL`. No retry (contract Timeouts).
- `/api/ready` stays independent of the Task API: the page already degrades to "Tasks could not be loaded. Try again later." (AC-001.6); taking the web pods out of the Service when the API is down would turn a partial outage into a full one.
- When the list could not be loaded and a submit then succeeds, the list area keeps the load-failure message (the board knows only one task, not the list); the form still clears and announces the success.
- Test strategy: the criteria are tested in Vitest (`tests/`), not Playwright, because the API is called server-side and `playwright.config.ts` is a skeleton file this repo may not change to start a stub API. Vitest stubs `global.fetch` (for `listTasks`/`createTaskRequest`/the page) or passes a stub `createTask` (for `TaskBoard`). Playwright keeps the page-structure checks and the smoke tests from the system note.
- No ADR: every decision above either comes from the system plan's notes or is local to this page.

## Modules

| Module | Responsibility | New / changed |
|---|---|---|
| `lib/tasks/validation.ts` | title rule, field messages | new |
| `lib/tasks/api.ts` | `Task` type, server-side client of the Task API (timeouts, shape checks, response mapping) | new |
| `app/actions.ts` | `"use server"` action `createTask` | new |
| `app/_components/task-board.tsx` | `"use client"`: form + list state, messages, focus, live region | new |
| `app/_components/task-list.tsx` | presentational list / empty / load-failure | new |
| `app/_components/icons.tsx` | adds `AlertIcon` (decorative, `aria-hidden`) | changed |
| `app/globals.css` | field/form message, task list, visually hidden styles | changed |
| `app/page.tsx` | async Server Component: reads list, renders headings + `TaskBoard` | changed (landing content removed) |
| `app/_components/feature-card.tsx` | template landing card | removed |
| `tests/contract/adapter.ts` | wires the contract check to the board | changed |
| `docs/env-vars.md` | documents `TASK_API_URL` | changed |

## Contract

### Environment

`TASK_API_URL` (server-only, never `NEXT_PUBLIC_*`), e.g. `http://taskboard33-api`; read on every call (not at import), a trailing `/` is stripped. Unset or empty: `listTasks` returns the load failure and `createTaskRequest` the save failure, each logging `logger.error("TASK_API_URL is not set")`.

### Messages (exact strings, exported from the modules named)

| Constant | Text | Module |
|---|---|---|
| `TITLE_ERROR` | `Enter a title of 1 to 200 characters` | `lib/tasks/validation.ts` |
| `SAVE_ERROR` | `The task could not be saved. Try again.` | `lib/tasks/api.ts` |
| `LOAD_ERROR` | `Tasks could not be loaded. Try again later.` | `lib/tasks/api.ts` |
| `EMPTY_TEXT` | `No tasks yet` | `app/_components/task-list.tsx` |
| `NO_DUE_DATE` | `No due date` | `app/_components/task-list.tsx` |

### `lib/tasks/validation.ts`

```ts
export const TITLE_MAX = 200;
export const TITLE_ERROR = "Enter a title of 1 to 200 characters";
export type FieldErrors = Record<string, string>;          // "title" | "due_date" -> message; {} = valid
/** Trims, then 1..200 characters. Missing or non-string title is invalid. due_date is not checked (contract). */
export function validateTaskInput(body: Record<string, unknown>): FieldErrors;  // {} or { title: TITLE_ERROR }
```

Characters are counted as `[...title.trim()].length` (code points), the same count for every title of plain text.

### `lib/tasks/api.ts`

```ts
export interface Task { id: string; title: string; due_date: string | null; created_at: string }
export type ListResult = { ok: true; tasks: Task[] } | { ok: false };
export type CreateTaskResult =
  | { ok: true; task: Task }
  | { ok: false; fieldErrors: FieldErrors; formError?: string };

export const TIMEOUT_MS = 2500;
export function isTask(value: unknown): value is Task;     // all four fields with the listed types
export async function listTasks(): Promise<ListResult>;
export async function createTaskRequest(input: { title: string; due_date: string | null }): Promise<CreateTaskResult>;
export function interpretCreateResponse(status: number, body: unknown): CreateTaskResult;  // pure
```

`listTasks`: `GET {TASK_API_URL}/tasks`, `cache: "no-store"`, `signal: AbortSignal.timeout(TIMEOUT_MS)`.
- `200` and the body is an array whose every element `isTask` → `{ ok: true, tasks }` in the API's order (AC-001.1, AC-001.2).
- Anything else (other status, other body, JSON parse error, network error, timeout) → `{ ok: false }` and one `logger.warn("task list could not be loaded", { status?, error? })` (AC-001.6).

`createTaskRequest`: `POST {TASK_API_URL}/tasks`, header `content-type: application/json`, body `{"title": <as given>, "due_date": <"YYYY-MM-DD" | null>}` (always both keys), same timeout, no retry; returns `interpretCreateResponse(status, parsedBody)`; network error, timeout or unparsable body → `{ ok: false, fieldErrors: {}, formError: SAVE_ERROR }` (AC-001.7). Failures log `logger.warn("task could not be saved", { status?, error? })`; the title is never logged.

`interpretCreateResponse(status, body)`:

| status / body | result |
|---|---|
| `201`, `isTask(body)` | `{ ok: true, task: body }` (AC-001.3) |
| `422`, `body.detail` is a non-empty array whose every entry has `msg: string` and `loc: string \| string[]` | `{ ok: false, fieldErrors, formError? }`: field = `loc` if a string, else its last element; `title` and `due_date` go into `fieldErrors[field]`; any other field goes into `formError`. Several messages for one key are joined with a single space, in order (AC-001.5) |
| anything else (`503`, unlisted status, `201`/`422` with another body) | `{ ok: false, fieldErrors: {}, formError: SAVE_ERROR }` (AC-001.7) |

### `app/actions.ts`

```ts
"use server";
export async function createTask(input: { title: string; dueDate: string }): Promise<CreateTaskResult>;
```

1. `errors = validateTaskInput({ title: input.title })`; non-empty → `{ ok: false, fieldErrors: errors }`, no request (AC-001.4).
2. Else `createTaskRequest({ title: input.title.trim(), due_date: input.dueDate === "" ? null : input.dueDate })` (AC-001.3).

### `app/_components/task-board.tsx` (`"use client"`)

```ts
export interface TaskBoardProps {
  initialTasks: Task[] | null;                    // null = the list could not be loaded
  createTask: (input: { title: string; dueDate: string }) => Promise<CreateTaskResult>;
}
export function TaskBoard(props: TaskBoardProps): JSX.Element;
```

Renders, in order, the "Add a task" section and the "All tasks" section of `ux.md` (section `aria-labelledby` ids `add-task-title`, `all-tasks-title`). DOM hooks the tests rely on:

| Element | id / attributes |
|---|---|
| form | `noValidate`, `aria-busy="true"` while submitting |
| Title input | `id="task-title"`, `name="title"`, `type="text"`, label "Title"; no `required`, no `maxLength` |
| Due date input | `id="task-due-date"`, `name="due_date"`, `type="date"`, label "Due date (optional)" |
| Title error | `id="task-title-error"`, `role="alert"`, rendered only while set; input gets `aria-invalid="true"` and `aria-describedby="task-title-error"` |
| Due date error | `id="task-due-date-error"`, same pattern |
| Form message | `id="task-form-message"`, `role="alert"`, `tabIndex={-1}`, rendered only while set |
| Submit | `type="submit"`, text "Add task", "Adding…" and `disabled` while submitting |
| Live region | `id="task-status"`, `role="status"`, `aria-live="polite"`, visually hidden; text `Task "<title>" added.` after a success |

Submit: clear all messages → `validateTaskInput` → on error show `TITLE_ERROR` at Title, focus Title, do not call `createTask` (AC-001.4) → else call `createTask({ title, dueDate })` → on `ok` append `task` to the list (unless the list is in load failure), clear both fields, announce, focus Title (AC-001.3) → on `!ok` show `fieldErrors`/`formError`, keep values, add nothing; focus Title if it has an error, else Due date if it has one, else the form message (AC-001.5, AC-001.7). A rejected `createTask` promise is treated as `SAVE_ERROR`.

### `app/_components/task-list.tsx`

```ts
export function TaskList(props: { tasks: Task[] | null; labelledBy: string }): JSX.Element;
```

- `null` → `<p role="alert">` with `LOAD_ERROR`, never `EMPTY_TEXT` (AC-001.6).
- `[]` → `<p>` with `EMPTY_TEXT` (AC-001.2).
- else `<ol aria-labelledby={labelledBy}>`, one `<li>` per task in the given order: `<strong>{title}</strong>` then the due date as given or `NO_DUE_DATE`; `id` and `created_at` are never rendered (AC-001.1). Key: `task.id`.

### `app/page.tsx`

```ts
export const dynamic = "force-dynamic";
export default async function HomePage(): Promise<JSX.Element>;
```

`<main id="main-content">`, `h1` "Tasks" with the lead line of `ux.md`, then `<TaskBoard initialTasks={result.ok ? result.tasks : null} createTask={createTask} />` where `result = await listTasks()`.

### Contract adapter (`tests/contract/adapter.ts`)

- `base()` → `{ title: "Buy milk" }`.
- `validate(_, body)` → `validateTaskInput(body)`.
- `showResponse(_, { status, body })` → render `<TaskBoard initialTasks={[]} createTask={async () => interpretCreateResponse(status, body)} />`, type `x` into Title, submit, wait for the button to read "Add task" again, then return `{ fields: { title?, due_date? } from #task-title-error / #task-due-date-error, form: #task-form-message text or undefined }`; unmount.
