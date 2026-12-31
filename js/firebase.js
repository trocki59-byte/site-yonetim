// SiteDefter — Firebase v11.1.0 Modular Cloud Sync (Firestore + Auth + Storage)
// Lazy-loads official CDN ES modules ONLY when configured & enabled,
// ensuring offline/local IndexedDB mode runs cleanly with zero network dependencies.

const FIREBASE_VERSION = '11.1.0';
const CONFIG_KEY = 'sitedefter_firebase_config_v1';

export const SYNC_COLLECTIONS = [
  'blocks',
  'units',
  'residents',
  'residentHistory',
  'dues',
  'payments',
  'expenses',
  'suppliers',
  'accounts',
  'transfers',
  'meters',
  'tickets',
  'maintenance',
  'staff',
  'vehicles',
  'announcements',
  'decisions',
  'polls',
  'amenities',
  'reservations',
  'budgets',
  'auditLog',
];

let sdk = null;
let appInstance = null;
let authInstance = null;
let dbInstance = null;
let storageInstance = null;
let unsubscribers = [];
let statusListener = null;

const status = {
  configured: false,
  connected: false,
  syncing: false,
  realtime: false,
  user: null,
  lastSyncAt: null,
  error: null,
  projectId: null,
  databaseId: '(default)',
  siteCode: 'default',
  mode: 'local', // 'local' | 'connecting' | 'online' | 'error'
};

export function getFirebaseStatus() {
  return { ...status };
}

export function onFirebaseStatus(fn) {
  statusListener = fn;
  if (fn) fn(getFirebaseStatus());
}

function emitStatus(patch = {}) {
  Object.assign(status, patch);
  if (statusListener) statusListener(getFirebaseStatus());
}

export function loadSavedFirebaseConfig() {
  try {
    const raw = localStorage.getItem(CONFIG_KEY);
    if (raw) {
      const cfg = JSON.parse(raw);
      if (cfg && cfg.apiKey && cfg.projectId) return cfg;
    }
  } catch {
    // ignore invalid storage
  }
  if (typeof window !== 'undefined' && window.SITEDEFTER_FIREBASE_CONFIG?.apiKey) {
    return window.SITEDEFTER_FIREBASE_CONFIG;
  }
  return null;
}

