---
spec_id: 001-task-list-and-create-form-on-the-home
spec_hash: 62e7027dc999
---

# UX — 001 Task list and create form on the home page

The spec has no stories, so the flows below follow the criteria. One screen: the home page `/`, which replaces the template's landing content (hero, feature cards, "Get started"). The site header (brand plus the Health, Ready and Metrics links), the skip link and the footer from `app/layout.tsx` stay as they are.

## Flows

### Flow 1: See the tasks

1. The user opens `/` (or follows the header brand link). (AC-001.1, AC-001.2, AC-001.6)
2. The server reads the list fresh on every request. The page shows the "Add a task" form, then the "Tasks" section. (AC-001.2)
3. Outcome, one of three:
   - Tasks exist: an ordered list, one row per task, in the order the API returned them. Each row shows the title and then the due date as `YYYY-MM-DD`, or "No due date". No `id` and no `created_at` are shown. (AC-001.1)
   - No tasks: the list area shows "No tasks yet". (AC-001.2)
   - The API fails (`503`, any status other than `200`, no connection, or no answer within 2.5 s): the list area shows "Tasks could not be loaded. Try again later." and never "No tasks yet". The form stays visible. (AC-001.6)
4. A task created directly through the API appears the next time the page loads. (AC-001.2)

### Flow 2: Add a task

1. On `/`, the user types a title, for example "Buy milk", in **Title**. (AC-001.3)
2. If they want a due date, they pick one in the browser's native date picker, **Due date (optional)**. (AC-001.3)
3. They press **Add task**, or Enter in a field. The button changes to "Adding…" and is disabled, so one submit cannot be sent twice. (AC-001.3)
4. The web server sends the trimmed title and `due_date` (`YYYY-MM-DD` or `null`). On `201`, without a page reload and within 2 s:
   - the new task appears as the last row of the list, replacing "No tasks yet" if the list was empty;
   - both fields are cleared;
   - a screen-reader announcement says `Task "Buy milk" added.` (AC-001.3)

### Flow 3: The title is invalid, caught before sending

1. The user submits with Title empty, only spaces, or longer than 200 characters after trimming. (AC-001.4)
2. No request goes to the API. "Enter a title of 1 to 200 characters" appears under Title. The title and due date the user entered stay as they were. (AC-001.4)
3. The user fixes the title and submits again. Flow 2 continues from step 4, and the field message disappears. (AC-001.4, AC-001.3)

### Flow 4: The API rejects the input (`422`)

1. The user submits a title that passes the page's own check, and the API answers `422` with a `detail` list. (AC-001.5)
2. Each entry's `msg` appears under the field its `loc` names: the last element of a list `loc`, or the string itself. `title` goes under Title and `due_date` goes under Due date. The entered values stay and no row is added. (AC-001.5)
3. The user corrects the input and submits again. (AC-001.5)

### Flow 5: The save fails

1. The user submits a valid task. The API answers `503` or a status the contract does not list, cannot be reached, or does not answer within 2.5 s. (AC-001.7)
2. The form message "The task could not be saved. Try again." appears above the Add task button. The entered values stay and no row is added. (AC-001.7)
3. The user presses Add task again when ready. Nothing retries automatically. (AC-001.7)

## Screens

### Home — route `/`

Purpose: see every task and add a new one on the same page. (AC-001.1 to AC-001.7)

Elements in reading order:

1. `<main id="main-content">`, the skip-link target.
2. Page heading `h1` "Tasks", with a short lead line under it: "Add a task and see everything on your board." (`.section-head`, `.section-title`, `.section-sub`)
3. **Add a task** section, heading `h2` "Add a task". It holds a form on a card surface (`.card`, without the hover lift):
   - **Title**: a text input with a visible label. The field-error slot sits directly below it.
   - **Due date (optional)**: an `<input type="date">` with a visible label. The field-error slot sits directly below it.
   - The form-message slot, used for the save failure and for a `422` entry whose `loc` matches no field on the form.
   - The **Add task** button (`.btn .btn-primary`, `type="submit"`).
   - A visually hidden polite live region for the success announcement.
4. **Tasks** section, heading `h2` "All tasks". It shows one of these:
   - an ordered list `<ol>`, one `<li>` per task: the title in bold, then the due date in muted text (`2026-12-24` or `No due date`), shown as is with no reformatting;
   - the empty message "No tasks yet" (`.state`-like centred muted text, without the large gradient code);
   - the load-failure message "Tasks could not be loaded. Try again later." (`role="alert"`).

