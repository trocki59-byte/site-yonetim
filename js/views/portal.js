// SiteDefter — Sakin Portalı Önizleme (Daire sakininin gördüğü ekran)

import { icon } from '../icons.js';
import { esc, fmtMoney, fmtDate, fmtPeriod, copyText, todayISO } from '../utils.js';
import { getUnitLabel, getUnitPrimaryResident, getUnitBalance, getDueRemaining, upsertRecord } from '../db.js';

let previewUnitId = '';

export function render(ctx) {
  const { state } = ctx;
  if (!previewUnitId || !state.units.some((u) => u.id === previewUnitId)) {
    previewUnitId = state.units[4]?.id || state.units[0]?.id || '';
  }
  const unit = state.units.find((u) => u.id === previewUnitId);
  const res = getUnitPrimaryResident(unit);
  const bal = unit ? getUnitBalance(unit.id) : { balance: 0, overdue: 0, totalPaid: 0 };
  const openDues = state.dues.filter((d) => d.unitId === previewUnitId && getDueRemaining(d) > 0.01);
  const recentPays = state.payments.filter((p) => p.unitId === previewUnitId && p.status !== 'İptal').slice(0, 5);
  const anns = state.announcements.slice(0, 3);
  const s = state.settings;

  return `
    <div class="alert-banner is-info mb-3">
      ${icon('eye', 16)}
      <div class="alert-banner-body">
        <strong>Sakin Portalı Önizleme Modu:</strong>
        <span>Bir daire seçerek sakinlerin göreceği bakiye, duyuru, IBAN ve talep ekranını deneyimleyin.</span>
      </div>
      <select id="portalUnitSel" class="input" style="max-width:260px">
        ${state.units.map((u) => `<option value="${esc(u.id)}" ${u.id === previewUnitId ? 'selected' : ''}>${esc(getUnitLabel(u))} — ${esc(getUnitPrimaryResident(u)?.fullName || 'Boş')}</option>`).join('')}
      </select>
    </div>

    <div class="portal-hero mb-3">
      <div>
        <div class="portal-kicker">${esc(s.siteName)} • Sakin Portalı</div>
        <h2>Hoş geldiniz, ${esc(res?.fullName || 'Sayın Sakin')}</h2>
        <p>${esc(getUnitLabel(unit))} • ${esc(unit?.type || '')} • ${unit?.grossM2 || 0} m²</p>
      </div>
      <div class="portal-bal-box">
        <span>Güncel Borcunuz</span>
        <strong class="tabular">${esc(fmtMoney(bal.balance))}</strong>
        ${bal.overdue > 0 ? `<small>Vadesi geçen: ${esc(fmtMoney(bal.overdue))}</small>` : '<small>Gecikmiş borcunuz yok ✓</small>'}
      </div>
    </div>

    <div class="grid-1-1">
      <section class="card">
        <div class="card-header"><h3>Açık Borçlar &amp; Banka Bilgisi</h3></div>
        <div class="card-body">
          <div class="iban-box mb-3">
            <div><small class="muted">${esc(s.bankName)} — ${esc(s.accountHolder)}</small><div class="mono fw-700">${esc(s.iban)}</div></div>
            <button class="btn btn-secondary btn-sm" id="portalCopyIban">${icon('copy', 14)} Kopyala</button>
          </div>
          ${openDues.length ? openDues.map((d) => `
            <div class="list-tile">
              <div class="list-tile-main"><strong>${esc(fmtPeriod(d.period))} ${esc(d.type)}</strong><div class="list-tile-sub">Son ödeme: ${esc(fmtDate(d.dueDate))}</div></div>
              <strong class="tabular text-danger">${esc(fmtMoney(getDueRemaining(d)))}</strong>
            </div>
          `).join('') : '<div class="empty-inline text-success">Açık borcunuz bulunmamaktadır. Teşekkür ederiz!</div>'}
        </div>
      </section>

      <section class="card">
        <div class="card-header"><h3>Son Ödemeleriniz</h3></div>
        <div class="card-body">
          ${recentPays.map((p) => `
            <div class="list-tile">
              <div class="list-tile-main"><strong>${esc(p.receiptNo)}</strong><div class="list-tile-sub">${esc(fmtDate(p.date))} • ${esc(p.method)}</div></div>
              <strong class="tabular text-success">${esc(fmtMoney(p.amount))}</strong>
            </div>
          `).join('') || '<div class="empty-inline">Ödeme kaydı bulunamadı.</div>'}
        </div>
      </section>
    </div>

    <div class="grid-1-1">
      <section class="card">
        <div class="card-header"><h3>Güncel Site Duyuruları</h3></div>
        <div class="card-body stack-sm">
          ${anns.map((a) => `<div class="list-tile"><div class="list-tile-main"><strong>${esc(a.title)}</strong><div class="list-tile-sub">${esc(a.content)}</div></div></div>`).join('') || '<div class="empty-inline">Duyuru yok.</div>'}
        </div>
      </section>

      <section class="card">
        <div class="card-header"><h3>Yönetime Hızlı Arıza / Talep Bildir</h3></div>
        <div class="card-body">
          <form id="portalTicketForm" class="stack-sm">
            <input name="title" class="input" placeholder="Konu (Örn. Koridor lambası yanmıyor)" required />
            <textarea name="description" class="input" rows="3" placeholder="Detaylı açıklama…" required></textarea>
            <button type="submit" class="btn btn-primary">${icon('plus', 15)} Talep Gönder</button>
          </form>
        </div>
      </section>
    </div>
  `;
}

export function bind(el, ctx) {
  el.querySelector('#portalUnitSel')?.addEventListener('change', (e) => { previewUnitId = e.target.value; ctx.refresh(); });
  el.querySelector('#portalCopyIban')?.addEventListener('click', () => copyText(ctx.state.settings.iban).then(() => ctx.toast('IBAN kopyalandı.', 'success')));
  el.querySelector('#portalTicketForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const unit = ctx.state.units.find((u) => u.id === previewUnitId);
    const res = getUnitPrimaryResident(unit);
    upsertRecord('tickets', {
      code: `ARZ-${Math.floor(1050 + Math.random() * 8900)}`,
      unitId: previewUnitId,
      blockId: unit?.blockId || '',
      reporterName: res?.fullName || 'Sakin',
      category: 'Ortak Alan',
      priority: 'Orta',
      status: 'Yeni',
      title: fd.get('title').trim(),
      description: fd.get('description').trim(),
      estimatedCost: 0,
      actualCost: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }, { audit: `Sakin portalından talep: ${fd.get('title')}` });
    e.target.reset();
    ctx.toast('Talebiniz yönetime iletildi (Arıza & Talep modülünde görünüyor).', 'success');
  });
}
