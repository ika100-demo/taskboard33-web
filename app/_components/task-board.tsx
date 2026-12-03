"use client";

import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";

import { AlertIcon } from "@/app/_components/icons";
import { TaskList } from "@/app/_components/task-list";
import { SAVE_ERROR } from "@/lib/tasks/api";
import type { CreateTaskResult, Task } from "@/lib/tasks/api";
import { TITLE_ERROR, validateTaskInput } from "@/lib/tasks/validation";

export interface TaskBoardProps {
  initialTasks: Task[] | null;
  createTask: (input: { title: string; dueDate: string }) => Promise<CreateTaskResult>;
}

type FocusTarget = "title" | "due" | "form";

function Message({ id, children }: { id: string; children: string }) {
  return (
    <p id={id} className="field-message" role="alert">
      <AlertIcon />
      {children}
    </p>
  );
}

export function TaskBoard({ initialTasks, createTask }: TaskBoardProps) {
  const [tasks, setTasks] = useState<Task[] | null>(initialTasks);
  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [titleError, setTitleError] = useState<string | null>(null);
  const [dueError, setDueError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [focus, setFocus] = useState<{ target: FocusTarget; n: number } | null>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const dueRef = useRef<HTMLInputElement>(null);
  const messageRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (!focus) return;
    const element =
      focus.target === "title" ? titleRef.current : focus.target === "due" ? dueRef.current : messageRef.current;
    element?.focus();
  }, [focus]);

  function requestFocus(target: FocusTarget) {
    setFocus((previous) => ({ target, n: (previous?.n ?? 0) + 1 }));
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setTitleError(null);
    setDueError(null);
    setFormError(null);
    setStatus("");

    if (Object.keys(validateTaskInput({ title })).length > 0) {
      setTitleError(TITLE_ERROR);
      requestFocus("title");
      return;
    }

    setSubmitting(true);
    let result: CreateTaskResult;
    try {
      result = await createTask({ title, dueDate });
    } catch {
      result = { ok: false, fieldErrors: {}, formError: SAVE_ERROR };
    }
    setSubmitting(false);

    if (result.ok) {
      const added = result.task;
      setTasks((current) => (current === null ? null : [...current, added]));
      setTitle("");
      setDueDate("");
      setStatus(`Task "${added.title}" added.`);
      requestFocus("title");
      return;
    }

    const titleMessage = result.fieldErrors.title ?? null;
    const dueMessage = result.fieldErrors.due_date ?? null;
    setTitleError(titleMessage);
    setDueError(dueMessage);
    setFormError(result.formError ?? null);
    requestFocus(titleMessage ? "title" : dueMessage ? "due" : "form");
  }

  return (
    <>
      <section className="section" aria-labelledby="add-task-title">
        <div className="section-head">
          <h2 className="section-title" id="add-task-title">
            Add a task
          </h2>
        </div>
        <form className="card task-form" noValidate aria-busy={submitting ? "true" : undefined} onSubmit={onSubmit}>
          <div className="field">
            <label htmlFor="task-title">Title</label>
            <input
              ref={titleRef}
              id="task-title"
              name="title"
              type="text"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              aria-invalid={titleError ? "true" : undefined}
              aria-describedby={titleError ? "task-title-error" : undefined}
            />
            {titleError ? <Message id="task-title-error">{titleError}</Message> : null}
          </div>
          <div className="field">
            <label htmlFor="task-due-date">Due date (optional)</label>
            <input
              ref={dueRef}
              id="task-due-date"
              name="due_date"
              type="date"
              value={dueDate}
              onChange={(event) => setDueDate(event.target.value)}
              aria-invalid={dueError ? "true" : undefined}
              aria-describedby={dueError ? "task-due-date-error" : undefined}
            />
            {dueError ? <Message id="task-due-date-error">{dueError}</Message> : null}
          </div>
          {formError ? (
            <p id="task-form-message" ref={messageRef} className="field-message" role="alert" tabIndex={-1}>
              <AlertIcon />
              {formError}
            </p>
          ) : null}
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? "Adding…" : "Add task"}
          </button>
          <p id="task-status" className="visually-hidden" role="status" aria-live="polite">
            {status}
          </p>
        </form>
      </section>
      <section className="section" aria-labelledby="all-tasks-title">
        <div className="section-head">
          <h2 className="section-title" id="all-tasks-title">
            All tasks
          </h2>
        </div>
        <TaskList tasks={tasks} labelledBy="all-tasks-title" />
      </section>
    </>
  );
}