```
+--------------------------------------------------------------+
| [T] taskboard33-web                  Health  Ready  Metrics  |
+--------------------------------------------------------------+
|  Tasks                                              (h1)     |
|  Add a task and see everything on your board.                |
|                                                              |
|  Add a task                                         (h2)     |
|  +--------------------------------------------------------+  |
|  | Title                                                  |  |
|  | [______________________________________________]       |  |
|  | ! Enter a title of 1 to 200 characters   (if invalid)  |  |
|  | Due date (optional)                                    |  |
|  | [ yyyy-mm-dd  [cal] ]                                  |  |
|  | ! The task could not be saved. Try again. (if failed)  |  |
|  | [ Add task ]                                           |  |
|  +--------------------------------------------------------+  |
|                                                              |
|  All tasks                                          (h2)     |
|  +--------------------------------------------------------+  |
|  | A                                         2026-12-24   |  |
|  | B                                         No due date  |  |
|  | Buy milk   <- new task appended here      No due date  |  |
|  +--------------------------------------------------------+  |
+--------------------------------------------------------------+
| footer                                                       |
+--------------------------------------------------------------+
```

On narrow screens (under 40rem), the due date wraps under the title in each row and the form fields fill the width.

Reuses: `SiteHeader`, `SiteFooter`, the skip link (layout, unchanged), the CSS tokens and the `.section`, `.section-head`, `.section-title`, `.section-sub`, `.card`, `.btn`, `.btn-primary` and `.state` classes from `app/globals.css`. New pieces: the task list, the create form (client) and the field and form message styles. Errors use the existing tokens plus an icon and text, so they do not depend on a new colour.

Design decisions for the coders:

- The form sets `noValidate` and the Title input has no `required` and no `maxlength`. Native validation would otherwise block the submit, or stop the user typing past 200 characters, so the page's own message from AC-001.4 would never show.
- The page's check trims the title before it counts characters. Over the limit means more than 200 characters after trimming.

## States

### Home `/`: list area

| State | What the user sees |
|---|---|
| Loading | None of its own. The page is rendered on the server, so the browser's normal page load shows. There is no skeleton. |
| Empty | "No tasks yet" (AC-001.2) |
| Error | "Tasks could not be loaded. Try again later." in place of the list. "No tasks yet" is never shown with it. (AC-001.6) |
| Success | The ordered list of tasks: the title, then `YYYY-MM-DD` or "No due date". (AC-001.1) |

### Home `/`: add form

| State | What the user sees |
|---|---|
| Empty (idle) | Title empty, Due date empty, the "Add task" button enabled, no messages. |
| Loading (submitting) | The button reads "Adding…" and is disabled. The form has `aria-busy="true"`. The fields keep their values. (AC-001.3) |
| Error: title check | "Enter a title of 1 to 200 characters" under Title, with the values kept and no request sent. (AC-001.4) |
| Error: `422` | Each `msg` under its field (Title or Due date). A `msg` whose field is not on the form goes in the form-message slot. Values kept, no row added. (AC-001.5) |
| Error: save failed | "The task could not be saved. Try again." in the form-message slot, with the values kept and no row added. (AC-001.7) |
| Success | Fields cleared, all messages removed, the new task as the last list row, and `Task "<title>" added.` announced through the live region. (AC-001.3) |

Each new submit removes the messages from the one before it.

## Accessibility

- **Headings:** one `h1` "Tasks", then `h2` "Add a task" and `h2` "All tasks". Each section uses `aria-labelledby` to point at its heading.
- **Keyboard order:** skip link, brand, Health, Ready, Metrics, Title, Due date (the native date control's own parts), Add task. The list has no interactive elements. Enter in Title or Due date submits the form.
- **Focus after each action:**
  - Success: focus goes to Title, ready for the next task. The live region announces `Task "<title>" added.`
  - Title check fails, or a `422` names Title: focus goes to Title.
  - A `422` names only Due date: focus goes to Due date.
  - Save failed, or a `422` names no field on the form: focus goes to the form message, which is `tabindex="-1"` and `role="alert"`.
  - While submitting, focus stays on the button.
- **Labels:** each input has a visible `<label for>`: "Title" and "Due date (optional)". The button text is "Add task". Field errors are tied to their input with `aria-describedby`, and the input gets `aria-invalid="true"` while its error shows.
- **Messages:** field errors and the form message have `role="alert"`. The load failure has `role="alert"`. "No tasks yet" is plain text. The success announcement is `role="status"` / `aria-live="polite"`.
- **Colour independence:** every error is a full sentence, starts with an icon (`aria-hidden`), and adds a thicker border on the invalid input. None of these depends on red. Text contrast meets WCAG AA in both light and dark themes using the existing `--text` and `--muted` tokens.
- **List semantics:** `<ol aria-labelledby>` pointing at "All tasks". The due date in each row is plain text after the title (for example "Buy milk, No due date"), so screen readers read both.
- **Motion:** a new row may fade in only under `prefers-reduced-motion: no-preference`.
