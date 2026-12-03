import { render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import HomePage from "@/app/page";
import { LOAD_ERROR, listTasks } from "@/lib/tasks/api";

const A = { id: "11111111-aaaa-4aaa-8aaa-111111111111", title: "A", due_date: "2026-12-24", created_at: "2026-12-03T10:00:00.000000Z" };
const B = { id: "22222222-bbbb-4bbb-8bbb-222222222222", title: "B", due_date: null, created_at: "2026-12-03T10:01:00.000000Z" };

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

/** A fetch that never answers on its own and rejects when the caller's signal aborts (timeout). */
function hangingFetch() {
  return vi.fn((_url: unknown, init?: RequestInit) => {
    return new Promise<Response>((_resolve, reject) => {
      const signal = init?.signal;
      if (!signal) return; // no timeout configured: stays pending, the test times out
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

async function renderHome() {
  render(await HomePage());
}

describe("home page lists the tasks", () => {
  it("AC-001.1 lists A with its date, then B with No due date, in the API order, without id or created_at", async () => {
    const fetchMock = vi.fn(async () => jsonResponse([A, B]));
    vi.stubGlobal("fetch", fetchMock);
    await renderHome();

    const list = screen.getByRole("list");
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent("A");
    expect(items[0]).toHaveTextContent("2026-12-24");
    expect(items[1]).toHaveTextContent("B");
    expect(items[1]).toHaveTextContent("No due date");
    expect(items[0]).not.toHaveTextContent("No due date");

    const text = document.body.textContent ?? "";
    for (const task of [A, B]) {
      expect(text).not.toContain(task.id);
      expect(text).not.toContain(task.created_at);
    }
    expect(screen.queryByText("No tasks yet")).not.toBeInTheDocument();

    const [url] = fetchMock.mock.calls[0] as unknown as [string];
    expect(String(url)).toBe("http://taskboard33-api/tasks");
  });

  it("AC-001.1 keeps the order the API returned, not an order of its own", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse([B, A])));
    await renderHome();
    const items = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(items[0]).toHaveTextContent("B");
    expect(items[1]).toHaveTextContent("A");
  });

  it("AC-001.2 shows No tasks yet when the API answers an empty list", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse([])));
    await renderHome();
    expect(screen.getByText("No tasks yet")).toBeInTheDocument();
    expect(screen.queryByText(LOAD_ERROR)).not.toBeInTheDocument();
  });

  it("AC-001.2 reads the list on every request without caching, so a new task shows on the next load", async () => {
    const fetchMock = vi
      .fn()
      .mockImplementationOnce(async () => jsonResponse([]))
      .mockImplementationOnce(async () => jsonResponse([A]));
    vi.stubGlobal("fetch", fetchMock);

    await renderHome();
    expect(screen.getByText("No tasks yet")).toBeInTheDocument();
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({ cache: "no-store" });

    document.body.innerHTML = "";
    await renderHome();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(screen.getByText("A")).toBeInTheDocument();
    expect(screen.queryByText("No tasks yet")).not.toBeInTheDocument();
  });

  it("AC-001.2 listTasks returns the tasks in the API order", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse([A, B])));
    expect(await listTasks()).toEqual({ ok: true, tasks: [A, B] });
  });
});

describe("home page when the list cannot be loaded", () => {
  it.each([
    ["503", () => jsonResponse({ detail: "database unreachable" }, 503)],
    ["500", () => jsonResponse({ detail: "boom" }, 500)],
    ["404", () => jsonResponse({}, 404)],
    ["a 200 with a body that is not a task list", () => jsonResponse({ tasks: [] })],
  ])("AC-001.6 shows the load failure and never No tasks yet on %s", async (_name, answer) => {
    vi.stubGlobal("fetch", vi.fn(async () => answer()));
    await renderHome();
    expect(screen.getByText(LOAD_ERROR)).toBeInTheDocument();
    expect(LOAD_ERROR).toBe("Tasks could not be loaded. Try again later.");
    expect(screen.queryByText("No tasks yet")).not.toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });

  it("AC-001.6 shows the load failure when the API cannot be reached", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("fetch failed"))));
    await renderHome();
    expect(screen.getByText("Tasks could not be loaded. Try again later.")).toBeInTheDocument();
    expect(screen.queryByText("No tasks yet")).not.toBeInTheDocument();
  });

  it("AC-001.6 listTasks answers { ok: false } for a failure", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({ detail: "x" }, 503)));
    expect(await listTasks()).toEqual({ ok: false });
  });

  it("AC-001.6 gives up after 2.5 seconds and shows the load failure", async () => {
    const fetchMock = hangingFetch();
    vi.stubGlobal("fetch", fetchMock);
    const started = Date.now();
    await renderHome();
    const elapsed = Date.now() - started;

    expect(screen.getByText("Tasks could not be loaded. Try again later.")).toBeInTheDocument();
    expect(screen.queryByText("No tasks yet")).not.toBeInTheDocument();
    expect(elapsed).toBeGreaterThanOrEqual(2400);
    expect(elapsed).toBeLessThan(4000);
    expect(fetchMock).toHaveBeenCalledTimes(1); // no retry
  }, 8000);
});
