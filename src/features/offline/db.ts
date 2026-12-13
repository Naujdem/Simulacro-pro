// Lo que se guarda en el dispositivo para estudiar fichas sin internet (IndexedDB).
const DB = 'simulapro-offline';
export type Store = 'media' | 'data' | 'pending';

let opening: Promise<IDBDatabase> | null = null;
function open(): Promise<IDBDatabase> {
  if (!opening) {
    opening = new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') return reject(new Error('Este navegador no permite guardar datos.'));
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => (['media', 'data', 'pending'] as const).forEach((s) => req.result.createObjectStore(s));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    opening.catch(() => (opening = null));
  }
  return opening;
}

async function run<T>(store: Store, mode: IDBTransactionMode, op: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const req = op(tx.objectStore(store));
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}

export const dbGet = <T>(store: Store, key: string) => run(store, 'readonly', (s) => s.get(key)) as Promise<T | undefined>;
export const dbPut = (store: Store, key: string, value: unknown) => run(store, 'readwrite', (s) => s.put(value, key));
export const dbDelete = (store: Store, key: string) => run(store, 'readwrite', (s) => s.delete(key));
export const dbKeys = (store: Store) => run(store, 'readonly', (s) => s.getAllKeys()) as Promise<string[]>;
export const dbAll = <T>(store: Store) => run(store, 'readonly', (s) => s.getAll()) as Promise<T[]>;
