// What the list of notes can be sorted and filtered by, as the generated screens read it (the description's x-eolent-sortable and x-eolent-filterable); the types in ../../generated/bench-*.ts are the same lists.
export const lists = {
  "/api/v1/notes": { sortable: ["createdAt"], filterable: ["deleted"] },
} as const;
