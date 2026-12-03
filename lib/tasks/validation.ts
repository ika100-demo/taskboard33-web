export const TITLE_MAX = 200;
export const TITLE_ERROR = "Enter a title of 1 to 200 characters";
export type FieldErrors = Record<string, string>;

/** Trims, then 1..200 characters. Missing or non-string title is invalid. due_date is not checked (contract). */
export function validateTaskInput(body: Record<string, unknown>): FieldErrors {
  const title = body.title;
  if (typeof title !== "string") return { title: TITLE_ERROR };
  const length = [...title.trim()].length;
  if (length < 1 || length > TITLE_MAX) return { title: TITLE_ERROR };
  return {};
}
