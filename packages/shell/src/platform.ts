/** Whether shortcuts are written as on Apple devices (Cmd + K rather than Ctrl + K). A best-effort guess from `navigator.platform` (deprecated, but the one source every browser has). */
export function onMac(): boolean {
  return typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
}
