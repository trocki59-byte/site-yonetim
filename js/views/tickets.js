// SiteDefter — Arıza, Talep (Kanban / Tablo) & Periyodik Bakım Takvimi

import { icon } from '../icons.js';
import {
  esc, fmtMoney, fmtDate, todayISO, addDays, daysBetween,
  TICKET_CATEGORIES, num, compressImageFile,
} from '../utils.js';
import { getUnitLabel, getSupplier, upsertRecord, deleteRecord } from '../db.js';
import { maybeUploadAttachment } from '../firebase.js';

let activeTab = 'tickets'; // 'tickets' | 'maintenance'
let viewMode = 'kanban'; // 'kanban' | 'table'

const STATUSES = ['Yeni', 'İnceleniyor', 'Atandı', 'Çözüldü'];

export function render(ctx) {
  const { state } = ctx;
  const openCount = state.tickets.filter((t) => t.status !== 'Çözüldü').length;
  const overdueMnt = state.maintenance.filter((m) => daysBetween(todayISO(), m.nextDate) < 0).length;

  return `
    <div class="tab-bar">
      <button class="tab-btn ${activeTab === 'tickets' ? 'active' : ''}" data-tkt-tab="tickets">${icon('wrench', 15)} Arıza &amp; Talepler (${openCount} açık)</button>
      <button class="tab-btn ${activeTab === 'maintenance' ? 'active' : ''}" data-tkt-tab="maintenance">${icon('calendarCheck', 15)} Periyodik Bakım Takvimi ${overdueMnt ? `<span class="badge badge-danger">${overdueMnt} gecikti</span>` : ''}</button>
    </div>

    ${activeTab === 'tickets' ? renderTickets(state) : renderMaintenance(state)}
  `;
}

