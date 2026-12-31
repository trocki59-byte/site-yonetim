// SiteDefter — IndexedDB Offline-First Database + Reactive State + Atomic Operations + Firebase Sync

import { createSeedData } from './seed.js';
import { uid, round2, todayISO, daysBetween, fmtPeriod, fmtMoney } from './utils.js';
import {
  SYNC_COLLECTIONS,
  syncUpsertDoc,
  syncDeleteDoc,
  syncSettings,
  isFirebaseReady,
} from './firebase.js';

const IDB_NAME = 'sitedefter_db_v1';
const IDB_STORE = 'state';
const IDB_KEY = 'snapshot';
const LS_FALLBACK_KEY = 'sitedefter_state_fallback_v1';

let state = null;
let idb = null;
let saveTimer = null;
const listeners = new Set();

function emptyCollections() {
  const out = {};
  for (const col of SYNC_COLLECTIONS) out[col] = [];
  return out;
}

export function getState() {
  return state;
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function notify() {
  listeners.forEach((fn) => {
    try { fn(state); } catch (err) { console.error('State listener error:', err); }
  });
}

function openIDB() {
  return new Promise((resolve) => {
    if (!('indexedDB' in window)) return resolve(null);
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function idbGet(key) {
  return new Promise((resolve) => {
    if (!idb) return resolve(null);
    try {
      const tx = idb.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function idbPut(key, val) {
  return new Promise((resolve) => {
    if (!idb) {
      try { localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(val)); } catch { /* ignore */ }
      return resolve(true);
    }
    try {
      const tx = idb.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(val, key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

function persistLocal() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    idbPut(IDB_KEY, state);
  }, 80);
}

function ensureShape(raw) {
  const base = createSeedData();
  if (!raw || typeof raw !== 'object') return base;
  const out = { settings: { ...base.settings, ...(raw.settings || {}) } };
  for (const col of SYNC_COLLECTIONS) {
    out[col] = Array.isArray(raw[col]) ? raw[col] : [];
  }
  return out;
}

export async function initDB() {
  idb = await openIDB();
  let saved = await idbGet(IDB_KEY);
  if (!saved) {
    try {
      const raw = localStorage.getItem(LS_FALLBACK_KEY);
      if (raw) saved = JSON.parse(raw);
    } catch { /* ignore */ }
  }
  state = saved ? ensureShape(saved) : createSeedData();
  if (!saved) await idbPut(IDB_KEY, state);
  return state;
}

export function logAudit(action, entity, summary) {
  const entry = {
    id: uid('aud'),
    ts: new Date().toISOString(),
    action,
    entity,
    summary,
    user: state.settings?.managerName || 'Yönetici',
  };
  state.auditLog.unshift(entry);
  if (state.auditLog.length > 200) state.auditLog = state.auditLog.slice(0, 200);
  if (isFirebaseReady()) syncUpsertDoc('auditLog', entry);
}

export function upsertRecord(collection, record, opts = {}) {
  if (!SYNC_COLLECTIONS.includes(collection)) throw new Error(`Bilinmeyen koleksiyon: ${collection}`);
  const list = state[collection];
  const row = {
    ...record,
    id: record.id || uid(collection.slice(0, 3)),
    _updatedAt: new Date().toISOString(),
  };
  const idx = list.findIndex((r) => String(r.id) === String(row.id));
  if (idx >= 0) {
    list[idx] = { ...list[idx], ...row };
  } else {
    list.unshift(row);
  }
  if (opts.audit) logAudit(idx >= 0 ? 'Güncelleme' : 'Ekleme', collection, opts.audit);
  persistLocal();
  if (!opts.skipCloud && isFirebaseReady()) syncUpsertDoc(collection, idx >= 0 ? list[idx] : row);
  if (!opts.silent) notify();
  return idx >= 0 ? list[idx] : row;
}

export function deleteRecord(collection, id, opts = {}) {
  if (!SYNC_COLLECTIONS.includes(collection)) return false;
  const list = state[collection];
  const idx = list.findIndex((r) => String(r.id) === String(id));
  if (idx < 0) return false;
  list.splice(idx, 1);
  if (opts.audit) logAudit('Silme', collection, opts.audit);
  persistLocal();
  if (!opts.skipCloud && isFirebaseReady()) syncDeleteDoc(collection, id);
  if (!opts.silent) notify();
  return true;
}

export function updateSettings(patch, opts = {}) {
  state.settings = { ...state.settings, ...patch };
  if (opts.audit) logAudit('Ayar', 'settings', opts.audit);
  persistLocal();
  if (!opts.skipCloud && isFirebaseReady()) syncSettings(state.settings);
  if (!opts.silent) notify();
  return state.settings;
}

export async function replaceFullState(newRaw, auditSummary = 'Tam veri içe aktarımı') {
  const merged = { settings: { ...(createSeedData().settings), ...(newRaw.settings || {}) }, ...emptyCollections() };
  for (const col of SYNC_COLLECTIONS) {
    if (Array.isArray(newRaw[col])) merged[col] = newRaw[col];
  }
  state = merged;
  if (auditSummary) logAudit('Sistem', 'all', auditSummary);
  await idbPut(IDB_KEY, state);
  notify();
  return state;
}

export function applyRemoteCollection(col, rows) {
  if (!SYNC_COLLECTIONS.includes(col)) return;
  state[col] = Array.isArray(rows) ? rows : [];
  persistLocal();
  notify();
}

export function applyRemoteSettings(remoteSettings) {
  if (!remoteSettings) return;
  state.settings = { ...state.settings, ...remoteSettings };
  persistLocal();
  notify();
}

export async function resetToDemo() {
  state = createSeedData();
  await idbPut(IDB_KEY, state);
  notify();
  return state;
}

export async function clearAllData() {
  const baseSettings = { ...state.settings, lastReceiptSeq: 100 };
  state = { settings: baseSettings, ...emptyCollections() };
  state.accounts = [
    { id: uid('acc'), name: 'Merkez Nakit Kasa', type: 'Kasa', bankName: '', iban: '', openingBalance: 0, color: '#0f766e', isDefault: true, notes: 'Ana nakit kasa' },
    { id: uid('acc'), name: 'Site Banka Hesabı', type: 'Banka', bankName: state.settings.bankName || '', iban: state.settings.iban || '', openingBalance: 0, color: '#1d4ed8', isDefault: false, notes: 'Aidat tahsilat hesabı' },
    { id: uid('acc'), name: 'Demirbaş Fonu', type: 'Fon', bankName: state.settings.bankName || '', iban: '', openingBalance: 0, color: '#7c3aed', isDefault: false, notes: 'Yatırım ve demirbaş fonu' },
  ];
  await idbPut(IDB_KEY, state);
  notify();
  return state;
}

// ===========================================================
// Computed Selectors & Domain Helpers
// ===========================================================

export function getBlock(id) {
  return state.blocks.find((b) => b.id === id) || null;
}

export function getUnit(id) {
  return state.units.find((u) => u.id === id) || null;
}

export function getUnitLabel(unitOrId) {
  const u = typeof unitOrId === 'string' ? getUnit(unitOrId) : unitOrId;
  if (!u) return '-';
  const b = getBlock(u.blockId);
  return `${b ? b.name : ''} D:${u.doorNo}`.trim();
}

export function getResident(id) {
  return state.residents.find((r) => r.id === id) || null;
}

export function getUnitPrimaryResident(unit) {
  if (!unit) return null;
  return getResident(unit.tenantId) || getResident(unit.ownerId) || null;
}

export function getUnitOwner(unit) {
  return unit ? getResident(unit.ownerId) : null;
}

export function getUnitTenant(unit) {
  return unit ? getResident(unit.tenantId) : null;
}

export function getSupplier(id) {
  return state.suppliers.find((s) => s.id === id) || null;
}

export function getAccount(id) {
  return state.accounts.find((a) => a.id === id) || null;
}

export function getDueRemaining(due) {
  return Math.max(0, round2(Number(due.amount || 0) - Number(due.paidAmount || 0)));
}

export function isDueOverdue(due, refDate = todayISO()) {
  if (!due) return false;
  if (getDueRemaining(due) <= 0.004) return false;
  return String(due.dueDate || '') < refDate;
}

export function refreshDueStatus(due) {
  const rem = getDueRemaining(due);
  if (rem <= 0.004) {
    due.paidAmount = round2(due.amount);
    due.status = 'Ödendi';
  } else if (Number(due.paidAmount || 0) > 0.004) {
    due.status = 'Kısmi';
  } else {
    due.status = 'Bekliyor';
  }
  return due;
}

export function getUnitBalance(unitId) {
  const dues = state.dues.filter((d) => d.unitId === unitId);
  let totalAccrued = 0;
  let totalPaid = 0;
  let overdue = 0;
  let oldestDueDate = null;
  const today = todayISO();

  for (const d of dues) {
    const amt = Number(d.amount || 0);
    const paid = Number(d.paidAmount || 0);
    totalAccrued += amt;
    totalPaid += paid;
    const rem = Math.max(0, amt - paid);
    if (rem > 0.004 && d.dueDate < today) {
      overdue += rem;
      if (!oldestDueDate || d.dueDate < oldestDueDate) oldestDueDate = d.dueDate;
    }
  }
  const balance = round2(totalAccrued - totalPaid);
  return {
    totalAccrued: round2(totalAccrued),
    totalPaid: round2(totalPaid),
    balance,
    overdue: round2(overdue),
    oldestDueDate,
    openCount: dues.filter((d) => getDueRemaining(d) > 0.004).length,
  };
}

export function getAccountBalance(accountId) {
  const acc = getAccount(accountId);
  if (!acc) return 0;
  let bal = Number(acc.openingBalance || 0);
  for (const p of state.payments) {
    if (p.status !== 'İptal' && p.accountId === accountId) bal += Number(p.amount || 0);
  }
  for (const e of state.expenses) {
    if (e.status === 'Ödendi' && e.accountId === accountId) bal -= Number(e.amount || 0);
  }
  for (const t of state.transfers) {
    if (t.fromAccountId === accountId) bal -= Number(t.amount || 0);
    if (t.toAccountId === accountId) bal += Number(t.amount || 0);
  }
  return round2(bal);
}

export function getTotalCashAndBank() {
  return round2(state.accounts.reduce((s, a) => s + getAccountBalance(a.id), 0));
}

export function getSupplierStats(supplierId) {
  const exps = state.expenses.filter((e) => e.supplierId === supplierId);
  const paid = exps.filter((e) => e.status === 'Ödendi').reduce((s, e) => s + Number(e.amount || 0), 0);
  const pending = exps.filter((e) => e.status !== 'Ödendi').reduce((s, e) => s + Number(e.amount || 0), 0);
  return { count: exps.length, paid: round2(paid), pending: round2(pending), total: round2(paid + pending) };
}

export function getNextReceiptNo() {
  const year = new Date().getFullYear();
  const seq = Number(state.settings?.lastReceiptSeq || 100) + 1;
  state.settings.lastReceiptSeq = seq;
  const prefix = state.settings?.receiptPrefix || 'MKB';
  return `${prefix}-${year}-${String(seq).padStart(4, '0')}`;
}

export function getUnitLedger(unitId) {
  const entries = [];
  for (const d of state.dues.filter((x) => x.unitId === unitId)) {
    entries.push({
      id: d.id,
      date: d.dueDate || d.createdAt?.slice(0, 10) || todayISO(),
      kind: 'Tahakkuk',
      title: `${d.type} • ${fmtPeriod(d.period)}`,
      detail: d.description || '',
      debit: round2(d.amount),
      credit: 0,
      status: d.status,
      raw: d,
    });
  }
  for (const p of state.payments.filter((x) => x.unitId === unitId && x.status !== 'İptal')) {
    entries.push({
      id: p.id,
      date: p.date,
      kind: 'Tahsilat',
      title: `Makbuz ${p.receiptNo} (${p.method})`,
      detail: `${p.payerName || ''}${p.note ? ' — ' + p.note : ''}`,
      debit: 0,
      credit: round2(p.amount),
      status: 'Geçerli',
      raw: p,
    });
  }
  entries.sort((a, b) => a.date.localeCompare(b.date) || (a.kind === 'Tahakkuk' ? -1 : 1));
  let running = 0;
  return entries.map((e) => {
    running = round2(running + e.debit - e.credit);
    return { ...e, runningBalance: running };
  });
}

// ===========================================================
// Atomic Finance Operations
// ===========================================================

export function recordPayment({ unitId, amount, date, method, accountId, payerName, allocations, note, reference }) {
  const payAmount = round2(amount);
  if (payAmount <= 0) throw new Error('Tahsilat tutarı sıfırdan büyük olmalıdır.');
  const unit = getUnit(unitId);
  if (!unit) throw new Error('Geçersiz daire seçimi.');

  // Determine allocations: explicit or FIFO oldest open dues first
  let finalAllocs = [];
  if (Array.isArray(allocations) && allocations.length > 0) {
    finalAllocs = allocations
      .map((a) => ({ dueId: a.dueId, amount: round2(a.amount) }))
      .filter((a) => a.amount > 0);
  } else {
    let remaining = payAmount;
    const openDues = state.dues
      .filter((d) => d.unitId === unitId && getDueRemaining(d) > 0.004)
      .sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)));
    for (const d of openDues) {
      if (remaining <= 0.004) break;
      const take = round2(Math.min(remaining, getDueRemaining(d)));
      if (take > 0) {
        finalAllocs.push({ dueId: d.id, amount: take });
        remaining = round2(remaining - take);
      }
    }
  }

  for (const a of finalAllocs) {
    const due = state.dues.find((d) => d.id === a.dueId);
    if (due) {
      due.paidAmount = round2(Number(due.paidAmount || 0) + a.amount);
      refreshDueStatus(due);
      due._updatedAt = new Date().toISOString();
      if (isFirebaseReady()) syncUpsertDoc('dues', due);
    }
  }

  const receiptNo = getNextReceiptNo();
  const primary = getUnitPrimaryResident(unit);
  const payment = {
    id: uid('pay'),
    receiptNo,
    unitId,
    blockId: unit.blockId,
    payerName: payerName || primary?.fullName || 'Sakin',
    date: date || todayISO(),
    amount: payAmount,
    method: method || 'Havale/EFT',
    accountId: accountId || state.accounts[0]?.id || '',
    allocations: finalAllocs,
    reference: reference || '',
    note: note || '',
    status: 'Geçerli',
    createdAt: new Date().toISOString(),
  };

  state.payments.unshift(payment);
  logAudit('Tahsilat', 'payments', `${getUnitLabel(unit)} için ${fmtMoney(payAmount)} makbuz (${receiptNo}) kesildi.`);
  persistLocal();
  if (isFirebaseReady()) {
    syncSettings(state.settings);
    syncUpsertDoc('payments', payment);
  }
  notify();
  return payment;
}

export function cancelPayment(paymentId) {
  const p = state.payments.find((x) => x.id === paymentId);
  if (!p || p.status === 'İptal') return false;
  p.status = 'İptal';
  p._updatedAt = new Date().toISOString();

  for (const a of p.allocations || []) {
    const due = state.dues.find((d) => d.id === a.dueId);
    if (due) {
      due.paidAmount = Math.max(0, round2(Number(due.paidAmount || 0) - Number(a.amount || 0)));
      refreshDueStatus(due);
      due._updatedAt = new Date().toISOString();
      if (isFirebaseReady()) syncUpsertDoc('dues', due);
    }
  }
  logAudit('İptal', 'payments', `${p.receiptNo} makbuzu iptal edildi (${fmtMoney(p.amount)}).`);
  persistLocal();
  if (isFirebaseReady()) syncUpsertDoc('payments', p);
  notify();
  return true;
}

export function calculateBulkDuesPreview({ period, type, method, totalBudget, fixedAmount, blockIds, skipExisting = true, exemptCommercial = false, description, dueDate }) {
  let targets = state.units.slice();
  if (Array.isArray(blockIds) && blockIds.length > 0 && !blockIds.includes('all')) {
    targets = targets.filter((u) => blockIds.includes(u.blockId));
  }
  if (exemptCommercial) {
    targets = targets.filter((u) => u.type !== 'Dükkan');
  }
  if (type === 'Yakıt') {
    targets = targets.filter((u) => !u.exemptFuel);
  }

  const totalShare = targets.reduce((s, u) => s + (Number(u.shareNum || 0) / Math.max(1, Number(u.shareDenom || 1))), 0);
  const totalM2 = targets.reduce((s, u) => s + Number(u.grossM2 || 0), 0);

  return targets.map((u) => {
    const exists = skipExisting && state.dues.some(
      (d) => d.unitId === u.id && d.period === period && d.type === type
    );
    let amount = 0;
    if (method === 'unit_override') {
      amount = Number(u.monthlyFeeOverride || state.settings.defaultMonthlyFee || 0);
    } else if (method === 'equal') {
      amount = Number(fixedAmount || 0);
    } else if (method === 'share') {
      const ratio = (Number(u.shareNum || 0) / Math.max(1, Number(u.shareDenom || 1))) / Math.max(0.00001, totalShare);
      amount = Number(totalBudget || 0) * ratio;
    } else if (method === 'm2') {
      const ratio = Number(u.grossM2 || 0) / Math.max(1, totalM2);
      amount = Number(totalBudget || 0) * ratio;
    }
    return {
      unit: u,
      amount: round2(amount),
      exists,
      period,
      type,
      description: description || `${fmtPeriod(period)} ${type}`,
      dueDate,
    };
  });
}

export function commitBulkDues(rows) {
  let count = 0;
  for (const r of rows) {
    if (r.exists || r.amount <= 0) continue;
    const due = {
      id: uid('due'),
      unitId: r.unit.id,
      blockId: r.unit.blockId,
      period: r.period,
      type: r.type,
      description: r.description,
      amount: round2(r.amount),
      paidAmount: 0,
      dueDate: r.dueDate,
      status: 'Bekliyor',
      createdAt: new Date().toISOString(),
    };
    state.dues.unshift(due);
    if (isFirebaseReady()) syncUpsertDoc('dues', due);
    count++;
  }
  if (count > 0) {
    logAudit('Toplu Tahakkuk', 'dues', `${count} bağımsız bölüme ${rows[0]?.period || ''} ${rows[0]?.type || 'Aidat'} tahakkuku oluşturuldu.`);
    persistLocal();
    notify();
  }
  return count;
}

export function previewLateFees(monthlyRatePct) {
  const rate = Number(monthlyRatePct ?? state.settings.lateFeeRateMonthly ?? 5);
  const today = todayISO();
  const candidates = [];
  for (const d of state.dues) {
    if (d.type === 'Gecikme Tazminatı') continue;
    const rem = getDueRemaining(d);
    if (rem <= 0.01) continue;
    const days = daysBetween(d.dueDate, today);
    if (days <= 0) continue;
    const months = days / 30;
    const fee = round2(rem * (rate / 100) * months);
    if (fee < 5) continue;
    // Skip if already applied in current month for this source due
    const curMonth = today.slice(0, 7);
    const already = state.dues.some(
      (x) => x.sourceRef === d.id && x.type === 'Gecikme Tazminatı' && String(x.period) === curMonth
    );
    if (already) continue;
    candidates.push({ due: d, remaining: rem, days, rate, fee });
  }
  return candidates;
}

export function applyLateFees(candidates) {
  const today = todayISO();
  const curPeriod = today.slice(0, 7);
  let total = 0;
  let count = 0;
  for (const c of candidates) {
    if (c.fee <= 0) continue;
    const row = {
      id: uid('due'),
      unitId: c.due.unitId,
      blockId: c.due.blockId,
      period: curPeriod,
      type: 'Gecikme Tazminatı',
      description: `${fmtPeriod(c.due.period)} ${c.due.type} (${c.days} gün, aylık %${c.rate})`,
      amount: round2(c.fee),
      paidAmount: 0,
      dueDate: today,
      status: 'Bekliyor',
      sourceRef: c.due.id,
      createdAt: new Date().toISOString(),
    };
    state.dues.unshift(row);
    if (isFirebaseReady()) syncUpsertDoc('dues', row);
    total += row.amount;
    count++;
  }
  if (count > 0) {
    logAudit('Gecikme Tazminatı', 'dues', `${count} geciken kalem için toplam ${fmtMoney(total)} KMK gecikme tazminatı uygulandı.`);
    persistLocal();
    notify();
  }
  return { count, total: round2(total) };
}

export function transferUnitResident({ unitId, role, newResident, moveDate, exitNote }) {
  const unit = getUnit(unitId);
  if (!unit) throw new Error('Daire bulunamadı.');
  const oldId = role === 'Malik' ? unit.ownerId : unit.tenantId;
  if (oldId) {
    const oldRes = getResident(oldId);
    if (oldRes) {
      const bal = getUnitBalance(unitId).balance;
      const hist = {
        id: uid('hst'),
        unitId,
        residentName: oldRes.fullName,
        role,
        moveInDate: oldRes.moveInDate || '',
        moveOutDate: moveDate || todayISO(),
        exitBalance: bal,
        note: exitNote || '',
      };
      state.residentHistory.unshift(hist);
      oldRes.unitIds = (oldRes.unitIds || []).filter((x) => x !== unitId);
      if (oldRes.unitIds.length === 0) oldRes.status = 'Ayrıldı';
      if (isFirebaseReady()) {
        syncUpsertDoc('residentHistory', hist);
        syncUpsertDoc('residents', oldRes);
      }
    }
  }

  let assignedId = '';
  if (newResident && newResident.fullName?.trim()) {
    const res = {
      id: uid('res'),
      fullName: newResident.fullName.trim(),
      role,
      phone: newResident.phone || '',
      email: newResident.email || '',
      idNo: newResident.idNo || '',
      unitIds: [unitId],
      moveInDate: moveDate || todayISO(),
      status: 'Aktif',
      kvkkConsent: Boolean(newResident.kvkkConsent),
      smsOptIn: true,
      notes: newResident.notes || '',
    };
    state.residents.unshift(res);
    assignedId = res.id;
    if (isFirebaseReady()) syncUpsertDoc('residents', res);
  }

  if (role === 'Malik') {
    unit.ownerId = assignedId;
  } else {
    unit.tenantId = assignedId;
    unit.status = assignedId ? 'Kiracı' : (unit.ownerId ? 'Malik' : 'Boş');
  }
  unit._updatedAt = new Date().toISOString();
  logAudit('Devir/Taşınma', 'units', `${getUnitLabel(unit)} ${role} kaydı güncellendi: ${newResident?.fullName || 'Boş'}.`);
  persistLocal();
  if (isFirebaseReady()) syncUpsertDoc('units', unit);
  notify();
  return unit;
}

export function markExpensePaid(expenseId, accountId, paidDate = todayISO()) {
  const exp = state.expenses.find((e) => e.id === expenseId);
  if (!exp) return null;
  exp.status = 'Ödendi';
  exp.accountId = accountId || exp.accountId || state.accounts[0]?.id || '';
  exp.paidDate = paidDate;
  exp._updatedAt = new Date().toISOString();
  logAudit('Gider Ödeme', 'expenses', `${exp.description} (${fmtMoney(exp.amount)}) ödendi olarak işaretlendi.`);
  persistLocal();
  if (isFirebaseReady()) syncUpsertDoc('expenses', exp);
  notify();
  return exp;
}

export function votePoll(pollId, optionId) {
  const poll = state.polls.find((p) => p.id === pollId);
  if (!poll || poll.status !== 'Aktif') return null;
  const opt = poll.options.find((o) => o.id === optionId);
  if (!opt) return null;
  opt.votes = Number(opt.votes || 0) + 1;
  poll._updatedAt = new Date().toISOString();
  logAudit('Oylama', 'polls', `"${poll.title}" anketinde "${opt.label}" oyu eklendi.`);
  persistLocal();
  if (isFirebaseReady()) syncUpsertDoc('polls', poll);
  notify();
  return poll;
}

export function getAgingReport() {
  const today = todayISO();
  const byUnit = new Map();
  for (const d of state.dues) {
    const rem = getDueRemaining(d);
    if (rem <= 0.004) continue;
    if (!byUnit.has(d.unitId)) {
      byUnit.set(d.unitId, {
        unitId: d.unitId,
        current: 0,
        d1_30: 0,
        d31_60: 0,
        d61_90: 0,
        d90p: 0,
        total: 0,
        oldestDays: 0,
      });
    }
    const row = byUnit.get(d.unitId);
    const days = daysBetween(d.dueDate, today);
    if (days <= 0) row.current += rem;
    else if (days <= 30) row.d1_30 += rem;
    else if (days <= 60) row.d31_60 += rem;
    else if (days <= 90) row.d61_90 += rem;
    else row.d90p += rem;
    row.total = round2(row.total + rem);
    if (days > row.oldestDays) row.oldestDays = days;
  }
  return Array.from(byUnit.values())
    .map((r) => ({
      ...r,
      current: round2(r.current),
      d1_30: round2(r.d1_30),
      d31_60: round2(r.d31_60),
      d61_90: round2(r.d61_90),
      d90p: round2(r.d90p),
    }))
    .sort((a, b) => b.total - a.total);
}
