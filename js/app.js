// SiteDefter — Main Application Shell, Router, Global Search, Modals, Drawer & Print Engine

import { icon } from './icons.js';
import { esc, fmtMoney, trIncludes } from './utils.js';
import {
  initDB, getState, subscribe, updateSettings, getUnitLabel,
  getUnitPrimaryResident, getUnitBalance, applyRemoteCollection, applyRemoteSettings,
} from './db.js';
import {
  initFirebase, loadSavedFirebaseConfig, onFirebaseStatus, startRealtimeListeners,
} from './firebase.js';

import * as dashboardView from './views/dashboard.js';
import * as unitsView from './views/units.js';
import * as duesView from './views/dues.js';
import * as paymentsView from './views/payments.js';
import * as expensesView from './views/expenses.js';
import * as accountsView from './views/accounts.js';
import * as metersView from './views/meters.js';
import * as ticketsView from './views/tickets.js';
import * as directoryView from './views/directory.js';
import * as governanceView from './views/governance.js';
import * as amenitiesView from './views/amenities.js';
import * as budgetView from './views/budget.js';
import * as reportsView from './views/reports.js';
import * as portalView from './views/portal.js';
import * as settingsView from './views/settings.js';

const NAV_GROUPS = [
  {
    label: 'Yönetim',
    items: [
      { id: 'dashboard', title: 'Genel Bakış', sub: 'Özet KPI, grafikler ve acil aksiyonlar', ico: 'dashboard', mod: dashboardView },
      { id: 'units', title: 'Bloklar & Daireler', sub: 'Bağımsız bölümler, malik/kiracı ve cari ekstre', ico: 'building', mod: unitsView },
      { id: 'directory', title: 'Sakin, Personel & Araç', sub: 'İletişim rehberi, maaş bordro ve plaka sorgu', ico: 'users', mod: directoryView },
    ],
  },
  {
    label: 'Finans & Muhasebe',
    items: [
      { id: 'dues', title: 'Aidat & Tahakkuk', sub: 'Toplu KMK dağıtım ve gecikme tazminatı', ico: 'receipt', mod: duesView },
      { id: 'payments', title: 'Tahsilat & Makbuz', sub: 'FIFO mahsup ve yazdırılabilir makbuz', ico: 'banknote', mod: paymentsView },
      { id: 'expenses', title: 'Giderler & Tedarikçi', sub: 'Faturalar, fiş görselleri ve ustalar', ico: 'trendingDown', mod: expensesView },
      { id: 'accounts', title: 'Kasa, Banka & Fonlar', sub: 'Hesaplar arası virman ve işletme defteri', ico: 'landmark', mod: accountsView },
      { id: 'meters', title: 'Sayaç & Isı Paylaşım', sub: '%30 ortak + %70 tüketim payölçer hesabı', ico: 'flame', mod: metersView },
      { id: 'budget', title: 'İşletme Projesi', sub: 'Yıllık bütçe planı ve aidat hesaplayıcı', ico: 'pieChart', mod: budgetView },
    ],
  },
  {
    label: 'Operasyon & İletişim',
    items: [
      { id: 'tickets', title: 'Arıza & Periyodik Bakım', sub: 'Kanban talepler ve bakım takvimi', ico: 'wrench', mod: ticketsView },
      { id: 'governance', title: 'Duyuru & Karar Defteri', sub: 'İlan panosu, genel kurul kararları ve anketler', ico: 'megaphone', mod: governanceView },
      { id: 'amenities', title: 'Ortak Alan Rezervasyon', sub: 'Kamelya, salon, misafir otopark takvimi', ico: 'calendarCheck', mod: amenitiesView },
    ],
  },
  {
    label: 'Rapor & Sistem',
    items: [
      { id: 'reports', title: 'Raporlar & İhtarname', sub: '12 ay çizelge, yaşlandırma ve A4 çıktılar', ico: 'barChart', mod: reportsView },
      { id: 'portal', title: 'Sakin Portalı Önizleme', sub: 'Daire sakininin gördüğü ekran', ico: 'eye', mod: portalView },
      { id: 'settings', title: 'Ayarlar & Firebase', sub: 'Site bilgileri, bulut senkronizasyonu ve yedek', ico: 'settings', mod: settingsView },
    ],
  },
];

const ROUTE_MAP = new Map();
NAV_GROUPS.forEach((g) => g.items.forEach((it) => ROUTE_MAP.set(it.id, it)));

let currentRoute = 'dashboard';

const appContent = document.getElementById('appContent');
const sidebarNav = document.getElementById('sidebarNav');
const sidebarBrandName = document.getElementById('sidebarBrandName');
const sidebarCloudPill = document.getElementById('sidebarCloudPill');
const pageTitle = document.getElementById('pageTitle');
const pageSubtitle = document.getElementById('pageSubtitle');
const modalRoot = document.getElementById('modalRoot');
const drawerRoot = document.getElementById('drawerRoot');
const toastRoot = document.getElementById('toastRoot');
const printRoot = document.getElementById('printRoot');