export function sanitizeSiteCode(code) {
  const clean = String(code || 'default')
    .trim()
    .toLocaleLowerCase('en-US')
    .replace(/[^a-z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return clean || 'default';
}

export function saveFirebaseConfig(cfg) {
  if (!cfg) {
    localStorage.removeItem(CONFIG_KEY);
    emitStatus({
      configured: false,
      projectId: null,
      databaseId: '(default)',
      siteCode: 'default',
    });
    return null;
  }
  const clean = {
    apiKey: String(cfg.apiKey || '').trim(),
    authDomain: String(cfg.authDomain || `${cfg.projectId}.firebaseapp.com`).trim(),
    projectId: String(cfg.projectId || '').trim(),
    storageBucket: String(cfg.storageBucket || '').trim(),
    messagingSenderId: String(cfg.messagingSenderId || '').trim(),
    appId: String(cfg.appId || '').trim(),
    firestoreDatabaseId: String(cfg.firestoreDatabaseId || '').trim() || '(default)',
    siteCode: sanitizeSiteCode(cfg.siteCode || 'default'),
    realtimeSync: cfg.realtimeSync !== false,
    useStorageForFiles: Boolean(cfg.useStorageForFiles),
  };
  localStorage.setItem(CONFIG_KEY, JSON.stringify(clean));
  emitStatus({
    configured: true,
    projectId: clean.projectId,
    databaseId: clean.firestoreDatabaseId,
    siteCode: clean.siteCode,
  });
  return clean;
}

export function parseFirebaseConfigText(text) {
  const raw = String(text || '').trim();
  if (!raw) throw new Error('Firebase yapılandırması boş.');
  try {
    const parsed = JSON.parse(raw);
    if (parsed.projectId && parsed.apiKey) return parsed;
  } catch {
    // Parse JS object snippet copied from Firebase Console
  }
  const pick = (key) => {
    const m = raw.match(new RegExp(`${key}\\s*[:=]\\s*['"]([^'"]+)['"]`));
    return m ? m[1] : '';
  };
  const cfg = {
    apiKey: pick('apiKey'),
    authDomain: pick('authDomain'),
    projectId: pick('projectId'),
    storageBucket: pick('storageBucket'),
    messagingSenderId: pick('messagingSenderId'),
    appId: pick('appId'),
    firestoreDatabaseId: pick('firestoreDatabaseId') || pick('databaseId') || '(default)',
    siteCode: pick('siteCode') || 'default',
  };
  if (!cfg.apiKey || !cfg.projectId) {
    throw new Error('Geçerli apiKey ve projectId bulunamadı.');
  }
  return cfg;
}

async function loadSDK() {
  if (sdk) return sdk;
  const base = `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}`;
  const [appMod, authMod, fsMod, stMod] = await Promise.all([
    import(`${base}/firebase-app.js`),
    import(`${base}/firebase-auth.js`),
    import(`${base}/firebase-firestore.js`),
    import(`${base}/firebase-storage.js`),
  ]);
  sdk = { ...appMod, ...authMod, ...fsMod, ...stMod };
  return sdk;
}

function getActiveSiteCode() {
  const cfg = loadSavedFirebaseConfig();
  return sanitizeSiteCode(cfg?.siteCode || 'default');
}

function siteMetaRef() {
  const uid = authInstance.currentUser.uid;
  const code = getActiveSiteCode();
  if (code === 'default') return sdk.doc(dbInstance, 'sites', uid);
  return sdk.doc(dbInstance, 'sites', uid, 'workspaces', code);
}

function siteColRef(col) {
  const uid = authInstance.currentUser.uid;
  const code = getActiveSiteCode();
  if (code === 'default') return sdk.collection(dbInstance, 'sites', uid, col);
  return sdk.collection(dbInstance, 'sites', uid, 'workspaces', code, col);
}

function siteDocRef(col, id) {
  const uid = authInstance.currentUser.uid;
  const code = getActiveSiteCode();
  if (code === 'default') return sdk.doc(dbInstance, 'sites', uid, col, String(id));
  return sdk.doc(dbInstance, 'sites', uid, 'workspaces', code, col, String(id));
}

function sanitizeForFirestore(obj) {
  return JSON.parse(JSON.stringify(obj, (_, val) => (val === undefined ? null : val)));
}

export async function initFirebase(overrideConfig = null) {
  const cfg = overrideConfig || loadSavedFirebaseConfig();
  if (!cfg) {
    emitStatus({
      configured: false,
      connected: false,
      mode: 'local',
      error: null,
      projectId: null,
      siteCode: 'default',
    });
    return false;
  }
  emitStatus({
    configured: true,
    mode: 'connecting',
    error: null,
    projectId: cfg.projectId,
    databaseId: cfg.firestoreDatabaseId || '(default)',
    siteCode: sanitizeSiteCode(cfg.siteCode || 'default'),
  });

  try {
    const s = await loadSDK();
    if (appInstance) {
      stopRealtimeListeners();
      try { await s.deleteApp(appInstance); } catch { /* ignore */ }
      appInstance = null;
      dbInstance = null;
      authInstance = null;
      storageInstance = null;
    }

    const appConfig = {
      apiKey: cfg.apiKey,
      authDomain: cfg.authDomain || `${cfg.projectId}.firebaseapp.com`,
      projectId: cfg.projectId,
      storageBucket: cfg.storageBucket || undefined,
      messagingSenderId: cfg.messagingSenderId || undefined,
      appId: cfg.appId || undefined,
    };

    appInstance = s.initializeApp(appConfig, 'sitedefter');
    authInstance = s.getAuth(appInstance);
    const dbId = cfg.firestoreDatabaseId && cfg.firestoreDatabaseId !== '(default)'
      ? cfg.firestoreDatabaseId
      : undefined;

    try {
      if (s.initializeFirestore && s.persistentLocalCache) {
        const cacheOpts = {
          localCache: s.persistentLocalCache(
            s.persistentMultipleTabManager ? { tabManager: s.persistentMultipleTabManager() } : {}
          ),
        };
        dbInstance = dbId
          ? s.initializeFirestore(appInstance, cacheOpts, dbId)
          : s.initializeFirestore(appInstance, cacheOpts);
      } else {
        dbInstance = dbId ? s.getFirestore(appInstance, dbId) : s.getFirestore(appInstance);
      }
    } catch {
      dbInstance = dbId ? s.getFirestore(appInstance, dbId) : s.getFirestore(appInstance);
    }

    storageInstance = cfg.storageBucket ? s.getStorage(appInstance) : null;

    return new Promise((resolve) => {
      let resolved = false;
      s.onAuthStateChanged(authInstance, (user) => {
        if (user) {
          emitStatus({
            connected: true,
            mode: 'online',
            error: null,
            user: {
              uid: user.uid,
              email: user.email || '',
              displayName: user.displayName || (user.isAnonymous ? 'Misafir Yönetici' : 'Yönetici'),
              photoURL: user.photoURL || '',
              isAnonymous: Boolean(user.isAnonymous),
            },
          });
        } else {
          stopRealtimeListeners();
          emitStatus({
            connected: false,
            realtime: false,
            mode: 'local',
            user: null,
          });
        }
        if (!resolved) {
          resolved = true;
          resolve(Boolean(user));
        }
      });
    });
  } catch (err) {
    emitStatus({
      connected: false,
      mode: 'error',
      error: err?.message || 'Firebase başlatılamadı.',
    });
    throw err;
  }
}

export function isFirebaseReady() {
  return Boolean(sdk && dbInstance && authInstance?.currentUser);
}

export async function signInWithGoogle() {
  if (!sdk || !authInstance) await initFirebase();
  const provider = new sdk.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await sdk.signInWithPopup(authInstance, provider);
  return cred.user;
}

export async function signInWithEmail(email, password) {
  if (!sdk || !authInstance) await initFirebase();
  const cred = await sdk.signInWithEmailAndPassword(authInstance, email.trim(), password);
  return cred.user;
}

export async function registerWithEmail(email, password) {
  if (!sdk || !authInstance) await initFirebase();
  const cred = await sdk.createUserWithEmailAndPassword(authInstance, email.trim(), password);
  return cred.user;
}

export async function signInAnonymouslyCloud() {
  if (!sdk || !authInstance) await initFirebase();
  const cred = await sdk.signInAnonymously(authInstance);
  return cred.user;
}

export async function signOutFirebase() {
  stopRealtimeListeners();
  if (sdk && authInstance) {
    await sdk.signOut(authInstance);
  }
  emitStatus({ connected: false, realtime: false, user: null, mode: 'local', error: null });
}

export async function maybeUploadAttachment(folder, itemId, dataUrl) {
  const cfg = loadSavedFirebaseConfig();
  if (!cfg?.useStorageForFiles || !storageInstance || !isFirebaseReady()) return dataUrl;
  if (!dataUrl || !String(dataUrl).startsWith('data:')) return dataUrl;
  const safeFolder = ['expenses', 'tickets', 'documents', 'announcements'].includes(folder)
    ? folder
    : 'documents';
  try {
    const uid = authInstance.currentUser.uid;
    const ext = String(dataUrl).startsWith('data:application/pdf') ? 'pdf' : 'jpg';
    const ref = sdk.ref(storageInstance, `sites/${uid}/${safeFolder}/${itemId}.${ext}`);
    await sdk.uploadString(ref, dataUrl, 'data_url');
    return await sdk.getDownloadURL(ref);
  } catch (err) {
    console.warn('Firebase Storage yüklemesi başarısız, yerel veri korunuyor:', err);
    return dataUrl;
  }
}

export async function syncUpsertDoc(collection, record) {
  if (!isFirebaseReady() || !record?.id) return false;
  if (!SYNC_COLLECTIONS.includes(collection)) return false;
  try {
    emitStatus({ syncing: true, error: null });
    const data = sanitizeForFirestore({ ...record, _updatedAt: new Date().toISOString() });
    if (typeof data.attachment === 'string' && data.attachment.length > 700000) {
      data.attachment = await maybeUploadAttachment(
        collection === 'expenses' ? 'expenses' : 'tickets',
        record.id,
        data.attachment
      );
      if (data.attachment.length > 700000) data.attachment = '';
    }
    await sdk.setDoc(siteDocRef(collection, record.id), data, { merge: true });
    emitStatus({ syncing: false, lastSyncAt: new Date().toISOString(), mode: 'online' });
    return true;
  } catch (err) {
    console.warn(`Firestore yazma hatası (${collection}/${record.id}):`, err);
    emitStatus({ syncing: false, error: err?.message || 'Firestore yazma hatası.', mode: 'error' });
    return false;
  }
}

export async function syncDeleteDoc(collection, id) {
  if (!isFirebaseReady() || !id) return false;
  if (!SYNC_COLLECTIONS.includes(collection)) return false;
  try {
    emitStatus({ syncing: true, error: null });
    await sdk.deleteDoc(siteDocRef(collection, id));
    emitStatus({ syncing: false, lastSyncAt: new Date().toISOString(), mode: 'online' });
    return true;
  } catch (err) {
    console.warn(`Firestore silme hatası (${collection}/${id}):`, err);
    emitStatus({ syncing: false, error: err?.message || 'Firestore silme hatası.', mode: 'error' });
    return false;
  }
}

export async function syncSettings(settingsObj) {
  if (!isFirebaseReady()) return false;
  try {
    emitStatus({ syncing: true, error: null });
    const uid = authInstance.currentUser.uid;
    await sdk.setDoc(siteMetaRef(), sanitizeForFirestore({
      ownerId: uid,
      siteCode: getActiveSiteCode(),
      settings: settingsObj,
      updatedAt: new Date().toISOString(),
    }), { merge: true });
    emitStatus({ syncing: false, lastSyncAt: new Date().toISOString(), mode: 'online' });
    return true;
  } catch (err) {
    emitStatus({ syncing: false, error: err?.message || 'Ayarlar senkronize edilemedi.', mode: 'error' });
    return false;
  }
}

export async function pushAllToFirebase(state, onProgress = null) {
  if (!isFirebaseReady()) throw new Error('Önce Firebase hesabına giriş yapın.');
  emitStatus({ syncing: true, error: null });
  try {
    const uid = authInstance.currentUser.uid;
    await sdk.setDoc(siteMetaRef(), sanitizeForFirestore({
      ownerId: uid,
      siteCode: getActiveSiteCode(),
      settings: state.settings,
      updatedAt: new Date().toISOString(),
    }), { merge: true });

    const ops = [];
    for (const col of SYNC_COLLECTIONS) {
      const list = Array.isArray(state[col]) ? state[col] : [];
      for (const item of list) {
        if (!item?.id) continue;
        const payload = sanitizeForFirestore({ ...item, _updatedAt: item._updatedAt || new Date().toISOString() });
        if (typeof payload.attachment === 'string' && payload.attachment.length > 700000) {
          payload.attachment = await maybeUploadAttachment(
            col === 'expenses' ? 'expenses' : 'tickets',
            item.id,
            payload.attachment
          );
          if (payload.attachment.length > 700000) payload.attachment = '';
        }
        ops.push({ col, id: String(item.id), data: payload });
      }
    }

    const CHUNK = 350;
    for (let i = 0; i < ops.length; i += CHUNK) {
      const batch = sdk.writeBatch(dbInstance);
      const slice = ops.slice(i, i + CHUNK);
      slice.forEach((op) => batch.set(siteDocRef(op.col, op.id), op.data, { merge: true }));
      await batch.commit();
      if (onProgress) onProgress(Math.min(i + CHUNK, ops.length), ops.length);
    }

    emitStatus({ syncing: false, lastSyncAt: new Date().toISOString(), mode: 'online', error: null });
    return ops.length;
  } catch (err) {
    emitStatus({ syncing: false, error: err?.message || 'Firebase yükleme hatası.', mode: 'error' });
    throw err;
  }
}

export async function pullAllFromFirebase() {
  if (!isFirebaseReady()) throw new Error('Önce Firebase hesabına giriş yapın.');
  emitStatus({ syncing: true, error: null });
  try {
    const result = { settings: null };
    const metaSnap = await sdk.getDoc(siteMetaRef());
    if (metaSnap.exists()) {
      result.settings = metaSnap.data().settings || null;
    }

    let totalDocs = 0;
    await Promise.all(SYNC_COLLECTIONS.map(async (col) => {
      const snap = await sdk.getDocs(siteColRef(col));
      result[col] = snap.docs.map((d) => d.data());
      totalDocs += result[col].length;
    }));

    emitStatus({ syncing: false, lastSyncAt: new Date().toISOString(), mode: 'online', error: null });
    return { data: result, count: totalDocs };
  } catch (err) {
    emitStatus({ syncing: false, error: err?.message || 'Firebase indirme hatası.', mode: 'error' });
    throw err;
  }
}

export function startRealtimeListeners(onRemoteCollection, onRemoteSettings) {
  stopRealtimeListeners();
  if (!isFirebaseReady()) return;

  let remoteInitialized = false;
  let metaLoaded = false;

  try {
    const metaUnsub = sdk.onSnapshot(siteMetaRef(), (snap) => {
      if (snap.metadata.hasPendingWrites) return;
      metaLoaded = true;
      if (snap.exists()) {
        remoteInitialized = true;
        if (snap.data()?.settings && onRemoteSettings) {
          onRemoteSettings(snap.data().settings);
          emitStatus({ lastSyncAt: new Date().toISOString(), mode: 'online' });
        }
      }
    }, (err) => console.warn('Firestore meta dinleyici hatası:', err));
    unsubscribers.push(metaUnsub);

    for (const col of SYNC_COLLECTIONS) {
      let sawInitial = false;
      const unsub = sdk.onSnapshot(siteColRef(col), (snap) => {
        if (snap.metadata.hasPendingWrites) return;
        const rows = snap.docs.map((d) => d.data());
        const hadRemovals = sawInitial && snap.docChanges().some((c) => c.type === 'removed');
        sawInitial = true;
        // Brand-new empty Firebase project protection:
        // Never wipe local data with empty remote snapshot unless cloud was initialized or a live delete happened.
        if (rows.length > 0 || (remoteInitialized && metaLoaded && hadRemovals)) {
          onRemoteCollection(col, rows);
          emitStatus({ lastSyncAt: new Date().toISOString(), mode: 'online' });
        }
      }, (err) => {
        console.warn(`Firestore dinleyici hatası (${col}):`, err);
        emitStatus({ error: err?.message || 'Gerçek zamanlı bağlantı kesildi.' });
      });
      unsubscribers.push(unsub);
    }

    emitStatus({ realtime: true });
  } catch (err) {
    emitStatus({ realtime: false, error: err?.message || 'Gerçek zamanlı dinleme başlatılamadı.' });
  }
}

export function stopRealtimeListeners() {
  unsubscribers.forEach((fn) => {
    try { fn(); } catch { /* ignore */ }
  });
  unsubscribers = [];
  if (status.realtime) emitStatus({ realtime: false });
}

export async function testFirebaseConnection() {
  if (!isFirebaseReady()) throw new Error('Önce Firebase yapılandırmasını kaydedip giriş yapın.');
  const snap = await sdk.getDoc(siteMetaRef());
  return {
    ok: true,
    exists: snap.exists(),
    uid: authInstance.currentUser.uid,
    projectId: status.projectId,
    siteCode: getActiveSiteCode(),
  };
}
