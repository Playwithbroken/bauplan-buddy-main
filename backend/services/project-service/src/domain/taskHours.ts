import { ProjectInputError } from './projectRecord';
import { projectHours } from './projectHours';

type Task = Parameters<typeof projectHours>[0][number] & { title: string };
type Entry = Parameters<typeof projectHours>[1][number] & { taskId: string | null };
/** All time is counted once: visible explicit task, unassigned, or private outside-current-SELF-view. */
export function taskHours(tasks: Task[], entries: Entry[], asOfDate: string, self: boolean) {
  const total = projectHours(tasks, entries, asOfDate).actual;
  const byTask = new Map(tasks.map(task => [task.id, [] as Entry[]]));
  const unassigned: Entry[] = [], outsideView: Entry[] = [];
  for (const task of tasks) if (typeof task.title !== 'string' || !task.title.trim() || task.title.length > 200) throw new ProjectInputError('task_hours_source_invalid', 503);
  for (const entry of entries) {
    if (entry.taskId === null) unassigned.push(entry);
    else if (typeof entry.taskId !== 'string' || !entry.taskId) throw new ProjectInputError('task_hours_source_invalid', 503);
    else if (byTask.has(entry.taskId)) byTask.get(entry.taskId)!.push(entry);
    else if (self) outsideView.push(entry);
    else throw new ProjectInputError('task_hours_missing_task', 503);
  }
  const rows = [...tasks].sort((a, b) => a.id.localeCompare(b.id)).map(task => {
    const report = projectHours([task], byTask.get(task.id)!, asOfDate);
    return { taskId: task.id, title: task.title, status: task.status, plannedMinutes: task.plannedMinutes, actual: report.actual, comparison: report.comparison };
  });
  return { total, unassigned: projectHours([], unassigned, asOfDate).actual, outsideView: projectHours([], outsideView, asOfDate).actual, tasks: rows };
}