function getCtx() {
  return {
    state: getState(),
    navigate,
    refresh: () => renderRoute(currentRoute),
    refreshKeepFocus: (selector) => {
      const active = document.querySelector(selector);
      const pos = active?.selectionStart ?? null;
      renderRoute(currentRoute);
      const next = document.querySelector(selector);
      if (next) {
        next.focus();
        if (pos !== null && next.setSelectionRange) {
          try { next.setSelectionRange(pos, pos); } catch { /* ignore */ }
        }
      }
    },
    openModal,
    closeModal,
    openDrawer,
    closeDrawer,
    toast,
    confirm: confirmDialog,
    printHtml,
    openQuickPayment: (unitId) => paymentsView.openQuickPaymentModal(getCtx(), unitId),
    openBulkDues: () => duesView.openBulkDuesModal(getCtx()),
    openExpenseModal: (id) => expensesView.openExpenseModal(getCtx(), id),
    openUnitDrawer: (unitId) => unitsView.openUnitDetailDrawer(getCtx(), unitId),
  };
}

function renderSidebar() {
  const s = getState();
  sidebarBrandName.textContent = s.settings?.siteName || 'SiteDefter';
  const openTickets = s.tickets.filter((t) => t.status !== 'Çözüldü').length;
  const debtorCount = s.units.filter((u) => getUnitBalance(u.id).overdue > 0.01).length;

  sidebarNav.innerHTML = NAV_GROUPS.map((g) => `
    <div class="nav-group">
      <div class="nav-group-label">${esc(g.label)}</div>
      ${g.items.map((it) => {
        const badge = it.id === 'tickets' && openTickets > 0
          ? `<span class="nav-badge">${openTickets}</span>`
          : it.id === 'dues' && debtorCount > 0
            ? `<span class="nav-badge is-danger">${debtorCount}</span>`
            : '';
        return `
          <button type="button" class="nav-item ${currentRoute === it.id ? 'active' : ''}" data-nav="${esc(it.id)}">
            ${icon(it.ico, 17)}
            <span>${esc(it.title)}</span>
            ${badge}
          </button>
        `;
      }).join('')}
    </div>
  `).join('');

  sidebarNav.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.addEventListener('click', () => {
      navigate(btn.dataset.nav);
      closeMobileSidebar();
    });
  });
}

function navigate(routeId) {
  const next = ROUTE_MAP.has(routeId) ? routeId : 'dashboard';
  currentRoute = next;
  if (location.hash !== `#${next}`) {
    history.replaceState(null, '', `#${next}`);
  }
  renderRoute(next);
}

function renderRoute(routeId) {
  const item = ROUTE_MAP.get(routeId) || ROUTE_MAP.get('dashboard');
  currentRoute = item.id;
  pageTitle.textContent = item.title;
  pageSubtitle.textContent = item.sub;
  renderSidebar();

  const ctx = getCtx();
  appContent.innerHTML = item.mod.render(ctx);
  if (item.mod.bind) item.mod.bind(appContent, ctx);

  // Global delegated links inside views
  appContent.querySelectorAll('[data-nav]').forEach((el) => {
    el.addEventListener('click', () => navigate(el.dataset.nav));
  });
  appContent.querySelectorAll('[data-open-unit]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      unitsView.openUnitDetailDrawer(ctx, el.dataset.openUnit);
    });
  });
}

function toast(message, type = 'info') {
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  const ic = type === 'success' ? 'checkCircle' : type === 'error' ? 'alert' : type === 'warning' ? 'alert' : 'info';
  el.innerHTML = `${icon(ic, 16)}<span>${esc(message)}</span>`;
  toastRoot.appendChild(el);
  requestAnimationFrame(() => el.classList.add('show'));
  setTimeout(() => {
    el.classList.remove('show');
    setTimeout(() => el.remove(), 260);
  }, 3600);
}

function openModal({ title, body, footer = '', size = 'md', onBind }) {
  modalRoot.innerHTML = `
    <div class="overlay" data-modal-backdrop>
      <div class="modal modal-${size}" role="dialog" aria-modal="true">
        <div class="modal-header">
          <h3>${esc(title)}</h3>
          <button type="button" class="icon-btn" data-modal-close aria-label="Kapat">${icon('x', 18)}</button>
        </div>
        <div class="modal-body">${body}</div>
        ${footer ? `<div class="modal-footer">${footer}</div>` : ''}
      </div>
    </div>
  `;
  const overlay = modalRoot.firstElementChild;
  overlay.querySelectorAll('[data-modal-close]').forEach((b) => b.addEventListener('click', closeModal));
  overlay.addEventListener('click', (e) => { if (e.target === overlay) closeModal(); });
  if (onBind) onBind(overlay);
}

