import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { TaskBoard } from "@/app/_components/task-board";
import type { CreateTaskResult, Task } from "@/lib/tasks/api";

const A: Task = { id: "11111111-aaaa-4aaa-8aaa-111111111111", title: "A", due_date: "2026-12-24", created_at: "2026-12-03T10:00:00.000000Z" };
const MILK: Task = { id: "33333333-cccc-4ccc-8ccc-333333333333", title: "Buy milk", due_date: "2026-12-30", created_at: "2026-12-03T10:15:30.123456Z" };

type CreateInput = { title: string; dueDate: string };
const SAVE_ERROR = "The task could not be saved. Try again.";
const TITLE_ERROR = "Enter a title of 1 to 200 characters";

function setup(createTask: (input: CreateInput) => Promise<CreateTaskResult>, initialTasks: Task[] | null = [A]) {
  render(<TaskBoard initialTasks={initialTasks} createTask={createTask} />);
  const title = screen.getByLabelText("Title") as HTMLInputElement;
  const due = screen.getByLabelText("Due date (optional)") as HTMLInputElement;
  const submit = () => fireEvent.click(screen.getByRole("button", { name: "Add task" }));
  const type = (value: string, date = "") => {
    fireEvent.change(title, { target: { value } });
    if (date) fireEvent.change(due, { target: { value: date } });
  };
  return { title, due, submit, type };
}

function listItems() {
  const list = screen.queryByRole("list");
  return list ? within(list).queryAllByRole("listitem") : [];
}

