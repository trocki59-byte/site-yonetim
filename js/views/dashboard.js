// SiteDefter — Dashboard (Genel Bakış)

import { icon } from '../icons.js';
import {
  esc, fmtMoney, fmtCompactMoney, fmtPeriod, fmtDate,
  currentPeriod, shiftPeriod, daysBetween, whatsappUrl, todayISO,
} from '../utils.js';
import { renderGroupedBarChart, renderDonutChart, renderProgressBars } from '../charts.js';
import {
  getTotalCashAndBank, getUnitBalance, getUnitLabel, getUnitPrimaryResident,
  getDueRemaining, isDueOverdue, getAccountBalance,
} from '../db.js';

export function render(ctx) {
  const { state } = ctx;
  const curP = currentPeriod();
  const today = todayISO();

  const curDues = state.dues.filter((d) => d.period === curP);
  const curAccrued = curDues.reduce((s, d) => s + Number(d.amount || 0), 0);
  const curCollectedFromDues = curDues.reduce((s, d) => s + Number(d.paidAmount || 0), 0);
  const curCollectionRate = curAccrued > 0 ? (curCollectedFromDues / curAccrued) * 100 : 0;

  const curPayments = state.payments
    .filter((p) => p.status !== 'İptal' && String(p.date || '').startsWith(curP))
    .reduce((s, p) => s + Number(p.amount || 0), 0);

  const curExpenses = state.expenses
    .filter((e) => String(e.date || '').startsWith(curP))
    .reduce((s, e) => s + Number(e.amount || 0), 0);

  const pendingExpenses = state.expenses
    .filter((e) => e.status !== 'Ödendi')
    .reduce((s, e) => s + Number(e.amount || 0), 0);

  const totalReceivable = state.dues.reduce((s, d) => s + getDueRemaining(d), 0);
  const overdueTotal = state.dues
    .filter((d) => isDueOverdue(d, today))
    .reduce((s, d) => s + getDueRemaining(d), 0);

  const totalFunds = getTotalCashAndBank();
  const openTickets = state.tickets.filter((t) => t.status !== 'Çözüldü');
  const urgentTickets = openTickets.filter((t) => t.priority === 'Acil' || t.priority === 'Yüksek');

  // 6-month trend
  const trendSeries = [];
  for (let i = -5; i <= 0; i++) {
    const per = shiftPeriod(curP, i);
    const acc = state.dues.filter((d) => d.period === per).reduce((s, d) => s + Number(d.amount || 0), 0);
    const col = state.payments
      .filter((p) => p.status !== 'İptal' && String(p.date || '').startsWith(per))
      .reduce((s, p) => s + Number(p.amount || 0), 0);
    const exp = state.expenses
      .filter((e) => String(e.date || '').startsWith(per))
      .reduce((s, e) => s + Number(e.amount || 0), 0);
    trendSeries.push({ label: fmtPeriod(per, true).split(' ')[0], values: [acc, col, exp] });
  }

  // Expense breakdown (last 3 months for balanced view)
  const expByCat = new Map();
  const recentPeriods = [shiftPeriod(curP, -2), shiftPeriod(curP, -1), curP];
  for (const e of state.expenses) {
    if (recentPeriods.some((per) => String(e.date || '').startsWith(per))) {
      expByCat.set(e.category, (expByCat.get(e.category) || 0) + Number(e.amount || 0));
    }
  }
  const donutItems = Array.from(expByCat.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([label, value]) => ({ label, value }));

  // Block collection rate (current month)
  const blockBars = state.blocks.map((b) => {
    const bDues = state.dues.filter((d) => d.blockId === b.id && d.period === curP);
    const acc = bDues.reduce((s, d) => s + Number(d.amount || 0), 0);
    const paid = bDues.reduce((s, d) => s + Number(d.paidAmount || 0), 0);
    const pct = acc > 0 ? (paid / acc) * 100 : 100;
    const unitCount = state.units.filter((u) => u.blockId === b.id).length;
    return {
      label: `${b.name} (${unitCount} Bölüm)`,
      pct,
      rightText: `${fmtCompactMoney(paid)} / ${fmtCompactMoney(acc)} (%${pct.toFixed(0)})`,
      color: b.color,
    };
  });

  // Top debtors
  const debtors = state.units
    .map((u) => ({ unit: u, bal: getUnitBalance(u.id), res: getUnitPrimaryResident(u) }))
    .filter((x) => x.bal.balance > 0.01)
    .sort((a, b) => b.bal.balance - a.bal.balance)
    .slice(0, 6);

  // Upcoming / overdue maintenance
  const mntAlerts = state.maintenance
    .map((m) => ({ ...m, daysLeft: daysBetween(today, m.nextDate) }))
    .filter((m) => m.daysLeft <= 30)
    .sort((a, b) => a.daysLeft - b.daysLeft)
    .slice(0, 4);

  // Recent payments
  const recentPayments = state.payments
    .filter((p) => p.status !== 'İptal')
    .sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.createdAt).localeCompare(String(a.createdAt)))
    .slice(0, 6);

  // Pinned announcements
  const pinnedAnns = state.announcements
    .filter((a) => a.pinned)
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
    .slice(0, 2);

  return `
    <div class="dash-quickbar">
      <div class="quick-actions">
        <button class="btn btn-primary" data-dash-act="payment">${icon('banknote', 16)} Hızlı Tahsilat</button>
        <button class="btn btn-secondary" data-dash-act="bulk-dues">${icon('receipt', 16)} Toplu Aidat Tahakkuku</button>
        <button class="btn btn-secondary" data-dash-act="expense">${icon('trendingDown', 16)} Gider / Fatura Ekle</button>
        <button class="btn btn-secondary" data-dash-act="ticket">${icon('wrench', 16)} Arıza Kaydı</button>
        <button class="btn btn-secondary" data-dash-act="announce">${icon('megaphone', 16)} Duyuru Yayınla</button>
      </div>
      <div class="chip chip-info">${icon('calendar', 14)} Aktif Dönem: ${esc(fmtPeriod(curP))}</div>
    </div>

    ${pinnedAnns.length ? `
      <div class="alert-banner-stack">
        ${pinnedAnns.map((a) => `
          <div class="alert-banner ${a.priority === 'Acil' ? 'is-danger' : 'is-info'}">
            ${icon('pin', 15)}
            <div class="alert-banner-body">
              <strong>${esc(a.title)}</strong>
              <span>${esc(a.content.slice(0, 140))}${a.content.length > 140 ? '…' : ''}</span>
            </div>
            <button class="btn btn-ghost btn-sm" data-nav="governance">Tüm Duyurular</button>
          </div>
        `).join('')}
      </div>
    ` : ''}

    <div class="kpi-grid kpi-grid-4">
      <div class="kpi-card">
        <div class="kpi-head">
          <span class="kpi-label">Kasa &amp; Banka Toplamı</span>
          <span class="kpi-icon bg-primary-soft text-primary">${icon('landmark', 18)}</span>
        </div>
        <div class="kpi-value tabular">${esc(fmtMoney(totalFunds, false))}</div>
        <div class="kpi-meta">${state.accounts.length} aktif hesap • Fonlar dahil</div>
      </div>

      <div class="kpi-card">
        <div class="kpi-head">
          <span class="kpi-label">Bu Ay Tahsilat</span>
          <span class="kpi-icon bg-success-soft text-success">${icon('trendingUp', 18)}</span>
        </div>
        <div class="kpi-value tabular">${esc(fmtMoney(curPayments, false))}</div>
        <div class="kpi-meta">Tahakkuk oranı: <strong class="text-success">%${curCollectionRate.toFixed(0)}</strong></div>
      </div>

      <div class="kpi-card">
        <div class="kpi-head">
          <span class="kpi-label">Toplam Alacak (Borç)</span>
          <span class="kpi-icon bg-danger-soft text-danger">${icon('alert', 18)}</span>
        </div>
        <div class="kpi-value tabular text-danger">${esc(fmtMoney(totalReceivable, false))}</div>
        <div class="kpi-meta">Vadesi geçen: <strong>${esc(fmtMoney(overdueTotal, false))}</strong></div>
      </div>

      <div class="kpi-card">
        <div class="kpi-head">
          <span class="kpi-label">Bu Ay Giderler</span>
          <span class="kpi-icon bg-warning-soft text-warning">${icon('trendingDown', 18)}</span>
        </div>
        <div class="kpi-value tabular">${esc(fmtMoney(curExpenses, false))}</div>
        <div class="kpi-meta">Ödenmeyi bekleyen: <strong>${esc(fmtMoney(pendingExpenses, false))}</strong></div>
      </div>
    </div>

    <div class="grid-2-1">
      <section class="card">
        <div class="card-header">
          <div>
            <h3>Son 6 Ay Gelir, Gider &amp; Tahakkuk</h3>
            <p class="card-sub">Aylık tahakkuk edilen aidat, fiili tahsilat ve gider karşılaştırması</p>
          </div>
          <button class="btn btn-ghost btn-sm" data-nav="reports">Raporlara Git ${icon('chevronRight', 14)}</button>
        </div>
        <div class="card-body">
          ${renderGroupedBarChart(trendSeries)}
        </div>
      </section>

      <section class="card">
        <div class="card-header">
          <div>
            <h3>Gider Dağılımı</h3>
            <p class="card-sub">Son 3 ay kategori payları</p>
          </div>
          <button class="btn btn-ghost btn-sm" data-nav="expenses">Detay</button>
        </div>
        <div class="card-body">
          ${renderDonutChart(donutItems, '3 Ay Gider')}
        </div>
      </section>
    </div>

    <div class="grid-1-1">
      <section class="card">
        <div class="card-header">
          <div>
            <h3>Blok Bazlı Tahsilat Başarısı</h3>
            <p class="card-sub">${esc(fmtPeriod(curP))} dönemi tahakkuk/tahsilat oranı</p>
          </div>
          <button class="btn btn-ghost btn-sm" data-nav="units">Daireler</button>
        </div>
        <div class="card-body">
          ${renderProgressBars(blockBars)}
          <div class="divider"></div>
          <div class="mini-accounts">
            ${state.accounts.map((a) => `
              <div class="mini-acc-row">
                <span class="mini-acc-dot" style="background:${esc(a.color)}"></span>
                <span class="mini-acc-name">${esc(a.name)}</span>
                <strong class="tabular">${esc(fmtMoney(getAccountBalance(a.id), false))}</strong>
              </div>
            `).join('')}
          </div>
        </div>
      </section>

      <section class="card">
        <div class="card-header">
          <div>
            <h3>En Yüksek Borçlu Daireler</h3>
            <p class="card-sub">Tek tıkla tahsilat veya WhatsApp hatırlatma gönderin</p>
          </div>
          <button class="btn btn-ghost btn-sm" data-nav="reports">Yaşlandırma ${icon('chevronRight', 14)}</button>
        </div>
        <div class="table-wrap">
          <table class="table">
            <thead>
              <tr><th>Daire</th><th>Sakin</th><th class="text-right">Borç</th><th class="text-right">İşlem</th></tr>
            </thead>
            <tbody>
              ${debtors.length ? debtors.map(({ unit, bal, res }) => {
                const msg = `Sayın ${res?.fullName || 'Sakinimiz'}, ${state.settings.siteName} ${getUnitLabel(unit)} güncel aidat/gider borcunuz ${fmtMoney(bal.balance)} olarak görünmektedir. Ödeme için IBAN: ${state.settings.iban}`;
                return `
                  <tr>
                    <td><button class="link-btn" data-open-unit="${esc(unit.id)}">${esc(getUnitLabel(unit))}</button></td>
                    <td>${esc(res?.fullName || '-')}</td>
                    <td class="text-right tabular fw-700 text-danger">${esc(fmtMoney(bal.balance, false))}</td>
                    <td class="text-right nowrap">
                      <a class="icon-btn-sm" href="${esc(whatsappUrl(res?.phone, msg))}" target="_blank" rel="noopener" title="WhatsApp hatırlatma">${icon('message', 14)}</a>
                      <button class="icon-btn-sm text-primary" data-quick-pay-unit="${esc(unit.id)}" title="Tahsilat al">${icon('banknote', 14)}</button>
                    </td>
                  </tr>
                `;
              }).join('') : '<tr><td colspan="4" class="empty-cell">Tüm daireler borçsuzdur.</td></tr>'}
            </tbody>
          </table>
        </div>
      </section>
    </div>

    <div class="grid-1-1">
      <section class="card">
        <div class="card-header">
          <div>
            <h3>Açık Arıza &amp; Bakım Takibi</h3>
            <p class="card-sub">${openTickets.length} açık talep • ${urgentTickets.length} acil/yüksek öncelik</p>
          </div>
          <button class="btn btn-ghost btn-sm" data-nav="tickets">Tümü ${icon('chevronRight', 14)}</button>
        </div>
        <div class="card-body stack-sm">
          ${openTickets.slice(0, 4).map((t) => `
            <div class="list-tile">
              <div class="list-tile-main">
                <div class="list-tile-title">
                  <span class="badge ${t.priority === 'Acil' ? 'badge-danger' : t.priority === 'Yüksek' ? 'badge-warning' : 'badge-neutral'}">${esc(t.priority)}</span>
                  <strong>${esc(t.title)}</strong>
                </div>
                <div class="list-tile-sub">${esc(t.code)} • ${esc(getUnitLabel(t.unitId))} • ${esc(t.status)}</div>
              </div>
              <button class="btn btn-ghost btn-sm" data-nav="tickets">İncele</button>
            </div>
          `).join('') || '<div class="empty-inline">Açık arıza kaydı yok.</div>'}

          ${mntAlerts.length ? `
            <div class="divider"></div>
            <div class="section-mini-title">Yaklaşan / Geciken Periyodik Bakımlar</div>
            ${mntAlerts.map((m) => `
              <div class="list-tile">
                <div class="list-tile-main">
                  <div class="list-tile-title">
                    <span class="badge ${m.daysLeft < 0 ? 'badge-danger' : 'badge-warning'}">${m.daysLeft < 0 ? `${Math.abs(m.daysLeft)} gün gecikti` : `${m.daysLeft} gün kaldı`}</span>
                    <strong>${esc(m.assetName)}</strong>
                  </div>
                  <div class="list-tile-sub">Hedef: ${esc(fmtDate(m.nextDate))} • Tahmini: ${esc(fmtMoney(m.cost, false))}</div>
                </div>
              </div>
            `).join('')}
          ` : ''}
        </div>
      </section>

      <section class="card">
        <div class="card-header">
          <div>
            <h3>Son Tahsilatlar</h3>
            <p class="card-sub">En son kesilen makbuz kayıtları</p>
          </div>
          <button class="btn btn-ghost btn-sm" data-nav="payments">Makbuzlar ${icon('chevronRight', 14)}</button>
        </div>
        <div class="table-wrap">
          <table class="table">
            <thead>
              <tr><th>Makbuz</th><th>Daire</th><th>Tarih</th><th>Yöntem</th><th class="text-right">Tutar</th></tr>
            </thead>
            <tbody>
              ${recentPayments.map((p) => `
                <tr>
                  <td class="mono">${esc(p.receiptNo)}</td>
                  <td><button class="link-btn" data-open-unit="${esc(p.unitId)}">${esc(getUnitLabel(p.unitId))}</button></td>
                  <td class="tabular">${esc(fmtDate(p.date))}</td>
                  <td><span class="badge badge-neutral">${esc(p.method)}</span></td>
                  <td class="text-right tabular fw-700 text-success">${esc(fmtMoney(p.amount, false))}</td>
                </tr>
              `).join('') || '<tr><td colspan="5" class="empty-cell">Henüz tahsilat yok.</td></tr>'}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  `;
}

export function bind(el, ctx) {
  el.querySelectorAll('[data-dash-act]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const act = btn.dataset.dashAct;
      if (act === 'payment') ctx.openQuickPayment();
      if (act === 'bulk-dues') ctx.navigate('dues');
      if (act === 'expense') ctx.openExpenseModal();
      if (act === 'ticket') ctx.navigate('tickets');
      if (act === 'announce') ctx.navigate('governance');
    });
  });

  el.querySelectorAll('[data-quick-pay-unit]').forEach((btn) => {
    btn.addEventListener('click', () => ctx.openQuickPayment(btn.dataset.quickPayUnit));
  });
}
