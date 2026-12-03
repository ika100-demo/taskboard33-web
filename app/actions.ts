"use server";

import { createTaskRequest } from "@/lib/tasks/api";
import type { CreateTaskResult } from "@/lib/tasks/api";
import { validateTaskInput } from "@/lib/tasks/validation";

export async function createTask(input: { title: string; dueDate: string }): Promise<CreateTaskResult> {
  const errors = validateTaskInput({ title: input.title });
  if (Object.keys(errors).length > 0) return { ok: false, fieldErrors: errors };
  return createTaskRequest({
    title: input.title.trim(),
    due_date: input.dueDate === "" ? null : input.dueDate,
  });
}
