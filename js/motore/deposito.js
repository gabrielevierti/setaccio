// Memoria del browser (IndexedDB): ricerche salvate ed elenco delle sanzioni. Resta su questo dispositivo.
let porta;
function apri() {
  return porta ||= new Promise((ok, no) => {
    const r = indexedDB.open('setaccio', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('ricerche', { keyPath: 'id' }); r.result.createObjectStore('cassetto'); };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => { porta = null; no(new Error('Il browser non mi lascia salvare: forse sei in navigazione privata.')); };
  });
}
async function fai(store, modo, f) {
  const d = await apri();
  return new Promise((ok, no) => {
    const t = d.transaction(store, modo), r = f(t.objectStore(store));
    t.oncomplete = () => ok(r?.result);
    t.onerror = t.onabort = () => no(new Error(t.error?.name === 'QuotaExceededError' ? 'Spazio del browser finito: elimina qualche ricerca dall\'Archivio.' : 'Salvataggio non riuscito.'));
  });
}
export const metti = (store, v, k) => fai(store, 'readwrite', (s) => (k === undefined ? s.put(v) : s.put(v, k)));
export const prendi = (store, k) => fai(store, 'readonly', (s) => s.get(k));
export const togli = (store, k) => fai(store, 'readwrite', (s) => s.delete(k));
export const tutti = (store) => fai(store, 'readonly', (s) => s.getAll());
