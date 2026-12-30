// A three-way merge of lines, for bringing a generator's change into a file that was edited since it was generated: the
// change from `base` to `ours` is applied to `theirs`. Changes that touch the same lines are not guessed at.

interface Hunk {
  /** The lines of the base this replaces: from `start` up to, not including, `end` (equal for an insertion). */
  readonly start: number;
  readonly end: number;
  readonly lines: readonly string[];
}

/** The hunks that turn `from` into `to`, by their longest common subsequence. */
function hunks(from: readonly string[], to: readonly string[]): Hunk[] {
  const width = to.length + 1;
  const common = new Int32Array((from.length + 1) * width);
  const at = (i: number, j: number): number => common[i * width + j] ?? 0;
  for (let i = from.length - 1; i >= 0; i--)
    for (let j = to.length - 1; j >= 0; j--)
      common[i * width + j] = from[i] === to[j] ? at(i + 1, j + 1) + 1 : Math.max(at(i + 1, j), at(i, j + 1));
  const result: Hunk[] = [];
  let i = 0;
  let j = 0;
  let start = 0;
  let added: string[] = [];
  const close = (): void => {
    if (i > start || added.length > 0) result.push({ start, end: i, lines: added });
    added = [];
  };
  while (i < from.length || j < to.length) {
    if (i < from.length && j < to.length && from[i] === to[j]) {
      close();
      i++;
      j++;
      start = i;
    } else if (j >= to.length || (i < from.length && at(i + 1, j) >= at(i, j + 1))) i++;
    else added.push(to[j++] ?? "");
  }
  close();
  return result;
}

const namedImport = /^import \{ ([^}]*) \} from ("[^"]+");$/;

/** Both sides changed one line that imports names from one module: the names of ours, with what theirs added and without what theirs removed. */
function mergeImport(base: string, ours: string, theirs: string): string | undefined {
  const [b, o, t] = [base, ours, theirs].map((line) => namedImport.exec(line));
  if (!b || !o || !t || b[2] !== o[2] || b[2] !== t[2]) return undefined;
  const names = (match: RegExpExecArray): string[] => (match[1] ?? "").split(", ");
  const removed = names(b).filter((n) => !names(t).includes(n));
  const merged = new Set([
    ...names(o).filter((n) => !removed.includes(n)),
    ...names(t).filter((n) => !names(b).includes(n)),
  ]);
  return `import { ${[...merged].sort((x, y) => (x < y ? -1 : 1)).join(", ")} } from ${b[2] ?? ""};`;
}

const touches = (a: Hunk, b: Hunk): boolean => a.start <= b.end && b.start <= a.end;

/** `theirs` with the change from `base` to `ours`, or undefined when both changed the same lines in different ways. */
export function merge(base: string, ours: string, theirs: string): string | undefined {
  const lines = base.split("\n");
  const mine = hunks(lines, ours.split("\n"));
  const other = hunks(lines, theirs.split("\n"));
  const apply: Hunk[] = [...other];
  for (const hunk of mine) {
    const overlapping = other.filter((o) => touches(o, hunk));
    const [only] = overlapping;
    if (only === undefined) {
      apply.push(hunk);
      continue;
    }
    if (overlapping.length > 1 || only.start !== hunk.start || only.end !== hunk.end) return undefined;
    if (only.lines.join("\n") === hunk.lines.join("\n")) continue;
    const imported =
      hunk.end - hunk.start === 1 && hunk.lines.length === 1 && only.lines.length === 1
        ? mergeImport(lines[hunk.start] ?? "", hunk.lines[0] ?? "", only.lines[0] ?? "")
        : undefined;
    if (imported === undefined) return undefined;
    apply.splice(apply.indexOf(only), 1, { start: hunk.start, end: hunk.end, lines: [imported] });
  }
  // From the end, so that the positions of the earlier hunks stay true; at one position the insertion goes in last.
  apply.sort((a, b) => b.start - a.start || b.end - a.end);
  for (const hunk of apply) lines.splice(hunk.start, hunk.end - hunk.start, ...hunk.lines);
  return lines.join("\n");
}
