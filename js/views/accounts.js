// SiteDefter — Kasa, Banka, Fon Hesapları & İşletme Defteri

import { icon } from '../icons.js';
import { esc, fmtMoney, fmtDate, todayISO, num, copyText, exportCsv } from '../utils.js';
import { getAccountBalance, getAccount, getUnitLabel, upsertRecord, deleteRecord } from '../db.js';

let filterAccount = 'all';

export function render(ctx) {
  const { state } = ctx;
  const total = state.accounts.reduce((s, a) => s + getAccountBalance(a.id), 0);

  // Build unified cashbook (İşletme Defteri)
  const movs = [];
  for (const p of state.payments) {
    if (p.status === 'İptal') continue;
    movs.push({
      date: p.date, kind: 'Gelir', ref: p.receiptNo, accountId: p.accountId,
      title: `${getUnitLabel(p.unitId)} — ${p.payerName}`, detail: `Aidat/Tahsilat (${p.method})`,
      inAmt: Number(p.amount || 0), outAmt: 0,
    });
  }
  for (const e of state.expenses) {
    if (e.status !== 'Ödendi') continue;
    movs.push({
      date: e.paidDate || e.date, kind: 'Gider', ref: e.invoiceNo || '-', accountId: e.accountId,
      title: e.description, detail: `${e.category} • ${e.fundType || 'İşletme'}`,
      inAmt: 0, outAmt: Number(e.amount || 0),
    });
  }
  for (const t of state.transfers) {
    movs.push({
      date: t.date, kind: 'Virman Çıkış', ref: t.reference || 'VRM', accountId: t.fromAccountId,
      title: `Transfer → ${getAccount(t.toAccountId)?.name || ''}`, detail: t.description || '',
      inAmt: 0, outAmt: Number(t.amount || 0), transferId: t.id,
    });
    movs.push({
      date: t.date, kind: 'Virman Giriş', ref: t.reference || 'VRM', accountId: t.toAccountId,
      title: `Transfer ← ${getAccount(t.fromAccountId)?.name || ''}`, detail: t.description || '',
      inAmt: Number(t.amount || 0), outAmt: 0, transferId: t.id,
    });
  }

  const filtered = movs
    .filter((m) => filterAccount === 'all' || m.accountId === filterAccount)
    .sort((a, b) => String(b.date).localeCompare(String(a.date)));

  return `
    <div class="flex-between mb-3 wrap gap-2">
      <div>
        <div class="muted">Tüm Kasa, Banka &amp; Fonların Toplamı</div>
        <div class="hero-num tabular">${esc(fmtMoney(total))}</div>
      </div>
      <div class="flex gap-2 wrap">
        <button class="btn btn-secondary btn-sm" id="btnNewTransfer">${icon('arrowLeftRight', 15)} Virman / Transfer</button>
        <button class="btn btn-secondary btn-sm" id="btnAccCsv">${icon('download', 15)} Mizan CSV</button>
        <button class="btn btn-secondary btn-sm" id="btnAccPrint">${icon('printer', 15)} Mizan Yazdır</button>
        <button class="btn btn-primary btn-sm" id="btnNewAccount">${icon('plus', 15)} Yeni Hesap</button>
      </div>
    </div>

    <div class="card-grid-4 mb-3">
      ${state.accounts.map((a) => {
        const bal = getAccountBalance(a.id);
        return `
          <div class="card account-card ${filterAccount === a.id ? 'is-selected' : ''}" data-select-acc="${esc(a.id)}">
            <div class="account-stripe" style="background:${esc(a.color || '#1d4ed8')}"></div>
            <div class="flex-between">
              <span class="badge badge-neutral">${esc(a.type)}</span>
              <button class="icon-btn-sm" data-edit-acc="${esc(a.id)}" title="Düzenle">${icon('edit', 13)}</button>
            </div>
            <h4 class="mt-2">${esc(a.name)}</h4>
            ${a.bankName ? `<div class="muted small">${esc(a.bankName)}</div>` : '<div class="muted small">Nakit Kasa</div>'}
            <div class="account-balance tabular ${bal < 0 ? 'text-danger' : ''}">${esc(fmtMoney(bal))}</div>
            ${a.iban ? `<button type="button" class="iban-copy mono" data-copy-iban="${esc(a.iban)}">${esc(a.iban)} ${icon('copy', 12)}</button>` : ''}
          </div>
        `;
      }).join('')}
    </div>

    <div class="card">
      <div class="card-header">
        <div>
          <h3>İşletme Defteri (Hesap Hareketleri)</h3>
          <p class="card-sub">${filterAccount === 'all' ? 'Tüm hesaplar' : esc(getAccount(filterAccount)?.name || '')} • ${filtered.length} hareket</p>
        </div>
        <select id="accFilterSel" class="input">
          <option value="all">Tüm Hesaplar</option>
          ${state.accounts.map((a) => `<option value="${esc(a.id)}" ${filterAccount === a.id ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}
        </select>
      </div>
      <div class="table-wrap">
        <table class="table">
          <thead><tr><th>Tarih</th><th>Tür</th><th>Hesap</th><th>Açıklama</th><th>Belge</th><th class="text-right">Giriş</th><th class="text-right">Çıkış</th></tr></thead>
          <tbody>
            ${filtered.slice(0, 150).map((m) => `
              <tr>
                <td class="tabular">${esc(fmtDate(m.date))}</td>
                <td><span class="badge ${m.inAmt > 0 ? 'badge-success' : 'badge-danger'}">${esc(m.kind)}</span></td>
                <td>${esc(getAccount(m.accountId)?.name || '-')}</td>
                <td><div class="fw-600">${esc(m.title)}</div><div class="muted small">${esc(m.detail)}</div></td>
                <td class="mono small">${esc(m.ref)}</td>
                <td class="text-right tabular text-success">${m.inAmt ? fmtMoney(m.inAmt) : '-'}</td>
                <td class="text-right tabular text-danger">${m.outAmt ? fmtMoney(m.outAmt) : '-'}</td>
              </tr>
            `).join('') || '<tr><td colspan="7" class="empty-cell">Hareket bulunamadı.</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

export function bind(el, ctx) {
  el.querySelector('#accFilterSel')?.addEventListener('change', (e) => { filterAccount = e.target.value; ctx.refresh(); });
  el.querySelectorAll('[data-select-acc]').forEach((card) => {
    card.addEventListener('click', (e) => {
      if (e.target.closest('button')) return;
      filterAccount = filterAccount === card.dataset.selectAcc ? 'all' : card.dataset.selectAcc;
      ctx.refresh();
    });
  });
  el.querySelectorAll('[data-copy-iban]').forEach((b) => {
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      copyText(b.dataset.copyIban).then(() => ctx.toast('IBAN kopyalandı.', 'success'));
    });
  });
  el.querySelectorAll('[data-edit-acc]').forEach((b) => {
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      openAccountModal(ctx, b.dataset.editAcc);
    });
  });
  el.querySelector('#btnNewAccount')?.addEventListener('click', () => openAccountModal(ctx, null));
  el.querySelector('#btnNewTransfer')?.addEventListener('click', () => openTransferModal(ctx));
  el.querySelector('#btnAccCsv')?.addEventListener('click', () => {
    exportCsv(
      `kasa-banka-mizan-${todayISO()}.csv`,
      ['Hesap', 'Tür', 'Banka', 'IBAN', 'Açılış Bakiyesi', 'Güncel Bakiye'],
      ctx.state.accounts.map((a) => [a.name, a.type, a.bankName, a.iban, a.openingBalance, getAccountBalance(a.id)])
    );
    ctx.toast('Mizan CSV olarak indirildi.', 'success');
  });
  el.querySelector('#btnAccPrint')?.addEventListener('click', () => {
    const total = ctx.state.accounts.reduce((s, a) => s + getAccountBalance(a.id), 0);
    ctx.printHtml(`
      <div class="print-sheet">
        <div class="print-head">
          <div><h2>${esc(ctx.state.settings.siteName)}</h2><p>Kasa, Banka ve Fon Hesapları Mizanı</p></div>
          <div class="text-right"><strong>${esc(fmtDate(todayISO()))}</strong></div>
        </div>
        <table class="print-table">
          <thead><tr><th>Hesap Adı</th><th>Tür</th><th>Banka / IBAN</th><th class="text-right">Açılış</th><th class="text-right">Güncel Bakiye</th></tr></thead>
          <tbody>
            ${ctx.state.accounts.map((a) => `<tr><td>${esc(a.name)}</td><td>${esc(a.type)}</td><td class="mono">${esc(a.bankName || '')} ${esc(a.iban || '')}</td><td class="text-right">${fmtMoney(a.openingBalance)}</td><td class="text-right fw-700">${fmtMoney(getAccountBalance(a.id))}</td></tr>`).join('')}
          </tbody>
        </table>
        <div class="print-totals"><div>Genel Toplam Likidite: <strong>${fmtMoney(total)}</strong></div></div>
      </div>
    `);
  });
}

