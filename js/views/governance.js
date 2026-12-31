// SiteDefter — Duyurular, Genel Kurul Karar Defteri & Anketler

import { icon } from '../icons.js';
import { esc, fmtDate, todayISO, addDays, copyText } from '../utils.js';
import { upsertRecord, deleteRecord, votePoll } from '../db.js';

let activeTab = 'announcements'; // 'announcements' | 'decisions' | 'polls'

export function render(ctx) {
  const { state } = ctx;
  return `
    <div class="tab-bar">
      <button class="tab-btn ${activeTab === 'announcements' ? 'active' : ''}" data-gov-tab="announcements">${icon('megaphone', 15)} Duyurular (${state.announcements.length})</button>
      <button class="tab-btn ${activeTab === 'decisions' ? 'active' : ''}" data-gov-tab="decisions">${icon('scale', 15)} Karar Defteri (${state.decisions.length})</button>
      <button class="tab-btn ${activeTab === 'polls' ? 'active' : ''}" data-gov-tab="polls">${icon('vote', 15)} Anket &amp; Oylama (${state.polls.length})</button>
    </div>
    ${activeTab === 'announcements' ? renderAnnouncements(state) : activeTab === 'decisions' ? renderDecisions(state) : renderPolls(state)}
  `;
}

function renderAnnouncements(state) {
  const list = state.announcements.slice().sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || String(b.createdAt).localeCompare(String(a.createdAt)));
  return `
    <div class="card toolbar-card">
      <div class="toolbar">
        <div class="toolbar-left"><span class="muted">Asansör panosu, WhatsApp grubu ve sakin portalı duyuruları</span></div>
        <div class="toolbar-right"><button class="btn btn-primary btn-sm" id="btnNewAnn">${icon('plus', 15)} Yeni Duyuru</button></div>
      </div>
    </div>
    <div class="stack-md">
      ${list.map((a) => `
        <article class="card ann-card ${a.priority === 'Acil' ? 'border-danger' : a.pinned ? 'border-primary' : ''}">
          <div class="flex-between gap-2 mb-2 wrap">
            <div class="flex gap-2" style="align-items:center">
              ${a.pinned ? `<span class="badge badge-info">${icon('pin', 12)} Sabit</span>` : ''}
              <span class="badge ${a.priority === 'Acil' ? 'badge-danger' : a.priority === 'Önemli' ? 'badge-warning' : 'badge-neutral'}">${esc(a.priority)}</span>
              <span class="badge badge-neutral">${esc(a.target)}</span>
              <span class="muted small tabular">${esc(fmtDate(a.createdAt))}</span>
            </div>
            <div class="nowrap">
              <button class="icon-btn-sm" data-copy-ann="${esc(a.id)}" title="WhatsApp metnini kopyala">${icon('copy', 14)}</button>
              <button class="icon-btn-sm" data-print-ann="${esc(a.id)}" title="A4 İlan Panosu yazdır">${icon('printer', 14)}</button>
              <button class="icon-btn-sm text-danger" data-del-ann="${esc(a.id)}" title="Sil">${icon('trash', 14)}</button>
            </div>
          </div>
          <h3>${esc(a.title)}</h3>
          <p class="mt-2">${esc(a.content)}</p>
        </article>
      `).join('') || '<div class="card empty-state">Henüz duyuru yok.</div>'}
    </div>
  `;
}