function closeModal() {
  modalRoot.innerHTML = '';
}

function openDrawer({ title, subtitle = '', body, wide = false, onBind }) {
  drawerRoot.innerHTML = `
    <div class="overlay drawer-overlay" data-drawer-backdrop>
      <aside class="drawer ${wide ? 'drawer-wide' : ''}" role="dialog" aria-modal="true">
        <div class="drawer-header">
          <div>
            <h3>${esc(title)}</h3>
            ${subtitle ? `<p class="muted small">${esc(subtitle)}</p>` : ''}
          </div>
          <button type="button" class="icon-btn" data-drawer-close aria-label="Kapat">${icon('x', 18)}</button>
        </div>
        <div class="drawer-body">${body}</div>
      </aside>
    </div>
  `;
  const overlay = drawerRoot.firstElementChild;
  overlay.querySelectorAll('[data-drawer-close]').forEach((b) => b.addEventListener('click', closeDrawer));
  overlay.addEventListener('click', (e) => { if (e.target === overlay) closeDrawer(); });
  if (onBind) onBind(overlay);
}

function closeDrawer() {
  drawerRoot.innerHTML = '';
}

function confirmDialog(message, onOk) {
  openModal({
    title: 'Onay Gerekli',
    size: 'sm',
    body: `<p>${esc(message)}</p>`,
    footer: `<button class="btn btn-secondary" data-modal-close>Vazgeç</button><button class="btn btn-primary" id="cfmOk">Onayla</button>`,
    onBind: (m) => {
      m.querySelector('#cfmOk').addEventListener('click', () => {
        closeModal();
        onOk();
      });
    },
  });
}

function printHtml(html) {
  printRoot.innerHTML = html;
  setTimeout(() => window.print(), 80);
}

function openGlobalSearch() {
  const s = getState();
  openModal({
    title: 'Hızlı Arama (Daire, Sakin, Plaka, Makbuz, Arıza)',
    size: 'md',
    body: `
      <div class="input-icon mb-3">
        ${icon('search', 16)}
        <input id="gsInput" class="input" placeholder="Aramak için yazmaya başlayın… (örn. 34 GBC, Ahmet, A Blok, MKB)" autofocus />
      </div>
      <div id="gsResults" class="search-results"></div>
    `,
    onBind: (m) => {
      const inp = m.querySelector('#gsInput');
      const box = m.querySelector('#gsResults');

      const renderHits = (q) => {
        const hits = [];
        if (!q.trim()) {
          box.innerHTML = '<div class="empty-inline">Daire no, ad soyad, telefon, plaka, fatura veya makbuz numarası yazın.</div>';
          return;
        }
        s.units.forEach((u) => {
          const res = getUnitPrimaryResident(u);
          if (trIncludes(`${getUnitLabel(u)} ${u.type} ${res?.fullName || ''}`, q)) {
            hits.push({ group: 'Daire', title: getUnitLabel(u), sub: `${res?.fullName || 'Boş'} • Borç: ${fmtMoney(getUnitBalance(u.id).balance, false)}`, act: () => { closeModal(); unitsView.openUnitDetailDrawer(getCtx(), u.id); } });
          }
        });
        s.vehicles.forEach((v) => {
          if (trIncludes(`${v.plate} ${v.ownerName} ${v.parkingSpot} ${v.brandModel}`, q)) {
            hits.push({ group: 'Araç', title: v.plate, sub: `${getUnitLabel(v.unitId)} • ${v.ownerName} • Park: ${v.parkingSpot}`, act: () => { closeModal(); unitsView.openUnitDetailDrawer(getCtx(), v.unitId); } });
          }
        });
        s.payments.slice(0, 80).forEach((p) => {
          if (trIncludes(`${p.receiptNo} ${p.payerName} ${getUnitLabel(p.unitId)}`, q)) {
            hits.push({ group: 'Makbuz', title: `${p.receiptNo} — ${fmtMoney(p.amount, false)}`, sub: `${getUnitLabel(p.unitId)} • ${p.payerName}`, act: () => { closeModal(); navigate('payments'); } });
          }
        });
        s.tickets.forEach((t) => {
          if (trIncludes(`${t.code} ${t.title} ${t.reporterName}`, q)) {
            hits.push({ group: 'Arıza', title: `${t.code} — ${t.title}`, sub: `${t.status} • ${t.priority}`, act: () => { closeModal(); navigate('tickets'); } });
          }
        });
        s.expenses.forEach((e) => {
          if (trIncludes(`${e.description} ${e.invoiceNo || ''} ${e.category}`, q)) {
            hits.push({ group: 'Gider', title: e.description, sub: `${e.category} • ${fmtMoney(e.amount, false)}`, act: () => { closeModal(); navigate('expenses'); } });
          }
        });

        box.innerHTML = hits.slice(0, 14).map((h, i) => `
          <button type="button" class="search-hit" data-hit="${i}">
            <span class="badge badge-neutral">${esc(h.group)}</span>
            <div class="search-hit-text"><strong>${esc(h.title)}</strong><small>${esc(h.sub)}</small></div>
            ${icon('chevronRight', 14)}
          </button>
        `).join('') || '<div class="empty-inline">Sonuç bulunamadı.</div>';
        box.querySelectorAll('[data-hit]').forEach((btn) => btn.addEventListener('click', () => hits[Number(btn.dataset.hit)].act()));
      };

      inp.addEventListener('input', () => renderHits(inp.value));
      renderHits('');
      setTimeout(() => inp.focus(), 50);
    },
  });
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const btn = document.getElementById('themeToggleBtn');
  if (btn) btn.innerHTML = icon(theme === 'dark' ? 'sun' : 'moon', 18);
}

