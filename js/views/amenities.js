// SiteDefter — Ortak Alan Rezervasyonları (Çakışma kontrolü ile)

import { icon } from '../icons.js';
import { esc, fmtMoney, fmtDate, todayISO, addDays, num } from '../utils.js';
import { getUnitLabel, getUnitPrimaryResident, upsertRecord, deleteRecord } from '../db.js';

export function render(ctx) {
  const { state } = ctx;
  const rows = state.reservations.slice().sort((a, b) => String(a.date).localeCompare(String(b.date)));

  return `
    <div class="card-grid-4 mb-3">
      ${state.amenities.map((a) => `
        <div class="card account-card">
          <div class="account-stripe" style="background:${esc(a.color || '#0f766e')}"></div>
          <h4>${esc(a.name)}</h4>
          <div class="muted small mt-1">Kapasite: ${a.capacity} kişi • ${esc(a.openHours)}</div>
          <div class="mt-2 small">
            Ücret: <strong>${a.fee > 0 ? fmtMoney(a.fee, false) : 'Ücretsiz'}</strong>
            ${a.deposit > 0 ? ` • Depozito: <strong>${fmtMoney(a.deposit, false)}</strong>` : ''}
          </div>
          <div class="muted small mt-2">${esc(a.rules)}</div>
        </div>
      `).join('')}
    </div>

    <div class="card">
      <div class="card-header">
        <div>
          <h3>Rezervasyon Takvimi &amp; Liste</h3>
          <p class="card-sub">Aynı saat aralığında çakışan rezervasyonlar otomatik engellenir</p>
        </div>
        <button class="btn btn-primary btn-sm" id="btnNewRsv">${icon('plus', 15)} Yeni Rezervasyon</button>
      </div>
      <div class="table-wrap">
        <table class="table">
          <thead><tr><th>Tarih</th><th>Saat</th><th>Ortak Alan</th><th>Daire</th><th>Sakin</th><th>Kişi</th><th>Ücret / Not</th><th>Durum</th><th class="text-right">İşlem</th></tr></thead>
          <tbody>
            ${rows.map((r) => {
              const am = state.amenities.find((a) => a.id === r.amenityId);
              return `
                <tr class="${r.status === 'İptal' ? 'row-muted' : ''}">
                  <td class="tabular fw-600">${esc(fmtDate(r.date))}</td>
                  <td class="tabular">${esc(r.startTime)} – ${esc(r.endTime)}</td>
                  <td>${esc(am?.name || '-')}</td>
                  <td>${esc(getUnitLabel(r.unitId))}</td>
                  <td>${esc(r.residentName)}</td>
                  <td class="tabular">${r.guests || 1}</td>
                  <td class="small">${r.fee > 0 ? fmtMoney(r.fee, false) : 'Ücretsiz'} <div class="muted">${esc(r.note || r.depositNote || '')}</div></td>
                  <td><span class="badge ${r.status === 'Onaylandı' ? 'badge-success' : r.status === 'Bekliyor' ? 'badge-warning' : 'badge-danger'}">${esc(r.status)}</span></td>
                  <td class="text-right nowrap">
                    ${r.status === 'Bekliyor' ? `<button class="icon-btn-sm text-success" data-ok-rsv="${esc(r.id)}" title="Onayla">${icon('checkCircle', 14)}</button>` : ''}
                    <button class="icon-btn-sm text-danger" data-del-rsv="${esc(r.id)}" title="Sil">${icon('trash', 14)}</button>
                  </td>
                </tr>
              `;
            }).join('') || '<tr><td colspan="9" class="empty-cell">Henüz rezervasyon yok.</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

export function bind(el, ctx) {
  el.querySelector('#btnNewRsv')?.addEventListener('click', () => openRsvModal(ctx));
  el.querySelectorAll('[data-ok-rsv]').forEach((b) => {
    b.addEventListener('click', () => {
      const r = ctx.state.reservations.find((x) => x.id === b.dataset.okRsv);
      if (r) upsertRecord('reservations', { ...r, status: 'Onaylandı' }, { audit: 'Rezervasyon onaylandı.' });
      ctx.toast('Rezervasyon onaylandı.', 'success');
    });
  });
  el.querySelectorAll('[data-del-rsv]').forEach((b) => {
    b.addEventListener('click', () => ctx.confirm('Rezervasyon silinsin mi?', () => deleteRecord('reservations', b.dataset.delRsv)));
  });
}

function openRsvModal(ctx) {
  ctx.openModal({
    title: 'Yeni Ortak Alan Rezervasyonu',
    body: `
      <form id="rsvForm" class="form-grid">
        <div class="field col-2"><label>Ortak Alan *</label>
          <select name="amenityId" class="input">${ctx.state.amenities.map((a) => `<option value="${esc(a.id)}">${esc(a.name)}</option>`).join('')}</select>
        </div>
        <div class="field"><label>Daire *</label>
          <select name="unitId" class="input">${ctx.state.units.map((u) => `<option value="${esc(u.id)}">${esc(getUnitLabel(u))}</option>`).join('')}</select>
        </div>
        <div class="field"><label>Tarih *</label><input type="date" name="date" class="input" value="${addDays(todayISO(), 2)}" required /></div>
        <div class="field"><label>Başlangıç</label><input type="time" name="startTime" class="input" value="14:00" required /></div>
        <div class="field"><label>Bitiş</label><input type="time" name="endTime" class="input" value="18:00" required /></div>
        <div class="field"><label>Kişi Sayısı</label><input type="number" name="guests" class="input" value="10" /></div>
        <div class="field"><label>Durum</label><select name="status" class="input"><option>Onaylandı</option><option>Bekliyor</option></select></div>
        <div class="field col-2"><label>Not / Depozito</label><input name="note" class="input" /></div>
      </form>
    `,
    footer: `<button class="btn btn-secondary" data-modal-close>Vazgeç</button><button class="btn btn-primary" id="saveRsv">Kaydet</button>`,
    onBind: (m) => {
      m.querySelector('#saveRsv').addEventListener('click', () => {
        const fd = new FormData(m.querySelector('#rsvForm'));
        const amenityId = fd.get('amenityId');
        const date = fd.get('date');
        const start = fd.get('startTime');
        const end = fd.get('endTime');
        if (start >= end) return ctx.toast('Bitiş saati başlangıçtan sonra olmalıdır.', 'error');
        const conflict = ctx.state.reservations.find((r) =>
          r.amenityId === amenityId && r.date === date && r.status !== 'İptal' && start < r.endTime && end > r.startTime
        );
        if (conflict) return ctx.toast(`Çakışma! ${conflict.startTime}–${conflict.endTime} aralığı ${getUnitLabel(conflict.unitId)} için ayrılmış.`, 'error');
        const unit = ctx.state.units.find((u) => u.id === fd.get('unitId'));
        const am = ctx.state.amenities.find((a) => a.id === amenityId);
        upsertRecord('reservations', {
          amenityId,
          unitId: unit.id,
          residentName: getUnitPrimaryResident(unit)?.fullName || 'Sakin',
          date,
          startTime: start,
          endTime: end,
          guests: num(fd.get('guests'), 1),
          status: fd.get('status'),
          fee: am?.fee || 0,
          note: fd.get('note'),
        }, { audit: `Rezervasyon: ${am?.name} (${date})` });
        ctx.closeModal();
        ctx.toast('Rezervasyon oluşturuldu.', 'success');
      });
    },
  });
}