function renderDecisions(state) {
  return `
    <div class="card toolbar-card">
      <div class="toolbar">
        <div class="toolbar-left"><span class="muted">Olağan / Olağanüstü Genel Kurul ve Yönetim Kurulu resmi karar arşivi</span></div>
        <div class="toolbar-right"><button class="btn btn-primary btn-sm" id="btnNewDec">${icon('plus', 15)} Karar Ekle</button></div>
      </div>
    </div>
    <div class="stack-md">
      ${state.decisions.slice().sort((a, b) => String(b.date).localeCompare(String(a.date))).map((d) => `
        <div class="card">
          <div class="card-body">
            <div class="flex-between gap-2 mb-2 wrap">
              <div class="flex gap-2" style="align-items:center">
                <span class="mono badge badge-info">Karar #${esc(d.number)}</span>
                <span class="badge badge-neutral">${esc(d.meetingType)}</span>
                <span class="badge ${d.status === 'Tamamlandı' ? 'badge-success' : 'badge-warning'}">${esc(d.status)}</span>
                <span class="muted small tabular">${esc(fmtDate(d.date))}</span>
              </div>
              <button class="icon-btn-sm text-danger" data-del-dec="${esc(d.id)}">${icon('trash', 14)}</button>
            </div>
            <h3>${esc(d.title)}</h3>
            <div class="muted small mt-1">Katılım: ${esc(d.quorumText || '-')} • Oylama: <strong>${esc(d.voteType)}</strong></div>
            <p class="mt-2">${esc(d.summary)}</p>
          </div>
        </div>
      `).join('') || '<div class="card empty-state">Henüz karar kaydı yok.</div>'}
    </div>
  `;
}

function renderPolls(state) {
  return `
    <div class="card toolbar-card">
      <div class="toolbar">
        <div class="toolbar-left"><span class="muted">Site sakinlerinin görüşünü almak için hızlı oylama başlatın</span></div>
        <div class="toolbar-right"><button class="btn btn-primary btn-sm" id="btnNewPoll">${icon('plus', 15)} Yeni Anket</button></div>
      </div>
    </div>
    <div class="card-grid-2">
      ${state.polls.map((poll) => {
        const totalVotes = poll.options.reduce((s, o) => s + Number(o.votes || 0), 0);
        return `
          <div class="card entity-card">
            <div class="flex-between mb-2">
              <span class="badge ${poll.status === 'Aktif' ? 'badge-success' : 'badge-neutral'}">${esc(poll.status)}</span>
              <div class="flex gap-2" style="align-items:center">
                <span class="muted small">Bitiş: ${esc(fmtDate(poll.endsAt))}</span>
                <button class="icon-btn-sm text-danger" data-del-poll="${esc(poll.id)}">${icon('trash', 14)}</button>
              </div>
            </div>
            <h4>${esc(poll.title)}</h4>
            <p class="muted small mt-1 mb-3">${esc(poll.description || '')}</p>
            <div class="poll-options">
              ${poll.options.map((opt) => {
                const pct = totalVotes > 0 ? (opt.votes / totalVotes) * 100 : 0;
                return `
                  <div class="poll-row">
                    <div class="flex-between small mb-1">
                      <strong>${esc(opt.label)}</strong>
                      <span class="tabular">${opt.votes} oy (%${pct.toFixed(0)})</span>
                    </div>
                    <div class="progress-track"><div class="progress-fill" style="width:${pct.toFixed(1)}%;background:var(--primary)"></div></div>
                    ${poll.status === 'Aktif' ? `<button class="btn btn-ghost btn-sm mt-1" data-vote="${esc(poll.id)}|${esc(opt.id)}">+1 Oy Ekle</button>` : ''}
                  </div>
                `;
              }).join('')}
            </div>
            <div class="muted small mt-2">Toplam ${totalVotes} oy kullanıldı.</div>
          </div>
        `;
      }).join('') || '<div class="empty-inline">Henüz anket oluşturulmadı.</div>'}
    </div>
  `;
}