function renderTickets(state) {
  return `
    <div class="card toolbar-card">
      <div class="toolbar">
        <div class="toolbar-left"><span class="muted">${state.tickets.length} toplam kayıt • ${state.tickets.filter((t) => t.status !== 'Çözüldü').length} aktif işlemde</span></div>
        <div class="toolbar-right">
          <div class="segmented">
            <button type="button" class="${viewMode === 'kanban' ? 'active' : ''}" data-tkt-view="kanban" title="Kanban">${icon('grid', 15)}</button>
            <button type="button" class="${viewMode === 'table' ? 'active' : ''}" data-tkt-view="table" title="Tablo">${icon('list', 15)}</button>
          </div>
          <button class="btn btn-primary btn-sm" id="btnNewTicket">${icon('plus', 15)} Yeni Arıza / Talep</button>
        </div>
      </div>
    </div>

    ${viewMode === 'kanban' ? `
      <div class="kanban-grid">
        ${STATUSES.map((st) => {
          const list = state.tickets.filter((t) => t.status === st);
          return `
            <div class="kanban-col">
              <div class="kanban-head">
                <strong>${esc(st)}</strong>
                <span class="badge badge-neutral">${list.length}</span>
              </div>
              <div class="kanban-body">
                ${list.map((t) => `
                  <div class="ticket-card" data-edit-tkt="${esc(t.id)}">
                    <div class="flex-between mb-1">
                      <span class="mono small muted">${esc(t.code)}</span>
                      <span class="badge ${t.priority === 'Acil' ? 'badge-danger' : t.priority === 'Yüksek' ? 'badge-warning' : t.priority === 'Orta' ? 'badge-info' : 'badge-neutral'}">${esc(t.priority)}</span>
                    </div>
                    <h4 class="ticket-title">${esc(t.title)}</h4>
                    <div class="muted small">${esc(t.category)} • ${esc(getUnitLabel(t.unitId))}</div>
                    ${t.assigneeName ? `<div class="small mt-1">Atanan: <strong>${esc(t.assigneeName)}</strong></div>` : ''}
                    <div class="ticket-foot">
                      <span class="muted small">${esc(fmtDate(t.createdAt))}</span>
                      ${t.estimatedCost > 0 ? `<strong class="tabular small">${esc(fmtMoney(t.actualCost || t.estimatedCost, false))}</strong>` : ''}
                    </div>
                  </div>
                `).join('') || '<div class="empty-inline small">Kayıt yok</div>'}
              </div>
            </div>
          `;
        }).join('')}
      </div>
    ` : `
      <div class="card">
        <div class="table-wrap">
          <table class="table">
            <thead><tr><th>Kod</th><th>Tarih</th><th>Daire</th><th>Başlık</th><th>Kategori</th><th>Öncelik</th><th>Atanan</th><th>Durum</th><th class="text-right">Maliyet</th></tr></thead>
            <tbody>
              ${state.tickets.map((t) => `
                <tr class="clickable" data-edit-tkt="${esc(t.id)}">
                  <td class="mono">${esc(t.code)}</td>
                  <td class="tabular">${esc(fmtDate(t.createdAt))}</td>
                  <td>${esc(getUnitLabel(t.unitId))}</td>
                  <td class="fw-600">${esc(t.title)}</td>
                  <td>${esc(t.category)}</td>
                  <td><span class="badge ${t.priority === 'Acil' ? 'badge-danger' : t.priority === 'Yüksek' ? 'badge-warning' : 'badge-neutral'}">${esc(t.priority)}</span></td>
                  <td>${esc(t.assigneeName || '-')}</td>
                  <td><span class="badge ${t.status === 'Çözüldü' ? 'badge-success' : 'badge-info'}">${esc(t.status)}</span></td>
                  <td class="text-right tabular">${t.actualCost || t.estimatedCost ? fmtMoney(t.actualCost || t.estimatedCost, false) : '-'}</td>
                </tr>
              `).join('') || '<tr><td colspan="9" class="empty-cell">Kayıt yok.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    `}
  `;
}

function renderMaintenance(state) {
  const today = todayISO();
  const rows = state.maintenance
    .map((m) => ({ ...m, daysLeft: daysBetween(today, m.nextDate) }))
    .sort((a, b) => a.daysLeft - b.daysLeft);

  return `
    <div class="card toolbar-card">
      <div class="toolbar">
        <div class="toolbar-left"><span class="muted">Asansör, hidrofor, yangın tüpü, kazan, su deposu ve ilaçlama periyodik takip planı</span></div>
        <div class="toolbar-right"><button class="btn btn-primary btn-sm" id="btnNewMnt">${icon('plus', 15)} Bakım Planı Ekle</button></div>
      </div>
    </div>
    <div class="card">
      <div class="table-wrap">
        <table class="table">
          <thead><tr><th>Ekipman / Hizmet</th><th>Kategori</th><th>Firma</th><th>Periyot</th><th>Son Bakım</th><th>Sonraki Tarih</th><th>Kalan</th><th class="text-right">Tahmini</th><th class="text-right">İşlem</th></tr></thead>
          <tbody>
            ${rows.map((m) => {
              const sup = getSupplier(m.supplierId);
              const badgeCls = m.daysLeft < 0 ? 'badge-danger' : m.daysLeft <= 21 ? 'badge-warning' : 'badge-success';
              const badgeTxt = m.daysLeft < 0 ? `${Math.abs(m.daysLeft)} gün gecikti` : `${m.daysLeft} gün`;
              return `
                <tr>
                  <td><div class="fw-600">${esc(m.assetName)}</div><div class="muted small">${esc(m.notes || '')}</div></td>
                  <td><span class="badge badge-neutral">${esc(m.category)}</span></td>
                  <td>${esc(sup?.name || '-')}</td>
                  <td>${m.intervalDays} gün</td>
                  <td class="tabular">${esc(fmtDate(m.lastDate))}</td>
                  <td class="tabular fw-600">${esc(fmtDate(m.nextDate))}</td>
                  <td><span class="badge ${badgeCls}">${badgeTxt}</span></td>
                  <td class="text-right tabular">${esc(fmtMoney(m.cost, false))}</td>
                  <td class="text-right nowrap">
                    <button class="btn btn-secondary btn-sm" data-done-mnt="${esc(m.id)}" title="Tamamlandı olarak işaretle ve sonraki tarihi planla">${icon('check', 13)} Yapıldı</button>
                    <button class="icon-btn-sm text-danger" data-del-mnt="${esc(m.id)}">${icon('trash', 14)}</button>
                  </td>
                </tr>
              `;
            }).join('') || '<tr><td colspan="9" class="empty-cell">Bakım planı yok.</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

export function bind(el, ctx) {
  el.querySelectorAll('[data-tkt-tab]').forEach((b) => b.addEventListener('click', () => { activeTab = b.dataset.tktTab; ctx.refresh(); }));
  el.querySelectorAll('[data-tkt-view]').forEach((b) => b.addEventListener('click', () => { viewMode = b.dataset.tktView; ctx.refresh(); }));
  el.querySelector('#btnNewTicket')?.addEventListener('click', () => openTicketModal(ctx, null));
  el.querySelectorAll('[data-edit-tkt]').forEach((b) => b.addEventListener('click', () => openTicketModal(ctx, b.dataset.editTkt)));

  el.querySelector('#btnNewMnt')?.addEventListener('click', () => openMntModal(ctx));
  el.querySelectorAll('[data-done-mnt]').forEach((b) => {
    b.addEventListener('click', () => {
      const m = ctx.state.maintenance.find((x) => x.id === b.dataset.doneMnt);
      if (!m) return;
      const today = todayISO();
      const nextDate = addDays(today, Number(m.intervalDays || 30));
      upsertRecord('maintenance', { ...m, lastDate: today, nextDate, status: 'Planlı' }, { audit: `${m.assetName} bakımı tamamlandı, yeni tarih: ${nextDate}` });
      ctx.toast(`Bakım tamamlandı! Bir sonraki tarih: ${fmtDate(nextDate)}`, 'success');
    });
  });
  el.querySelectorAll('[data-del-mnt]').forEach((b) => {
    b.addEventListener('click', () => ctx.confirm('Bakım planı silinsin mi?', () => deleteRecord('maintenance', b.dataset.delMnt, { audit: 'Bakım planı silindi.' })));
  });
}

export function openTicketModal(ctx, id = null) {
  const isEdit = Boolean(id);
  const t = isEdit ? ctx.state.tickets.find((x) => x.id === id) : {};
  let attachmentData = t.attachment || '';

  ctx.openModal({
    title: isEdit ? `Talep Düzenle (${t.code})` : 'Yeni Arıza / Talep Kaydı',
    size: 'lg',
    body: `
      <form id="tktForm" class="form-grid">
        <div class="field col-2"><label>Başlık *</label><input name="title" class="input" value="${esc(t.title || '')}" required placeholder="Örn. A Blok giriş kapısı hidroliği arızalı" /></div>
        <div class="field"><label>İlgili Daire / Ortak Alan</label>
          <select name="unitId" class="input">
            <option value="">Ortak Alan / Genel</option>
            ${ctx.state.units.map((u) => `<option value="${esc(u.id)}" ${t.unitId === u.id ? 'selected' : ''}>${esc(getUnitLabel(u))}</option>`).join('')}
          </select>
        </div>
        <div class="field"><label>Bildiren Kişi</label><input name="reporterName" class="input" value="${esc(t.reporterName || '')}" /></div>
        <div class="field"><label>Kategori</label>
          <select name="category" class="input">${TICKET_CATEGORIES.map((c) => `<option value="${c}" ${t.category === c ? 'selected' : ''}>${c}</option>`).join('')}</select>
        </div>
        <div class="field"><label>Öncelik</label>
          <select name="priority" class="input">${['Acil', 'Yüksek', 'Orta', 'Düşük'].map((p) => `<option value="${p}" ${(t.priority || 'Orta') === p ? 'selected' : ''}>${p}</option>`).join('')}</select>
        </div>
        <div class="field"><label>Durum</label>
          <select name="status" class="input">${STATUSES.map((s) => `<option value="${s}" ${(t.status || 'Yeni') === s ? 'selected' : ''}>${s}</option>`).join('')}</select>
        </div>
        <div class="field"><label>Atanan Firma / Tedarikçi</label>
          <select name="assigneeId" class="input">
            <option value="">Henüz atanmadı</option>
            ${ctx.state.suppliers.map((s) => `<option value="${esc(s.id)}" ${t.assigneeId === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}
          </select>
        </div>
        <div class="field"><label>Tahmini Maliyet (₺)</label><input type="number" name="estimatedCost" class="input" value="${t.estimatedCost || 0}" /></div>
        <div class="field"><label>Gerçekleşen Maliyet (₺)</label><input type="number" name="actualCost" class="input" value="${t.actualCost || 0}" /></div>
        <div class="field col-2"><label>Detay / Açıklama</label><textarea name="description" class="input" rows="3">${esc(t.description || '')}</textarea></div>
        <div class="field col-2"><label>Fotoğraf Ekle (Opsiyonel)</label>
          <input type="file" id="tktFile" class="input" accept="image/*" />
          ${attachmentData ? `<img src="${esc(attachmentData)}" class="preview-thumb mt-2" alt="Arıza fotoğrafı" />` : ''}
        </div>
      </form>
    `,
    footer: `
      ${isEdit ? `<button class="btn btn-danger-soft mr-auto" id="delTkt">${icon('trash', 15)} Sil</button>` : ''}
      <button class="btn btn-secondary" data-modal-close>Vazgeç</button>
      <button class="btn btn-primary" id="saveTkt">Kaydet</button>
    `,
    onBind: (m) => {
      m.querySelector('#tktFile').addEventListener('change', async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        attachmentData = await compressImageFile(f, 900, 0.78);
        ctx.toast('Fotoğraf eklendi.', 'info');
      });
      m.querySelector('#saveTkt').addEventListener('click', async () => {
        const fd = new FormData(m.querySelector('#tktForm'));
        const title = String(fd.get('title') || '').trim();
        if (!title) return ctx.toast('Başlık zorunludur.', 'error');
        const unitId = fd.get('unitId');
        const unit = ctx.state.units.find((u) => u.id === unitId);
        const assigneeId = fd.get('assigneeId');
        const sup = getSupplier(assigneeId);
        const tempId = t.id || `tkt_${Date.now().toString(36)}`;
        if (attachmentData && attachmentData.startsWith('data:')) {
          attachmentData = await maybeUploadAttachment('tickets', tempId, attachmentData);
        }
        const status = fd.get('status');
        upsertRecord('tickets', {
          ...t,
          id: tempId,
          code: t.code || `ARZ-${Math.floor(1050 + Math.random() * 8900)}`,
          title,
          unitId,
          blockId: unit?.blockId || '',
          reporterName: fd.get('reporterName') || 'Site Yönetimi',
          category: fd.get('category'),
          priority: fd.get('priority'),
          status,
          assigneeId,
          assigneeName: sup?.name || '',
          estimatedCost: num(fd.get('estimatedCost'), 0),
          actualCost: num(fd.get('actualCost'), 0),
          description: fd.get('description'),
          attachment: attachmentData,
          createdAt: t.createdAt || new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          resolvedAt: status === 'Çözüldü' ? (t.resolvedAt || todayISO()) : '',
        }, { audit: `Arıza kaydı ${isEdit ? 'güncellendi' : 'açıldı'}: ${title}` });
        ctx.closeModal();
        ctx.toast('Arıza kaydı kaydedildi.', 'success');
      });
      m.querySelector('#delTkt')?.addEventListener('click', () => {
        ctx.confirm('Arıza kaydı silinsin mi?', () => {
          deleteRecord('tickets', t.id, { audit: `Arıza silindi: ${t.code}` });
          ctx.closeModal();
        });
      });
    },
  });
}

function openMntModal(ctx) {
  ctx.openModal({
    title: 'Yeni Periyodik Bakım Planı',
    body: `
      <form id="mntForm" class="form-grid">
        <div class="field col-2"><label>Ekipman / Hizmet Adı *</label><input name="assetName" class="input" required placeholder="Örn. Jeneratör Aylık Test ve Bakım" /></div>
        <div class="field"><label>Kategori</label><input name="category" class="input" value="Teknik Bakım" /></div>
        <div class="field"><label>Periyot (Gün)</label><input type="number" name="intervalDays" class="input" value="30" /></div>
        <div class="field"><label>Son Bakım Tarihi</label><input type="date" name="lastDate" class="input" value="${todayISO()}" /></div>
        <div class="field"><label>Sonraki Hedef Tarih</label><input type="date" name="nextDate" class="input" value="${addDays(todayISO(), 30)}" /></div>
        <div class="field"><label>Sorumlu Firma</label>
          <select name="supplierId" class="input">
            <option value="">Belirtilmedi</option>
            ${ctx.state.suppliers.map((s) => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('')}
          </select>
        </div>
        <div class="field"><label>Tahmini Maliyet (₺)</label><input type="number" name="cost" class="input" value="0" /></div>
        <div class="field col-2"><label>Not</label><textarea name="notes" class="input" rows="2"></textarea></div>
      </form>
    `,
    footer: `<button class="btn btn-secondary" data-modal-close>Vazgeç</button><button class="btn btn-primary" id="saveMnt">Kaydet</button>`,
    onBind: (m) => {
      m.querySelector('#saveMnt').addEventListener('click', () => {
        const fd = new FormData(m.querySelector('#mntForm'));
        const name = String(fd.get('assetName') || '').trim();
        if (!name) return ctx.toast('Ekipman adı zorunludur.', 'error');
        upsertRecord('maintenance', {
          assetName: name,
          category: fd.get('category'),
          supplierId: fd.get('supplierId'),
          intervalDays: num(fd.get('intervalDays'), 30),
          lastDate: fd.get('lastDate'),
          nextDate: fd.get('nextDate'),
          cost: num(fd.get('cost'), 0),
          status: 'Planlı',
          notes: fd.get('notes'),
        }, { audit: `Periyodik bakım eklendi: ${name}` });
        ctx.closeModal();
        ctx.toast('Bakım planı eklendi.', 'success');
      });
    },
  });
}
