// SiteDefter — Turkish-aware utilities, formatters, CSV export, WhatsApp, and safe HTML escaping

const TRY_FMT = new Intl.NumberFormat('tr-TR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const TRY_INT_FMT = new Intl.NumberFormat('tr-TR', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

export function esc(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function uid(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function round2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

export function num(val, fallback = 0) {
  if (typeof val === 'number') return Number.isFinite(val) ? val : fallback;
  const cleaned = String(val ?? '')
    .trim()
    .replace(/\s/g, '')
    .replace(/₺/g, '')
    .replace(/\.(?=\d{3}(?:[,.]|$))/g, '')
    .replace(',', '.');
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : fallback;
}

export function fmtMoney(val, showDecimals = true) {
  const n = Number(val || 0);
  const sign = n < -0.004 ? '-' : '';
  const abs = Math.abs(n);
  return `${sign}₺${showDecimals ? TRY_FMT.format(abs) : TRY_INT_FMT.format(abs)}`;
}

export function fmtCompactMoney(val) {
  const n = Number(val || 0);
  const sign = n < 0 ? '-' : '';
  const abs = Math.abs(n);
  if (abs >= 1_000_000) return `${sign}₺${(abs / 1_000_000).toFixed(2).replace('.', ',')}M`;
  if (abs >= 10_000) return `${sign}₺${(abs / 1_000).toFixed(1).replace('.', ',')}B`;
  return `${sign}₺${TRY_INT_FMT.format(abs)}`;
}

export function fmtNumber(val, decimals = 0) {
  return new Intl.NumberFormat('tr-TR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(Number(val || 0));
}

export function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function currentPeriod() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function shiftPeriod(period, deltaMonths) {
  const [y, m] = String(period || currentPeriod()).split('-').map(Number);
  const d = new Date(y, (m || 1) - 1 + deltaMonths, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export const MONTHS_TR = [
  'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
  'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık',
];

export const MONTHS_SHORT_TR = [
  'Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz',
  'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara',
];

export function fmtPeriod(period, short = false) {
  if (!period) return '-';
  const [y, m] = String(period).split('-').map(Number);
  if (!y || !m || m < 1 || m > 12) return String(period);
  return `${short ? MONTHS_SHORT_TR[m - 1] : MONTHS_TR[m - 1]} ${y}`;
}

export function fmtDate(iso) {
  if (!iso) return '-';
  const s = String(iso).slice(0, 10);
  const parts = s.split('-');
  if (parts.length !== 3) return s;
  return `${parts[2]}.${parts[1]}.${parts[0]}`;
}

export function fmtDateTime(iso) {
  if (!iso) return '-';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return d.toLocaleString('tr-TR', {
      day: '2-digit', month: '2-digit', year: 'numeric',
      hour: '2-digit', minute: '2-digit',
    });
  } catch {
    return String(iso);
  }
}

export function daysBetween(isoFrom, isoTo = todayISO()) {
  if (!isoFrom) return 0;
  const a = new Date(`${String(isoFrom).slice(0, 10)}T00:00:00`);
  const b = new Date(`${String(isoTo).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return 0;
  return Math.floor((b - a) / 86400000);
}

export function addDays(iso, days) {
  const d = new Date(`${String(iso || todayISO()).slice(0, 10)}T00:00:00`);
  d.setDate(d.getDate() + Number(days || 0));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function trLower(s) {
  return String(s ?? '').toLocaleLowerCase('tr-TR');
}

export function trIncludes(haystack, needle) {
  return trLower(haystack).includes(trLower(needle).trim());
}

export function normalizePhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('90') && digits.length === 12) return digits;
  if (digits.startsWith('0') && digits.length === 11) return `9${digits}`;
  if (digits.length === 10 && digits.startsWith('5')) return `90${digits}`;
  return digits;
}

export function whatsappUrl(phone, message) {
  const clean = normalizePhone(phone);
  const text = encodeURIComponent(String(message || ''));
  return clean ? `https://wa.me/${clean}?text=${text}` : `https://wa.me/?text=${text}`;
}

export function moneyToTurkishWords(amount) {
  const rounded = round2(Math.abs(Number(amount || 0)));
  const lira = Math.floor(rounded);
  const kurus = Math.round((rounded - lira) * 100);

  const ones = ['', 'Bir', 'İki', 'Üç', 'Dört', 'Beş', 'Altı', 'Yedi', 'Sekiz', 'Dokuz'];
  const tens = ['', 'On', 'Yirmi', 'Otuz', 'Kırk', 'Elli', 'Altmış', 'Yetmiş', 'Seksen', 'Doksan'];
  const scales = ['', 'Bin', 'Milyon', 'Milyar'];

  function threeDigits(n) {
    const h = Math.floor(n / 100);
    const t = Math.floor((n % 100) / 10);
    const o = n % 10;
    let out = '';
    if (h > 0) out += (h === 1 ? '' : ones[h]) + 'Yüz';
    if (t > 0) out += tens[t];
    if (o > 0) out += ones[o];
    return out;
  }

  function convert(n) {
    if (n === 0) return 'Sıfır';
    let s = '';
    let group = 0;
    let rest = n;
    while (rest > 0) {
      const chunk = rest % 1000;
      if (chunk > 0) {
        const part = group === 1 && chunk === 1 ? '' : threeDigits(chunk);
        s = part + scales[group] + s;
      }
      rest = Math.floor(rest / 1000);
      group++;
    }
    return s;
  }

  let result = `Yalnız ${convert(lira)} Türk Lirası`;
  if (kurus > 0) result += ` ${convert(kurus)} Kuruş`;
  return result + 'dır.';
}

export function downloadFile(filename, content, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 150);
}

// UTF-8 BOM + semicolon delimiter opens cleanly in Turkish Excel
export function exportCsv(filename, headers, rows) {
  const escapeCell = (v) => {
    const s = String(v ?? '').replace(/"/g, '""');
    return /[;"\n\r]/.test(s) ? `"${s}"` : s;
  };
  const lines = [
    headers.map(escapeCell).join(';'),
    ...rows.map((r) => r.map(escapeCell).join(';')),
  ];
  downloadFile(filename, '\uFEFF' + lines.join('\r\n'), 'text/csv;charset=utf-8;');
}

export async function compressImageFile(file, maxSize = 960, quality = 0.78) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Dosya okunamadı.'));
    reader.onload = () => {
      if (!String(file.type || '').startsWith('image/')) {
        resolve(String(reader.result));
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error('Görsel yüklenemedi.'));
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function copyText(text) {
  if (navigator.clipboard?.writeText) {
    return navigator.clipboard.writeText(text);
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  document.body.appendChild(ta);
  ta.select();
  document.execCommand('copy');
  ta.remove();
  return Promise.resolve();
}

export function debounce(fn, wait = 180) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), wait);
  };
}

export const EXPENSE_CATEGORIES = [
  'Elektrik',
  'Doğalgaz / Isıtma',
  'Su',
  'Personel Maaş & SGK',
  'Asansör Bakım',
  'Temizlik & Sarf',
  'Güvenlik',
  'Bahçe & Peyzaj',
  'Bakım & Onarım',
  'Bina Sigortası',
  'Yönetim & Hukuk',
  'Demirbaş / Yatırım',
  'Diğer',
];

export const DUE_TYPES = [
  'Aidat',
  'Yakıt',
  'Demirbaş',
  'Ek Bütçe',
  'Su Paylaşımı',
  'Gecikme Tazminatı',
  'Diğer',
];

export const TICKET_CATEGORIES = [
  'Su Tesisatı',
  'Elektrik',
  'Asansör',
  'Isıtma / Kombi',
  'Ortak Alan',
  'Güvenlik / Kamera',
  'Bahçe / Peyzaj',
  'Temizlik',
  'Gürültü / Şikayet',
  'Öneri / Talep',
];

export const PAYMENT_METHODS = [
  'Havale/EFT',
  'Nakit',
  'Kredi Kartı',
  'Otomatik Ödeme',
];

export const CHART_COLORS = [
  '#1d4ed8', '#0f766e', '#d97706', '#7c3aed', '#dc2626',
  '#0284c7', '#15803d', '#be185d', '#4f46e5', '#64748b',
];
