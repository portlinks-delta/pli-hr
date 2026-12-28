/** Document files, kept in this browser's IndexedDB under their document ID. */
const STORE = "files";
const TYPES: Record<string, string> = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
};

/** The type comes from the checked extension, never from the file itself. */
export function fileType(name: string) {
  return (
    TYPES[name.split(".").pop()?.toLowerCase() ?? ""] ??
    "application/octet-stream"
  );
}

function open() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("pli-hr-files", 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
async function run<T>(
  mode: IDBTransactionMode,
  work: (store: IDBObjectStore) => IDBRequest<T> | void,
): Promise<T | undefined> {
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const request = work(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(request ? request.result : undefined);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

/** Saves all the files or none of them. */
export async function saveFiles(files: { id: string; file: File }[]) {
  const ready = files.map(({ id, file }) => ({
    id,
    blob: new Blob([file], { type: fileType(file.name) }),
  }));
  await run("readwrite", (store) => {
    for (const { id, blob } of ready) store.put(blob, id);
  });
}
export function loadFile(id: string) {
  return run<Blob | undefined>("readonly", (store) => store.get(id));
}
export async function deleteFiles(ids: string[]) {
  if (ids.length)
    await run("readwrite", (store) => {
      for (const id of ids) store.delete(id);
    });
}
/** Deletes every file that no longer has a document. */
export async function keepOnlyFiles(ids: string[]) {
  const saved = await run<IDBValidKey[]>("readonly", (store) =>
    store.getAllKeys(),
  );
  await deleteFiles((saved ?? []).map(String).filter((id) => !ids.includes(id)));
}
