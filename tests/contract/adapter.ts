// Project-owned: wires the contract check (tests/contract.test.ts) to the task form (spec 110).
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createElement } from "react";

import { TaskBoard } from "@/app/_components/task-board";
import type { ContractAdapter, FieldErrors } from "@/lib/contract/engine";
import { interpretCreateResponse } from "@/lib/tasks/api";
import { validateTaskInput } from "@/lib/tasks/validation";

export const adapter: ContractAdapter = {
  base: () => ({ title: "Buy milk" }),
  validate: (_endpoint, body) => validateTaskInput(body),
  showResponse: async (_endpoint, { status, body }) => {
    const { container, unmount } = render(
      createElement(TaskBoard, {
        initialTasks: [],
        createTask: async () => interpretCreateResponse(status, body),
      }),
    );
    try {
      fireEvent.change(screen.getByLabelText("Title"), { target: { value: "x" } });
      fireEvent.click(screen.getByRole("button", { name: "Add task" }));
      await waitFor(() => {
        if (!screen.queryByRole("button", { name: "Add task" })) throw new Error("still submitting");
      });
      const fields: FieldErrors = {};
      const title = container.querySelector("#task-title-error")?.textContent;
      const due = container.querySelector("#task-due-date-error")?.textContent;
      if (title) fields.title = title;
      if (due) fields.due_date = due;
      const form = container.querySelector("#task-form-message")?.textContent ?? undefined;
      return { fields, form };
    } finally {
      unmount();
    }
  },
};