function updateClock() {
  const el = document.getElementById('topbarClock');
  if (!el) return;
  const now = new Date();
  el.textContent = now.toLocaleDateString('tr-TR', { day: '2-digit', month: 'short' }) + ' ' +
    now.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
}

function updateCloudPill(fb) {
  if (!sidebarCloudPill) return;
  sidebarCloudPill.classList.toggle('is-online', fb.mode === 'online');
  sidebarCloudPill.classList.toggle('is-error', fb.mode === 'error');
  sidebarCloudPill.classList.toggle('is-connecting', fb.mode === 'connecting');
  const txt = sidebarCloudPill.querySelector('.cloud-text');
  if (!txt) return;
  if (fb.mode === 'online') txt.textContent = `Firebase • ${fb.projectId || 'Bağlı'}`;
  else if (fb.mode === 'connecting') txt.textContent = 'Firebase bağlanıyor…';
  else if (fb.mode === 'error') txt.textContent = 'Firebase bağlantı hatası';
  else txt.textContent = 'Yerel • IndexedDB';
}

function closeMobileSidebar() {
  document.getElementById('sidebar')?.classList.remove('open');
  document.getElementById('sidebarBackdrop')?.classList.remove('open');
}

async function boot() {
  await initDB();
  const s = getState();
  applyTheme(s.settings?.theme || 'light');

  subscribe(() => {
    sidebarBrandName.textContent = getState().settings?.siteName || 'SiteDefter';
    renderRoute(currentRoute);
  });

  // Topbar & Sidebar bindings
  document.getElementById('themeToggleBtn')?.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    updateSettings({ theme: next }, { silent: true, skipCloud: true });
  });
  document.getElementById('globalSearchBtn')?.addEventListener('click', openGlobalSearch);
  document.getElementById('quickPayTopBtn')?.addEventListener('click', () => paymentsView.openQuickPaymentModal(getCtx()));
  sidebarCloudPill?.addEventListener('click', () => navigate('settings'));

  document.getElementById('mobileMenuBtn')?.addEventListener('click', () => {
    document.getElementById('sidebar')?.classList.add('open');
    document.getElementById('sidebarBackdrop')?.classList.add('open');
  });
  document.getElementById('sidebarBackdrop')?.addEventListener('click', closeMobileSidebar);

  // Keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      openGlobalSearch();
    } else if (e.key === 'F2') {
      e.preventDefault();
      paymentsView.openQuickPaymentModal(getCtx());
    } else if (e.key === 'F4') {
      e.preventDefault();
      duesView.openBulkDuesModal(getCtx());
    } else if (e.key === 'F6') {
      e.preventDefault();
      expensesView.openExpenseModal(getCtx());
    } else if (e.key === 'Escape') {
      closeModal();
      closeDrawer();
      closeMobileSidebar();
    }
  });

  // Initial route
  const initialHash = location.hash.replace('#', '');
  navigate(ROUTE_MAP.has(initialHash) ? initialHash : 'dashboard');

  updateClock();
  setInterval(updateClock, 30000);

  // Firebase status + auto-reconnect if configured
  onFirebaseStatus(updateCloudPill);
  const fbCfg = loadSavedFirebaseConfig();
  if (fbCfg) {
    initFirebase(fbCfg)
      .then((signedIn) => {
        if (signedIn && fbCfg.realtimeSync !== false) {
          startRealtimeListeners(applyRemoteCollection, applyRemoteSettings);
        }
      })
      .catch(() => {});
  }

  // Register offline service worker (safe on http/https only)
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

boot();
