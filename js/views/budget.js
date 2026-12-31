// SiteDefter — İşletme Projesi & Yıllık Bütçe Planı (KMK Md. 37)

import { icon } from '../icons.js';
import { esc, fmtMoney, EXPENSE_CATEGORIES, num } from '../utils.js';
import { upsertRecord, deleteRecord } from '../db.js';

export function render(ctx) {
  const { state } = ctx;
  const year = new Date().getFullYear();
  const budgets = state.budgets.filter((b) => Number(b.year) === year);

  const enriched = budgets.map((b) => {
    const actual = state.expenses
      .filter((e) => String(e.date || '').startsWith(String(year)) && e.category === b.category && (b.fundType ? e.fundType === b.fundType : true))
      .reduce((s, e) => s + Number(e.amount || 0), 0);
    const pct = b.plannedAnnual > 0 ? (actual / b.plannedAnnual) * 100 : 0;
    return { ...b, actual, pct, diff: b.plannedAnnual - actual };
  });

  const totalPlan = enriched.reduce((s, b) => s + Number(b.plannedAnnual || 0), 0);
  const totalActual = enriched.reduce((s, b) => s + b.actual, 0);
  const unitCount = Math.max(1, state.units.length);
  const monthlyPerUnit = totalPlan / 12 / unitCount;
  const opPlan = enriched.filter((b) => b.fundType === 'İşletme').reduce((s, b) => s + Number(b.plannedAnnual || 0), 0);

  return `
    <div class="kpi-grid kpi-grid-4">
      <div class="kpi-card compact">
        <span class="kpi-label">${year} Yıllık Bütçe Hedefi</span>
        <div class="kpi-value tabular">${esc(fmtMoney(totalPlan, false))}</div>
        <div class="kpi-meta">İşletme: ${esc(fmtMoney(opPlan, false))}</div>
      </div>
      <div class="kpi-card compact">
        <span class="kpi-label">Gerçekleşen Harcama</span>
        <div class="kpi-value tabular">${esc(fmtMoney(totalActual, false))}</div>
        <div class="kpi-meta">%${totalPlan > 0 ? ((totalActual / totalPlan) * 100).toFixed(1) : 0} kullanım</div>
      </div>
      <div class="kpi-card compact">
        <span class="kpi-label">Kalan Bütçe Payı</span>
        <div class="kpi-value tabular ${totalPlan - totalActual >= 0 ? 'text-success' : 'text-danger'}">${esc(fmtMoney(totalPlan - totalActual, false))}</div>
      </div>
      <div class="kpi-card compact">
        <span class="kpi-label">Önerilen Ort. Aylık Aidat</span>
        <div class="kpi-value tabular text-primary">${esc(fmtMoney(monthlyPerUnit, false))}</div>
        <div class="kpi-meta">${unitCount} bağımsız bölüm bazında</div>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <div>
          <h3>${year} Yılı İşletme Projesi (Planlanan vs Gerçekleşen)</h3>
          <p class="card-sub">KMK Md. 37 kapsamında yıllık tahmini gelir-gider bütçesi ve sapma analizi</p>
        </div>
        <div class="flex gap-2">
          <button class="btn btn-secondary btn-sm" id="btnPrintBudget">${icon('printer', 15)} Yazdır</button>
          <button class="btn btn-primary btn-sm" id="btnAddBudget">${icon('plus', 15)} Bütçe Kalemi</button>
        </div>
      </div>
      <div class="table-wrap">
        <table class="table">
          <thead><tr><th>Kategori</th><th>Fon</th><th class="text-right">Yıllık Plan</th><th class="text-right">Aylık Ort.</th><th class="text-right">Gerçekleşen</th><th style="width:170px">Kullanım</th><th class="text-right">Kalan</th><th class="text-right">İşlem</th></tr></thead>
          <tbody>
            ${enriched.map((b) => `
              <tr>
                <td><div class="fw-600">${esc(b.category)}</div><div class="muted small">${esc(b.note || '')}</div></td>
                <td><span class="badge ${b.fundType === 'Demirbaş' ? 'badge-purple' : 'badge-info'}">${esc(b.fundType)}</span></td>
                <td class="text-right tabular fw-600">${esc(fmtMoney(b.plannedAnnual, false))}</td>
                <td class="text-right tabular muted">${esc(fmtMoney(b.plannedAnnual / 12, false))}</td>
                <td class="text-right tabular">${esc(fmtMoney(b.actual, false))}</td>
                <td>
                  <div class="progress-track"><div class="progress-fill" style="width:${Math.min(100, b.pct).toFixed(1)}%;background:${b.pct > 100 ? 'var(--danger)' : b.pct > 80 ? 'var(--warning)' : 'var(--success)'}"></div></div>
                  <div class="small muted mt-1 tabular">%${b.pct.toFixed(0)}</div>
                </td>
                <td class="text-right tabular fw-700 ${b.diff >= 0 ? 'text-success' : 'text-danger'}">${esc(fmtMoney(b.diff, false))}</td>
                <td class="text-right nowrap">
                  <button class="icon-btn-sm" data-edit-bgt="${esc(b.id)}">${icon('edit', 14)}</button>
                  <button class="icon-btn-sm text-danger" data-del-bgt="${esc(b.id)}">${icon('trash', 14)}</button>
                </td>
              </tr>
            `).join('') || '<tr><td colspan="8" class="empty-cell">Bütçe kalemi tanımlanmamış.</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

export function bind(el, ctx) {
  el.querySelector('#btnAddBudget')?.addEventListener('click', () => openBudgetModal(ctx, null));
  el.querySelectorAll('[data-edit-bgt]').forEach((b) => b.addEventListener('click', () => openBudgetModal(ctx, b.dataset.editBgt)));
  el.querySelectorAll('[data-del-bgt]').forEach((b) => b.addEventListener('click', () => ctx.confirm('Bütçe kalemi silinsin mi?', () => deleteRecord('budgets', b.dataset.delBgt))));
  el.querySelector('#btnPrintBudget')?.addEventListener('click', () => {
    const year = new Date().getFullYear();
    const list = ctx.state.budgets.filter((b) => Number(b.year) === year);
    const total = list.reduce((s, b) => s + Number(b.plannedAnnual || 0), 0);
    ctx.printHtml(`
      <div class="print-sheet">
        <div class="print-head"><div><h2>${esc(ctx.state.settings.siteName)}</h2><p>${year} Yılı İşletme Projesi (Tahmini Bütçe)</p></div><div class="text-right"><strong>KMK Md. 37</strong></div></div>
        <table class="print-table">
          <thead><tr><th>Kategori</th><th>Fon</th><th>Açıklama</th><th class="text-right">Yıllık Tahmin</th><th class="text-right">Aylık</th></tr></thead>
          <tbody>${list.map((b) => `<tr><td>${esc(b.category)}</td><td>${esc(b.fundType)}</td><td>${esc(b.note || '')}</td><td class="text-right">${fmtMoney(b.plannedAnnual)}</td><td class="text-right">${fmtMoney(b.plannedAnnual / 12)}</td></tr>`).join('')}</tbody>
        </table>
        <div class="print-totals"><div>Toplam Yıllık Bütçe: <strong>${fmtMoney(total)}</strong></div><div>Önerilen Daire Başı Aylık: <strong>${fmtMoney(total / 12 / Math.max(1, ctx.state.units.length))}</strong></div></div>
      </div>
    `);
  });
}

function openBudgetModal(ctx, id) {
  const b = id ? ctx.state.budgets.find((x) => x.id === id) : {};
  const year = new Date().getFullYear();
  ctx.openModal({
    title: id ? 'Bütçe Kalemi Düzenle' : 'Yeni Bütçe Kalemi',
    body: `
      <form id="bgtForm" class="form-grid">
        <div class="field"><label>Kategori</label><select name="category" class="input">${EXPENSE_CATEGORIES.map((c) => `<option ${b.category === c ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
        <div class="field"><label>Fon Türü</label><select name="fundType" class="input"><option value="İşletme" ${b.fundType !== 'Demirbaş' ? 'selected' : ''}>İşletme</option><option value="Demirbaş" ${b.fundType === 'Demirbaş' ? 'selected' : ''}>Demirbaş</option></select></div>
        <div class="field"><label>Yıl</label><input type="number" name="year" class="input" value="${b.year || year}" /></div>
        <div class="field"><label>Yıllık Planlanan (₺) *</label><input type="number" name="plannedAnnual" class="input" value="${b.plannedAnnual || ''}" required /></div>
        <div class="field col-2"><label>Not</label><input name="note" class="input" value="${esc(b.note || '')}" /></div>
      </form>
    `,
    footer: `<button class="btn btn-secondary" data-modal-close>Vazgeç</button><button class="btn btn-primary" id="saveBgt">Kaydet</button>`,
    onBind: (m) => {
      m.querySelector('#saveBgt').addEventListener('click', () => {
        const fd = new FormData(m.querySelector('#bgtForm'));
        const amt = num(fd.get('plannedAnnual'), 0);
        if (amt <= 0) return ctx.toast('Geçerli tutar girin.', 'error');
        upsertRecord('budgets', {
          ...b,
          year: num(fd.get('year'), year),
          category: fd.get('category'),
          fundType: fd.get('fundType'),
          plannedAnnual: amt,
          note: fd.get('note'),
        }, { audit: `Bütçe kalemi: ${fd.get('category')} (${fmtMoney(amt)})` });
        ctx.closeModal();
        ctx.toast('Bütçe kalemi kaydedildi.', 'success');
      });
    },
  });
}
