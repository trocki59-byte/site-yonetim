// SiteDefter — Sakinler, Site Personeli & Otopark / Araç Plaka Sorgu

import { icon } from '../icons.js';
import { esc, fmtMoney, fmtDate, todayISO, trIncludes, whatsappUrl, num, exportCsv } from '../utils.js';
import { getUnitLabel, upsertRecord, deleteRecord } from '../db.js';

let activeTab = 'residents'; // 'residents' | 'staff' | 'vehicles'
let searchQ = '';

export function render(ctx) {
  const { state } = ctx;
  return `
    <div class="tab-bar">
      <button class="tab-btn ${activeTab === 'residents' ? 'active' : ''}" data-dir-tab="residents">${icon('users', 15)} Sakin Rehberi (${state.residents.filter((r) => r.status === 'Aktif').length})</button>
      <button class="tab-btn ${activeTab === 'staff' ? 'active' : ''}" data-dir-tab="staff">${icon('userCheck', 15)} Personel &amp; Maaş (${state.staff.length})</button>
      <button class="tab-btn ${activeTab === 'vehicles' ? 'active' : ''}" data-dir-tab="vehicles">${icon('car', 15)} Otopark &amp; Araç Plakaları (${state.vehicles.length})</button>
    </div>

    ${activeTab === 'residents' ? renderResidents(state) : activeTab === 'staff' ? renderStaff(state) : renderVehicles(state)}
  `;
}

