// SiteDefter — Tahsilat & Resmi Makbuz Yönetimi

import { icon } from '../icons.js';
import {
  esc, fmtMoney, fmtDate, fmtPeriod, todayISO, PAYMENT_METHODS,
  num, trIncludes, moneyToTurkishWords, exportCsv, whatsappUrl,
} from '../utils.js';
import {
  getUnitLabel, getUnitPrimaryResident, getUnitBalance, getDueRemaining,
  getAccount, recordPayment, cancelPayment,
} from '../db.js';

let filterMethod = 'all';
let filterStatus = 'Geçerli';
let searchQ = '';

export function render(ctx) {
  const { state } = ctx;
  const rows = state.payments.filter((p) => {
    if (filterStatus !== 'all' && p.status !== filterStatus) return false;
    if (filterMethod !== 'all' && p.method !== filterMethod) return false;
    if (searchQ) {
      const hay = `${p.receiptNo} ${getUnitLabel(p.unitId)} ${p.payerName} ${p.reference || ''} ${p.note || ''}`;
      if (!trIncludes(hay, searchQ)) return false;
    }
    return true;
  }).sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.receiptNo).localeCompare(String(a.receiptNo)));

  const activeRows = rows.filter((p) => p.status !== 'İptal');
  const totalSum = activeRows.reduce((s, p) => s + Number(p.amount || 0), 0);
  const byMethod = (m) => activeRows.filter((p) => p.method === m).reduce((s, p) => s + Number(p.amount || 0), 0);

  return `
    <div class="kpi-grid kpi-grid-4">
      <div class="kpi-card compact">
        <span class="kpi-label">Listelenen Tahsilat</span>
        <div class="kpi-value tabular text-success">${esc(fmtMoney(totalSum, false))}</div>
        <div class="kpi-meta">${activeRows.length} geçerli makbuz</div>
      </div>
      <div class="kpi-card compact">
        <span class="kpi-label">Havale / EFT</span>
        <div class="kpi-value tabular">${esc(fmtMoney(byMethod('Havale/EFT'), false))}</div>
      </div>
      <div class="kpi-card compact">
        <span class="kpi-label">Nakit Kasa</span>
        <div class="kpi-value tabular">${esc(fmtMoney(byMethod('Nakit'), false))}</div>
      </div>
      <div class="kpi-card compact">
        <span class="kpi-label">Kart &amp; Oto. Ödeme</span>
        <div class="kpi-value tabular">${esc(fmtMoney(byMethod('Kredi Kartı') + byMethod('Otomatik Ödeme'), false))}</div>
      </div>
    </div>

    <div class="card toolbar-card">
      <div class="toolbar">
        <div class="toolbar-left">
          <div class="input-icon">
            ${icon('search', 15)}
            <input id="paySearch" class="input" placeholder="Makbuz no, daire, ödeyen ara…" value="${esc(searchQ)}" />
          </div>
          <select id="payMethod" class="input">
            <option value="all">Tüm Yöntemler</option>
            ${PAYMENT_METHODS.map((m) => `<option value="${m}" ${filterMethod === m ? 'selected' : ''}>${m}</option>`).join('')}
          </select>
          <select id="payStatus" class="input">
            <option value="Geçerli" ${filterStatus === 'Geçerli' ? 'selected' : ''}>Geçerli Makbuzlar</option>
            <option value="İptal" ${filterStatus === 'İptal' ? 'selected' : ''}>İptal Edilenler</option>
            <option value="all" ${filterStatus === 'all' ? 'selected' : ''}>Tümü</option>
          </select>
        </div>
        <div class="toolbar-right">
          <button class="btn btn-secondary btn-sm" id="btnPayCsv">${icon('download', 15)} CSV</button>
          <button class="btn btn-primary btn-sm" id="btnNewPayment">${icon('plus', 15)} Yeni Tahsilat</button>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th>Makbuz No</th><th>Tarih</th><th>Daire</th><th>Ödeyen</th>
              <th>Yöntem</th><th>Hesap</th><th class="text-right">Tutar</th><th>Durum</th><th class="text-right">İşlem</th>
            </tr>
          </thead>
          <tbody>
            ${rows.length ? rows.map((p) => {
              const acc = getAccount(p.accountId);
              return `
                <tr class="${p.status === 'İptal' ? 'row-muted' : ''}">
                  <td class="mono fw-600">${esc(p.receiptNo)}</td>
                  <td class="tabular">${esc(fmtDate(p.date))}</td>
                  <td><button class="link-btn" data-open-unit="${esc(p.unitId)}">${esc(getUnitLabel(p.unitId))}</button></td>
                  <td>${esc(p.payerName)}</td>
                  <td><span class="badge badge-neutral">${esc(p.method)}</span></td>
                  <td class="muted">${esc(acc?.name || '-')}</td>
                  <td class="text-right tabular fw-700 ${p.status === 'İptal' ? 'text-muted' : 'text-success'}">${esc(fmtMoney(p.amount))}</td>
                  <td><span class="badge ${p.status === 'İptal' ? 'badge-danger' : 'badge-success'}">${esc(p.status)}</span></td>
                  <td class="text-right nowrap">
                    <button class="icon-btn-sm" data-print-pay="${esc(p.id)}" title="Makbuz yazdır">${icon('printer', 14)}</button>
                    <button class="icon-btn-sm" data-wa-pay="${esc(p.id)}" title="WhatsApp makbuz">${icon('message', 14)}</button>
                    ${p.status !== 'İptal' ? `<button class="icon-btn-sm text-danger" data-cancel-pay="${esc(p.id)}" title="İptal / Ters Kayıt">${icon('x', 14)}</button>` : ''}
                  </td>
                </tr>
              `;
            }).join('') : '<tr><td colspan="9" class="empty-cell">Tahsilat kaydı bulunamadı.</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

export function bind(el, ctx) {
  el.querySelector('#paySearch')?.addEventListener('input', (e) => { searchQ = e.target.value; ctx.refreshKeepFocus('#paySearch'); });
  el.querySelector('#payMethod')?.addEventListener('change', (e) => { filterMethod = e.target.value; ctx.refresh(); });
  el.querySelector('#payStatus')?.addEventListener('change', (e) => { filterStatus = e.target.value; ctx.refresh(); });
  el.querySelector('#btnNewPayment')?.addEventListener('click', () => openQuickPaymentModal(ctx));
  el.querySelector('#btnPayCsv')?.addEventListener('click', () => {
    exportCsv(
      `tahsilatlar-${todayISO()}.csv`,
      ['Makbuz No', 'Tarih', 'Daire', 'Ödeyen', 'Yöntem', 'Hesap', 'Tutar', 'Referans', 'Durum', 'Not'],
      ctx.state.payments.map((p) => [p.receiptNo, p.date, getUnitLabel(p.unitId), p.payerName, p.method, getAccount(p.accountId)?.name || '', p.amount, p.reference, p.status, p.note])
    );
    ctx.toast('Tahsilat raporu CSV indirildi.', 'success');
  });

  el.querySelectorAll('[data-print-pay]').forEach((b) => {
    b.addEventListener('click', () => {
      const p = ctx.state.payments.find((x) => x.id === b.dataset.printPay);
      if (p) printReceipt(ctx, p);
    });
  });

  el.querySelectorAll('[data-wa-pay]').forEach((b) => {
    b.addEventListener('click', () => {
      const p = ctx.state.payments.find((x) => x.id === b.dataset.waPay);
      if (!p) return;
      const unit = ctx.state.units.find((u) => u.id === p.unitId);
      const res = getUnitPrimaryResident(unit);
      const msg = `${ctx.state.settings.siteName} — Tahsilat Makbuzu\nMakbuz No: ${p.receiptNo}\nDaire: ${getUnitLabel(p.unitId)}\nTarih: ${fmtDate(p.date)}\nTutar: ${fmtMoney(p.amount)} (${p.method})\nTeşekkür ederiz.`;
      window.open(whatsappUrl(res?.phone, msg), '_blank', 'noopener');
    });
  });

  el.querySelectorAll('[data-cancel-pay]').forEach((b) => {
    b.addEventListener('click', () => {
      ctx.confirm('Bu makbuz iptal edilsin mi? Bağlı aidat borçları otomatik yeniden açılır.', () => {
        cancelPayment(b.dataset.cancelPay);
        ctx.toast('Tahsilat iptal edildi ve borçlar güncellendi.', 'info');
      });
    });
  });
}

export function openQuickPaymentModal(ctx, preselectUnitId = '') {
  const defaultUnitId = preselectUnitId || ctx.state.units.find((u) => getUnitBalance(u.id).balance > 0)?.id || ctx.state.units[0]?.id || '';
  const defaultAcc = ctx.state.accounts.find((a) => a.isDefault)?.id || ctx.state.accounts[0]?.id || '';

  ctx.openModal({
    title: 'Tahsilat Al & Makbuz Kes',
    size: 'lg',
    body: `
      <form id="quickPayForm" class="form-grid">
        <div class="field"><label>Bağımsız Bölüm *</label>
          <select name="unitId" id="qpUnit" class="input" required>
            ${ctx.state.units.map((u) => {
              const bal = getUnitBalance(u.id).balance;
              return `<option value="${esc(u.id)}" ${u.id === defaultUnitId ? 'selected' : ''}>${esc(getUnitLabel(u))}${bal > 0 ? ` — Borç: ${fmtMoney(bal, false)}` : ' (Borçsuz)'}</option>`;
            }).join('')}
          </select>
        </div>
        <div class="field"><label>Ödeyen Kişi</label><input name="payerName" id="qpPayer" class="input" /></div>
        <div class="field"><label>Tahsilat Tutarı (₺) *</label><input type="number" step="0.01" name="amount" id="qpAmount" class="input fw-700" required /></div>
        <div class="field"><label>Tarih</label><input type="date" name="date" class="input" value="${todayISO()}" required /></div>
        <div class="field"><label>Ödeme Yöntemi</label>
          <select name="method" class="input">${PAYMENT_METHODS.map((m) => `<option value="${m}">${m}</option>`).join('')}</select>
        </div>
        <div class="field"><label>Tahsilat Hesabı (Kasa / Banka)</label>
          <select name="accountId" class="input">
            ${ctx.state.accounts.map((a) => `<option value="${esc(a.id)}" ${a.id === defaultAcc ? 'selected' : ''}>${esc(a.name)} (${esc(a.type)})</option>`).join('')}
          </select>
        </div>
        <div class="field"><label>Dekont / Referans No</label><input name="reference" class="input" placeholder="Opsiyonel EFT / POS no" /></div>
        <div class="field"><label>Açıklama / Not</label><input name="note" class="input" placeholder="Opsiyonel not" /></div>
      </form>
      <div class="mt-3">
        <div class="flex-between mb-2">
          <strong>Açık Borç Kalemleri (Otomatik FIFO mahsup)</strong>
          <button type="button" class="btn btn-ghost btn-sm" id="qpFillAll">Tüm Borcu Doldur</button>
        </div>
        <div id="qpOpenDues" class="table-wrap max-h-220"></div>
      </div>
    `,
    footer: `
      <label class="checkbox mr-auto"><input type="checkbox" id="qpAutoPrint" checked /> Makbuzu hemen yazdır</label>
      <button class="btn btn-secondary" data-modal-close>Vazgeç</button>
      <button class="btn btn-primary" id="qpSave">${icon('check', 15)} Tahsilatı Kaydet</button>
    `,
    onBind: (m) => {
      const renderUnitInfo = () => {
        const uid = m.querySelector('#qpUnit').value;
        const unit = ctx.state.units.find((u) => u.id === uid);
        const res = getUnitPrimaryResident(unit);
        m.querySelector('#qpPayer').value = res?.fullName || '';
        const openDues = ctx.state.dues
          .filter((d) => d.unitId === uid && getDueRemaining(d) > 0.004)
          .sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)));
        const sum = openDues.reduce((s, d) => s + getDueRemaining(d), 0);
        m.querySelector('#qpAmount').value = sum > 0 ? sum.toFixed(2) : '';
        m.querySelector('#qpOpenDues').innerHTML = openDues.length ? `
          <table class="table table-sm">
            <thead><tr><th>Seç</th><th>Dönem</th><th>Tür</th><th>Vade</th><th class="text-right">Kalan</th></tr></thead>
            <tbody>
              ${openDues.map((d) => `
                <tr>
                  <td><input type="checkbox" class="qp-due-chk" data-due-id="${esc(d.id)}" data-rem="${getDueRemaining(d)}" checked /></td>
                  <td>${esc(fmtPeriod(d.period, true))}</td>
                  <td>${esc(d.type)}</td>
                  <td class="tabular">${esc(fmtDate(d.dueDate))}</td>
                  <td class="text-right tabular fw-600">${fmtMoney(getDueRemaining(d))}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        ` : '<div class="empty-inline">Bu dairenin açık borcu bulunmuyor. İsterseniz avans/peşin tahsilat girebilirsiniz.</div>';

        m.querySelectorAll('.qp-due-chk').forEach((chk) => {
          chk.addEventListener('change', () => {
            const checkedSum = Array.from(m.querySelectorAll('.qp-due-chk:checked'))
              .reduce((s, el) => s + Number(el.dataset.rem || 0), 0);
            if (checkedSum > 0) m.querySelector('#qpAmount').value = checkedSum.toFixed(2);
          });
        });
      };

      m.querySelector('#qpUnit').addEventListener('change', renderUnitInfo);
      m.querySelector('#qpFillAll').addEventListener('click', () => {
        const uid = m.querySelector('#qpUnit').value;
        const bal = getUnitBalance(uid).balance;
        m.querySelector('#qpAmount').value = bal > 0 ? bal.toFixed(2) : '';
      });
      renderUnitInfo();

      m.querySelector('#qpSave').addEventListener('click', () => {
        const fd = new FormData(m.querySelector('#quickPayForm'));
        const amount = num(fd.get('amount'), 0);
        if (amount <= 0) return ctx.toast('Tahsilat tutarı giriniz.', 'error');

        // Build explicit allocation from checked rows in FIFO order
        let remaining = amount;
        const allocs = [];
        m.querySelectorAll('.qp-due-chk:checked').forEach((chk) => {
          if (remaining <= 0.004) return;
          const take = Math.min(remaining, Number(chk.dataset.rem || 0));
          if (take > 0) {
            allocs.push({ dueId: chk.dataset.dueId, amount: take });
            remaining -= take;
          }
        });

        const pay = recordPayment({
          unitId: fd.get('unitId'),
          payerName: fd.get('payerName'),
          amount,
          date: fd.get('date'),
          method: fd.get('method'),
          accountId: fd.get('accountId'),
          reference: fd.get('reference'),
          note: fd.get('note'),
          allocations: allocs.length ? allocs : undefined,
        });
        const shouldPrint = m.querySelector('#qpAutoPrint').checked;
        ctx.closeModal();
        ctx.toast(`Makbuz ${pay.receiptNo} oluşturuldu (${fmtMoney(pay.amount)}).`, 'success');
        if (shouldPrint) printReceipt(ctx, pay);
      });
    },
  });
}