export function bind(el, ctx) {
  el.querySelectorAll('[data-gov-tab]').forEach((b) => b.addEventListener('click', () => { activeTab = b.dataset.govTab; ctx.refresh(); }));
  el.querySelector('#btnNewAnn')?.addEventListener('click', () => openAnnModal(ctx));
  el.querySelector('#btnNewDec')?.addEventListener('click', () => openDecModal(ctx));
  el.querySelector('#btnNewPoll')?.addEventListener('click', () => openPollModal(ctx));

  el.querySelectorAll('[data-copy-ann]').forEach((b) => {
    b.addEventListener('click', () => {
      const a = ctx.state.announcements.find((x) => x.id === b.dataset.copyAnn);
      if (!a) return;
      copyText(`*${ctx.state.settings.siteName} — ${a.title}*\n\n${a.content}\n\n— Site Yönetimi`).then(() => ctx.toast('Duyuru metni panoya kopyalandı.', 'success'));
    });
  });
  el.querySelectorAll('[data-print-ann]').forEach((b) => {
    b.addEventListener('click', () => {
      const a = ctx.state.announcements.find((x) => x.id === b.dataset.printAnn);
      if (!a) return;
      ctx.printHtml(`
        <div class="print-sheet notice-sheet">
          <div class="notice-banner">${esc(ctx.state.settings.siteName)} — DUYURU</div>
          <h1 class="notice-title">${esc(a.title)}</h1>
          <p class="notice-meta">Tarih: ${esc(fmtDate(a.createdAt))} • Kapsam: ${esc(a.target)} • Öncelik: ${esc(a.priority)}</p>
          <div class="notice-content">${esc(a.content)}</div>
          <div class="notice-sign"><strong>${esc(ctx.state.settings.managerName || 'Site Yönetimi')}</strong><div>Site Yöneticisi</div></div>
        </div>
      `);
    });
  });
  el.querySelectorAll('[data-del-ann]').forEach((b) => b.addEventListener('click', () => ctx.confirm('Duyuru silinsin mi?', () => deleteRecord('announcements', b.dataset.delAnn))));
  el.querySelectorAll('[data-del-dec]').forEach((b) => b.addEventListener('click', () => ctx.confirm('Karar kaydı silinsin mi?', () => deleteRecord('decisions', b.dataset.delDec))));
  el.querySelectorAll('[data-del-poll]').forEach((b) => b.addEventListener('click', () => ctx.confirm('Anket silinsin mi?', () => deleteRecord('polls', b.dataset.delPoll))));
  el.querySelectorAll('[data-vote]').forEach((b) => {
    b.addEventListener('click', () => {
      const [pollId, optId] = b.dataset.vote.split('|');
      votePoll(pollId, optId);
      ctx.toast('Oy kaydedildi.', 'success');
    });
  });
}

function openAnnModal(ctx) {
  ctx.openModal({
    title: 'Yeni Duyuru Yayınla',
    body: `
      <form id="annForm" class="form-grid">
        <div class="field col-2"><label>Başlık *</label><input name="title" class="input" required /></div>
        <div class="field"><label>Öncelik</label><select name="priority" class="input"><option>Normal</option><option>Önemli</option><option>Acil</option></select></div>
        <div class="field"><label>Hedef Kitle</label><select name="target" class="input"><option>Tüm Site</option><option>Sadece Malikler</option>${ctx.state.blocks.map((b) => `<option>${esc(b.name)}</option>`).join('')}</select></div>
        <div class="field col-2"><label>Duyuru Metni *</label><textarea name="content" class="input" rows="5" required></textarea></div>
        <div class="field col-2"><label class="checkbox"><input type="checkbox" name="pinned" /> Ana sayfada üstte sabitle</label></div>
      </form>
    `,
    footer: `<button class="btn btn-secondary" data-modal-close>Vazgeç</button><button class="btn btn-primary" id="saveAnn">Yayınla</button>`,
    onBind: (m) => {
      m.querySelector('#saveAnn').addEventListener('click', () => {
        const fd = new FormData(m.querySelector('#annForm'));
        if (!fd.get('title')?.trim()) return ctx.toast('Başlık girin.', 'error');
        upsertRecord('announcements', {
          title: fd.get('title').trim(),
          content: fd.get('content').trim(),
          priority: fd.get('priority'),
          target: fd.get('target'),
          pinned: fd.get('pinned') === 'on',
          author: ctx.state.settings.managerName || 'Site Yönetimi',
          createdAt: todayISO(),
          expiresAt: addDays(todayISO(), 30),
        }, { audit: `Duyuru yayınlandı: ${fd.get('title')}` });
        ctx.closeModal();
        ctx.toast('Duyuru yayınlandı.', 'success');
      });
    },
  });
}