function renderResidents(state) {
  const rows = state.residents.filter((r) => {
    if (!searchQ) return true;
    const uLabels = (r.unitIds || []).map((id) => getUnitLabel(id)).join(' ');
    return trIncludes(`${r.fullName} ${r.role} ${r.phone} ${r.email} ${uLabels}`, searchQ);
  });
  return `
    <div class="card toolbar-card">
      <div class="toolbar">
        <div class="toolbar-left">
          <div class="input-icon">${icon('search', 15)}<input id="dirSearch" class="input" placeholder="Ad, daire, telefon, e-posta ara…" value="${esc(searchQ)}" /></div>
        </div>
        <div class="toolbar-right">
          <button class="btn btn-secondary btn-sm" id="btnResCsv">${icon('download', 15)} CSV</button>
        </div>
      </div>
    </div>
    <div class="card">
      <div class="table-wrap">
        <table class="table">
          <thead><tr><th>Ad Soyad</th><th>Rol</th><th>Bölüm</th><th>Telefon</th><th>E-posta</th><th>Giriş Tarihi</th><th>Durum</th><th class="text-right">İletişim</th></tr></thead>
          <tbody>
            ${rows.map((r) => `
              <tr class="${r.status !== 'Aktif' ? 'row-muted' : ''}">
                <td class="fw-600">${esc(r.fullName)}</td>
                <td><span class="badge ${r.role === 'Malik' ? 'badge-info' : 'badge-purple'}">${esc(r.role)}</span></td>
                <td>${(r.unitIds || []).map((id) => `<button class="link-btn" data-open-unit="${esc(id)}">${esc(getUnitLabel(id))}</button>`).join(', ') || '-'}</td>
                <td class="tabular">${esc(r.phone || '-')}</td>
                <td class="muted">${esc(r.email || '-')}</td>
                <td class="tabular">${esc(fmtDate(r.moveInDate))}</td>
                <td><span class="badge ${r.status === 'Aktif' ? 'badge-success' : 'badge-neutral'}">${esc(r.status)}</span></td>
                <td class="text-right nowrap">
                  ${r.phone ? `<a class="icon-btn-sm" href="tel:${esc(r.phone.replace(/\s/g, ''))}" title="Ara">${icon('phone', 14)}</a>` : ''}
                  ${r.phone ? `<a class="icon-btn-sm text-success" href="${esc(whatsappUrl(r.phone, `Merhaba ${r.fullName}, ${state.settings.siteName} yönetimi olarak iletişime geçiyoruz.`))}" target="_blank" rel="noopener" title="WhatsApp">${icon('message', 14)}</a>` : ''}
                </td>
              </tr>
            `).join('') || '<tr><td colspan="8" class="empty-cell">Sakin bulunamadı.</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function renderStaff(state) {
  const totalSalary = state.staff.filter((s) => s.status === 'Aktif').reduce((sum, s) => sum + Number(s.salary || 0), 0);
  return `
    <div class="card toolbar-card">
      <div class="toolbar">
        <div class="toolbar-left"><span class="muted">Aktif aylık toplam personel maaşı: <strong class="tabular">${esc(fmtMoney(totalSalary, false))}</strong></span></div>
        <div class="toolbar-right">
          <button class="btn btn-secondary btn-sm" id="btnPayrollExp">${icon('receipt', 15)} Aylık Maaş Gideri Oluştur</button>
          <button class="btn btn-primary btn-sm" id="btnNewStaff">${icon('plus', 15)} Personel Ekle</button>
        </div>
      </div>
    </div>
    <div class="card-grid-3">
      ${state.staff.map((s) => `
        <div class="card entity-card">
          <div class="flex-between mb-2">
            <span class="badge badge-success">${esc(s.status)}</span>
            <div class="nowrap">
              <button class="icon-btn-sm" data-edit-stf="${esc(s.id)}">${icon('edit', 14)}</button>
              <button class="icon-btn-sm text-danger" data-del-stf="${esc(s.id)}">${icon('trash', 14)}</button>
            </div>
          </div>
          <h4>${esc(s.fullName)}</h4>
          <div class="muted small mb-2">${esc(s.role)} • ${esc(s.phone || '-')}</div>
          <div class="entity-stats">
            <div><span>Maaş</span><strong class="tabular">${esc(fmtMoney(s.salary, false))}</strong></div>
            <div><span>SGK</span><strong>${esc(s.sgkStatus || '-')}</strong></div>
            <div><span>İzin</span><strong class="tabular">${s.leaveUsed}/${s.leaveTotal} gün</strong></div>
          </div>
          ${s.workDays ? `<div class="muted small mt-2">${esc(s.workDays)}</div>` : ''}
        </div>
      `).join('') || '<div class="empty-inline">Personel kaydı yok.</div>'}
    </div>
  `;
}

function renderVehicles(state) {
  const rows = state.vehicles.filter((v) => {
    if (!searchQ) return true;
    return trIncludes(`${v.plate} ${v.ownerName} ${v.brandModel} ${v.parkingSpot} ${getUnitLabel(v.unitId)}`, searchQ);
  });
  return `
    <div class="card toolbar-card">
      <div class="toolbar">
        <div class="toolbar-left">
          <div class="input-icon">${icon('search', 15)}<input id="vehSearch" class="input" placeholder="Plaka sorgula (örn. 34 GBC), park no, araç…" value="${esc(searchQ)}" /></div>
        </div>
        <div class="toolbar-right">
          <button class="btn btn-primary btn-sm" id="btnNewVeh">${icon('plus', 15)} Araç / Plaka Ekle</button>
        </div>
      </div>
    </div>
    <div class="card">
      <div class="table-wrap">
        <table class="table">
          <thead><tr><th>Plaka</th><th>Park Yeri</th><th>Daire</th><th>Sahibi</th><th>Marka / Model</th><th>Renk</th><th>Etiket</th><th class="text-right">İşlem</th></tr></thead>
          <tbody>
            ${rows.map((v) => `
              <tr>
                <td><span class="plate-badge">${esc(v.plate)}</span></td>
                <td class="mono fw-600">${esc(v.parkingSpot || '-')}</td>
                <td><button class="link-btn" data-open-unit="${esc(v.unitId)}">${esc(getUnitLabel(v.unitId))}</button></td>
                <td>${esc(v.ownerName)}</td>
                <td>${esc(v.brandModel || '-')}</td>
                <td>${esc(v.color || '-')}</td>
                <td><span class="badge badge-neutral">${esc(v.tagType || 'Kayıtlı')}</span></td>
                <td class="text-right">
                  <button class="icon-btn-sm text-danger" data-del-veh="${esc(v.id)}">${icon('trash', 14)}</button>
                </td>
              </tr>
            `).join('') || '<tr><td colspan="8" class="empty-cell">Eşleşen araç plakası bulunamadı.</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

export function bind(el, ctx) {
  el.querySelectorAll('[data-dir-tab]').forEach((b) => b.addEventListener('click', () => { activeTab = b.dataset.dirTab; searchQ = ''; ctx.refresh(); }));
  el.querySelector('#dirSearch')?.addEventListener('input', (e) => { searchQ = e.target.value; ctx.refreshKeepFocus('#dirSearch'); });
  el.querySelector('#vehSearch')?.addEventListener('input', (e) => { searchQ = e.target.value; ctx.refreshKeepFocus('#vehSearch'); });

  el.querySelector('#btnResCsv')?.addEventListener('click', () => {
    exportCsv(
      `sakin-rehberi-${todayISO()}.csv`,
      ['Ad Soyad', 'Rol', 'Bölüm', 'Telefon', 'E-posta', 'Giriş Tarihi', 'Durum'],
      ctx.state.residents.map((r) => [r.fullName, r.role, (r.unitIds || []).map((id) => getUnitLabel(id)).join(', '), r.phone, r.email, r.moveInDate, r.status])
    );
    ctx.toast('Sakin listesi CSV indirildi.', 'success');
  });

  el.querySelector('#btnNewStaff')?.addEventListener('click', () => openStaffModal(ctx, null));
  el.querySelectorAll('[data-edit-stf]').forEach((b) => b.addEventListener('click', () => openStaffModal(ctx, b.dataset.editStf)));
  el.querySelectorAll('[data-del-stf]').forEach((b) => b.addEventListener('click', () => ctx.confirm('Personel silinsin mi?', () => deleteRecord('staff', b.dataset.delStf))));

  el.querySelector('#btnPayrollExp')?.addEventListener('click', () => {
    const total = ctx.state.staff.filter((s) => s.status === 'Aktif').reduce((sum, s) => sum + Number(s.salary || 0), 0);
    if (total <= 0) return ctx.toast('Aktif personel maaşı bulunamadı.', 'warning');
    ctx.confirm(`Toplam ${fmtMoney(total)} tutarında aylık personel maaş gideri oluşturulsun mu?`, () => {
      upsertRecord('expenses', {
        date: todayISO(),
        dueDate: todayISO(),
        category: 'Personel Maaş & SGK',
        fundType: 'İşletme',
        description: `${todayISO().slice(0, 7)} dönemi personel maaş bordrosu (${ctx.state.staff.filter((s) => s.status === 'Aktif').length} kişi)`,
        supplierId: '',
        invoiceNo: `BRD-${todayISO().slice(0, 7)}`,
        amount: total,
        status: 'Bekliyor',
        accountId: '',
        paidDate: '',
        attachment: '',
        notes: 'Personel modülünden otomatik oluşturuldu.',
      }, { audit: `Maaş bordrosu gideri eklendi (${fmtMoney(total)})` });
      ctx.toast('Maaş gideri "Giderler" bölümüne eklendi.', 'success');
    });
  });

  el.querySelector('#btnNewVeh')?.addEventListener('click', () => openVehicleModal(ctx));
  el.querySelectorAll('[data-del-veh]').forEach((b) => b.addEventListener('click', () => ctx.confirm('Araç kaydı silinsin mi?', () => deleteRecord('vehicles', b.dataset.delVeh))));
}

function openStaffModal(ctx, id) {
  const s = id ? ctx.state.staff.find((x) => x.id === id) : {};
  ctx.openModal({
    title: id ? 'Personel Düzenle' : 'Yeni Personel Ekle',
    body: `
      <form id="stfForm" class="form-grid">
        <div class="field"><label>Ad Soyad *</label><input name="fullName" class="input" value="${esc(s.fullName || '')}" required /></div>
        <div class="field"><label>Görev</label><input name="role" class="input" value="${esc(s.role || '')}" placeholder="Kapıcı / Güvenlik / Bahçıvan" /></div>
        <div class="field"><label>Telefon</label><input name="phone" class="input" value="${esc(s.phone || '')}" /></div>
        <div class="field"><label>Aylık Maaş (₺)</label><input type="number" name="salary" class="input" value="${s.salary || 22104}" /></div>
        <div class="field"><label>SGK Durumu</label><input name="sgkStatus" class="input" value="${esc(s.sgkStatus || 'Aktif / 4A')}" /></div>
        <div class="field"><label>İşe Giriş</label><input type="date" name="startDate" class="input" value="${esc(s.startDate || todayISO())}" /></div>
        <div class="field"><label>Kullanılan / Toplam İzin</label><div class="flex gap-2"><input type="number" name="leaveUsed" class="input" value="${s.leaveUsed ?? 0}" /><input type="number" name="leaveTotal" class="input" value="${s.leaveTotal ?? 14}" /></div></div>
        <div class="field"><label>Durum</label><select name="status" class="input"><option ${s.status === 'Aktif' ? 'selected' : ''}>Aktif</option><option ${s.status === 'İzinli' ? 'selected' : ''}>İzinli</option><option ${s.status === 'Ayrıldı' ? 'selected' : ''}>Ayrıldı</option></select></div>
        <div class="field col-2"><label>Çalışma Günleri</label><input name="workDays" class="input" value="${esc(s.workDays || '')}" /></div>
      </form>
    `,
    footer: `<button class="btn btn-secondary" data-modal-close>Vazgeç</button><button class="btn btn-primary" id="saveStf">Kaydet</button>`,
    onBind: (m) => {
      m.querySelector('#saveStf').addEventListener('click', () => {
        const fd = new FormData(m.querySelector('#stfForm'));
        if (!fd.get('fullName')?.trim()) return ctx.toast('Ad soyad girin.', 'error');
        upsertRecord('staff', {
          ...s,
          fullName: fd.get('fullName').trim(),
          role: fd.get('role'),
          phone: fd.get('phone'),
          salary: num(fd.get('salary'), 0),
          sgkStatus: fd.get('sgkStatus'),
          startDate: fd.get('startDate'),
          leaveUsed: num(fd.get('leaveUsed'), 0),
          leaveTotal: num(fd.get('leaveTotal'), 14),
          status: fd.get('status'),
          workDays: fd.get('workDays'),
        }, { audit: `Personel kaydedildi: ${fd.get('fullName')}` });
        ctx.closeModal();
        ctx.toast('Personel kaydedildi.', 'success');
      });
    },
  });
}

function openVehicleModal(ctx) {
  ctx.openModal({
    title: 'Yeni Araç & Plaka Kaydı',
    body: `
      <form id="vehForm" class="form-grid">
        <div class="field"><label>Plaka *</label><input name="plate" class="input" required placeholder="34 ABC 123" style="text-transform:uppercase" /></div>
        <div class="field"><label>Daire *</label><select name="unitId" class="input">${ctx.state.units.map((u) => `<option value="${esc(u.id)}">${esc(getUnitLabel(u))}</option>`).join('')}</select></div>
        <div class="field"><label>Araç Sahibi</label><input name="ownerName" class="input" /></div>
        <div class="field"><label>Otopark Yeri No</label><input name="parkingSpot" class="input" placeholder="Örn. A-05" /></div>
        <div class="field"><label>Marka / Model</label><input name="brandModel" class="input" placeholder="Toyota Corolla" /></div>
        <div class="field"><label>Renk</label><input name="color" class="input" placeholder="Beyaz" /></div>
        <div class="field"><label>Etiket Türü</label><select name="tagType" class="input"><option>Kayıtlı</option><option>Misafir</option><option>Ticari</option></select></div>
      </form>
    `,
    footer: `<button class="btn btn-secondary" data-modal-close>Vazgeç</button><button class="btn btn-primary" id="saveVeh">Kaydet</button>`,
    onBind: (m) => {
      m.querySelector('#saveVeh').addEventListener('click', () => {
        const fd = new FormData(m.querySelector('#vehForm'));
        const plate = String(fd.get('plate') || '').trim().toUpperCase();
        if (!plate) return ctx.toast('Plaka zorunludur.', 'error');
        upsertRecord('vehicles', {
          plate,
          unitId: fd.get('unitId'),
          ownerName: fd.get('ownerName'),
          parkingSpot: fd.get('parkingSpot'),
          brandModel: fd.get('brandModel'),
          color: fd.get('color'),
          tagType: fd.get('tagType'),
        }, { audit: `Araç eklendi: ${plate}` });
        ctx.closeModal();
        ctx.toast('Araç kaydedildi.', 'success');
      });
    },
  });
}
