// SiteDefter — Raporlar, 12 Ay Aidat Çizelgesi, Borç Yaşlandırma & İhtarname Merkezi

import { icon } from '../icons.js';
import {
  esc, fmtMoney, fmtDate, todayISO, MONTHS_SHORT_TR, exportCsv, whatsappUrl,
} from '../utils.js';
import { getUnitLabel, getUnitPrimaryResident, getDueRemaining, getAgingReport, getUnitBalance } from '../db.js';

let activeTab = 'matrix'; // 'matrix' | 'aging' | 'summary'
let selectedYear = new Date().getFullYear();

export function render(ctx) {
  return `
    <div class="tab-bar">
      <button class="tab-btn ${activeTab === 'matrix' ? 'active' : ''}" data-rep-tab="matrix">${icon('grid', 15)} 12 Ay Aidat Takip Çizelgesi</button>
      <button class="tab-btn ${activeTab === 'aging' ? 'active' : ''}" data-rep-tab="aging">${icon('alert', 15)} Borç Yaşlandırma &amp; İhtarname</button>
      <button class="tab-btn ${activeTab === 'summary' ? 'active' : ''}" data-rep-tab="summary">${icon('barChart', 15)} İşletme Gelir–Gider Özeti</button>
    </div>
    ${activeTab === 'matrix' ? renderMatrix(ctx.state) : activeTab === 'aging' ? renderAging(ctx.state) : renderSummary(ctx.state)}
  `;
}

