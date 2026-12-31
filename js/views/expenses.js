// SiteDefter — Giderler, Faturalar & Tedarikçi Rehberi

import { icon } from '../icons.js';
import {
  esc, fmtMoney, fmtDate, todayISO, EXPENSE_CATEGORIES, num,
  trIncludes, exportCsv, compressImageFile,
} from '../utils.js';
import {
  getSupplier, getSupplierStats, getAccount, upsertRecord, deleteRecord, markExpensePaid,
} from '../db.js';
import { maybeUploadAttachment } from '../firebase.js';

let activeTab = 'expenses'; // 'expenses' | 'suppliers'
let filterCat = 'all';
let filterStatus = 'all';
let searchQ = '';

export function render(ctx) {
  const { state } = ctx;
  const totalPaid = state.expenses.filter((e) => e.status === 'Ödendi').reduce((s, e) => s + Number(e.amount || 0), 0);
  const totalPending = state.expenses.filter((e) => e.status !== 'Ödendi').reduce((s, e) => s + Number(e.amount || 0), 0);
  const fundDem = state.expenses.filter((e) => e.fundType === 'Demirbaş').reduce((s, e) => s + Number(e.amount || 0), 0);

  return `
    <div class="kpi-grid kpi-grid-4">
      <div class="kpi-card compact">
        <span class="kpi-label">Toplam Ödenen Gider</span>
        <div class="kpi-value tabular">${esc(fmtMoney(totalPaid, false))}</div>
      </div>
      <div class="kpi-card compact">
        <span class="kpi-label">Bekleyen Faturalar</span>
        <div class="kpi-value tabular text-warning">${esc(fmtMoney(totalPending, false))}</div>
      </div>
      <div class="kpi-card compact">
        <span class="kpi-label">Demirbaş / Yatırım</span>
        <div class="kpi-value tabular text-primary">${esc(fmtMoney(fundDem, false))}</div>
      </div>
      <div class="kpi-card compact">
        <span class="kpi-label">Kayıtlı Tedarikçi</span>
        <div class="kpi-value tabular">${state.suppliers.length} firma</div>
      </div>
    </div>

    <div class="tab-bar">
      <button class="tab-btn ${activeTab === 'expenses' ? 'active' : ''}" data-exp-tab="expenses">${icon('trendingDown', 15)} Giderler &amp; Faturalar (${state.expenses.length})</button>
      <button class="tab-btn ${activeTab === 'suppliers' ? 'active' : ''}" data-exp-tab="suppliers">${icon('users', 15)} Tedarikçiler &amp; Ustalar (${state.suppliers.length})</button>
    </div>

    ${activeTab === 'expenses' ? renderExpenses(state) : renderSuppliers(state)}
  `;
}

