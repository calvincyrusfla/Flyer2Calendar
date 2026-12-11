// Gig history stored in IndexedDB, in the user's own browser. Nothing is sent to a server.

const DB_NAME = 'flyer2calendar';
const STORE = 'gigs';

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run(mode, fn) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const req = fn(tx.objectStore(STORE));
    tx.oncomplete = () => { db.close(); resolve(req && req.result); };
    tx.onerror = () => { db.close(); reject(tx.error); };
  });
}

export const saveGig = gig => run('readwrite', s => s.add({ ...gig, savedAt: Date.now() }));
export const listGigs = async () => ((await run('readonly', s => s.getAll())) || []).sort((a, b) => (a.date || '').localeCompare(b.date || ''));
export const deleteGig = id => run('readwrite', s => s.delete(id));