function openAccountModal(ctx, id) {
  const isEdit = Boolean(id);
  const a = isEdit ? ctx.state.accounts.find((x) => x.id === id) : {};
  ctx.openModal({
    title: isEdit ? 'Hesap Düzenle' : 'Yeni Kasa / Banka / Fon Hesabı',
    body: `
      <form id="accForm" class="form-grid">
        <div class="field col-2"><label>Hesap Adı *</label><input name="name" class="input" value="${esc(a.name || '')}" required /></div>
        <div class="field"><label>Tür</label>
          <select name="type" class="input">
            ${['Banka', 'Kasa', 'Fon'].map((t) => `<option value="${t}" ${a.type === t ? 'selected' : ''}>${t}</option>`).join('')}
          </select>
        </div>
        <div class="field"><label>Açılış Bakiyesi (₺)</label><input type="number" step="0.01" name="openingBalance" class="input" value="${a.openingBalance ?? 0}" /></div>
        <div class="field"><label>Banka Adı</label><input name="bankName" class="input" value="${esc(a.bankName || '')}" /></div>
        <div class="field"><label>Renk</label><input type="color" name="color" class="input" value="${esc(a.color || '#1d4ed8')}" /></div>
        <div class="field col-2"><label>IBAN</label><input name="iban" class="input mono" value="${esc(a.iban || '')}" /></div>
        <div class="field col-2"><label>Not</label><textarea name="notes" class="input" rows="2">${esc(a.notes || '')}</textarea></div>
      </form>
    `,
    footer: `
      ${isEdit && ctx.state.accounts.length > 1 ? `<button class="btn btn-danger-soft mr-auto" id="delAcc">${icon('trash', 15)} Sil</button>` : ''}
      <button class="btn btn-secondary" data-modal-close>Vazgeç</button>
      <button class="btn btn-primary" id="saveAcc">Kaydet</button>
    `,
    onBind: (m) => {
      m.querySelector('#saveAcc').addEventListener('click', () => {
        const fd = new FormData(m.querySelector('#accForm'));
        const name = String(fd.get('name') || '').trim();
        if (!name) return ctx.toast('Hesap adı girin.', 'error');
        upsertRecord('accounts', {
          ...a,
          name,
          type: fd.get('type'),
          openingBalance: num(fd.get('openingBalance'), 0),
          bankName: fd.get('bankName'),
          iban: fd.get('iban'),
          color: fd.get('color'),
          notes: fd.get('notes'),
        }, { audit: `Hesap kaydedildi: ${name}` });
        ctx.closeModal();
        ctx.toast('Hesap kaydedildi.', 'success');
      });
      m.querySelector('#delAcc')?.addEventListener('click', () => {
        ctx.confirm('Bu hesap silinsin mi?', () => {
          deleteRecord('accounts', a.id, { audit: `Hesap silindi: ${a.name}` });
          ctx.closeModal();
        });
      });
    },
  });
}

