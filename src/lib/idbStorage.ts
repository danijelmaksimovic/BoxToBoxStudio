/** Minimal async key-value store on IndexedDB (one object store), for the offline copy of the app data. */
const DB = 'box-to-box'
const STORE = 'kv'

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function run<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open()
  try {
    return await new Promise<T>((resolve, reject) => {
      const request = fn(db.transaction(STORE, mode).objectStore(STORE))
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
  } finally {
    db.close()
  }
}

export const idbStorage = {
  getItem: (key: string) => run<string | undefined>('readonly', (s) => s.get(key) as IDBRequest<string | undefined>).then((v) => v ?? null),
  setItem: (key: string, value: string) => run('readwrite', (s) => s.put(value, key)).then(() => undefined),
  removeItem: (key: string) => run('readwrite', (s) => s.delete(key)).then(() => undefined),
}