export function printReceipt(ctx, payment) {
  const s = ctx.state.settings;
  const acc = getAccount(payment.accountId);
  const allocRows = (payment.allocations || []).map((a) => {
    const d = ctx.state.dues.find((x) => x.id === a.dueId);
    return `<tr><td>${esc(d ? `${fmtPeriod(d.period)} ${d.type}` : 'Borç Kalemi')}</td><td>${esc(d?.description || '-')}</td><td class="text-right">${fmtMoney(a.amount)}</td></tr>`;
  }).join('');

  ctx.printHtml(`
    <div class="print-sheet receipt-sheet">
      <div class="print-head">
        <div>
          <h2>${esc(s.siteName)}</h2>
          <p>${esc(s.address)}, ${esc(s.district)} / ${esc(s.city)}</p>
          <p>V.D.: ${esc(s.taxOffice || '-')} • V.N.: ${esc(s.taxNo || '-')}</p>
        </div>
        <div class="text-right">
          <div class="receipt-title-box">TAHSİLAT MAKBUZU</div>
          <p class="mono fw-700">No: ${esc(payment.receiptNo)}</p>
          <p>Tarih: ${esc(fmtDate(payment.date))}</p>
        </div>
      </div>

      <div class="print-meta-grid">
        <div><strong>Bağımsız Bölüm:</strong> ${esc(getUnitLabel(payment.unitId))}</div>
        <div><strong>Ödeme Yapan:</strong> ${esc(payment.payerName)}</div>
        <div><strong>Ödeme Şekli:</strong> ${esc(payment.method)}</div>
        <div><strong>Kasa / Banka:</strong> ${esc(acc?.name || '-')}</div>
        ${payment.reference ? `<div><strong>Referans No:</strong> ${esc(payment.reference)}</div>` : ''}
      </div>

      <table class="print-table">
        <thead><tr><th>Kalem</th><th>Açıklama</th><th class="text-right">Tutar</th></tr></thead>
        <tbody>
          ${allocRows || `<tr><td>Genel Tahsilat</td><td>${esc(payment.note || 'Avans / Cari ödeme')}</td><td class="text-right">${fmtMoney(payment.amount)}</td></tr>`}
        </tbody>
      </table>

      <div class="receipt-grand-total">
        <div><strong>Yazı ile:</strong> ${esc(moneyToTurkishWords(payment.amount))}</div>
        <div class="receipt-total-num">TOPLAM: ${fmtMoney(payment.amount)}</div>
      </div>

      ${payment.note ? `<p class="mt-2"><strong>Not:</strong> ${esc(payment.note)}</p>` : ''}

      <div class="receipt-signatures">
        <div><strong>Tahsil Eden (Yönetici)</strong><p>${esc(s.managerName || '')}</p><div class="sig-line">İmza / Kaşe</div></div>
        <div><strong>Ödeme Yapan</strong><p>${esc(payment.payerName)}</p><div class="sig-line">İmza</div></div>
      </div>
      <p class="print-foot">Bu makbuz SiteDefter Apartman &amp; Site Yönetim Sistemi tarafından düzenlenmiştir.</p>
    </div>
  `);
}