function renderExpenses(state) {
  const rows = state.expenses.filter((e) => {
    if (filterCat !== 'all' && e.category !== filterCat) return false;
    if (filterStatus !== 'all' && e.status !== filterStatus) return false;
    if (searchQ) {
      const sup = getSupplier(e.supplierId);
      if (!trIncludes(`${e.description} ${e.invoiceNo} ${e.category} ${sup?.name || ''}`, searchQ)) return false;
    }
    return true;
  }).sort((a, b) => String(b.date).localeCompare(String(a.date)));

  return `
    <div class="card toolbar-card">
      <div class="toolbar">
        <div class="toolbar-left">
          <div class="input-icon">
            ${icon('search', 15)}
            <input id="expSearch" class="input" placeholder="Açıklama, fatura no, firma ara…" value="${esc(searchQ)}" />
          </div>
          <select id="expCat" class="input">
            <option value="all">Tüm Kategoriler</option>
            ${EXPENSE_CATEGORIES.map((c) => `<option value="${c}" ${filterCat === c ? 'selected' : ''}>${c}</option>`).join('')}
          </select>
          <select id="expStatus" class="input">
            <option value="all">Tüm Durumlar</option>
            <option value="Ödendi" ${filterStatus === 'Ödendi' ? 'selected' : ''}>Ödendi</option>
            <option value="Bekliyor" ${filterStatus === 'Bekliyor' ? 'selected' : ''}>Ödeme Bekliyor</option>
          </select>
        </div>
        <div class="toolbar-right">
          <button class="btn btn-secondary btn-sm" id="btnExpCsv">${icon('download', 15)} CSV</button>
          <button class="btn btn-primary btn-sm" id="btnNewExp">${icon('plus', 15)} Gider / Fatura Ekle</button>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="table-wrap">
        <table class="table">
          <thead>
            <tr><th>Tarih</th><th>Kategori</th><th>Açıklama</th><th>Tedarikçi</th><th>Fon</th><th class="text-right">Tutar</th><th>Durum</th><th class="text-right">İşlem</th></tr>
          </thead>
          <tbody>
            ${rows.length ? rows.map((e) => {
              const sup = getSupplier(e.supplierId);
              const acc = getAccount(e.accountId);
              return `
                <tr>
                  <td class="tabular">${esc(fmtDate(e.date))}</td>
                  <td><span class="badge badge-neutral">${esc(e.category)}</span></td>
                  <td>
                    <div class="fw-600">${esc(e.description)}</div>
                    <div class="muted small">${esc(e.invoiceNo || '')} ${e.attachment ? '• Belge ekli' : ''}</div>
                  </td>
                  <td>${esc(sup?.name || '-')}</td>
                  <td><span class="badge ${e.fundType === 'Demirbaş' ? 'badge-purple' : 'badge-info'}">${esc(e.fundType || 'İşletme')}</span></td>
                  <td class="text-right tabular fw-700">${esc(fmtMoney(e.amount))}</td>
                  <td>
                    ${e.status === 'Ödendi'
                      ? `<span class="badge badge-success" title="${esc(acc?.name || '')}">Ödendi</span>`
                      : `<span class="badge badge-warning">Bekliyor</span>`}
                  </td>
                  <td class="text-right nowrap">
                    ${e.attachment ? `<button class="icon-btn-sm" data-view-att="${esc(e.id)}" title="Belgeyi gör">${icon('image', 14)}</button>` : ''}
                    ${e.status !== 'Ödendi' ? `<button class="icon-btn-sm text-success" data-pay-exp="${esc(e.id)}" title="Ödeme yap">${icon('checkCircle', 14)}</button>` : ''}
                    <button class="icon-btn-sm" data-edit-exp="${esc(e.id)}" title="Düzenle">${icon('edit', 14)}</button>
                    <button class="icon-btn-sm text-danger" data-del-exp="${esc(e.id)}" title="Sil">${icon('trash', 14)}</button>
                  </td>
                </tr>
              `;
            }).join('') : '<tr><td colspan="8" class="empty-cell">Gider kaydı bulunamadı.</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function renderSuppliers(state) {
  return `
    <div class="card toolbar-card">
      <div class="toolbar">
        <div class="toolbar-left"><span class="muted">Asansör, temizlik, güvenlik, sigorta ve bakım firmalarınız</span></div>
        <div class="toolbar-right">
          <button class="btn btn-primary btn-sm" id="btnNewSup">${icon('plus', 15)} Tedarikçi Ekle</button>
        </div>
      </div>
    </div>
    <div class="card-grid-3">
      ${state.suppliers.map((s) => {
        const st = getSupplierStats(s.id);
        return `
          <div class="card entity-card">
            <div class="flex-between mb-2">
              <span class="badge badge-info">${esc(s.category)}</span>
              <div class="nowrap">
                <button class="icon-btn-sm" data-edit-sup="${esc(s.id)}">${icon('edit', 14)}</button>
                <button class="icon-btn-sm text-danger" data-del-sup="${esc(s.id)}">${icon('trash', 14)}</button>
              </div>
            </div>
            <h4>${esc(s.name)}</h4>
            <div class="muted small mb-2">Yetkili: ${esc(s.contactName || '-')} • ${esc(s.phone || '-')}</div>
            ${s.iban ? `<div class="mono small muted mb-2">${esc(s.iban)}</div>` : ''}
            <div class="entity-stats">
              <div><span>Ödenen</span><strong class="tabular text-success">${esc(fmtMoney(st.paid, false))}</strong></div>
              <div><span>Bekleyen</span><strong class="tabular text-warning">${esc(fmtMoney(st.pending, false))}</strong></div>
              <div><span>Sözleşme</span><strong class="tabular">${s.contractEnd ? esc(fmtDate(s.contractEnd)) : '-'}</strong></div>
            </div>
          </div>
        `;
      }).join('') || '<div class="empty-inline">Henüz tedarikçi eklenmedi.</div>'}
    </div>
  `;
}

export function bind(el, ctx) {
  el.querySelectorAll('[data-exp-tab]').forEach((b) => {
    b.addEventListener('click', () => { activeTab = b.dataset.expTab; ctx.refresh(); });
  });
  el.querySelector('#expSearch')?.addEventListener('input', (e) => { searchQ = e.target.value; ctx.refreshKeepFocus('#expSearch'); });
  el.querySelector('#expCat')?.addEventListener('change', (e) => { filterCat = e.target.value; ctx.refresh(); });
  el.querySelector('#expStatus')?.addEventListener('change', (e) => { filterStatus = e.target.value; ctx.refresh(); });
  el.querySelector('#btnNewExp')?.addEventListener('click', () => openExpenseModal(ctx, null));
  el.querySelector('#btnNewSup')?.addEventListener('click', () => openSupplierModal(ctx, null));
  el.querySelector('#btnExpCsv')?.addEventListener('click', () => {
    exportCsv(
      `giderler-${todayISO()}.csv`,
      ['Tarih', 'Kategori', 'Fon', 'Açıklama', 'Fatura No', 'Tedarikçi', 'Tutar', 'Durum', 'Ödeme Tarihi'],
      ctx.state.expenses.map((e) => [e.date, e.category, e.fundType, e.description, e.invoiceNo, getSupplier(e.supplierId)?.name || '', e.amount, e.status, e.paidDate])
    );
    ctx.toast('Gider raporu CSV indirildi.', 'success');
  });

  el.querySelectorAll('[data-edit-exp]').forEach((b) => b.addEventListener('click', () => openExpenseModal(ctx, b.dataset.editExp)));
  el.querySelectorAll('[data-del-exp]').forEach((b) => {
    b.addEventListener('click', () => ctx.confirm('Bu gider kaydı silinsin mi?', () => {
      deleteRecord('expenses', b.dataset.delExp, { audit: 'Gider kaydı silindi.' });
      ctx.toast('Gider silindi.', 'info');
    }));
  });
  el.querySelectorAll('[data-pay-exp]').forEach((b) => {
    b.addEventListener('click', () => {
      const exp = ctx.state.expenses.find((x) => x.id === b.dataset.payExp);
      if (!exp) return;
      ctx.openModal({
        title: 'Fatura / Gider Ödemesi',
        body: `
          <p class="mb-3"><strong>${esc(exp.description)}</strong> — <strong class="text-danger">${esc(fmtMoney(exp.amount))}</strong></p>
          <div class="field mb-2"><label>Ödeme Yapılacak Hesap</label>
            <select id="payExpAcc" class="input">
              ${ctx.state.accounts.map((a) => `<option value="${esc(a.id)}">${esc(a.name)} (${esc(a.type)})</option>`).join('')}
            </select>
          </div>
          <div class="field"><label>Ödeme Tarihi</label><input type="date" id="payExpDate" class="input" value="${todayISO()}" /></div>
        `,
        footer: `<button class="btn btn-secondary" data-modal-close>Vazgeç</button><button class="btn btn-primary" id="doPayExp">Ödemeyi Onayla</button>`,
        onBind: (m) => {
          m.querySelector('#doPayExp').addEventListener('click', () => {
            markExpensePaid(exp.id, m.querySelector('#payExpAcc').value, m.querySelector('#payExpDate').value);
            ctx.closeModal();
            ctx.toast('Gider ödendi ve hesap bakiyesi güncellendi.', 'success');
          });
        },
      });
    });
  });
  el.querySelectorAll('[data-view-att]').forEach((b) => {
    b.addEventListener('click', () => {
      const exp = ctx.state.expenses.find((x) => x.id === b.dataset.viewAtt);
      if (!exp?.attachment) return;
      ctx.openModal({
        title: `Fatura Belgesi — ${exp.invoiceNo || exp.description}`,
        size: 'lg',
        body: String(exp.attachment).startsWith('data:application/pdf')
          ? `<iframe src="${esc(exp.attachment)}" style="width:100%;height:70vh;border:0"></iframe>`
          : `<img src="${esc(exp.attachment)}" style="max-width:100%;border-radius:8px;margin:0 auto" alt="Belge" />`,
        footer: `<button class="btn btn-secondary" data-modal-close>Kapat</button>`,
      });
    });
  });

  el.querySelectorAll('[data-edit-sup]').forEach((b) => b.addEventListener('click', () => openSupplierModal(ctx, b.dataset.editSup)));
  el.querySelectorAll('[data-del-sup]').forEach((b) => {
    b.addEventListener('click', () => ctx.confirm('Tedarikçi silinsin mi?', () => {
      deleteRecord('suppliers', b.dataset.delSup, { audit: 'Tedarikçi silindi.' });
      ctx.toast('Tedarikçi silindi.', 'info');
    }));
  });
}

export function openExpenseModal(ctx, id = null) {
  const isEdit = Boolean(id);
  const existing = isEdit ? ctx.state.expenses.find((e) => e.id === id) : {};
  let attachmentData = existing.attachment || '';

  ctx.openModal({
    title: isEdit ? 'Gider / Fatura Düzenle' : 'Yeni Gider / Fatura Ekle',
    size: 'lg',
    body: `
      <form id="expForm" class="form-grid">
        <div class="field col-2"><label>Açıklama *</label><input name="description" class="input" value="${esc(existing.description || '')}" required placeholder="Örn. Aralık 2026 ortak alan elektrik faturası" /></div>
        <div class="field"><label>Kategori</label>
          <select name="category" class="input">${EXPENSE_CATEGORIES.map((c) => `<option value="${c}" ${existing.category === c ? 'selected' : ''}>${c}</option>`).join('')}</select>
        </div>
        <div class="field"><label>Fon Türü (KMK)</label>
          <select name="fundType" class="input">
            <option value="İşletme" ${existing.fundType !== 'Demirbaş' ? 'selected' : ''}>İşletme (Günlük Gider)</option>
            <option value="Demirbaş" ${existing.fundType === 'Demirbaş' ? 'selected' : ''}>Demirbaş / Yatırım</option>
          </select>
        </div>
        <div class="field"><label>Tutar (₺) *</label><input type="number" step="0.01" name="amount" class="input" value="${existing.amount || ''}" required /></div>
        <div class="field"><label>Fatura Tarihi</label><input type="date" name="date" class="input" value="${existing.date || todayISO()}" required /></div>
        <div class="field"><label>Tedarikçi / Firma</label>
          <select name="supplierId" class="input">
            <option value="">Seçilmedi</option>
            ${ctx.state.suppliers.map((s) => `<option value="${esc(s.id)}" ${existing.supplierId === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}
          </select>
        </div>
        <div class="field"><label>Fatura / Fiş No</label><input name="invoiceNo" class="input" value="${esc(existing.invoiceNo || '')}" /></div>
        <div class="field"><label>Durum</label>
          <select name="status" class="input">
            <option value="Ödendi" ${existing.status !== 'Bekliyor' ? 'selected' : ''}>Ödendi</option>
            <option value="Bekliyor" ${existing.status === 'Bekliyor' ? 'selected' : ''}>Ödeme Bekliyor</option>
          </select>
        </div>
        <div class="field"><label>Ödeme Hesabı</label>
          <select name="accountId" class="input">
            ${ctx.state.accounts.map((a) => `<option value="${esc(a.id)}" ${existing.accountId === a.id ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}
          </select>
        </div>
        <div class="field col-2"><label>Fatura / Fiş Görseli Ekle (Opsiyonel — Firebase Storage destekli)</label>
          <input type="file" id="expFileInput" class="input" accept="image/*,application/pdf" />
          <div id="expFileStatus" class="muted small mt-1">${attachmentData ? 'Mevcut belge ekli.' : ''}</div>
        </div>
        <div class="field col-2"><label>Not</label><textarea name="notes" class="input" rows="2">${esc(existing.notes || '')}</textarea></div>
      </form>
    `,
    footer: `<button class="btn btn-secondary" data-modal-close>Vazgeç</button><button class="btn btn-primary" id="saveExp">Kaydet</button>`,
    onBind: (m) => {
      m.querySelector('#expFileInput').addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
          m.querySelector('#expFileStatus').textContent = 'Görsel hazırlanıyor…';
          attachmentData = await compressImageFile(file, 960, 0.78);
          m.querySelector('#expFileStatus').textContent = `${file.name} eklendi.`;
        } catch (err) {
          m.querySelector('#expFileStatus').textContent = err.message;
        }
      });

      m.querySelector('#saveExp').addEventListener('click', async () => {
        const fd = new FormData(m.querySelector('#expForm'));
        const desc = String(fd.get('description') || '').trim();
        const amount = num(fd.get('amount'), 0);
        if (!desc || amount <= 0) return ctx.toast('Açıklama ve geçerli tutar zorunludur.', 'error');
        const tempId = existing.id || `exp_${Date.now().toString(36)}`;
        if (attachmentData && attachmentData.startsWith('data:')) {
          attachmentData = await maybeUploadAttachment('expenses', tempId, attachmentData);
        }
        const status = fd.get('status');
        upsertRecord('expenses', {
          ...existing,
          id: tempId,
          description: desc,
          category: fd.get('category'),
          fundType: fd.get('fundType'),
          amount,
          date: fd.get('date'),
          dueDate: fd.get('date'),
          supplierId: fd.get('supplierId'),
          invoiceNo: fd.get('invoiceNo'),
          status,
          accountId: status === 'Ödendi' ? fd.get('accountId') : '',
          paidDate: status === 'Ödendi' ? (existing.paidDate || fd.get('date')) : '',
          attachment: attachmentData,
          notes: fd.get('notes'),
        }, { audit: `${isEdit ? 'Gider güncellendi' : 'Gider eklendi'}: ${desc} (${fmtMoney(amount)})` });
        ctx.closeModal();
        ctx.toast('Gider kaydı kaydedildi.', 'success');
      });
    },
  });
}

function openSupplierModal(ctx, id = null) {
  const isEdit = Boolean(id);
  const s = isEdit ? ctx.state.suppliers.find((x) => x.id === id) : {};
  ctx.openModal({
    title: isEdit ? 'Tedarikçi Düzenle' : 'Yeni Tedarikçi / Usta Ekle',
    body: `
      <form id="supForm" class="form-grid">
        <div class="field col-2"><label>Firma / Usta Adı *</label><input name="name" class="input" value="${esc(s.name || '')}" required /></div>
        <div class="field"><label>Kategori</label>
          <select name="category" class="input">${EXPENSE_CATEGORIES.map((c) => `<option value="${c}" ${s.category === c ? 'selected' : ''}>${c}</option>`).join('')}</select>
        </div>
        <div class="field"><label>Yetkili Kişi</label><input name="contactName" class="input" value="${esc(s.contactName || '')}" /></div>
        <div class="field"><label>Telefon</label><input name="phone" class="input" value="${esc(s.phone || '')}" /></div>
        <div class="field"><label>E-posta</label><input name="email" class="input" value="${esc(s.email || '')}" /></div>
        <div class="field"><label>Vergi No</label><input name="taxNo" class="input" value="${esc(s.taxNo || '')}" /></div>
        <div class="field"><label>Sözleşme Bitiş</label><input type="date" name="contractEnd" class="input" value="${esc(s.contractEnd || '')}" /></div>
        <div class="field col-2"><label>IBAN</label><input name="iban" class="input mono" value="${esc(s.iban || '')}" /></div>
        <div class="field col-2"><label>Not</label><textarea name="notes" class="input" rows="2">${esc(s.notes || '')}</textarea></div>
      </form>
    `,
    footer: `<button class="btn btn-secondary" data-modal-close>Vazgeç</button><button class="btn btn-primary" id="saveSup">Kaydet</button>`,
    onBind: (m) => {
      m.querySelector('#saveSup').addEventListener('click', () => {
        const fd = new FormData(m.querySelector('#supForm'));
        const name = String(fd.get('name') || '').trim();
        if (!name) return ctx.toast('Firma adı zorunludur.', 'error');
        upsertRecord('suppliers', {
          ...s,
          name,
          category: fd.get('category'),
          contactName: fd.get('contactName'),
          phone: fd.get('phone'),
          email: fd.get('email'),
          taxNo: fd.get('taxNo'),
          iban: fd.get('iban'),
          contractEnd: fd.get('contractEnd'),
          notes: fd.get('notes'),
        }, { audit: `Tedarikçi kaydedildi: ${name}` });
        ctx.closeModal();
        ctx.toast('Tedarikçi kaydedildi.', 'success');
      });
    },
  });
}
