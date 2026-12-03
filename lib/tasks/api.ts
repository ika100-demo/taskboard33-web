import { logger } from "@/lib/logger";

export type FieldErrors = Record<string, string>;

export interface Task {
  id: string;
  title: string;
  due_date: string | null;
  created_at: string;
}

export type ListResult = { ok: true; tasks: Task[] } | { ok: false };

export type CreateTaskResult =
  | { ok: true; task: Task }
  | { ok: false; fieldErrors: FieldErrors; formError?: string };

export const TIMEOUT_MS = 2500;
export const SAVE_ERROR = "The task could not be saved. Try again.";
export const LOAD_ERROR = "Tasks could not be loaded. Try again later.";

const SAVE_FAILURE: CreateTaskResult = { ok: false, fieldErrors: {}, formError: SAVE_ERROR };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isTask(value: unknown): value is Task {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.title === "string" &&
    (value.due_date === null || typeof value.due_date === "string") &&
    typeof value.created_at === "string"
  );
}

function baseUrl(): string | null {
  const raw = process.env.TASK_API_URL;
  if (!raw) {
    logger.error("TASK_API_URL is not set");
    return null;
  }
  return raw.replace(/\/$/, "");
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.name : "unknown";
}

export async function listTasks(): Promise<ListResult> {
  const base = baseUrl();
  if (!base) return { ok: false };
  try {
    const response = await fetch(`${base}/tasks`, {
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.status !== 200) {
      logger.warn("task list could not be loaded", { status: response.status });
      return { ok: false };
    }
    const body: unknown = await response.json();
    if (Array.isArray(body) && body.every(isTask)) {
      return { ok: true, tasks: body };
    }
    logger.warn("task list could not be loaded", { status: response.status, error: "unexpected body" });
    return { ok: false };
  } catch (error) {
    logger.warn("task list could not be loaded", { error: errorMessage(error) });
    return { ok: false };
  }
}

export async function createTaskRequest(input: {
  title: string;
  due_date: string | null;
}): Promise<CreateTaskResult> {
  const base = baseUrl();
  if (!base) return SAVE_FAILURE;
  let status: number | undefined;
  try {
    const response = await fetch(`${base}/tasks`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: input.title, due_date: input.due_date }),
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    status = response.status;
    const body: unknown = await response.json();
    const result = interpretCreateResponse(status, body);
    if (!result.ok && result.formError === SAVE_ERROR) {
      logger.warn("task could not be saved", { status });
    }
    return result;
  } catch (error) {
    logger.warn("task could not be saved", { status, error: errorMessage(error) });
    return SAVE_FAILURE;
  }
}

function parseDetail(body: unknown): { loc: string | string[]; msg: string }[] | null {
  if (!isRecord(body) || !Array.isArray(body.detail) || body.detail.length === 0) return null;
  const entries: { loc: string | string[]; msg: string }[] = [];
  for (const entry of body.detail as unknown[]) {
    if (!isRecord(entry) || typeof entry.msg !== "string") return null;
    const loc = entry.loc;
    if (typeof loc === "string") entries.push({ loc, msg: entry.msg });
    else if (Array.isArray(loc) && loc.length > 0 && loc.every((part) => typeof part === "string"))
      entries.push({ loc: loc as string[], msg: entry.msg });
    else return null;
  }
  return entries;
}

export function interpretCreateResponse(status: number, body: unknown): CreateTaskResult {
  if (status === 201 && isTask(body)) return { ok: true, task: body };
  if (status === 422) {
    const entries = parseDetail(body);
    if (entries) {
      const fieldErrors: FieldErrors = {};
      const formMessages: string[] = [];
      for (const { loc, msg } of entries) {
        const field = typeof loc === "string" ? loc : loc[loc.length - 1];
        if (field === "title" || field === "due_date") {
          fieldErrors[field] = fieldErrors[field] ? `${fieldErrors[field]} ${msg}` : msg;
        } else {
          formMessages.push(msg);
        }
      }
      return formMessages.length > 0
        ? { ok: false, fieldErrors, formError: formMessages.join(" ") }
        : { ok: false, fieldErrors };
    }
  }
  return SAVE_FAILURE;
}