describe("creating a task", () => {
  it("AC-001.3 appends the returned task at the end, clears the form, without a reload", async () => {
    const createTask = vi.fn(async (_input: CreateInput): Promise<CreateTaskResult> => ({ ok: true, task: MILK }));
    const { title, due, submit, type } = setup(createTask);

    type("Buy milk", "2026-12-30");
    submit();

    await waitFor(() => expect(listItems()).toHaveLength(2));
    const items = listItems();
    expect(items[0]).toHaveTextContent("A");
    expect(items[1]).toHaveTextContent("Buy milk");
    expect(items[1]).toHaveTextContent("2026-12-30");
    expect(createTask).toHaveBeenCalledTimes(1);
    expect(createTask).toHaveBeenCalledWith({ title: "Buy milk", dueDate: "2026-12-30" });
    expect(title.value).toBe("");
    expect(due.value).toBe("");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("AC-001.3 replaces No tasks yet with the new task and shows No due date without a date", async () => {
    const noDate: Task = { ...MILK, due_date: null };
    const createTask = vi.fn(async (_input: CreateInput): Promise<CreateTaskResult> => ({ ok: true, task: noDate }));
    const { submit, type } = setup(createTask, []);
    expect(screen.getByText("No tasks yet")).toBeInTheDocument();

    type("Buy milk");
    submit();

    await waitFor(() => expect(listItems()).toHaveLength(1));
    expect(listItems()[0]).toHaveTextContent("No due date");
    expect(screen.queryByText("No tasks yet")).not.toBeInTheDocument();
    expect(createTask).toHaveBeenCalledWith({ title: "Buy milk", dueDate: "" });
  });
});

describe("title validation before sending", () => {
  it.each([
    ["empty", ""],
    ["only whitespace", "   \t "],
    ["longer than 200 characters after trimming", "x".repeat(201)],
    ["longer than 200 characters with padding", `  ${"y".repeat(201)}  `],
  ])("AC-001.4 shows the title message and sends nothing for a title that is %s", async (_name, value) => {
    const createTask = vi.fn(async (_input: CreateInput): Promise<CreateTaskResult> => ({ ok: true, task: MILK }));
    const { title, due, submit, type } = setup(createTask);

    type(value, "2026-12-30");
    submit();

    const message = await screen.findByText(TITLE_ERROR);
    expect(message).toBeInTheDocument();
    expect(message).toHaveAttribute("id", "task-title-error");
    expect(title).toHaveAttribute("aria-invalid", "true");
    expect(title.value).toBe(value);
    expect(due.value).toBe("2026-12-30");
    expect(createTask).not.toHaveBeenCalled();
    expect(listItems()).toHaveLength(1);
  });

  it("AC-001.4 accepts exactly 200 characters after trimming", async () => {
    const createTask = vi.fn(async (_input: CreateInput): Promise<CreateTaskResult> => ({ ok: true, task: MILK }));
    const { submit, type } = setup(createTask);

    type(` ${"z".repeat(200)} `);
    submit();

    await waitFor(() => expect(createTask).toHaveBeenCalledTimes(1));
    expect(screen.queryByText(TITLE_ERROR)).not.toBeInTheDocument();
  });

  it("AC-001.4 removes the title message after a corrected, successful submit", async () => {
    const createTask = vi.fn(async (_input: CreateInput): Promise<CreateTaskResult> => ({ ok: true, task: MILK }));
    const { submit, type } = setup(createTask);

    type("  ");
    submit();
    await screen.findByText(TITLE_ERROR);

    type("Buy milk");
    submit();
    await waitFor(() => expect(screen.queryByText(TITLE_ERROR)).not.toBeInTheDocument());
    expect(createTask).toHaveBeenCalledTimes(1);
  });
});

describe("the API rejects the input", () => {
  it("AC-001.5 shows each msg at the field named by the last element of a list loc, keeps values, adds no task", async () => {
    const createTask = vi.fn(
      async (_input: CreateInput): Promise<CreateTaskResult> => ({
        ok: false,
        fieldErrors: { title: "Title is too long", due_date: "Not a calendar date" },
      }),
    );
    const { title, due, submit, type } = setup(createTask);

    type("Buy milk", "2026-12-30");
    submit();

    const titleError = await screen.findByText("Title is too long");
    const dueError = await screen.findByText("Not a calendar date");
    expect(titleError).toHaveAttribute("id", "task-title-error");
    expect(dueError).toHaveAttribute("id", "task-due-date-error");
    expect(title).toHaveAttribute("aria-invalid", "true");
    expect(due).toHaveAttribute("aria-invalid", "true");
    expect(title.value).toBe("Buy milk");
    expect(due.value).toBe("2026-12-30");
    expect(listItems()).toHaveLength(1);
  });

  it("AC-001.5 shows a message for a field the form does not have in the form message", async () => {
    const createTask = vi.fn(
      async (_input: CreateInput): Promise<CreateTaskResult> => ({ ok: false, fieldErrors: {}, formError: "Something is off" }),
    );
    const { title, submit, type } = setup(createTask);

    type("Buy milk");
    submit();

    const message = await screen.findByText("Something is off");
    expect(message).toHaveAttribute("id", "task-form-message");
    expect(title.value).toBe("Buy milk");
    expect(listItems()).toHaveLength(1);
  });
});

describe("the save fails", () => {
  it("AC-001.7 shows the save failure as a form message, keeps the values and adds no task", async () => {
    const createTask = vi.fn(
      async (_input: CreateInput): Promise<CreateTaskResult> => ({ ok: false, fieldErrors: {}, formError: SAVE_ERROR }),
    );
    const { title, due, submit, type } = setup(createTask);

    type("Buy milk", "2026-12-30");
    submit();

    const message = await screen.findByText(SAVE_ERROR);
    expect(message).toHaveAttribute("id", "task-form-message");
    expect(message).toHaveAttribute("role", "alert");
    expect(title.value).toBe("Buy milk");
    expect(due.value).toBe("2026-12-30");
    expect(listItems()).toHaveLength(1);
    expect(screen.queryByText("Buy milk", { selector: "li *" })).not.toBeInTheDocument();
  });

  it("AC-001.7 treats a rejected action like a failed save and does not retry", async () => {
    const createTask = vi.fn(async (_input: CreateInput): Promise<CreateTaskResult> => {
      throw new Error("network down");
    });
    const { title, submit, type } = setup(createTask);

    type("Buy milk");
    submit();

    expect(await screen.findByText(SAVE_ERROR)).toBeInTheDocument();
    expect(title.value).toBe("Buy milk");
    expect(createTask).toHaveBeenCalledTimes(1);
  });

  it("AC-001.7 shows the save failure beside a list that could not be loaded without adding a row", async () => {
    const createTask = vi.fn(
      async (_input: CreateInput): Promise<CreateTaskResult> => ({ ok: false, fieldErrors: {}, formError: SAVE_ERROR }),
    );
    const { submit, type } = setup(createTask, null);

    type("Buy milk");
    submit();

    expect(await screen.findByText(SAVE_ERROR)).toBeInTheDocument();
    expect(screen.getByText("Tasks could not be loaded. Try again later.")).toBeInTheDocument();
    expect(screen.queryByText("No tasks yet")).not.toBeInTheDocument();
  });
});
