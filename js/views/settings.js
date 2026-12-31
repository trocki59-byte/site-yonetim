// SiteDefter — Site Ayarları, Firebase Bulut Veritabanı, Yedekleme & İşlem Günlüğü

import { icon } from '../icons.js';
import { esc, fmtDateTime, todayISO, downloadFile, num } from '../utils.js';
import {
  updateSettings, replaceFullState, resetToDemo, clearAllData,
  applyRemoteCollection, applyRemoteSettings,
} from '../db.js';
import {
  getFirebaseStatus, loadSavedFirebaseConfig, saveFirebaseConfig, parseFirebaseConfigText,
  initFirebase, signInWithGoogle, signInWithEmail, registerWithEmail, signInAnonymouslyCloud,
  signOutFirebase, pushAllToFirebase, pullAllFromFirebase, startRealtimeListeners,
  testFirebaseConnection,
} from '../firebase.js';

export function render(ctx) {
  const { state } = ctx;
  const s = state.settings;
  const fb = getFirebaseStatus();
  const cfg = loadSavedFirebaseConfig();

  return `
    <div class="grid-1-1">
      <section class="card">
        <div class="card-header">
          <div>
            <h3>${icon('cloud', 17)} Firebase Bulut Veritabanı (Firestore + Auth + Storage)</h3>
            <p class="card-sub">Gerçek zamanlı çok cihazlı bulut senkronizasyonu &amp; çoklu site desteği</p>
          </div>
          <span class="badge ${fb.mode === 'online' ? 'badge-success' : fb.mode === 'error' ? 'badge-danger' : fb.mode === 'connecting' ? 'badge-warning' : 'badge-neutral'}">
            ${fb.mode === 'online' ? 'Bağlı • Bulut' : fb.mode === 'connecting' ? 'Bağlanıyor…' : fb.mode === 'error' ? 'Hata' : 'Yerel (IndexedDB)'}
          </span>
        </div>
        <div class="card-body stack-md">
          ${fb.error ? `<div class="alert-banner is-danger">${icon('alert', 15)}<span>${esc(fb.error)}</span></div>` : ''}

          <div class="field">
            <label>Firebase Yapılandırması (JSON veya Console JS kodu yapıştırın)</label>
            <textarea id="fbConfigText" class="input mono small" rows="5" placeholder='{"apiKey":"...","authDomain":"...","projectId":"...","storageBucket":"...","messagingSenderId":"...","appId":"..."}'>${cfg ? esc(JSON.stringify({
              apiKey: cfg.apiKey,
              authDomain: cfg.authDomain,
              projectId: cfg.projectId,
              storageBucket: cfg.storageBucket,
              messagingSenderId: cfg.messagingSenderId,
              appId: cfg.appId,
              firestoreDatabaseId: cfg.firestoreDatabaseId || '(default)',
              siteCode: cfg.siteCode || 'default',
            }, null, 2)) : ''}</textarea>
          </div>

          <div class="form-grid">
            <div class="field">
              <label>Firestore Veritabanı ID</label>
              <input id="fbDbId" class="input mono" value="${esc(cfg?.firestoreDatabaseId || '(default)')}" placeholder="(default)" />
            </div>
            <div class="field">
              <label>Site Kodu (Çoklu Site için)</label>
              <input id="fbSiteCode" class="input mono" value="${esc(cfg?.siteCode || 'default')}" placeholder="default" />
            </div>
          </div>

          <div class="inline-checks">
            <label class="checkbox"><input type="checkbox" id="fbRealtime" ${cfg?.realtimeSync !== false ? 'checked' : ''} /> Gerçek zamanlı senkronizasyon (onSnapshot)</label>
            <label class="checkbox"><input type="checkbox" id="fbUseStorage" ${cfg?.useStorageForFiles ? 'checked' : ''} /> Fatura / arıza eklerini Firebase Storage'a yükle</label>
          </div>

          <div class="flex gap-2 wrap">
            <button class="btn btn-primary btn-sm" id="btnFbSave">${icon('check', 15)} Kaydet &amp; Bağlan</button>
            ${cfg ? `<button class="btn btn-ghost btn-sm text-danger" id="btnFbClear">Yapılandırmayı Temizle</button>` : ''}
          </div>

          <div class="divider"></div>

          ${fb.user ? `
            <div class="fb-user-box">
              <div>
                <strong>${esc(fb.user.displayName)}</strong>
                <div class="muted small">${esc(fb.user.email || 'Anonim oturum')} • Proje: <span class="mono">${esc(fb.projectId)}</span> • Site: <span class="mono">${esc(fb.siteCode)}</span></div>
                ${fb.lastSyncAt ? `<div class="muted small">Son eşitleme: ${esc(fmtDateTime(fb.lastSyncAt))} ${fb.realtime ? '• Canlı dinleme aktif' : ''}</div>` : ''}
              </div>
              <button class="btn btn-secondary btn-sm" id="btnFbLogout">${icon('logout', 14)} Çıkış</button>
            </div>
            <div class="flex gap-2 wrap">
              <button class="btn btn-primary btn-sm" id="btnFbPush">${icon('upload', 15)} Yerel Verileri Firebase'e Yükle</button>
              <button class="btn btn-secondary btn-sm" id="btnFbPull">${icon('download', 15)} Firebase'den Verileri Çek</button>
              <button class="btn btn-secondary btn-sm" id="btnFbTest">${icon('refresh', 15)} Bağlantı Testi</button>
            </div>
            <div id="fbProgress" class="muted small"></div>
          ` : `
            <div class="stack-sm">
              <div class="fw-600 small">Firebase Oturum Aç</div>
              <div class="flex gap-2 wrap">
                <button class="btn btn-primary btn-sm" id="btnFbGoogle">Google ile Giriş</button>
                <button class="btn btn-secondary btn-sm" id="btnFbAnon">Anonim Test Girişi</button>
              </div>
              <div class="form-grid mt-2">
                <input id="fbEmail" type="email" class="input" placeholder="E-posta" />
                <input id="fbPass" type="password" class="input" placeholder="Şifre (min 6 karakter)" />
              </div>
              <div class="flex gap-2">
                <button class="btn btn-secondary btn-sm" id="btnFbEmailLogin">E-posta ile Giriş</button>
                <button class="btn btn-ghost btn-sm" id="btnFbEmailReg">Yeni Hesap Oluştur</button>
              </div>
            </div>
          `}
          <div class="muted small">Kurulum rehberi ve güvenlik kuralları için depodaki <span class="mono">FIREBASE_KURULUM.md</span> ve <span class="mono">firestore.rules</span> dosyalarını kullanın.</div>
        </div>
      </section>

      <section class="card">
        <div class="card-header">
          <div><h3>Site &amp; Yönetim Bilgileri</h3><p class="card-sub">Makbuz, ihtarname ve duyurularda kullanılır</p></div>
        </div>
        <div class="card-body">
          <form id="siteSettingsForm" class="form-grid">
            <div class="field col-2"><label>Site / Apartman Adı</label><input name="siteName" class="input" value="${esc(s.siteName)}" /></div>
            <div class="field col-2"><label>Adres</label><input name="address" class="input" value="${esc(s.address)}" /></div>
            <div class="field"><label>İlçe</label><input name="district" class="input" value="${esc(s.district)}" /></div>
            <div class="field"><label>İl</label><input name="city" class="input" value="${esc(s.city)}" /></div>
            <div class="field"><label>Vergi Dairesi</label><input name="taxOffice" class="input" value="${esc(s.taxOffice)}" /></div>
            <div class="field"><label>Vergi No</label><input name="taxNo" class="input" value="${esc(s.taxNo)}" /></div>
            <div class="field"><label>Site Yöneticisi</label><input name="managerName" class="input" value="${esc(s.managerName)}" /></div>
            <div class="field"><label>Yönetici Telefon</label><input name="managerPhone" class="input" value="${esc(s.managerPhone)}" /></div>
            <div class="field"><label>Denetçi</label><input name="auditorName" class="input" value="${esc(s.auditorName || '')}" /></div>
            <div class="field"><label>Varsayılan Aidat (₺)</label><input type="number" name="defaultMonthlyFee" class="input" value="${s.defaultMonthlyFee}" /></div>
            <div class="field"><label>Aylık Gecikme Tazminatı (%)</label><input type="number" step="0.5" name="lateFeeRateMonthly" class="input" value="${s.lateFeeRateMonthly}" /></div>
            <div class="field"><label>Aidat Son Ödeme Günü</label><input type="number" min="1" max="28" name="dueDay" class="input" value="${s.dueDay}" /></div>
            <div class="field"><label>Banka Adı</label><input name="bankName" class="input" value="${esc(s.bankName)}" /></div>
            <div class="field"><label>Hesap Sahibi</label><input name="accountHolder" class="input" value="${esc(s.accountHolder)}" /></div>
            <div class="field col-2"><label>Resmi Site IBAN</label><input name="iban" class="input mono" value="${esc(s.iban)}" /></div>
            <div class="field"><label>Makbuz Ön Eki</label><input name="receiptPrefix" class="input mono" value="${esc(s.receiptPrefix || 'MKB')}" /></div>
            <div class="field"><label>Isı Paylaşım Sabit (%)</label><input type="number" name="heatShareFixedPct" class="input" value="${s.heatShareFixedPct || 30}" /></div>
            <div class="field col-2"><button type="submit" class="btn btn-primary">${icon('check', 15)} Site Bilgilerini Kaydet</button></div>
          </form>
        </div>
      </section>
    </div>

    <div class="grid-1-1">
      <section class="card">
        <div class="card-header"><h3>Yedekleme &amp; Veri Yönetimi</h3></div>
        <div class="card-body stack-md">
          <div class="flex gap-2 wrap">
            <button class="btn btn-primary btn-sm" id="btnExportJson">${icon('download', 15)} Tam JSON Yedek İndir</button>
            <label class="btn btn-secondary btn-sm" style="cursor:pointer">
              ${icon('upload', 15)} JSON Yedek Geri Yükle
              <input type="file" id="importJsonInput" accept="application/json" style="display:none" />
            </label>
          </div>
          <div class="divider"></div>
          <div class="flex gap-2 wrap">
            <button class="btn btn-secondary btn-sm" id="btnResetDemo">${icon('refresh', 15)} Demo Verilerini Yeniden Yükle</button>
            <button class="btn btn-danger-soft btn-sm" id="btnClearAll">${icon('trash', 15)} Tüm Verileri Temizle</button>
          </div>
          <p class="muted small">Tüm veriler yerel tarayıcıda IndexedDB üzerinde çevrimdışı saklanır. Firebase bağlandığında ek olarak Firestore bulutuna eşitlenir.</p>
        </div>
      </section>

      <section class="card">
        <div class="card-header"><h3>İşlem Günlüğü (Son 30 Hareket)</h3></div>
        <div class="table-wrap max-h-280">
          <table class="table table-sm">
            <thead><tr><th>Zaman</th><th>İşlem</th><th>Özet</th></tr></thead>
            <tbody>
              ${state.auditLog.slice(0, 30).map((a) => `
                <tr>
                  <td class="tabular small muted nowrap">${esc(fmtDateTime(a.ts))}</td>
                  <td><span class="badge badge-neutral">${esc(a.action)}</span></td>
                  <td class="small">${esc(a.summary)}</td>
                </tr>
              `).join('') || '<tr><td colspan="3" class="empty-cell">Kayıt yok.</td></tr>'}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  `;
}

