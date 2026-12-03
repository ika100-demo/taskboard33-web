import { createTask } from "@/app/actions";
import { TaskBoard } from "@/app/_components/task-board";
import { listTasks } from "@/lib/tasks/api";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const result = await listTasks();
  return (
    <main id="main-content">
      <div className="section-head">
        <h1 className="section-title">Tasks</h1>
        <p className="section-sub">Add a task and see everything on your board.</p>
      </div>
      <TaskBoard initialTasks={result.ok ? result.tasks : null} createTask={createTask} />
    </main>
  );
}