function renderMatrix(state) {
  const units = state.units.slice().sort((a, b) => getUnitLabel(a).localeCompare(getUnitLabel(b), 'tr-TR', { numeric: true }));
  const cellState = (unitId, monthIdx) => {
    const per = `${selectedYear}-${String(monthIdx + 1).padStart(2, '0')}`;
    const list = state.dues.filter((d) => d.unitId === unitId && d.period === per && d.type === 'Aidat');
    if (!list.length) return { cls: 'mx-none', txt: '—', title: 'Tahakkuk yok' };
    const amt = list.reduce((s, d) => s + Number(d.amount || 0), 0);
    const paid = list.reduce((s, d) => s + Number(d.paidAmount || 0), 0);
    const rem = Math.max(0, amt - paid);
    if (rem <= 0.01) return { cls: 'mx-paid', txt: '✓', title: `Ödendi: ${fmtMoney(paid, false)}` };
    if (paid > 0.01) return { cls: 'mx-part', txt: fmtMoney(rem, false).replace('₺', ''), title: `Kısmi • Kalan: ${fmtMoney(rem, false)}` };
    const overdue = list.some((d) => d.dueDate < todayISO());
    return { cls: overdue ? 'mx-late' : 'mx-wait', txt: fmtMoney(rem, false).replace('₺', ''), title: `${overdue ? 'Gecikmiş' : 'Bekliyor'}: ${fmtMoney(rem, false)}` };
  };

  return `
    <div class="card toolbar-card">
      <div class="toolbar">
        <div class="toolbar-left">
          <select id="repYear" class="input">
            ${[selectedYear - 1, selectedYear, selectedYear + 1].map((y) => `<option value="${y}" ${y === selectedYear ? 'selected' : ''}>${y} Yılı</option>`).join('')}
          </select>
          <span class="chip"><i class="mx-dot mx-paid"></i>Ödendi</span>
          <span class="chip"><i class="mx-dot mx-part"></i>Kısmi</span>
          <span class="chip"><i class="mx-dot mx-late"></i>Gecikmiş</span>
          <span class="chip"><i class="mx-dot mx-wait"></i>Bekliyor</span>
        </div>
        <div class="toolbar-right">
          <button class="btn btn-secondary btn-sm" id="btnMatrixCsv">${icon('download', 15)} CSV</button>
          <button class="btn btn-primary btn-sm" id="btnMatrixPrint">${icon('printer', 15)} A4 Yazdır</button>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="table-wrap">
        <table class="table table-matrix">
          <thead>
            <tr>
              <th class="sticky-col">Daire</th>
              ${MONTHS_SHORT_TR.map((m) => `<th class="text-center">${m}</th>`).join('')}
              <th class="text-right">Toplam Borç</th>
            </tr>
          </thead>
          <tbody>
            ${units.map((u) => {
              const bal = getUnitBalance(u.id).balance;
              return `
                <tr>
                  <td class="sticky-col"><button class="link-btn" data-open-unit="${esc(u.id)}">${esc(getUnitLabel(u))}</button></td>
                  ${MONTHS_SHORT_TR.map((_, i) => {
                    const c = cellState(u.id, i);
                    return `<td class="mx-cell ${c.cls}" title="${esc(c.title)}">${esc(c.txt)}</td>`;
                  }).join('')}
                  <td class="text-right tabular fw-700 ${bal > 0 ? 'text-danger' : 'text-success'}">${bal > 0 ? fmtMoney(bal, false) : '₺0'}</td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function renderAging(state) {
  const rows = getAgingReport();
  const sums = rows.reduce((s, r) => ({
    current: s.current + r.current,
    d1_30: s.d1_30 + r.d1_30,
    d31_60: s.d31_60 + r.d31_60,
    d61_90: s.d61_90 + r.d61_90,
    d90p: s.d90p + r.d90p,
    total: s.total + r.total,
  }), { current: 0, d1_30: 0, d31_60: 0, d61_90: 0, d90p: 0, total: 0 });

  return `
    <div class="kpi-grid kpi-grid-4">
      <div class="kpi-card compact"><span class="kpi-label">Vadesi Gelmemiş</span><div class="kpi-value tabular">${esc(fmtMoney(sums.current, false))}</div></div>
      <div class="kpi-card compact"><span class="kpi-label">1–30 Gün Gecikmiş</span><div class="kpi-value tabular text-warning">${esc(fmtMoney(sums.d1_30, false))}</div></div>
      <div class="kpi-card compact"><span class="kpi-label">31–90 Gün Gecikmiş</span><div class="kpi-value tabular text-danger">${esc(fmtMoney(sums.d31_60 + sums.d61_90, false))}</div></div>
      <div class="kpi-card compact"><span class="kpi-label">90+ Gün (İcra Riski)</span><div class="kpi-value tabular text-danger">${esc(fmtMoney(sums.d90p, false))}</div></div>
    </div>

    <div class="card">
      <div class="card-header">
        <div>
          <h3>Borç Yaşlandırma &amp; Hukuki İhtarname</h3>
          <p class="card-sub">${rows.length} borçlu daire • Toplam alacak: ${esc(fmtMoney(sums.total))}</p>
        </div>
        <button class="btn btn-secondary btn-sm" id="btnAgingCsv">${icon('download', 15)} CSV</button>
      </div>
      <div class="table-wrap">
        <table class="table">
          <thead><tr><th>Daire</th><th>Sakin</th><th class="text-right">Vadesiz</th><th class="text-right">1–30g</th><th class="text-right">31–60g</th><th class="text-right">61–90g</th><th class="text-right">90+g</th><th class="text-right">Toplam</th><th class="text-right">İşlem</th></tr></thead>
          <tbody>
            ${rows.map((r) => {
              const unit = state.units.find((u) => u.id === r.unitId);
              const res = getUnitPrimaryResident(unit);
              const wa = `Sayın ${res?.fullName || 'Sakinimiz'}, ${getUnitLabel(r.unitId)} gecikmiş aidat/gider borcunuz toplam ${fmtMoney(r.total)} (${r.oldestDays} gün). Lütfen ${state.settings.iban} hesabına yatırınız.`;
              return `
                <tr>
                  <td><button class="link-btn" data-open-unit="${esc(r.unitId)}">${esc(getUnitLabel(r.unitId))}</button></td>
                  <td>${esc(res?.fullName || '-')}</td>
                  <td class="text-right tabular">${r.current ? fmtMoney(r.current, false) : '-'}</td>
                  <td class="text-right tabular text-warning">${r.d1_30 ? fmtMoney(r.d1_30, false) : '-'}</td>
                  <td class="text-right tabular text-danger">${r.d31_60 ? fmtMoney(r.d31_60, false) : '-'}</td>
                  <td class="text-right tabular text-danger">${r.d61_90 ? fmtMoney(r.d61_90, false) : '-'}</td>
                  <td class="text-right tabular fw-700 text-danger">${r.d90p ? fmtMoney(r.d90p, false) : '-'}</td>
                  <td class="text-right tabular fw-700">${fmtMoney(r.total, false)}</td>
                  <td class="text-right nowrap">
                    <a class="icon-btn-sm" href="${esc(whatsappUrl(res?.phone, wa))}" target="_blank" rel="noopener" title="WhatsApp">${icon('message', 14)}</a>
                    <button class="btn btn-secondary btn-sm" data-notice-unit="${esc(r.unitId)}">${icon('fileText', 13)} İhtarname</button>
                  </td>
                </tr>
              `;
            }).join('') || '<tr><td colspan="9" class="empty-cell">Borçlu daire bulunmuyor.</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function renderSummary(state) {
  const yearStr = String(selectedYear);
  const totalAcc = state.dues.filter((d) => String(d.period).startsWith(yearStr)).reduce((s, d) => s + Number(d.amount || 0), 0);
  const totalCol = state.payments.filter((p) => p.status !== 'İptal' && String(p.date).startsWith(yearStr)).reduce((s, p) => s + Number(p.amount || 0), 0);
  const totalExp = state.expenses.filter((e) => String(e.date).startsWith(yearStr)).reduce((s, e) => s + Number(e.amount || 0), 0);
  const catMap = new Map();
  state.expenses.filter((e) => String(e.date).startsWith(yearStr)).forEach((e) => {
    catMap.set(e.category, (catMap.get(e.category) || 0) + Number(e.amount || 0));
  });
  const cats = Array.from(catMap.entries()).sort((a, b) => b[1] - a[1]);

  return `
    <div class="kpi-grid kpi-grid-4">
      <div class="kpi-card compact"><span class="kpi-label">${selectedYear} Toplam Tahakkuk</span><div class="kpi-value tabular">${esc(fmtMoney(totalAcc, false))}</div></div>
      <div class="kpi-card compact"><span class="kpi-label">${selectedYear} Fiili Tahsilat</span><div class="kpi-value tabular text-success">${esc(fmtMoney(totalCol, false))}</div></div>
      <div class="kpi-card compact"><span class="kpi-label">${selectedYear} Toplam Gider</span><div class="kpi-value tabular text-danger">${esc(fmtMoney(totalExp, false))}</div></div>
      <div class="kpi-card compact"><span class="kpi-label">Net Nakit Farkı</span><div class="kpi-value tabular ${totalCol - totalExp >= 0 ? 'text-success' : 'text-danger'}">${esc(fmtMoney(totalCol - totalExp, false))}</div></div>
    </div>

    <div class="card">
      <div class="card-header">
        <div><h3>${selectedYear} Kategori Bazlı Gider Özeti</h3></div>
        <button class="btn btn-primary btn-sm" id="btnSumPrint">${icon('printer', 15)} A4 Yazdır</button>
      </div>
      <div class="table-wrap">
        <table class="table">
          <thead><tr><th>Gider Kategorisi</th><th class="text-right">Toplam Tutar</th><th class="text-right">Pay (%)</th></tr></thead>
          <tbody>
            ${cats.map(([cat, amt]) => `<tr><td class="fw-600">${esc(cat)}</td><td class="text-right tabular">${fmtMoney(amt)}</td><td class="text-right tabular">${totalExp > 0 ? ((amt / totalExp) * 100).toFixed(1) : 0}%</td></tr>`).join('') || '<tr><td colspan="3" class="empty-cell">Kayıt yok.</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

export function bind(el, ctx) {
  el.querySelectorAll('[data-rep-tab]').forEach((b) => b.addEventListener('click', () => { activeTab = b.dataset.repTab; ctx.refresh(); }));
  el.querySelector('#repYear')?.addEventListener('change', (e) => { selectedYear = Number(e.target.value); ctx.refresh(); });

  el.querySelector('#btnMatrixCsv')?.addEventListener('click', () => {
    const units = ctx.state.units;
    exportCsv(
      `yillik-aidat-cizelgesi-${selectedYear}.csv`,
      ['Daire', ...MONTHS_SHORT_TR, 'Toplam Borç'],
      units.map((u) => {
        const cols = MONTHS_SHORT_TR.map((_, i) => {
          const per = `${selectedYear}-${String(i + 1).padStart(2, '0')}`;
          const list = ctx.state.dues.filter((d) => d.unitId === u.id && d.period === per && d.type === 'Aidat');
          if (!list.length) return '';
          const rem = list.reduce((s, d) => s + getDueRemaining(d), 0);
          return rem <= 0.01 ? 'Ödendi' : rem;
        });
        return [getUnitLabel(u), ...cols, getUnitBalance(u.id).balance];
      })
    );
    ctx.toast('Yıllık aidat çizelgesi CSV indirildi.', 'success');
  });

  el.querySelector('#btnMatrixPrint')?.addEventListener('click', () => {
    ctx.printHtml(`
      <div class="print-sheet landscape">
        <div class="print-head"><div><h2>${esc(ctx.state.settings.siteName)}</h2><p>${selectedYear} Yılı Aidat Takip Çizelgesi</p></div><div class="text-right"><strong>${esc(fmtDate(todayISO()))}</strong></div></div>
        <table class="print-table compact-print">
          <thead><tr><th>Daire</th>${MONTHS_SHORT_TR.map((m) => `<th class="text-center">${m}</th>`).join('')}<th class="text-right">Borç</th></tr></thead>
          <tbody>
            ${ctx.state.units.map((u) => `<tr><td>${esc(getUnitLabel(u))}</td>${MONTHS_SHORT_TR.map((_, i) => {
              const per = `${selectedYear}-${String(i + 1).padStart(2, '0')}`;
              const list = ctx.state.dues.filter((d) => d.unitId === u.id && d.period === per && d.type === 'Aidat');
              if (!list.length) return '<td class="text-center">-</td>';
              const rem = list.reduce((s, d) => s + getDueRemaining(d), 0);
              return `<td class="text-center">${rem <= 0.01 ? '✓' : Math.round(rem)}</td>`;
            }).join('')}<td class="text-right">${fmtMoney(getUnitBalance(u.id).balance, false)}</td></tr>`).join('')}
          </tbody>
        </table>
      </div>
    `);
  });

  el.querySelector('#btnAgingCsv')?.addEventListener('click', () => {
    exportCsv(
      `borc-yaslandirma-${todayISO()}.csv`,
      ['Daire', 'Sakin', 'Vadesiz', '1-30 Gün', '31-60 Gün', '61-90 Gün', '90+ Gün', 'Toplam Borç'],
      getAgingReport().map((r) => [getUnitLabel(r.unitId), getUnitPrimaryResident(ctx.state.units.find((u) => u.id === r.unitId))?.fullName || '', r.current, r.d1_30, r.d31_60, r.d61_90, r.d90p, r.total])
    );
    ctx.toast('Yaşlandırma raporu CSV indirildi.', 'success');
  });

  el.querySelectorAll('[data-notice-unit]').forEach((b) => {
    b.addEventListener('click', () => {
      const unitId = b.dataset.noticeUnit;
      const unit = ctx.state.units.find((u) => u.id === unitId);
      const res = getUnitPrimaryResident(unit);
      const openDues = ctx.state.dues.filter((d) => d.unitId === unitId && getDueRemaining(d) > 0.01);
      const total = openDues.reduce((s, d) => s + getDueRemaining(d), 0);
      const s = ctx.state.settings;
      ctx.printHtml(`
        <div class="print-sheet">
          <div class="print-head"><div><h2>${esc(s.siteName)} Yönetimi</h2><p>${esc(s.address)}, ${esc(s.district)}/${esc(s.city)}</p></div><div class="text-right"><strong>ÖDEME HATIRLATMA / İHTARNAME</strong><p>Tarih: ${esc(fmtDate(todayISO()))}</p></div></div>
          <p class="mt-3"><strong>Sayın ${esc(res?.fullName || 'Kat Maliki / Sakin')}</strong><br/>Bağımsız Bölüm: <strong>${esc(getUnitLabel(unit))}</strong></p>
          <p class="mt-2">634 sayılı Kat Mülkiyeti Kanunu'nun 20. maddesi uyarınca ortak gider ve aidat borcunuzun aşağıdaki dökümü itibarıyla vadesi geçmiş bulunmaktadır. Bu bildirimin tebliğinden itibaren <strong>7 (yedi) gün</strong> içinde aşağıda belirtilen banka hesabımıza ödeme yapılmaması halinde yasal icra takibi ve aylık %${s.lateFeeRateMonthly} gecikme tazminatı uygulanacağını saygıyla bildiririz.</p>
          <table class="print-table mt-3">
            <thead><tr><th>Dönem</th><th>Tür</th><th>Son Ödeme</th><th class="text-right">Kalan Tutar</th></tr></thead>
            <tbody>${openDues.map((d) => `<tr><td>${esc(d.period)}</td><td>${esc(d.type)}</td><td>${esc(fmtDate(d.dueDate))}</td><td class="text-right">${fmtMoney(getDueRemaining(d))}</td></tr>`).join('')}</tbody>
          </table>
          <div class="print-totals"><div>TOPLAM ÖDENECEK: <strong>${fmtMoney(total)}</strong></div></div>
          <p class="mt-3"><strong>Banka:</strong> ${esc(s.bankName)}<br/><strong>Hesap Sahibi:</strong> ${esc(s.accountHolder)}<br/><strong>IBAN:</strong> <span class="mono">${esc(s.iban)}</span></p>
          <div class="notice-sign"><strong>${esc(s.managerName)}</strong><div>Site Yöneticisi • Tel: ${esc(s.managerPhone)}</div></div>
        </div>
      `);
    });
  });

  el.querySelector('#btnSumPrint')?.addEventListener('click', () => window.print());
}
