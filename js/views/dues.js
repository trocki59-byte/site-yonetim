// SiteDefter — Aidat & Tahakkuk Yönetimi (Toplu KMK dağıtım + Gecikme Tazminatı)

import { icon } from '../icons.js';
import {
  esc, fmtMoney, fmtPeriod, fmtDate, currentPeriod, todayISO,
  DUE_TYPES, num, trIncludes, exportCsv, whatsappUrl,
} from '../utils.js';
import {
  getUnitLabel, getUnitPrimaryResident, getDueRemaining, isDueOverdue,
  calculateBulkDuesPreview, commitBulkDues, previewLateFees, applyLateFees,
  upsertRecord, deleteRecord,
} from '../db.js';

let filterPeriod = currentPeriod();
let filterBlock = 'all';
let filterType = 'all';
let filterStatus = 'all';
let searchQ = '';

export function render(ctx) {
  const { state } = ctx;
  const periods = Array.from(new Set([
    currentPeriod(),
    ...state.dues.map((d) => d.period),
  ])).sort().reverse();

  const today = todayISO();
  const rows = state.dues.filter((d) => {
    if (filterPeriod !== 'all' && d.period !== filterPeriod) return false;
    if (filterBlock !== 'all' && d.blockId !== filterBlock) return false;
    if (filterType !== 'all' && d.type !== filterType) return false;
    const overdue = isDueOverdue(d, today);
    if (filterStatus === 'odendi' && d.status !== 'Ödendi') return false;
    if (filterStatus === 'acik' && getDueRemaining(d) <= 0.004) return false;
    if (filterStatus === 'gecikti' && !overdue) return false;
    if (filterStatus === 'kismi' && d.status !== 'Kısmi') return false;
    if (searchQ) {
      const res = getUnitPrimaryResident(state.units.find((u) => u.id === d.unitId));
      const hay = `${getUnitLabel(d.unitId)} ${res?.fullName || ''} ${d.description || ''} ${d.type}`;
      if (!trIncludes(hay, searchQ)) return false;
    }
    return true;
  }).sort((a, b) => String(b.period).localeCompare(String(a.period)) || getUnitLabel(a.unitId).localeCompare(getUnitLabel(b.unitId), 'tr-TR', { numeric: true }));

  const totalAmt = rows.reduce((s, d) => s + Number(d.amount || 0), 0);
  const totalPaid = rows.reduce((s, d) => s + Number(d.paidAmount || 0), 0);
  const totalRem = Math.max(0, totalAmt - totalPaid);
  const lateCandidates = previewLateFees(state.settings.lateFeeRateMonthly);

  return `
    <div class="kpi-grid kpi-grid-4">
      <div class="kpi-card compact">
        <span class="kpi-label">Seçili Liste Tahakkuk</span>
        <div class="kpi-value tabular">${esc(fmtMoney(totalAmt, false))}</div>
        <div class="kpi-meta">${rows.length} kayıt</div>
      </div>
      <div class="kpi-card compact">
        <span class="kpi-label">Tahsil Edilen</span>
        <div class="kpi-value tabular text-success">${esc(fmtMoney(totalPaid, false))}</div>
        <div class="kpi-meta">%${totalAmt > 0 ? ((totalPaid / totalAmt) * 100).toFixed(1) : 0} başarı</div>
      </div>
      <div class="kpi-card compact">
        <span class="kpi-label">Kalan Alacak</span>
        <div class="kpi-value tabular text-danger">${esc(fmtMoney(totalRem, false))}</div>
      </div>
      <div class="kpi-card compact">
        <span class="kpi-label">Gecikme Tazminatı Adayı</span>
        <div class="kpi-value tabular text-warning">${lateCandidates.length} kalem</div>
        <div class="kpi-meta">KMK Md. 20 (%${state.settings.lateFeeRateMonthly}/ay)</div>
      </div>
    </div>

    <div class="card toolbar-card">
      <div class="toolbar">
        <div class="toolbar-left">
          <div class="input-icon">
            ${icon('search', 15)}
            <input type="text" id="dueSearch" class="input" placeholder="Daire, sakin veya açıklama…" value="${esc(searchQ)}" />
          </div>
          <select id="duePeriod" class="input">
            <option value="all" ${filterPeriod === 'all' ? 'selected' : ''}>Tüm Dönemler</option>
            ${periods.map((p) => `<option value="${esc(p)}" ${filterPeriod === p ? 'selected' : ''}>${esc(fmtPeriod(p))}</option>`).join('')}
          </select>
          <select id="dueBlock" class="input">
            <option value="all">Tüm Bloklar</option>
            ${state.blocks.map((b) => `<option value="${esc(b.id)}" ${filterBlock === b.id ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}
          </select>
          <select id="dueType" class="input">
            <option value="all">Tüm Türler</option>
            ${DUE_TYPES.map((t) => `<option value="${t}" ${filterType === t ? 'selected' : ''}>${t}</option>`).join('')}
          </select>
          <select id="dueStatus" class="input">
            <option value="all" ${filterStatus === 'all' ? 'selected' : ''}>Tüm Durumlar</option>
            <option value="acik" ${filterStatus === 'acik' ? 'selected' : ''}>Açık (Ödenmemiş)</option>
            <option value="gecikti" ${filterStatus === 'gecikti' ? 'selected' : ''}>Vadesi Geçti</option>
            <option value="kismi" ${filterStatus === 'kismi' ? 'selected' : ''}>Kısmi Ödendi</option>
            <option value="odendi" ${filterStatus === 'odendi' ? 'selected' : ''}>Ödendi</option>
          </select>
        </div>
        <div class="toolbar-right">
          <button class="btn btn-secondary btn-sm" id="btnLateFees">${icon('percent', 15)} Gecikme Tazminatı</button>
          <button class="btn btn-secondary btn-sm" id="btnDueCsv">${icon('download', 15)} CSV</button>
          <button class="btn btn-secondary btn-sm" id="btnDuePrint">${icon('printer', 15)} Yazdır</button>
          <button class="btn btn-secondary btn-sm" id="btnSingleDue">${icon('plus', 15)} Tekli Borç</button>
          <button class="btn btn-primary btn-sm" id="btnBulkDues">${icon('sparkles', 15)} Toplu Tahakkuk</button>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th>Dönem</th><th>Daire</th><th>Sakin</th><th>Tür</th><th>Son Ödeme</th>
              <th class="text-right">Tutar</th><th class="text-right">Ödenen</th><th class="text-right">Kalan</th>
              <th>Durum</th><th class="text-right">İşlem</th>
            </tr>
          </thead>
          <tbody>
            ${rows.length ? rows.map((d) => {
              const rem = getDueRemaining(d);
              const overdue = isDueOverdue(d, today);
              const res = getUnitPrimaryResident(state.units.find((u) => u.id === d.unitId));
              const badgeCls = d.status === 'Ödendi' ? 'badge-success' : overdue ? 'badge-danger' : d.status === 'Kısmi' ? 'badge-warning' : 'badge-neutral';
              const badgeTxt = d.status === 'Ödendi' ? 'Ödendi' : overdue ? 'Gecikti' : d.status;
              const wa = `Sayın ${res?.fullName || 'Sakinimiz'}, ${getUnitLabel(d.unitId)} için ${fmtPeriod(d.period)} ${d.type} kalan tutarınız ${fmtMoney(rem)}. Son ödeme: ${fmtDate(d.dueDate)}. IBAN: ${state.settings.iban}`;
              return `
                <tr>
                  <td class="tabular">${esc(fmtPeriod(d.period, true))}</td>
                  <td><button class="link-btn" data-open-unit="${esc(d.unitId)}">${esc(getUnitLabel(d.unitId))}</button></td>
                  <td>${esc(res?.fullName || '-')}</td>
                  <td><span class="badge badge-info">${esc(d.type)}</span></td>
                  <td class="tabular ${overdue ? 'text-danger fw-600' : ''}">${esc(fmtDate(d.dueDate))}</td>
                  <td class="text-right tabular">${esc(fmtMoney(d.amount, false))}</td>
                  <td class="text-right tabular text-success">${esc(fmtMoney(d.paidAmount, false))}</td>
                  <td class="text-right tabular fw-700 ${rem > 0 ? 'text-danger' : 'text-muted'}">${esc(fmtMoney(rem, false))}</td>
                  <td><span class="badge ${badgeCls}">${esc(badgeTxt)}</span></td>
                  <td class="text-right nowrap">
                    ${rem > 0.01 ? `<a class="icon-btn-sm" href="${esc(whatsappUrl(res?.phone, wa))}" target="_blank" rel="noopener" title="WhatsApp hatırlatma">${icon('message', 14)}</a>` : ''}
                    ${rem > 0.01 ? `<button class="icon-btn-sm text-primary" data-pay-due-unit="${esc(d.unitId)}" title="Tahsilat al">${icon('banknote', 14)}</button>` : ''}
                    ${d.paidAmount <= 0.01 ? `<button class="icon-btn-sm text-danger" data-del-due="${esc(d.id)}" title="Sil">${icon('trash', 14)}</button>` : ''}
                  </td>
                </tr>
              `;
            }).join('') : '<tr><td colspan="10" class="empty-cell">Seçilen kriterlere uygun tahakkuk kaydı bulunamadı.</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

export function bind(el, ctx) {
  el.querySelector('#dueSearch')?.addEventListener('input', (e) => { searchQ = e.target.value; ctx.refreshKeepFocus('#dueSearch'); });
  el.querySelector('#duePeriod')?.addEventListener('change', (e) => { filterPeriod = e.target.value; ctx.refresh(); });
  el.querySelector('#dueBlock')?.addEventListener('change', (e) => { filterBlock = e.target.value; ctx.refresh(); });
  el.querySelector('#dueType')?.addEventListener('change', (e) => { filterType = e.target.value; ctx.refresh(); });
  el.querySelector('#dueStatus')?.addEventListener('change', (e) => { filterStatus = e.target.value; ctx.refresh(); });

  el.querySelector('#btnBulkDues')?.addEventListener('click', () => openBulkDuesModal(ctx));
  el.querySelector('#btnSingleDue')?.addEventListener('click', () => openSingleDueModal(ctx));
  el.querySelector('#btnLateFees')?.addEventListener('click', () => openLateFeesModal(ctx));
  el.querySelector('#btnDueCsv')?.addEventListener('click', () => {
    exportCsv(
      `aidat-tahakkuk-${filterPeriod}.csv`,
      ['Dönem', 'Daire', 'Tür', 'Açıklama', 'Son Ödeme', 'Tutar', 'Ödenen', 'Kalan', 'Durum'],
      ctx.state.dues
        .filter((d) => filterPeriod === 'all' || d.period === filterPeriod)
        .map((d) => [d.period, getUnitLabel(d.unitId), d.type, d.description, d.dueDate, d.amount, d.paidAmount, getDueRemaining(d), d.status])
    );
    ctx.toast('Tahakkuk listesi CSV indirildi.', 'success');
  });
  el.querySelector('#btnDuePrint')?.addEventListener('click', () => {
    const list = ctx.state.dues.filter((d) => (filterPeriod === 'all' || d.period === filterPeriod) && (filterBlock === 'all' || d.blockId === filterBlock));
    const sum = list.reduce((s, d) => s + Number(d.amount || 0), 0);
    const paid = list.reduce((s, d) => s + Number(d.paidAmount || 0), 0);
    ctx.printHtml(`
      <div class="print-sheet">
        <div class="print-head">
          <div><h2>${esc(ctx.state.settings.siteName)}</h2><p>Dönem Aidat &amp; Tahakkuk Çizelgesi</p></div>
          <div class="text-right"><strong>${esc(filterPeriod === 'all' ? 'Tüm Dönemler' : fmtPeriod(filterPeriod))}</strong><p>${esc(fmtDate(todayISO()))}</p></div>
        </div>
        <table class="print-table">
          <thead><tr><th>Daire</th><th>Sakin</th><th>Tür</th><th>Vade</th><th class="text-right">Tutar</th><th class="text-right">Ödenen</th><th class="text-right">Kalan</th><th>Durum</th></tr></thead>
          <tbody>
            ${list.map((d) => {
              const r = getUnitPrimaryResident(ctx.state.units.find((u) => u.id === d.unitId));
              return `<tr><td>${esc(getUnitLabel(d.unitId))}</td><td>${esc(r?.fullName || '-')}</td><td>${esc(d.type)}</td><td>${esc(fmtDate(d.dueDate))}</td><td class="text-right">${fmtMoney(d.amount)}</td><td class="text-right">${fmtMoney(d.paidAmount)}</td><td class="text-right">${fmtMoney(getDueRemaining(d))}</td><td>${esc(d.status)}</td></tr>`;
            }).join('')}
          </tbody>
        </table>
        <div class="print-totals"><div>Toplam Tahakkuk: <strong>${fmtMoney(sum)}</strong></div><div>Ödenen: <strong>${fmtMoney(paid)}</strong></div><div>Kalan: <strong>${fmtMoney(sum - paid)}</strong></div></div>
      </div>
    `);
  });

  el.querySelectorAll('[data-pay-due-unit]').forEach((b) => b.addEventListener('click', () => ctx.openQuickPayment(b.dataset.payDueUnit)));
  el.querySelectorAll('[data-del-due]').forEach((b) => {
    b.addEventListener('click', () => {
      ctx.confirm('Bu tahakkuk kaydı silinsin mi?', () => {
        deleteRecord('dues', b.dataset.delDue, { audit: 'Tahakkuk kaydı silindi.' });
        ctx.toast('Tahakkuk silindi.', 'info');
      });
    });
  });
}

export function openBulkDuesModal(ctx) {
  let previewRows = [];
  const defaultP = currentPeriod();
  const dueDay = String(ctx.state.settings.dueDay || 10).padStart(2, '0');

  ctx.openModal({
    title: 'Toplu Aidat & Tahakkuk Sihirbazı (KMK Uyumlu)',
    size: 'xl',
    body: `
      <form id="bulkForm" class="form-grid form-grid-3">
        <div class="field"><label>Dönem (YYYY-AA)</label><input type="month" name="period" class="input" value="${defaultP}" required /></div>
        <div class="field"><label>Tahakkuk Türü</label>
          <select name="type" class="input">${DUE_TYPES.filter((t) => t !== 'Gecikme Tazminatı').map((t) => `<option value="${t}">${t}</option>`).join('')}</select>
        </div>
        <div class="field"><label>Son Ödeme Tarihi</label><input type="date" name="dueDate" class="input" value="${defaultP}-${dueDay}" required /></div>
        <div class="field"><label>Dağıtım Yöntemi</label>
          <select name="method" id="bulkMethod" class="input">
            <option value="unit_override">Daire Kartındaki Standart Aidat</option>
            <option value="equal">Eşit Dağıtım (Daire başı sabit tutar)</option>
            <option value="share">Arsa Payına Göre Dağıt (Toplam bütçe)</option>
            <option value="m2">Brüt m² Alanına Göre Dağıt (Toplam bütçe)</option>
          </select>
        </div>
        <div class="field"><label>Tutar / Toplam Bütçe (₺)</label><input type="number" step="0.01" name="amountInput" id="bulkAmount" class="input" value="${ctx.state.settings.defaultMonthlyFee}" /></div>
        <div class="field"><label>Blok Kapsamı</label>
          <select name="blockScope" class="input">
            <option value="all">Tüm Site (${ctx.state.units.length} bölüm)</option>
            ${ctx.state.blocks.map((b) => `<option value="${esc(b.id)}">${esc(b.name)}</option>`).join('')}
          </select>
        </div>
        <div class="field col-2"><label>Açıklama</label><input name="description" class="input" placeholder="Örn. Aralık 2026 işletme aidatı" /></div>
        <div class="field inline-checks" style="align-items:flex-end">
          <label class="checkbox"><input type="checkbox" name="skipExisting" checked /> Mükerrerleri atla</label>
          <label class="checkbox"><input type="checkbox" name="exemptCommercial" /> Dükkanları hariç tut</label>
        </div>
      </form>
      <div class="mt-3 flex-between">
        <button type="button" class="btn btn-secondary btn-sm" id="btnPreviewBulk">${icon('eye', 15)} Dağıtımı Önizle</button>
        <div id="bulkSummary" class="muted"></div>
      </div>
      <div id="bulkPreviewBox" class="mt-2 table-wrap max-h-300"></div>
    `,
    footer: `<button class="btn btn-secondary" data-modal-close>Vazgeç</button><button class="btn btn-primary" id="btnCommitBulk" disabled>${icon('check', 15)} Tahakkukları Oluştur</button>`,
    onBind: (m) => {
      const runPreview = () => {
        const fd = new FormData(m.querySelector('#bulkForm'));
        const method = fd.get('method');
        const val = num(fd.get('amountInput'), 0);
        const period = fd.get('period');
        const type = fd.get('type');
        previewRows = calculateBulkDuesPreview({
          period,
          type,
          method,
          totalBudget: val,
          fixedAmount: val,
          blockIds: [fd.get('blockScope')],
          skipExisting: fd.get('skipExisting') === 'on',
          exemptCommercial: fd.get('exemptCommercial') === 'on',
          description: fd.get('description') || `${fmtPeriod(period)} ${type}`,
          dueDate: fd.get('dueDate'),
        });
        const active = previewRows.filter((r) => !r.exists && r.amount > 0);
        const total = active.reduce((s, r) => s + r.amount, 0);
        m.querySelector('#bulkSummary').innerHTML = `Oluşturulacak: <strong>${active.length}</strong> daire • Toplam: <strong class="text-primary">${fmtMoney(total)}</strong> (${previewRows.length - active.length} atlandı)`;
        m.querySelector('#bulkPreviewBox').innerHTML = `
          <table class="table table-sm">
            <thead><tr><th>Daire</th><th>Tip / m²</th><th>Arsa Payı</th><th class="text-right">Tutar</th><th>Durum</th></tr></thead>
            <tbody>
              ${previewRows.map((r) => `
                <tr class="${r.exists ? 'row-muted' : ''}">
                  <td>${esc(getUnitLabel(r.unit))}</td>
                  <td>${esc(r.unit.type)} • ${r.unit.grossM2} m²</td>
                  <td class="tabular">${r.unit.shareNum}/${r.unit.shareDenom}</td>
                  <td class="text-right tabular fw-600">${fmtMoney(r.amount)}</td>
                  <td>${r.exists ? '<span class="badge badge-warning">Zaten Var</span>' : '<span class="badge badge-success">Oluşturulacak</span>'}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        `;
        m.querySelector('#btnCommitBulk').disabled = active.length === 0;
      };
      m.querySelector('#btnPreviewBulk').addEventListener('click', runPreview);
      m.querySelector('#bulkForm').addEventListener('change', runPreview);
      runPreview();

      m.querySelector('#btnCommitBulk').addEventListener('click', () => {
        const count = commitBulkDues(previewRows);
        filterPeriod = m.querySelector('[name="period"]').value;
        ctx.closeModal();
        ctx.toast(`${count} bağımsız bölüme tahakkuk oluşturuldu.`, 'success');
      });
    },
  });
}

function openSingleDueModal(ctx) {
  ctx.openModal({
    title: 'Tekli Borçlandırma Ekle',
    body: `
      <form id="sDueForm" class="form-grid">
        <div class="field"><label>Daire *</label>
          <select name="unitId" class="input" required>
            ${ctx.state.units.map((u) => `<option value="${esc(u.id)}">${esc(getUnitLabel(u))}</option>`).join('')}
          </select>
        </div>
        <div class="field"><label>Tür</label>
          <select name="type" class="input">${DUE_TYPES.map((t) => `<option value="${t}">${t}</option>`).join('')}</select>
        </div>
        <div class="field"><label>Dönem</label><input type="month" name="period" class="input" value="${currentPeriod()}" required /></div>
        <div class="field"><label>Son Ödeme</label><input type="date" name="dueDate" class="input" value="${todayISO()}" required /></div>
        <div class="field"><label>Tutar (₺) *</label><input type="number" step="0.01" name="amount" class="input" required /></div>
        <div class="field col-2"><label>Açıklama</label><input name="description" class="input" placeholder="Örn. Ortak alan hasar tazmini / kart ücreti" /></div>
      </form>
    `,
    footer: `<button class="btn btn-secondary" data-modal-close>Vazgeç</button><button class="btn btn-primary" id="saveSDue">Borçlandır</button>`,
    onBind: (m) => {
      m.querySelector('#saveSDue').addEventListener('click', () => {
        const fd = new FormData(m.querySelector('#sDueForm'));
        const unitId = fd.get('unitId');
        const amount = num(fd.get('amount'), 0);
        if (amount <= 0) return ctx.toast('Geçerli tutar girin.', 'error');
        const unit = ctx.state.units.find((u) => u.id === unitId);
        upsertRecord('dues', {
          unitId,
          blockId: unit.blockId,
          period: fd.get('period'),
          type: fd.get('type'),
          description: fd.get('description') || fd.get('type'),
          amount,
          paidAmount: 0,
          dueDate: fd.get('dueDate'),
          status: 'Bekliyor',
          createdAt: new Date().toISOString(),
        }, { audit: `${getUnitLabel(unit)} için ${fmtMoney(amount)} tekli borç eklendi.` });
        ctx.closeModal();
        ctx.toast('Borç kaydı eklendi.', 'success');
      });
    },
  });
}

function openLateFeesModal(ctx) {
  let rate = Number(ctx.state.settings.lateFeeRateMonthly || 5);
  let candidates = previewLateFees(rate);

  ctx.openModal({
    title: 'KMK Md. 20 Gecikme Tazminatı Hesaplayıcı',
    size: 'lg',
    body: `
      <div class="alert-banner is-info mb-3">
        ${icon('info', 16)}
        <div class="alert-banner-body">
          <strong>Kat Mülkiyeti Kanunu Md. 20:</strong>
          <span>Vadesi geçen aidat borçlarına günlük/aylık gecikme tazminatı hesaplayarak toplu tahakkuk ettirebilirsiniz.</span>
        </div>
      </div>
      <div class="flex-between mb-2">
        <div class="flex gap-2" style="align-items:center">
          <label class="fw-600">Aylık Oran (%):</label>
          <input type="number" step="0.5" min="0.5" max="15" id="lfRate" class="input" style="width:90px" value="${rate}" />
          <button class="btn btn-secondary btn-sm" id="lfRecalc">Yeniden Hesapla</button>
        </div>
        <div id="lfTotal" class="fw-700 text-warning"></div>
      </div>
      <div id="lfTable" class="table-wrap max-h-300"></div>
    `,
    footer: `<button class="btn btn-secondary" data-modal-close>Vazgeç</button><button class="btn btn-primary" id="lfApply">Tazminatları Uygula</button>`,
    onBind: (m) => {
      const renderList = () => {
        candidates = previewLateFees(rate);
        const total = candidates.reduce((s, c) => s + c.fee, 0);
        m.querySelector('#lfTotal').textContent = `${candidates.length} kalem • Toplam: ${fmtMoney(total)}`;
        m.querySelector('#lfApply').disabled = candidates.length === 0;
        m.querySelector('#lfTable').innerHTML = candidates.length ? `
          <table class="table table-sm">
            <thead><tr><th>Daire</th><th>Kaynak Borç</th><th>Gecikme</th><th class="text-right">Kalan</th><th class="text-right">Tazminat</th></tr></thead>
            <tbody>
              ${candidates.map((c) => `
                <tr>
                  <td>${esc(getUnitLabel(c.due.unitId))}</td>
                  <td>${esc(fmtPeriod(c.due.period, true))} ${esc(c.due.type)}</td>
                  <td class="tabular text-danger">${c.days} gün</td>
                  <td class="text-right tabular">${fmtMoney(c.remaining)}</td>
                  <td class="text-right tabular fw-700 text-warning">${fmtMoney(c.fee)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        ` : '<div class="empty-inline">Bu ay için uygulanacak yeni gecikme tazminatı bulunmuyor.</div>';
      };
      m.querySelector('#lfRecalc').addEventListener('click', () => {
        rate = num(m.querySelector('#lfRate').value, 5);
        renderList();
      });
      renderList();
      m.querySelector('#lfApply').addEventListener('click', () => {
        const res = applyLateFees(candidates);
        ctx.closeModal();
        ctx.toast(`${res.count} kalem için toplam ${fmtMoney(res.total)} gecikme tazminatı eklendi.`, 'success');
      });
    },
  });
}
