const DB = "moneyprinter-local-price-alarm";
const STORE = "settings";
function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error("Local sound storage is blocked."));
  });
}
export async function saveSound(file: File): Promise<void> {
  const db = await open();
  try { await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE,"readwrite"); tx.objectStore(STORE).put(file,"sound");
    tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error);
  }); } finally { db.close(); }
}
export async function loadSound(): Promise<File | null> {
  const db = await open();
  try { return await new Promise<File | null>((resolve, reject) => {
    const req = db.transaction(STORE,"readonly").objectStore(STORE).get("sound");
    req.onsuccess = () => resolve(req.result instanceof Blob ? req.result as File : null); req.onerror = () => reject(req.error);
  }); } finally { db.close(); }
}
