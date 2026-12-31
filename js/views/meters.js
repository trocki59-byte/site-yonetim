// SiteDefter — Sayaç Okuma & Merkezi Isıtma / Su Paylaşım (%30 Ortak + %70 Tüketim)

import { icon } from '../icons.js';
import {
  esc, fmtMoney, fmtPeriod, fmtDate, fmtNumber, currentPeriod,
  shiftPeriod, todayISO, num, round2, exportCsv,
} from '../utils.js';
import { getUnitLabel, upsertRecord } from '../db.js';

let selectedPeriod = shiftPeriod(currentPeriod(), -1);
let selectedType = 'Isıtma';

export function render(ctx) {
  const { state } = ctx;
  const periods = Array.from(new Set([
    currentPeriod(),
    shiftPeriod(currentPeriod(), -1),
    ...state.meters.map((m) => m.period),
  ])).sort().reverse();

  const readings = state.meters
    .filter((m) => m.period === selectedPeriod && m.type === selectedType)
    .sort((a, b) => getUnitLabel(a.unitId).localeCompare(getUnitLabel(b.unitId), 'tr-TR', { numeric: true }));

  const totalShared = readings.reduce((s, r) => s + Number(r.sharedAmount || 0), 0);
  const totalCons = readings.reduce((s, r) => s + Number(r.consumptionAmount || 0), 0);
  const totalAmt = readings.reduce((s, r) => s + Number(r.totalAmount || 0), 0);
  const unbilledCount = readings.filter((r) => !r.billedDueId).length;

  return `
    <div class="kpi-grid kpi-grid-4">
      <div class="kpi-card compact">
        <span class="kpi-label">Okunan Sayaç</span>
        <div class="kpi-value tabular">${readings.length} daire</div>
        <div class="kpi-meta">${esc(fmtPeriod(selectedPeriod))} • ${esc(selectedType)}</div>
      </div>
      <div class="kpi-card compact">
        <span class="kpi-label">Ortak Pay (%${readings[0]?.fixedPct ?? state.settings.heatShareFixedPct})</span>
        <div class="kpi-value tabular">${esc(fmtMoney(totalShared, false))}</div>
      </div>
      <div class="kpi-card compact">
        <span class="kpi-label">Tüketim Payı</span>
        <div class="kpi-value tabular">${esc(fmtMoney(totalCons, false))}</div>
      </div>
      <div class="kpi-card compact">
        <span class="kpi-label">Toplam Paylaşım</span>
        <div class="kpi-value tabular text-primary">${esc(fmtMoney(totalAmt, false))}</div>
        <div class="kpi-meta">${unbilledCount} tahakkuk bekliyor</div>
      </div>
    </div>

    <div class="card toolbar-card">
      <div class="toolbar">
        <div class="toolbar-left">
          <select id="mtrPeriod" class="input">
            ${periods.map((p) => `<option value="${esc(p)}" ${selectedPeriod === p ? 'selected' : ''}>${esc(fmtPeriod(p))}</option>`).join('')}
          </select>
          <select id="mtrType" class="input">
            ${['Isıtma', 'Sıcak Su', 'Soğuk Su', 'Elektrik'].map((t) => `<option value="${t}" ${selectedType === t ? 'selected' : ''}>${t}</option>`).join('')}
          </select>
        </div>
        <div class="toolbar-right">
          <button class="btn btn-secondary btn-sm" id="btnMtrCsv">${icon('download', 15)} CSV</button>
          <button class="btn btn-secondary btn-sm" id="btnMtrBill" ${unbilledCount === 0 ? 'disabled' : ''}>${icon('receipt', 15)} Aidata Aktar (${unbilledCount})</button>
          <button class="btn btn-primary btn-sm" id="btnMtrWizard">${icon('flame', 15)} Dönem Faturası Paylaştır</button>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <div>
          <h3>Paylaşım Tablosu — ${esc(fmtPeriod(selectedPeriod))} (${esc(selectedType)})</h3>
          <p class="card-sub">Isı gider paylaşım yönetmeliğine uygun %${readings[0]?.fixedPct ?? state.settings.heatShareFixedPct} ortak alan (m² bazlı) + %${100 - (readings[0]?.fixedPct ?? state.settings.heatShareFixedPct)} bireysel tüketim dağılımı</p>
        </div>
      </div>
      <div class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th>Daire</th><th class="text-right">Önceki Endeks</th><th class="text-right">Yeni Endeks</th>
              <th class="text-right">Tüketim</th><th class="text-right">Ortak Pay</th><th class="text-right">Tüketim Payı</th>
              <th class="text-right">Toplam</th><th>Tahakkuk</th>
            </tr>
          </thead>
          <tbody>
            ${readings.length ? readings.map((r) => `
              <tr>
                <td><button class="link-btn" data-open-unit="${esc(r.unitId)}">${esc(getUnitLabel(r.unitId))}</button></td>
                <td class="text-right tabular">${fmtNumber(r.prevReading, 1)}</td>
                <td class="text-right tabular">${fmtNumber(r.currReading, 1)}</td>
                <td class="text-right tabular fw-600">${fmtNumber(r.currReading - r.prevReading, 1)}</td>
                <td class="text-right tabular">${fmtMoney(r.sharedAmount)}</td>
                <td class="text-right tabular">${fmtMoney(r.consumptionAmount)}</td>
                <td class="text-right tabular fw-700 text-primary">${fmtMoney(r.totalAmount)}</td>
                <td>${r.billedDueId ? '<span class="badge badge-success">Aktarıldı</span>' : '<span class="badge badge-warning">Bekliyor</span>'}</td>
              </tr>
            `).join('') : '<tr><td colspan="8" class="empty-cell">Bu dönem için sayaç okuması girilmemiş. Sağ üstten "Dönem Faturası Paylaştır" ile hemen hesaplayın.</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

export function bind(el, ctx) {
  el.querySelector('#mtrPeriod')?.addEventListener('change', (e) => { selectedPeriod = e.target.value; ctx.refresh(); });
  el.querySelector('#mtrType')?.addEventListener('change', (e) => { selectedType = e.target.value; ctx.refresh(); });

  el.querySelector('#btnMtrCsv')?.addEventListener('click', () => {
    const list = ctx.state.meters.filter((m) => m.period === selectedPeriod && m.type === selectedType);
    exportCsv(
      `sayac-paylasim-${selectedPeriod}.csv`,
      ['Dönem', 'Tür', 'Daire', 'Önceki', 'Yeni', 'Tüketim', 'Ortak Pay', 'Tüketim Payı', 'Toplam'],
      list.map((r) => [r.period, r.type, getUnitLabel(r.unitId), r.prevReading, r.currReading, round2(r.currReading - r.prevReading), r.sharedAmount, r.consumptionAmount, r.totalAmount])
    );
    ctx.toast('Paylaşım listesi CSV indirildi.', 'success');
  });

  el.querySelector('#btnMtrBill')?.addEventListener('click', () => {
    const list = ctx.state.meters.filter((m) => m.period === selectedPeriod && m.type === selectedType && !m.billedDueId);
    if (!list.length) return;
    ctx.confirm(`${list.length} dairenin ${fmtPeriod(selectedPeriod)} ${selectedType} payı Aidat & Tahakkuk tablosuna aktarılsın mı?`, () => {
      const dueType = selectedType === 'Isıtma' ? 'Yakıt' : selectedType === 'Elektrik' ? 'Ek Bütçe' : 'Su Paylaşımı';
      let count = 0;
      for (const r of list) {
        const unit = ctx.state.units.find((u) => u.id === r.unitId);
        if (!unit || r.totalAmount <= 0) continue;
        const due = upsertRecord('dues', {
          unitId: r.unitId,
          blockId: unit.blockId,
          period: selectedPeriod,
          type: dueType,
          description: `${fmtPeriod(selectedPeriod)} ${selectedType} paylaşımı (${fmtNumber(r.currReading - r.prevReading, 1)} birim)`,
          amount: round2(r.totalAmount),
          paidAmount: 0,
          dueDate: `${currentPeriod()}-${String(ctx.state.settings.dueDay || 10).padStart(2, '0')}`,
          status: 'Bekliyor',
          sourceRef: r.id,
          createdAt: new Date().toISOString(),
        }, { silent: true });
        upsertRecord('meters', { ...r, billedDueId: due.id }, { silent: true });
        count++;
      }
      ctx.toast(`${count} dairenin sayaç payı tahakkuk tablosuna aktarıldı.`, 'success');
      ctx.refresh();
    });
  });

  el.querySelector('#btnMtrWizard')?.addEventListener('click', () => openMeterWizard(ctx));
}

function openMeterWizard(ctx) {
  const units = ctx.state.units.filter((u) => selectedType !== 'Isıtma' || !u.exemptFuel);
  const lastByUnit = new Map();
  ctx.state.meters.filter((m) => m.type === selectedType).forEach((m) => {
    const prev = lastByUnit.get(m.unitId);
    if (!prev || m.period > prev.period) lastByUnit.set(m.unitId, m);
  });

  ctx.openModal({
    title: `Sayaç Okuma & Fatura Paylaştırma (${selectedType})`,
    size: 'xl',
    body: `
      <form id="mtrForm" class="form-grid form-grid-3 mb-3">
        <div class="field"><label>Dönem</label><input type="month" name="period" class="input" value="${currentPeriod()}" required /></div>
        <div class="field"><label>Toplam Fatura Tutarı (₺) *</label><input type="number" step="0.01" name="billTotal" class="input fw-700" value="18500" required /></div>
        <div class="field"><label>Ortak Alan Payı (%)</label><input type="number" min="0" max="100" name="fixedPct" class="input" value="${selectedType === 'Isıtma' ? (ctx.state.settings.heatShareFixedPct || 30) : 0}" /></div>
      </form>
      <div class="table-wrap max-h-320">
        <table class="table table-sm">
          <thead><tr><th>Daire</th><th class="text-right">m²</th><th class="text-right">Önceki Endeks</th><th class="text-right">Yeni Endeks</th></tr></thead>
          <tbody>
            ${units.map((u) => {
              const prev = lastByUnit.get(u.id)?.currReading ?? 1000;
              return `
                <tr data-mtr-unit="${esc(u.id)}" data-m2="${u.grossM2}">
                  <td><strong>${esc(getUnitLabel(u))}</strong></td>
                  <td class="text-right tabular">${u.grossM2}</td>
                  <td class="text-right"><input type="number" step="0.1" class="input input-sm text-right mtr-prev" value="${prev}" style="width:100px;display:inline-block" /></td>
                  <td class="text-right"><input type="number" step="0.1" class="input input-sm text-right mtr-curr" value="${prev + 20}" style="width:100px;display:inline-block" /></td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    `,
    footer: `<button class="btn btn-secondary" data-modal-close>Vazgeç</button><button class="btn btn-primary" id="saveMtrCalc">${icon('check', 15)} Hesapla &amp; Kaydet</button>`,
    onBind: (m) => {
      m.querySelector('#saveMtrCalc').addEventListener('click', () => {
        const fd = new FormData(m.querySelector('#mtrForm'));
        const period = fd.get('period');
        const billTotal = num(fd.get('billTotal'), 0);
        const fixedPct = Math.min(100, Math.max(0, num(fd.get('fixedPct'), 30)));
        if (billTotal <= 0) return ctx.toast('Fatura tutarı giriniz.', 'error');

        const rows = Array.from(m.querySelectorAll('[data-mtr-unit]')).map((tr) => {
          const prevReading = num(tr.querySelector('.mtr-prev').value, 0);
          const currReading = num(tr.querySelector('.mtr-curr').value, prevReading);
          return {
            unitId: tr.dataset.mtrUnit,
            m2: num(tr.dataset.m2, 100),
            prevReading,
            currReading,
            delta: Math.max(0, currReading - prevReading),
          };
        });
        const totalM2 = rows.reduce((s, r) => s + r.m2, 0) || 1;
        const totalDelta = rows.reduce((s, r) => s + r.delta, 0) || 1;
        const fixedPool = billTotal * (fixedPct / 100);
        const varPool = billTotal - fixedPool;
        const unitPrice = round2(varPool / totalDelta);

        for (const r of rows) {
          const sharedAmount = round2(fixedPool * (r.m2 / totalM2));
          const consumptionAmount = round2(varPool * (r.delta / totalDelta));
          upsertRecord('meters', {
            id: `mtr_${selectedType}_${period}_${r.unitId}`,
            period,
            type: selectedType,
            unitId: r.unitId,
            prevReading: r.prevReading,
            currReading: r.currReading,
            unitPrice,
            fixedPct,
            billTotal,
            sharedAmount,
            consumptionAmount,
            totalAmount: round2(sharedAmount + consumptionAmount),
            billedDueId: '',
            readDate: todayISO(),
          }, { silent: true });
        }
        selectedPeriod = period;
        ctx.closeModal();
        ctx.toast(`${rows.length} daire için ${fmtMoney(billTotal)} fatura paylaştırıldı.`, 'success');
        ctx.refresh();
      });
    },
  });
}