function openTransferModal(ctx) {
  if (ctx.state.accounts.length < 2) return ctx.toast('Transfer için en az 2 hesap gerekir.', 'warning');
  ctx.openModal({
    title: 'Hesaplar Arası Virman / Transfer',
    body: `
      <form id="trForm" class="form-grid">
        <div class="field"><label>Kaynak Hesap *</label>
          <select name="fromAccountId" class="input">${ctx.state.accounts.map((a) => `<option value="${esc(a.id)}">${esc(a.name)} (${fmtMoney(getAccountBalance(a.id), false)})</option>`).join('')}</select>
        </div>
        <div class="field"><label>Hedef Hesap *</label>
          <select name="toAccountId" class="input">${ctx.state.accounts.map((a, i) => `<option value="${esc(a.id)}" ${i === 1 ? 'selected' : ''}>${esc(a.name)} (${fmtMoney(getAccountBalance(a.id), false)})</option>`).join('')}</select>
        </div>
        <div class="field"><label>Tutar (₺) *</label><input type="number" step="0.01" name="amount" class="input" required /></div>
        <div class="field"><label>Tarih</label><input type="date" name="date" class="input" value="${todayISO()}" required /></div>
        <div class="field"><label>Referans No</label><input name="reference" class="input" placeholder="VRM-..." /></div>
        <div class="field"><label>Açıklama</label><input name="description" class="input" placeholder="Örn. Demirbaş fonuna aktarım" /></div>
      </form>
    `,
    footer: `<button class="btn btn-secondary" data-modal-close>Vazgeç</button><button class="btn btn-primary" id="saveTr">Transferi Gerçekleştir</button>`,
    onBind: (m) => {
      m.querySelector('#saveTr').addEventListener('click', () => {
        const fd = new FormData(m.querySelector('#trForm'));
        const from = fd.get('fromAccountId');
        const to = fd.get('toAccountId');
        const amount = num(fd.get('amount'), 0);
        if (from === to) return ctx.toast('Kaynak ve hedef hesap aynı olamaz.', 'error');
        if (amount <= 0) return ctx.toast('Geçerli tutar girin.', 'error');
        upsertRecord('transfers', {
          fromAccountId: from,
          toAccountId: to,
          amount,
          date: fd.get('date'),
          reference: fd.get('reference'),
          description: fd.get('description') || 'Hesaplar arası virman',
        }, { audit: `${fmtMoney(amount)} virman: ${getAccount(from)?.name} → ${getAccount(to)?.name}` });
        ctx.closeModal();
        ctx.toast('Virman işlemi kaydedildi.', 'success');
      });
    },
  });
}
