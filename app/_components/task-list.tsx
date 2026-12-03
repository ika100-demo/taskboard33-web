import { LOAD_ERROR } from "@/lib/tasks/api";
import type { Task } from "@/lib/tasks/api";

export const EMPTY_TEXT = "No tasks yet";
export const NO_DUE_DATE = "No due date";

export function TaskList({ tasks, labelledBy }: { tasks: Task[] | null; labelledBy: string }) {
  if (tasks === null) {
    return (
      <p className="list-state" role="alert">
        {LOAD_ERROR}
      </p>
    );
  }
  if (tasks.length === 0) return <p className="list-state">{EMPTY_TEXT}</p>;
  return (
    <ol className="task-list" aria-labelledby={labelledBy}>
      {tasks.map((task) => (
        <li key={task.id} className="task-row">
          <strong className="task-title">{task.title}</strong>
          <span className="task-due">{task.due_date ?? NO_DUE_DATE}</span>
        </li>
      ))}
    </ol>
  );
}
