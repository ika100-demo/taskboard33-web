import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createTask } from "@/app/actions";
import { SAVE_ERROR, createTaskRequest, interpretCreateResponse } from "@/lib/tasks/api";
import { TITLE_ERROR, validateTaskInput } from "@/lib/tasks/validation";

const MILK = { id: "33333333-cccc-4ccc-8ccc-333333333333", title: "Buy milk", due_date: "2026-12-30", created_at: "2026-12-03T10:15:30.123456Z" };

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function hangingFetch() {
  return vi.fn((_url: unknown, init?: RequestInit) => {
    return new Promise<Response>((_resolve, reject) => {
      const signal = init?.signal;
      if (!signal) return;
      const fail = () => reject(signal.reason ?? new DOMException("aborted", "AbortError"));
      if (signal.aborted) fail();
      else signal.addEventListener("abort", fail);
    });
  });
}

beforeEach(() => {
  vi.stubEnv("TASK_API_URL", "http://taskboard33-api");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("POST /tasks from the web server", () => {
  it("AC-001.3 sends the trimmed title and due_date as YYYY-MM-DD to POST /tasks and returns the task on 201", async () => {
    const fetchMock = vi.fn(async (_url: unknown, _init?: RequestInit) => jsonResponse(MILK, 201));
    vi.stubGlobal("fetch", fetchMock);

    const result = await createTask({ title: "  Buy milk  ", dueDate: "2026-12-30" });

    expect(result).toEqual({ ok: true, task: MILK });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(String(url)).toBe("http://taskboard33-api/tasks");
    expect(init.method).toBe("POST");
    expect(new Headers(init.headers).get("content-type")).toBe("application/json");
    expect(JSON.parse(String(init.body))).toEqual({ title: "Buy milk", due_date: "2026-12-30" });
  });

  it("AC-001.3 sends due_date null when no date is picked", async () => {
    const fetchMock = vi.fn(async (_url: unknown, _init?: RequestInit) => jsonResponse({ ...MILK, due_date: null }, 201));
    vi.stubGlobal("fetch", fetchMock);

    await createTask({ title: "Buy milk", dueDate: "" });

    const init = fetchMock.mock.calls[0]?.[1] as RequestInit;
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    expect(body).toHaveProperty("due_date", null);
    expect(body).toHaveProperty("title", "Buy milk");
  });

  it("AC-001.3 interprets 201 with a task as success", () => {
    expect(interpretCreateResponse(201, MILK)).toEqual({ ok: true, task: MILK });
  });

  it("AC-001.4 validates the title again on the server and calls no API for an invalid title", async () => {
    const fetchMock = vi.fn(async () => jsonResponse(MILK, 201));
    vi.stubGlobal("fetch", fetchMock);

    for (const title of ["", "   ", "x".repeat(201)]) {
      expect(await createTask({ title, dueDate: "" })).toEqual({ ok: false, fieldErrors: { title: TITLE_ERROR } });
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("AC-001.4 validateTaskInput trims, then accepts 1 to 200 characters only", () => {
    expect(TITLE_ERROR).toBe("Enter a title of 1 to 200 characters");
    expect(validateTaskInput({ title: "a" })).toEqual({});
    expect(validateTaskInput({ title: ` ${"a".repeat(200)} ` })).toEqual({});
    expect(validateTaskInput({ title: "" })).toEqual({ title: TITLE_ERROR });
    expect(validateTaskInput({ title: " \n\t " })).toEqual({ title: TITLE_ERROR });
    expect(validateTaskInput({ title: "a".repeat(201) })).toEqual({ title: TITLE_ERROR });
    expect(validateTaskInput({})).toEqual({ title: TITLE_ERROR });
    expect(validateTaskInput({ title: 5 })).toEqual({ title: TITLE_ERROR });
  });
});

describe("mapping of the 422 answer", () => {
  it("AC-001.5 maps msg to the last element of a list loc", () => {
    const result = interpretCreateResponse(422, {
      detail: [
        { loc: ["body", "title"], msg: "too long", type: "string_too_long", rule: "title-max" },
        { loc: ["body", "due_date"], msg: "bad date", type: "date_parsing", rule: "due-date-format" },
      ],
    });
    expect(result).toEqual({ ok: false, fieldErrors: { title: "too long", due_date: "bad date" } });
  });

  it("AC-001.5 maps msg to the field when loc is a string", () => {
    const result = interpretCreateResponse(422, { detail: [{ loc: "title", msg: "required", rule: "title-required" }] });
    expect(result).toMatchObject({ ok: false, fieldErrors: { title: "required" } });
  });

  it("AC-001.5 joins several messages for one field with a single space, in order", () => {
    const result = interpretCreateResponse(422, {
      detail: [
        { loc: ["body", "title"], msg: "first", rule: "title-min" },
        { loc: ["body", "title"], msg: "second", rule: "title-max" },
      ],
    });
    expect(result).toMatchObject({ ok: false, fieldErrors: { title: "first second" } });
  });

  it("AC-001.5 puts a message for an unknown field in the form message", () => {
    const result = interpretCreateResponse(422, { detail: [{ loc: ["body", "color"], msg: "no such field", rule: "x" }] });
    expect(result).toMatchObject({ ok: false, formError: "no such field" });
    if (!result.ok) expect(result.fieldErrors).toEqual({});
  });

  it("AC-001.5 a 422 through the server action keeps the API's messages", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse({ detail: [{ loc: ["body", "due_date"], msg: "bad date", type: "x", rule: "due-date-format" }] }, 422)),
    );
    const result = await createTask({ title: "Buy milk", dueDate: "2026-02-31" });
    expect(result).toMatchObject({ ok: false, fieldErrors: { due_date: "bad date" } });
  });
});

describe("save failures", () => {
  it("AC-001.7 SAVE_ERROR is the contract's message", () => {
    expect(SAVE_ERROR).toBe("The task could not be saved. Try again.");
  });

  it.each([
    ["503", 503, { detail: "database unreachable" }],
    ["500", 500, { detail: "boom" }],
    ["404", 404, {}],
    ["a 201 with a body that is not a task", 201, { nope: true }],
    ["a 422 with a body that is not the listed shape", 422, { detail: "plain string" }],
  ])("AC-001.7 maps %s to the save failure", (_name, status, body) => {
    expect(interpretCreateResponse(status, body)).toEqual({ ok: false, fieldErrors: {}, formError: SAVE_ERROR });
  });

  it("AC-001.7 maps a refused connection to the save failure through the action", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("fetch failed"))));
    expect(await createTask({ title: "Buy milk", dueDate: "" })).toEqual({ ok: false, fieldErrors: {}, formError: SAVE_ERROR });
  });

  it("AC-001.7 maps a 503 to the save failure through the action", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({ detail: "database unreachable" }, 503)));
    expect(await createTask({ title: "Buy milk", dueDate: "" })).toEqual({ ok: false, fieldErrors: {}, formError: SAVE_ERROR });
  });

  it("AC-001.7 gives up after 2.5 seconds with the save failure and does not retry", async () => {
    const fetchMock = hangingFetch();
    vi.stubGlobal("fetch", fetchMock);
    const started = Date.now();
    const result = await createTaskRequest({ title: "Buy milk", due_date: null });
    const elapsed = Date.now() - started;

    expect(result).toEqual({ ok: false, fieldErrors: {}, formError: SAVE_ERROR });
    expect(elapsed).toBeGreaterThanOrEqual(2400);
    expect(elapsed).toBeLessThan(4000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  }, 8000);
});