export function bind(el, ctx) {
  el.querySelector('#siteSettingsForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    updateSettings({
      siteName: fd.get('siteName'),
      address: fd.get('address'),
      district: fd.get('district'),
      city: fd.get('city'),
      taxOffice: fd.get('taxOffice'),
      taxNo: fd.get('taxNo'),
      managerName: fd.get('managerName'),
      managerPhone: fd.get('managerPhone'),
      auditorName: fd.get('auditorName'),
      defaultMonthlyFee: num(fd.get('defaultMonthlyFee'), 2450),
      lateFeeRateMonthly: num(fd.get('lateFeeRateMonthly'), 5),
      dueDay: Math.min(28, Math.max(1, num(fd.get('dueDay'), 10))),
      bankName: fd.get('bankName'),
      accountHolder: fd.get('accountHolder'),
      iban: fd.get('iban'),
      receiptPrefix: String(fd.get('receiptPrefix') || 'MKB').toUpperCase(),
      heatShareFixedPct: Math.min(100, Math.max(0, num(fd.get('heatShareFixedPct'), 30))),
    }, { audit: 'Site ayarları güncellendi.' });
    ctx.toast('Site bilgileri kaydedildi.', 'success');
  });

  // Firebase controls
  el.querySelector('#btnFbSave')?.addEventListener('click', async () => {
    try {
      const parsed = parseFirebaseConfigText(el.querySelector('#fbConfigText').value);
      const saved = saveFirebaseConfig({
        ...parsed,
        firestoreDatabaseId: el.querySelector('#fbDbId').value.trim() || '(default)',
        siteCode: el.querySelector('#fbSiteCode').value.trim() || 'default',
        realtimeSync: el.querySelector('#fbRealtime').checked,
        useStorageForFiles: el.querySelector('#fbUseStorage').checked,
      });
      await initFirebase(saved);
      ctx.toast('Firebase yapılandırması kaydedildi ve hazırlandı.', 'success');
      ctx.refresh();
    } catch (err) {
      ctx.toast(err.message, 'error');
    }
  });

  el.querySelector('#btnFbClear')?.addEventListener('click', () => {
    ctx.confirm('Firebase yapılandırması bu tarayıcıdan kaldırılsın mı? (Buluttaki veriler silinmez)', async () => {
      await signOutFirebase();
      saveFirebaseConfig(null);
      ctx.toast('Firebase yapılandırması kaldırıldı.', 'info');
      ctx.refresh();
    });
  });

  const afterLogin = () => {
    const cfg = loadSavedFirebaseConfig();
    if (cfg?.realtimeSync !== false) {
      startRealtimeListeners(applyRemoteCollection, applyRemoteSettings);
    }
    ctx.refresh();
  };

  const formatFbErr = (err) => {
    const msg = String(err?.message || err || 'Bilinmeyen hata');
    if (msg.includes('unauthorized-domain')) {
      return 'Bu alan adı Firebase Authentication → Settings → Authorized domains listesine eklenmemiş (örn. trocki59-byte.github.io).';
    }
    if (msg.includes('operation-not-allowed')) {
      return 'Bu giriş yöntemi Firebase Console → Authentication → Sign-in method bölümünde etkinleştirilmemiş.';
    }
    return msg;
  };

  const ensureConfigReady = async () => {
    if (!loadSavedFirebaseConfig()) {
      const txt = el.querySelector('#fbConfigText')?.value?.trim();
      if (!txt) throw new Error('Önce firebaseConfig kodunu yapıştırıp "Kaydet & Bağlan" butonuna tıklayın.');
      const parsed = parseFirebaseConfigText(txt);
      const saved = saveFirebaseConfig({
        ...parsed,
        firestoreDatabaseId: el.querySelector('#fbDbId').value.trim() || '(default)',
        siteCode: el.querySelector('#fbSiteCode').value.trim() || 'default',
        realtimeSync: el.querySelector('#fbRealtime').checked,
        useStorageForFiles: el.querySelector('#fbUseStorage').checked,
      });
      await initFirebase(saved);
    }
  };

  el.querySelector('#btnFbGoogle')?.addEventListener('click', async () => {
    try { await ensureConfigReady(); await signInWithGoogle(); afterLogin(); ctx.toast('Google ile Firebase girişi başarılı!', 'success'); }
    catch (err) { ctx.toast(formatFbErr(err), 'error'); }
  });
  el.querySelector('#btnFbAnon')?.addEventListener('click', async () => {
    try { await ensureConfigReady(); await signInAnonymouslyCloud(); afterLogin(); ctx.toast('Anonim bulut oturumu açıldı.', 'success'); }
    catch (err) { ctx.toast(formatFbErr(err), 'error'); }
  });
  el.querySelector('#btnFbEmailLogin')?.addEventListener('click', async () => {
    try {
      await ensureConfigReady();
      await signInWithEmail(el.querySelector('#fbEmail').value, el.querySelector('#fbPass').value);
      afterLogin();
      ctx.toast('E-posta ile giriş başarılı!', 'success');
    } catch (err) { ctx.toast(formatFbErr(err), 'error'); }
  });
  el.querySelector('#btnFbEmailReg')?.addEventListener('click', async () => {
    try {
      await ensureConfigReady();
      await registerWithEmail(el.querySelector('#fbEmail').value, el.querySelector('#fbPass').value);
      afterLogin();
      ctx.toast('Firebase hesabı oluşturuldu ve giriş yapıldı!', 'success');
    } catch (err) { ctx.toast(formatFbErr(err), 'error'); }
  });
  el.querySelector('#btnFbLogout')?.addEventListener('click', async () => {
    await signOutFirebase();
    ctx.toast('Firebase oturumu kapatıldı.', 'info');
    ctx.refresh();
  });

  el.querySelector('#btnFbPush')?.addEventListener('click', async () => {
    try {
      const prog = el.querySelector('#fbProgress');
      const total = await pushAllToFirebase(ctx.state, (done, all) => {
        if (prog) prog.textContent = `Yükleniyor: ${done} / ${all} kayıt…`;
      });
      if (prog) prog.textContent = `Tamamlandı: ${total} kayıt buluta yüklendi.`;
      ctx.toast(`${total} kayıt Firebase'e yüklendi!`, 'success');
    } catch (err) { ctx.toast(err.message, 'error'); }
  });

  el.querySelector('#btnFbPull')?.addEventListener('click', async () => {
    ctx.confirm('Firebase bulutundaki veriler yerel verilerin üzerine yazılsın mı?', async () => {
      try {
        const res = await pullAllFromFirebase();
        await replaceFullState(res.data, `Firebase bulutundan ${res.count} kayıt indirildi.`);
        ctx.toast(`${res.count} kayıt buluttan çekildi!`, 'success');
      } catch (err) { ctx.toast(err.message, 'error'); }
    });
  });

  el.querySelector('#btnFbTest')?.addEventListener('click', async () => {
    try {
      const res = await testFirebaseConnection();
      ctx.toast(`Bağlantı başarılı! Proje: ${res.projectId} • Site: ${res.siteCode}`, 'success');
    } catch (err) { ctx.toast(err.message, 'error'); }
  });

  // Backups
  el.querySelector('#btnExportJson')?.addEventListener('click', () => {
    downloadFile(`sitedefter-yedek-${todayISO()}.json`, JSON.stringify(ctx.state, null, 2), 'application/json');
    ctx.toast('Tam JSON yedek indirildi.', 'success');
  });
  el.querySelector('#importJsonInput')?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const data = JSON.parse(String(reader.result));
        await replaceFullState(data, `JSON yedek yüklendi: ${file.name}`);
        ctx.toast('Yedek başarıyla geri yüklendi!', 'success');
      } catch {
        ctx.toast('Geçersiz yedek JSON dosyası.', 'error');
      }
    };
    reader.readAsText(file);
  });
  el.querySelector('#btnResetDemo')?.addEventListener('click', () => {
    ctx.confirm('Tüm yerel veriler sıfırlanıp Güneşli Bahçe Sitesi demo verileri yeniden yüklensin mi?', async () => {
      await resetToDemo();
      ctx.toast('Demo verileri yüklendi.', 'success');
    });
  });
  el.querySelector('#btnClearAll')?.addEventListener('click', () => {
    ctx.confirm('DİKKAT! Tüm yerel kayıtlar silinecek (boş site). Emin misiniz?', async () => {
      await clearAllData();
      ctx.toast('Tüm kayıtlar temizlendi.', 'info');
    });
  });
}
