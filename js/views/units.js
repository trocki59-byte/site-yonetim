// SiteDefter — Bloklar & Daireler (Bağımsız Bölümler)

import { icon } from '../icons.js';
import { esc, fmtMoney, fmtDate, trIncludes, whatsappUrl, todayISO, num, exportCsv } from '../utils.js';
import {
  getBlock, getUnitBalance, getUnitOwner, getUnitTenant, getUnitPrimaryResident,
  getUnitLabel, getUnitLedger, upsertRecord, deleteRecord, transferUnitResident,
} from '../db.js';

let viewMode = 'grid'; // 'grid' | 'table'
let filterBlock = 'all';
let filterStatus = 'all';
let searchQ = '';

export function render(ctx) {
  const { state } = ctx;
  const filtered = state.units.filter((u) => {
    if (filterBlock !== 'all' && u.blockId !== filterBlock) return false;
    const bal = getUnitBalance(u.id);
    if (filterStatus === 'borclu' && bal.balance <= 0.01) return false;
    if (filterStatus === 'gecikmis' && bal.overdue <= 0.01) return false;
    if (filterStatus === 'borcsuz' && bal.balance > 0.01) return false;
    if (filterStatus === 'bos' && u.status !== 'Boş') return false;
    if (filterStatus === 'kiraci' && u.status !== 'Kiracı') return false;
    if (searchQ) {
      const owner = getUnitOwner(u);
      const tenant = getUnitTenant(u);
      const blk = getBlock(u.blockId);
      const hay = `${blk?.name} ${u.doorNo} ${u.type} ${owner?.fullName} ${owner?.phone} ${tenant?.fullName} ${tenant?.phone}`;
      if (!trIncludes(hay, searchQ)) return false;
    }
    return true;
  });

  const totalUnits = state.units.length;
  const totalShare = state.units.reduce((s, u) => s + Number(u.shareNum || 0), 0);
  const occupiedCount = state.units.filter((u) => u.status !== 'Boş').length;
  const debtorCount = state.units.filter((u) => getUnitBalance(u.id).balance > 0.01).length;

  return `
    <div class="kpi-grid kpi-grid-4">
      <div class="kpi-card compact">
        <span class="kpi-label">Toplam Blok / Bölüm</span>
        <div class="kpi-value tabular">${state.blocks.length} / ${totalUnits}</div>
      </div>
      <div class="kpi-card compact">
        <span class="kpi-label">Doluluk Oranı</span>
        <div class="kpi-value tabular text-success">%${totalUnits ? ((occupiedCount / totalUnits) * 100).toFixed(0) : 0}</div>
      </div>
      <div class="kpi-card compact">
        <span class="kpi-label">Borçlu Bölüm</span>
        <div class="kpi-value tabular text-danger">${debtorCount} daire</div>
      </div>
      <div class="kpi-card compact">
        <span class="kpi-label">Toplam Arsa Payı</span>
        <div class="kpi-value tabular">${totalShare}</div>
      </div>
    </div>

    <div class="card toolbar-card">
      <div class="toolbar">
        <div class="toolbar-left">
          <div class="input-icon">
            ${icon('search', 15)}
            <input type="text" id="unitSearch" class="input" placeholder="Daire no, malik, kiracı, tel ara…" value="${esc(searchQ)}" />
          </div>
          <select id="unitBlockFilter" class="input">
            <option value="all">Tüm Bloklar</option>
            ${state.blocks.map((b) => `<option value="${esc(b.id)}" ${filterBlock === b.id ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}
          </select>
          <select id="unitStatusFilter" class="input">
            <option value="all" ${filterStatus === 'all' ? 'selected' : ''}>Tüm Durumlar</option>
            <option value="borclu" ${filterStatus === 'borclu' ? 'selected' : ''}>Borçlu Daireler</option>
            <option value="gecikmis" ${filterStatus === 'gecikmis' ? 'selected' : ''}>Vadesi Geçenler</option>
            <option value="borcsuz" ${filterStatus === 'borcsuz' ? 'selected' : ''}>Borçsuz Daireler</option>
            <option value="kiraci" ${filterStatus === 'kiraci' ? 'selected' : ''}>Kiracı Oturanlar</option>
            <option value="bos" ${filterStatus === 'bos' ? 'selected' : ''}>Boş Daireler</option>
          </select>
        </div>
        <div class="toolbar-right">
          <div class="segmented">
            <button type="button" class="${viewMode === 'grid' ? 'active' : ''}" data-unit-view="grid" title="Kart görünümü">${icon('grid', 15)}</button>
            <button type="button" class="${viewMode === 'table' ? 'active' : ''}" data-unit-view="table" title="Liste görünümü">${icon('list', 15)}</button>
          </div>
          <button class="btn btn-secondary btn-sm" id="btnUnitExport">${icon('download', 15)} CSV</button>
          <button class="btn btn-secondary btn-sm" id="btnAddBlock">${icon('building', 15)} Bloklar</button>
          <button class="btn btn-primary btn-sm" id="btnAddUnit">${icon('plus', 15)} Yeni Bölüm</button>
        </div>
      </div>
    </div>

    ${viewMode === 'grid' ? renderGrid(state, filtered) : renderTable(filtered)}
  `;
}

function renderGrid(state, units) {
  const blockIds = filterBlock === 'all'
    ? state.blocks.map((b) => b.id)
    : [filterBlock];

  const sections = blockIds.map((bId) => {
    const blk = getBlock(bId);
    if (!blk) return '';
    const list = units
      .filter((u) => u.blockId === bId)
      .sort((a, b) => a.floor - b.floor || String(a.doorNo).localeCompare(String(b.doorNo), 'tr-TR', { numeric: true }));
    if (!list.length) return '';

    const blkDebt = list.reduce((s, u) => s + getUnitBalance(u.id).balance, 0);

    return `
      <section class="block-section">
        <div class="block-header">
          <div class="block-title">
            <span class="block-swatch" style="background:${esc(blk.color)}"></span>
            <h3>${esc(blk.name)}</h3>
            <span class="badge badge-neutral">${list.length} bölüm</span>
            <span class="muted">• ${blk.floors} kat • Temsilci: ${esc(blk.representative || '-')}</span>
          </div>
          <div class="block-stat tabular">
            Blok Alacağı: <strong class="${blkDebt > 0 ? 'text-danger' : 'text-success'}">${esc(fmtMoney(blkDebt, false))}</strong>
          </div>
        </div>
        <div class="unit-grid">
          ${list.map((u) => {
            const owner = getUnitOwner(u);
            const tenant = getUnitTenant(u);
            const bal = getUnitBalance(u.id);
            const cls = bal.overdue > 0.01 ? 'is-overdue' : bal.balance > 0.01 ? 'is-pending' : u.status === 'Boş' ? 'is-empty' : 'is-clear';
            return `
              <div class="unit-card ${cls}" data-open-unit="${esc(u.id)}">
                <div class="unit-card-top">
                  <div>
                    <strong class="unit-door">Daire ${esc(u.doorNo)}</strong>
                    <span class="unit-sub">${esc(u.type)} • ${u.grossM2} m² • Kat ${u.floor}</span>
                  </div>
                  <span class="badge ${u.status === 'Boş' ? 'badge-info' : u.status === 'Kiracı' ? 'badge-purple' : 'badge-neutral'}">${esc(u.status)}</span>
                </div>
                <div class="unit-people">
                  <div><small>Malik:</small> ${esc(owner?.fullName || '-')}</div>
                  ${tenant ? `<div><small>Kiracı:</small> ${esc(tenant.fullName)}</div>` : ''}
                </div>
                <div class="unit-card-foot">
                  <div class="unit-share muted">Pay: ${u.shareNum}/${u.shareDenom}</div>
                  <div class="unit-bal tabular ${bal.overdue > 0.01 ? 'text-danger' : bal.balance > 0.01 ? 'text-warning' : 'text-success'}">
                    ${bal.balance > 0.01 ? fmtMoney(bal.balance, false) : 'Borçsuz'}
                  </div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </section>
    `;
  }).join('');

  return sections || '<div class="card empty-state">Filtreye uygun bağımsız bölüm bulunamadı.</div>';
}

function renderTable(units) {
  return `
    <div class="card">
      <div class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th>Bölüm</th><th>Tip / Kat</th><th>m²</th><th>Arsa Payı</th>
              <th>Malik</th><th>Kiracı</th><th class="text-right">Standart Aidat</th>
              <th class="text-right">Bakiye</th><th class="text-right">İşlem</th>
            </tr>
          </thead>
          <tbody>
            ${units.length ? units.map((u) => {
              const owner = getUnitOwner(u);
              const tenant = getUnitTenant(u);
              const bal = getUnitBalance(u.id);
              return `
                <tr>
                  <td><button class="link-btn" data-open-unit="${esc(u.id)}">${esc(getUnitLabel(u))}</button></td>
                  <td>${esc(u.type)} • Kat ${u.floor}</td>
                  <td class="tabular">${u.grossM2} / ${u.netM2}</td>
                  <td class="tabular">${u.shareNum}/${u.shareDenom}</td>
                  <td>${esc(owner?.fullName || '-')}</td>
                  <td>${esc(tenant?.fullName || '-')}</td>
                  <td class="text-right tabular">${esc(fmtMoney(u.monthlyFeeOverride || 0, false))}</td>
                  <td class="text-right tabular fw-700 ${bal.overdue > 0.01 ? 'text-danger' : bal.balance > 0.01 ? 'text-warning' : 'text-success'}">
                    ${bal.balance > 0.01 ? fmtMoney(bal.balance, false) : '₺0'}
                  </td>
                  <td class="text-right nowrap">
                    <button class="icon-btn-sm" data-open-unit="${esc(u.id)}" title="Detay / Ekstre">${icon('eye', 14)}</button>
                    <button class="icon-btn-sm text-primary" data-pay-unit="${esc(u.id)}" title="Tahsilat Al">${icon('banknote', 14)}</button>
                    <button class="icon-btn-sm" data-edit-unit="${esc(u.id)}" title="Düzenle">${icon('edit', 14)}</button>
                  </td>
                </tr>
              `;
            }).join('') : '<tr><td colspan="9" class="empty-cell">Kayıt bulunamadı.</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

export function bind(el, ctx) {
  el.querySelector('#unitSearch')?.addEventListener('input', (e) => {
    searchQ = e.target.value;
    ctx.refreshKeepFocus('#unitSearch');
  });
  el.querySelector('#unitBlockFilter')?.addEventListener('change', (e) => {
    filterBlock = e.target.value;
    ctx.refresh();
  });
  el.querySelector('#unitStatusFilter')?.addEventListener('change', (e) => {
    filterStatus = e.target.value;
    ctx.refresh();
  });
  el.querySelectorAll('[data-unit-view]').forEach((b) => {
    b.addEventListener('click', () => {
      viewMode = b.dataset.unitView;
      ctx.refresh();
    });
  });
  el.querySelector('#btnAddUnit')?.addEventListener('click', () => openUnitModal(ctx, null));
  el.querySelector('#btnAddBlock')?.addEventListener('click', () => openBlocksModal(ctx));
  el.querySelector('#btnUnitExport')?.addEventListener('click', () => {
    exportCsv(
      `bagimsiz-bolumler-${todayISO()}.csv`,
      ['Blok', 'Kapı No', 'Kat', 'Tip', 'Brüt m2', 'Net m2', 'Arsa Payı', 'Durum', 'Malik', 'Malik Tel', 'Kiracı', 'Kiracı Tel', 'Standart Aidat', 'Güncel Borç', 'Gecikmiş Borç'],
      ctx.state.units.map((u) => {
        const blk = getBlock(u.blockId);
        const owner = getUnitOwner(u);
        const tenant = getUnitTenant(u);
        const bal = getUnitBalance(u.id);
        return [
          blk?.name || '', u.doorNo, u.floor, u.type, u.grossM2, u.netM2,
          `${u.shareNum}/${u.shareDenom}`, u.status,
          owner?.fullName || '', owner?.phone || '', tenant?.fullName || '', tenant?.phone || '',
          u.monthlyFeeOverride || 0, bal.balance, bal.overdue,
        ];
      })
    );
    ctx.toast('Bölüm listesi CSV olarak indirildi.', 'success');
  });
  el.querySelectorAll('[data-edit-unit]').forEach((b) => {
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      openUnitModal(ctx, b.dataset.editUnit);
    });
  });
  el.querySelectorAll('[data-pay-unit]').forEach((b) => {
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      ctx.openQuickPayment(b.dataset.payUnit);
    });
  });
}

export function openUnitDetailDrawer(ctx, unitId) {
  const unit = ctx.state.units.find((u) => u.id === unitId);
  if (!unit) return;
  const blk = getBlock(unit.blockId);
  const owner = getUnitOwner(unit);
  const tenant = getUnitTenant(unit);
  const primary = getUnitPrimaryResident(unit);
  const bal = getUnitBalance(unitId);
  const ledger = getUnitLedger(unitId);
  const vehicles = ctx.state.vehicles.filter((v) => v.unitId === unitId);
  const tickets = ctx.state.tickets.filter((t) => t.unitId === unitId);
  const history = ctx.state.residentHistory.filter((h) => h.unitId === unitId);

  const waMsg = `Sayın ${primary?.fullName || 'Sakinimiz'}, ${ctx.state.settings.siteName} ${getUnitLabel(unit)} cari bakiyeniz ${fmtMoney(bal.balance)} (vadesi geçen: ${fmtMoney(bal.overdue)}). Banka IBAN: ${ctx.state.settings.iban}`;

  ctx.openDrawer({
    title: `${blk?.name || ''} — Daire ${unit.doorNo}`,
    subtitle: `${unit.type} • Kat ${unit.floor} • ${unit.grossM2} m² brüt • Arsa payı ${unit.shareNum}/${unit.shareDenom}`,
    wide: true,
    body: `
      <div class="drawer-kpis">
        <div class="mini-kpi"><span>Toplam Tahakkuk</span><strong class="tabular">${esc(fmtMoney(bal.totalAccrued, false))}</strong></div>
        <div class="mini-kpi"><span>Toplam Tahsilat</span><strong class="tabular text-success">${esc(fmtMoney(bal.totalPaid, false))}</strong></div>
        <div class="mini-kpi"><span>Güncel Borç</span><strong class="tabular ${bal.balance > 0 ? 'text-danger' : 'text-success'}">${esc(fmtMoney(bal.balance, false))}</strong></div>
        <div class="mini-kpi"><span>Gecikmiş</span><strong class="tabular text-warning">${esc(fmtMoney(bal.overdue, false))}</strong></div>
      </div>

      <div class="drawer-actions">
        <button class="btn btn-primary btn-sm" id="drwPay">${icon('banknote', 15)} Tahsilat Al</button>
        <button class="btn btn-secondary btn-sm" id="drwEdit">${icon('edit', 15)} Bölüm Düzenle</button>
        <button class="btn btn-secondary btn-sm" id="drwTransfer">${icon('userPlus', 15)} Malik/Kiracı Değiştir</button>
        <a class="btn btn-secondary btn-sm" href="${esc(whatsappUrl(primary?.phone, waMsg))}" target="_blank" rel="noopener">${icon('message', 15)} WhatsApp</a>
        <button class="btn btn-secondary btn-sm" id="drwPrint">${icon('printer', 15)} A4 Ekstre</button>
      </div>

      <div class="drawer-section">
        <h4>Sakin Bilgileri</h4>
        <div class="info-grid">
          <div class="info-box">
            <small>Kat Maliki (Ev Sahibi)</small>
            <strong>${esc(owner?.fullName || 'Tanımlanmadı')}</strong>
            <div>${esc(owner?.phone || '-')}</div>
            <div class="muted">${esc(owner?.email || '')}</div>
          </div>
          <div class="info-box">
            <small>Kiracı</small>
            <strong>${esc(tenant?.fullName || (unit.status === 'Boş' ? 'Daire Boş' : 'Malik Oturuyor'))}</strong>
            <div>${esc(tenant?.phone || '')}</div>
            <div class="muted">${tenant?.moveInDate ? 'Giriş: ' + fmtDate(tenant.moveInDate) : ''}</div>
          </div>
        </div>
        ${vehicles.length ? `<div class="tag-row mt-2">${vehicles.map((v) => `<span class="chip">${icon('car', 13)} ${esc(v.plate)} (${esc(v.parkingSpot || '-')})</span>`).join('')}</div>` : ''}
        ${unit.exemptFuel ? '<div class="chip chip-info mt-2">Yakıt / Isıtma muafiyeti aktif</div>' : ''}
        ${unit.notes ? `<p class="muted mt-2">${esc(unit.notes)}</p>` : ''}
      </div>

      <div class="drawer-section">
        <h4>Yürüyen Bakiyeli Cari Ekstre (${ledger.length} hareket)</h4>
        <div class="table-wrap max-h-320">
          <table class="table table-sm">
            <thead>
              <tr><th>Tarih</th><th>Tür</th><th>Açıklama</th><th class="text-right">Borç</th><th class="text-right">Alacak</th><th class="text-right">Bakiye</th></tr>
            </thead>
            <tbody>
              ${ledger.length ? ledger.slice().reverse().map((row) => `
                <tr>
                  <td class="tabular">${esc(fmtDate(row.date))}</td>
                  <td><span class="badge ${row.kind === 'Tahsilat' ? 'badge-success' : 'badge-neutral'}">${esc(row.kind)}</span></td>
                  <td><div class="fw-600">${esc(row.title)}</div><div class="muted small">${esc(row.detail)}</div></td>
                  <td class="text-right tabular">${row.debit ? fmtMoney(row.debit, false) : '-'}</td>
                  <td class="text-right tabular text-success">${row.credit ? fmtMoney(row.credit, false) : '-'}</td>
                  <td class="text-right tabular fw-700 ${row.runningBalance > 0 ? 'text-danger' : 'text-success'}">${fmtMoney(row.runningBalance, false)}</td>
                </tr>
              `).join('') : '<tr><td colspan="6" class="empty-cell">Henüz cari hareket yok.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>

      ${tickets.length ? `
        <div class="drawer-section">
          <h4>Arıza / Talepler (${tickets.length})</h4>
          ${tickets.map((t) => `<div class="list-tile"><div class="list-tile-main"><strong>${esc(t.code)} — ${esc(t.title)}</strong><div class="list-tile-sub">${esc(t.status)} • ${esc(t.priority)}</div></div></div>`).join('')}
        </div>
      ` : ''}

      ${history.length ? `
        <div class="drawer-section">
          <h4>Önceki Malik / Kiracı Geçmişi</h4>
          ${history.map((h) => `<div class="list-tile"><div class="list-tile-main"><strong>${esc(h.residentName)} (${esc(h.role)})</strong><div class="list-tile-sub">${esc(fmtDate(h.moveInDate))} → ${esc(fmtDate(h.moveOutDate))} • Çıkış bakiyesi: ${esc(fmtMoney(h.exitBalance, false))}</div></div></div>`).join('')}
        </div>
      ` : ''}
    `,
    onBind: (drw) => {
      drw.querySelector('#drwPay')?.addEventListener('click', () => {
        ctx.closeDrawer();
        ctx.openQuickPayment(unitId);
      });
      drw.querySelector('#drwEdit')?.addEventListener('click', () => openUnitModal(ctx, unitId, () => openUnitDetailDrawer(ctx, unitId)));
      drw.querySelector('#drwTransfer')?.addEventListener('click', () => openTransferModal(ctx, unitId));
      drw.querySelector('#drwPrint')?.addEventListener('click', () => {
        ctx.printHtml(`
          <div class="print-sheet">
            <div class="print-head">
              <div><h2>${esc(ctx.state.settings.siteName)}</h2><p>${esc(ctx.state.settings.address)} • ${esc(ctx.state.settings.district)}/${esc(ctx.state.settings.city)}</p></div>
              <div class="text-right"><strong>DAİRE CARİ EKSTRESİ</strong><p>Tarih: ${esc(fmtDate(todayISO()))}</p></div>
            </div>
            <div class="print-meta-grid">
              <div><strong>Bölüm:</strong> ${esc(getUnitLabel(unit))} (${esc(unit.type)}, ${unit.grossM2} m²)</div>
              <div><strong>Arsa Payı:</strong> ${unit.shareNum}/${unit.shareDenom}</div>
              <div><strong>Kat Maliki:</strong> ${esc(owner?.fullName || '-')} (${esc(owner?.phone || '-')})</div>
              <div><strong>Kiracı:</strong> ${esc(tenant?.fullName || '-')}</div>
            </div>
            <table class="print-table">
              <thead><tr><th>Tarih</th><th>Tür</th><th>Açıklama</th><th class="text-right">Borç</th><th class="text-right">Alacak</th><th class="text-right">Bakiye</th></tr></thead>
              <tbody>
                ${ledger.map((r) => `<tr><td>${esc(fmtDate(r.date))}</td><td>${esc(r.kind)}</td><td>${esc(r.title)} ${esc(r.detail)}</td><td class="text-right">${r.debit ? fmtMoney(r.debit) : '-'}</td><td class="text-right">${r.credit ? fmtMoney(r.credit) : '-'}</td><td class="text-right">${fmtMoney(r.runningBalance)}</td></tr>`).join('')}
              </tbody>
            </table>
            <div class="print-totals">
              <div>Toplam Tahakkuk: <strong>${fmtMoney(bal.totalAccrued)}</strong></div>
              <div>Toplam Tahsilat: <strong>${fmtMoney(bal.totalPaid)}</strong></div>
              <div>Güncel Bakiye: <strong>${fmtMoney(bal.balance)}</strong></div>
            </div>
            <p class="print-foot">Banka IBAN: ${esc(ctx.state.settings.iban)} — ${esc(ctx.state.settings.accountHolder)}</p>
          </div>
        `);
      });
    },
  });
}

function openTransferModal(ctx, unitId) {
  const unit = ctx.state.units.find((u) => u.id === unitId);
  ctx.openModal({
    title: `Malik / Kiracı Değişikliği (${getUnitLabel(unit)})`,
    body: `
      <form id="transferForm" class="form-grid">
        <div class="field"><label>Değişecek Rol</label>
          <select name="role" class="input"><option value="Kiracı">Kiracı</option><option value="Malik">Kat Maliki (Satış / Devir)</option></select>
        </div>
        <div class="field"><label>İşlem Tarihi</label><input type="date" name="moveDate" class="input" value="${todayISO()}" required /></div>
        <div class="field col-2"><label>Yeni Kişi Ad Soyad (Boş bırakılırsa çıkış yapılır)</label><input name="fullName" class="input" placeholder="Örn. Ayşe Yılmaz" /></div>
        <div class="field"><label>Telefon</label><input name="phone" class="input" placeholder="05xx xxx xx xx" /></div>
        <div class="field"><label>E-posta</label><input name="email" type="email" class="input" placeholder="ornek@mail.com" /></div>
        <div class="field col-2"><label>Çıkış / Devir Notu</label><input name="exitNote" class="input" placeholder="Depozito, sayaç devir notu vb." /></div>
      </form>
    `,
    footer: `<button class="btn btn-secondary" data-modal-close>Vazgeç</button><button class="btn btn-primary" id="saveTransfer">Kaydet &amp; Geçmişe İşle</button>`,
    onBind: (m) => {
      m.querySelector('#saveTransfer').addEventListener('click', () => {
        const fd = new FormData(m.querySelector('#transferForm'));
        transferUnitResident({
          unitId,
          role: fd.get('role'),
          moveDate: fd.get('moveDate'),
          exitNote: fd.get('exitNote'),
          newResident: fd.get('fullName')?.trim()
            ? { fullName: fd.get('fullName'), phone: fd.get('phone'), email: fd.get('email') }
            : null,
        });
        ctx.closeModal();
        ctx.toast('Sakin kaydı ve taşınma geçmişi güncellendi.', 'success');
        openUnitDetailDrawer(ctx, unitId);
      });
    },
  });
}

function openUnitModal(ctx, unitId, onDone) {
  const isEdit = Boolean(unitId);
  const existing = isEdit ? ctx.state.units.find((u) => u.id === unitId) : {};
  const owner = existing?.ownerId ? ctx.state.residents.find((r) => r.id === existing.ownerId) : null;

  ctx.openModal({
    title: isEdit ? `Bölüm Düzenle (${getUnitLabel(existing)})` : 'Yeni Bağımsız Bölüm Ekle',
    size: 'lg',
    body: `
      <form id="unitForm" class="form-grid">
        <div class="field"><label>Blok *</label>
          <select name="blockId" class="input" required>
            ${ctx.state.blocks.map((b) => `<option value="${esc(b.id)}" ${existing.blockId === b.id ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}
          </select>
        </div>
        <div class="field"><label>Kapı / Daire No *</label><input name="doorNo" class="input" value="${esc(existing.doorNo || '')}" required placeholder="Örn. 9 veya Dük-3" /></div>
        <div class="field"><label>Kat</label><input name="floor" type="number" class="input" value="${existing.floor ?? 1}" /></div>
        <div class="field"><label>Tip</label>
          <select name="type" class="input">
            ${['1+1', '2+1', '3+1', '4+1', 'Dubleks', 'Dükkan', 'Depo'].map((t) => `<option value="${t}" ${existing.type === t ? 'selected' : ''}>${t}</option>`).join('')}
          </select>
        </div>
        <div class="field"><label>Brüt m²</label><input name="grossM2" type="number" class="input" value="${existing.grossM2 ?? 110}" /></div>
        <div class="field"><label>Net m²</label><input name="netM2" type="number" class="input" value="${existing.netM2 ?? 95}" /></div>
        <div class="field"><label>Arsa Payı (Pay)</label><input name="shareNum" type="number" class="input" value="${existing.shareNum ?? 100}" /></div>
        <div class="field"><label>Arsa Payı (Payda)</label><input name="shareDenom" type="number" class="input" value="${existing.shareDenom ?? 2450}" /></div>
        <div class="field"><label>Standart Aidat (₺)</label><input name="monthlyFeeOverride" type="number" step="0.01" class="input" value="${existing.monthlyFeeOverride ?? ctx.state.settings.defaultMonthlyFee}" /></div>
        <div class="field"><label>Durum</label>
          <select name="status" class="input">
            ${['Malik', 'Kiracı', 'Boş'].map((s) => `<option value="${s}" ${existing.status === s ? 'selected' : ''}>${s}</option>`).join('')}
          </select>
        </div>
        ${!isEdit ? `
          <div class="field"><label>Kat Maliki Ad Soyad</label><input name="ownerName" class="input" placeholder="İsteğe bağlı" /></div>
          <div class="field"><label>Malik Telefon</label><input name="ownerPhone" class="input" placeholder="05xx xxx xx xx" /></div>
        ` : ''}
        <div class="field col-2 inline-checks">
          <label class="checkbox"><input type="checkbox" name="exemptFuel" ${existing.exemptFuel ? 'checked' : ''} /> Merkezi yakıttan muaf</label>
          <label class="checkbox"><input type="checkbox" name="exemptElevator" ${existing.exemptElevator ? 'checked' : ''} /> Asansörden muaf</label>
        </div>
        <div class="field col-2"><label>Notlar</label><textarea name="notes" class="input" rows="2">${esc(existing.notes || '')}</textarea></div>
      </form>
      ${isEdit && owner ? `<div class="muted small mt-2">Mevcut Malik: ${esc(owner.fullName)} — Malik/Kiracı değiştirmek için detay panelindeki "Malik/Kiracı Değiştir" butonunu kullanın.</div>` : ''}
    `,
    footer: `
      ${isEdit ? `<button class="btn btn-danger-soft mr-auto" id="btnDelUnit">${icon('trash', 15)} Sil</button>` : ''}
      <button class="btn btn-secondary" data-modal-close>Vazgeç</button>
      <button class="btn btn-primary" id="btnSaveUnit">Kaydet</button>
    `,
    onBind: (m) => {
      m.querySelector('#btnSaveUnit').addEventListener('click', () => {
        const fd = new FormData(m.querySelector('#unitForm'));
        const doorNo = String(fd.get('doorNo') || '').trim();
        if (!doorNo) return ctx.toast('Kapı numarası zorunludur.', 'error');
        let ownerId = existing.ownerId || '';
        if (!isEdit && fd.get('ownerName')?.trim()) {
          const newOwner = upsertRecord('residents', {
            fullName: String(fd.get('ownerName')).trim(),
            role: 'Malik',
            phone: String(fd.get('ownerPhone') || ''),
            email: '',
            unitIds: [],
            moveInDate: todayISO(),
            status: 'Aktif',
            kvkkConsent: true,
            smsOptIn: true,
          }, { silent: true });
          ownerId = newOwner.id;
        }
        const saved = upsertRecord('units', {
          ...existing,
          blockId: fd.get('blockId'),
          doorNo,
          floor: num(fd.get('floor'), 0),
          type: fd.get('type'),
          grossM2: num(fd.get('grossM2'), 100),
          netM2: num(fd.get('netM2'), 85),
          shareNum: num(fd.get('shareNum'), 100),
          shareDenom: num(fd.get('shareDenom'), 2450),
          monthlyFeeOverride: num(fd.get('monthlyFeeOverride'), 0),
          status: fd.get('status'),
          ownerId,
          exemptFuel: fd.get('exemptFuel') === 'on',
          exemptElevator: fd.get('exemptElevator') === 'on',
          notes: fd.get('notes'),
        }, { audit: `${isEdit ? 'Güncellendi' : 'Eklendi'}: Daire ${doorNo}` });

        if (!isEdit && ownerId) {
          const o = ctx.state.residents.find((r) => r.id === ownerId);
          if (o) upsertRecord('residents', { ...o, unitIds: [saved.id] }, { silent: true });
        }
        ctx.closeModal();
        ctx.toast('Bağımsız bölüm kaydedildi.', 'success');
        if (onDone) onDone();
      });

      m.querySelector('#btnDelUnit')?.addEventListener('click', () => {
        ctx.confirm(`Daire ${existing.doorNo} silinsin mi? Bağlı tahakkuk kayıtları etkilenebilir.`, () => {
          deleteRecord('units', existing.id, { audit: `Daire ${existing.doorNo} silindi.` });
          ctx.closeModal();
          ctx.closeDrawer();
          ctx.toast('Bölüm silindi.', 'info');
        });
      });
    },
  });
}

function openBlocksModal(ctx) {
  ctx.openModal({
    title: 'Blok Yönetimi',
    size: 'lg',
    body: `
      <div class="table-wrap mb-3">
        <table class="table table-sm">
          <thead><tr><th>Blok</th><th>Kat</th><th>Asansör</th><th>Isıtma</th><th>Blok Temsilcisi</th><th class="text-right">Bölüm</th><th class="text-right">Sil</th></tr></thead>
          <tbody>
            ${ctx.state.blocks.map((b) => {
              const cnt = ctx.state.units.filter((u) => u.blockId === b.id).length;
              return `<tr>
                <td><span class="dot-inline" style="background:${esc(b.color)}"></span><strong>${esc(b.name)}</strong></td>
                <td>${b.floors}</td><td>${b.elevators}</td><td>${esc(b.heatingType || '-')}</td><td>${esc(b.representative || '-')}</td>
                <td class="text-right tabular">${cnt}</td>
                <td class="text-right">${cnt === 0 ? `<button class="icon-btn-sm text-danger" data-del-blk="${esc(b.id)}">${icon('trash', 14)}</button>` : '<span class="muted small">Dolu</span>'}</td>
              </tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>
      <h4 class="mb-2">Yeni Blok Ekle</h4>
      <form id="blkForm" class="form-grid">
        <div class="field"><label>Blok Adı *</label><input name="name" class="input" placeholder="Örn. D Blok" required /></div>
        <div class="field"><label>Kat Sayısı</label><input name="floors" type="number" class="input" value="5" /></div>
        <div class="field"><label>Asansör</label><input name="elevators" type="number" class="input" value="1" /></div>
        <div class="field"><label>Blok Temsilcisi</label><input name="representative" class="input" /></div>
        <div class="field"><label>Isıtma Tipi</label><input name="heatingType" class="input" value="Merkezi (Payölçer)" /></div>
        <div class="field"><label>Renk</label><input name="color" type="color" class="input" value="#0284c7" /></div>
      </form>
    `,
    footer: `<button class="btn btn-secondary" data-modal-close>Kapat</button><button class="btn btn-primary" id="saveBlk">Blok Ekle</button>`,
    onBind: (m) => {
      m.querySelector('#saveBlk').addEventListener('click', () => {
        const fd = new FormData(m.querySelector('#blkForm'));
        const name = String(fd.get('name') || '').trim();
        if (!name) return ctx.toast('Blok adı girin.', 'error');
        upsertRecord('blocks', {
          name,
          floors: num(fd.get('floors'), 4),
          elevators: num(fd.get('elevators'), 1),
          heatingType: fd.get('heatingType'),
          representative: fd.get('representative'),
          color: fd.get('color') || '#1d4ed8',
        }, { audit: `Yeni blok eklendi: ${name}` });
        ctx.toast(`${name} eklendi.`, 'success');
        openBlocksModal(ctx);
      });
      m.querySelectorAll('[data-del-blk]').forEach((btn) => {
        btn.addEventListener('click', () => {
          deleteRecord('blocks', btn.dataset.delBlk, { audit: 'Blok silindi' });
          openBlocksModal(ctx);
        });
      });
    },
  });
}
