import { inflateRawSync } from "node:zlib";

/** The files of a ZIP as text, read through its directory as Excel reads it, with Node's own inflate. Throws when a header, an offset or a size is wrong. */
export function unzip(bytes: Buffer): ReadonlyMap<string, string> {
  const expectSignature = (at: number, signature: number): void => {
    if (bytes.readUInt32LE(at) !== signature) {
      throw new Error(`No ZIP header at ${String(at)}`);
    }
  };
  const end = bytes.length - 22;
  expectSignature(end, 0x06054b50);
  const files = new Map<string, string>();
  let at = bytes.readUInt32LE(end + 16);
  for (let left = bytes.readUInt16LE(end + 10); left > 0; left -= 1) {
    expectSignature(at, 0x02014b50);
    const packed = bytes.readUInt32LE(at + 20);
    const nameLength = bytes.readUInt16LE(at + 28);
    const header = bytes.readUInt32LE(at + 42);
    const name = bytes.toString("utf8", at + 46, at + 46 + nameLength);
    expectSignature(header, 0x04034b50);
    const start = header + 30 + nameLength;
    const content = inflateRawSync(bytes.subarray(start, start + packed));
    if (content.length !== bytes.readUInt32LE(at + 24)) {
      throw new Error(`${name} is not as long as the directory says`);
    }
    files.set(name, content.toString("utf8"));
    at += 46 + nameLength;
  }
  if (at !== end) {
    throw new Error("The directory does not end where the ZIP says");
  }
  return files;
}
