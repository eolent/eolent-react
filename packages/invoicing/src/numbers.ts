// Numbers typed in a form, as the JSON numbers the API wants. Text that is not a number stays text, so that the backend refuses it with its own message instead of the browser guessing.

/** A number typed in a form as the JSON number the API wants; an empty field is null (the backend says whether it is required), text that is not a number stays text so that the backend refuses it with its own message. */
export function numberOrNull(text: string | undefined): number | string | null {
  const value = (text ?? "").trim().replace(",", ".");
  if (value === "") {
    return null;
  }
  const parsed = Number(value);
  return Number.isNaN(parsed) ? value : parsed;
}

/** A whole number typed in a form as the JSON number the API wants; text that is not a number stays text so that the backend refuses it with its own message. */
export function integerOrNull(text: string | undefined): number | string | null {
  const value = (text ?? "").trim();
  if (value === "") {
    return null;
  }
  return /^-?\d+$/.test(value) ? Number(value) : value;
}