function openDecModal(ctx) {
  ctx.openModal({
    title: 'Karar Defterine Yeni Kayıt',
    size: 'lg',
    body: `
      <form id="decForm" class="form-grid">
        <div class="field"><label>Karar No *</label><input name="number" class="input" value="${new Date().getFullYear()}/${String(ctx.state.decisions.length + 1).padStart(2, '0')}" required /></div>
        <div class="field"><label>Toplantı Tarihi</label><input type="date" name="date" class="input" value="${todayISO()}" /></div>
        <div class="field"><label>Toplantı Türü</label><select name="meetingType" class="input"><option>Yönetim Kurulu</option><option>Olağan Genel Kurul</option><option>Olağanüstü Genel Kurul</option></select></div>
        <div class="field"><label>Oylama Sonucu</label><select name="voteType" class="input"><option>Oy Birliği</option><option>Oy Çokluğu</option></select></div>
        <div class="field col-2"><label>Karar Başlığı *</label><input name="title" class="input" required /></div>
        <div class="field"><label>Katılım / Nisap</label><input name="quorumText" class="input" placeholder="Örn. 18/24 malik (%76 arsa payı)" /></div>
        <div class="field"><label>Durum</label><select name="status" class="input"><option>Uygulamada</option><option>Planlandı</option><option>Tamamlandı</option></select></div>
        <div class="field col-2"><label>Karar Metni *</label><textarea name="summary" class="input" rows="4" required></textarea></div>
      </form>
    `,
    footer: `<button class="btn btn-secondary" data-modal-close>Vazgeç</button><button class="btn btn-primary" id="saveDec">Deftere Kaydet</button>`,
    onBind: (m) => {
      m.querySelector('#saveDec').addEventListener('click', () => {
        const fd = new FormData(m.querySelector('#decForm'));
        if (!fd.get('title')?.trim()) return ctx.toast('Başlık girin.', 'error');
        upsertRecord('decisions', {
          number: fd.get('number'),
          date: fd.get('date'),
          meetingType: fd.get('meetingType'),
          voteType: fd.get('voteType'),
          title: fd.get('title').trim(),
          quorumText: fd.get('quorumText'),
          status: fd.get('status'),
          summary: fd.get('summary').trim(),
        }, { audit: `Karar eklendi: #${fd.get('number')} ${fd.get('title')}` });
        ctx.closeModal();
        ctx.toast('Karar defterine işlendi.', 'success');
      });
    },
  });
}

function openPollModal(ctx) {
  ctx.openModal({
    title: 'Yeni Site Anketi Oluştur',
    body: `
      <form id="polForm" class="form-grid">
        <div class="field col-2"><label>Soru *</label><input name="title" class="input" required /></div>
        <div class="field col-2"><label>Açıklama</label><textarea name="description" class="input" rows="2"></textarea></div>
        <div class="field col-2"><label>Seçenekler (Her satıra bir seçenek)</label><textarea name="options" class="input" rows="3" required>Evet, uygun&#10;Hayır, uygun değil&#10;Kararsızım</textarea></div>
        <div class="field"><label>Bitiş Tarihi</label><input type="date" name="endsAt" class="input" value="${addDays(todayISO(), 14)}" /></div>
      </form>
    `,
    footer: `<button class="btn btn-secondary" data-modal-close>Vazgeç</button><button class="btn btn-primary" id="savePoll">Anketi Başlat</button>`,
    onBind: (m) => {
      m.querySelector('#savePoll').addEventListener('click', () => {
        const fd = new FormData(m.querySelector('#polForm'));
        const opts = String(fd.get('options') || '').split('\n').map((s) => s.trim()).filter(Boolean);
        if (!fd.get('title')?.trim() || opts.length < 2) return ctx.toast('Soru ve en az 2 seçenek girin.', 'error');
        upsertRecord('polls', {
          title: fd.get('title').trim(),
          description: fd.get('description'),
          options: opts.map((label, i) => ({ id: `o_${i}`, label, votes: 0 })),
          endsAt: fd.get('endsAt'),
          status: 'Aktif',
          createdAt: todayISO(),
        }, { audit: `Anket başlatıldı: ${fd.get('title')}` });
        ctx.closeModal();
        ctx.toast('Anket başlatıldı.', 'success');
      });
    },
  });
}
