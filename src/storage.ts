import { initialState, recoverState, type AppState } from "./domain";
const DB = "relay-workspace";
let connection: Promise<IDBDatabase> | undefined;
function db() {
  return (connection ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore("workspace");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () =>
      reject(
        new Error(
          "Browser storage is unavailable. Enable site storage to save your work.",
        ),
      );
  }));
}
export async function loadState(): Promise<AppState> {
  const conn = await db();
  const raw = await new Promise<unknown>((resolve, reject) => {
    const request = conn
      .transaction("workspace")
      .objectStore("workspace")
      .get("state");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return raw === undefined ? initialState() : recoverState(raw);
}
export async function saveState(state: AppState) {
  const conn = await db();
  await new Promise<void>((resolve, reject) => {
    const tx = conn.transaction("workspace", "readwrite");
    tx.objectStore("workspace").put(state, "state");
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}
export function download(
  filename: string,
  contents: string,
  type = "text/markdown",
) {
  const url = URL.createObjectURL(new Blob([contents], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
