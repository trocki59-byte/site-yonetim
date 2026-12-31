// SiteDefter — Rich realistic Turkish residential site dataset ("Güneşli Bahçe Sitesi")
// All dates are anchored to the current month so charts, aging and alerts stay alive.

import { currentPeriod, shiftPeriod, addDays, todayISO, round2 } from './utils.js';

export function createSeedData() {
  const curP = currentPeriod();
  const today = todayISO();
  const curYear = Number(curP.slice(0, 4));
  const p = (offset) => shiftPeriod(curP, offset);
  const pd = (offset, day) => `${p(offset)}-${String(day).padStart(2, '0')}`;

  const settings = {
    siteName: 'Güneşli Bahçe Sitesi',
    address: 'Atatürk Mah. Çınarlı Cad. No: 42',
    district: 'Kadıköy',
    city: 'İstanbul',
    taxOffice: 'Kadıköy V.D.',
    taxNo: '4120894512',
    managerName: 'Ahmet Yıldırım',
    managerPhone: '0532 418 72 10',
    managerEmail: 'yonetim@guneslibahce.example',
    auditorName: 'Dr. Zeynep Karahan',
    bankName: 'Türkiye İş Bankası',
    iban: 'TR42 0006 4000 0011 2345 6789 01',
    accountHolder: 'Güneşli Bahçe Sitesi Yönetimi',
    lateFeeRateMonthly: 5,
    dueDay: 10,
    defaultMonthlyFee: 2450,
    heatShareFixedPct: 30,
    currency: 'TRY',
    receiptPrefix: 'MKB',
    theme: 'light',
    lastReceiptSeq: 1086,
  };

  const blocks = [
    { id: 'blk_a', name: 'A Blok', floors: 4, elevators: 1, heatingType: 'Merkezi (Payölçer)', representative: 'Selim Aydın', color: '#1d4ed8', notes: 'Cadde cephesi, zemin katta 2 ticari dükkan.' },
    { id: 'blk_b', name: 'B Blok', floors: 4, elevators: 1, heatingType: 'Merkezi (Payölçer)', representative: 'Aysel Demir', color: '#0f766e', notes: 'Havuz ve bahçe cephesi.' },
    { id: 'blk_c', name: 'C Blok', floors: 4, elevators: 1, heatingType: 'Merkezi (Payölçer)', representative: 'Murat Şahin', color: '#7c3aed', notes: 'Çocuk parkı ve kamelya cephesi.' },
  ];

  const ownerNames = [
    'Ahmet Yıldırım', 'Fatma Kaya', 'Mehmet Demir', 'Zeynep Karahan', 'Mustafa Çelik', 'Ayşe Şahin',
    'Ali Öztürk', 'Emine Aydın', 'Hüseyin Arslan', 'Hatice Doğan', 'İbrahim Kılıç', 'Elif Aslan',
    'Osman Yıldız', 'Merve Aksoy', 'Murat Koç', 'Selin Kurt', 'Emre Özdemir', 'Büşra Erdoğan',
    'Serkan Tekin', 'Gülşen Yavuz', 'Kemal Güneş', 'Derya Bulut', 'Hakan Akın', 'Nurcan Yalçın',
  ];

  const tenantMap = {
    2: { name: 'Kaan Polat', phone: '0535 612 34 02', date: pd(-14, 15) },
    5: { name: 'Deniz Uçar', phone: '0544 218 90 15', date: pd(-8, 1) },
    7: { name: 'Burak Keskin', phone: '0533 845 12 77', date: pd(-18, 10) },
    10: { name: 'Ece Tunç', phone: '0507 334 65 21', date: pd(-6, 5) },
    13: { name: 'Onur Acar', phone: '0542 908 11 43', date: pd(-11, 20) },
    16: { name: 'Cansu Eren', phone: '0530 771 54 88', date: pd(-5, 1) },
    19: { name: 'Tolga Sarı', phone: '0555 412 09 64', date: pd(-22, 1) },
    22: { name: 'Pınar Koçak', phone: '0538 220 44 19', date: pd(-9, 12) },
  };

  const units = [];
  const residents = [];
  const vehicles = [];
  const plates = [
    '34 GBC 101', '34 KDK 428', '34 AST 819', '34 MRV 214', '34 YLD 553', '34 EMN 904',
    '34 BHC 312', '34 SLY 670', '34 KRK 118', '34 NRN 776', '34 OZC 245', '34 TKN 631',
    '34 HKN 882', '34 ECN 490', '34 PLN 305', '34 DNY 712',
  ];
  const carModels = [
    'Volkswagen Golf 1.5 TSI', 'Toyota Corolla Hybrid', 'Renault Megane', 'Hyundai Tucson',
    'Skoda Octavia', 'Fiat Egea Cross', 'Peugeot 3008', 'Honda Civic', 'Ford Focus',
    'BMW 320i', 'Opel Astra', 'Volvo XC40', 'Kia Sportage', 'Dacia Duster',
  ];
  const carColors = ['Beyaz', 'Gri', 'Siyah', 'Lacivert', 'Füme', 'Gümüş'];

  let uIdx = 0;
  for (let bIdx = 0; bIdx < 3; bIdx++) {
    const blk = blocks[bIdx];
    for (let door = 1; door <= 8; door++) {
      uIdx++;
      const unitId = `u_${uIdx}`;
      const isShop = bIdx === 0 && (door === 1 || door === 2);
      const isDuplex = door === 8;
      const type = isShop ? 'Dükkan' : isDuplex ? '4+1' : (door % 2 === 0 ? '3+1' : '2+1');
      const grossM2 = isShop ? 85 : isDuplex ? 165 : (type === '3+1' ? 132 : 104);
      const netM2 = isShop ? 76 : isDuplex ? 142 : (type === '3+1' ? 114 : 90);
      const shareNum = isShop ? 90 : isDuplex ? 140 : (type === '3+1' ? 110 : 85);
      const floor = isShop ? 0 : Math.ceil(door / 2);

      const ownerId = `res_o_${uIdx}`;
      residents.push({
        id: ownerId,
        fullName: ownerNames[uIdx - 1],
        role: 'Malik',
        phone: `053${uIdx % 9} ${String(210 + uIdx * 17).slice(0, 3)} ${String(10 + uIdx * 3).padStart(2, '0')} ${String(20 + uIdx * 2).padStart(2, '0')}`,
        email: `${ownerNames[uIdx - 1].toLocaleLowerCase('en-US').replace(/[^a-z]/g, '.')}@ornek.tr`,
        idNo: `10${String(uIdx).padStart(2, '0')}***45${String(10 + uIdx).slice(-2)}`,
        unitIds: [unitId],
        moveInDate: pd(-36 + (uIdx % 12), 1),
        status: 'Aktif',
        kvkkConsent: true,
        smsOptIn: uIdx !== 14,
        notes: uIdx === 1 ? 'Site Yönetim Kurulu Başkanı' : uIdx === 4 ? 'Denetim Kurulu Üyesi' : '',
      });

      let tenantId = '';
      if (tenantMap[uIdx]) {
        const t = tenantMap[uIdx];
        tenantId = `res_t_${uIdx}`;
        residents.push({
          id: tenantId,
          fullName: t.name,
          role: 'Kiracı',
          phone: t.phone,
          email: `${t.name.toLocaleLowerCase('en-US').replace(/[^a-z]/g, '.')}@ornek.tr`,
          idNo: `20${String(uIdx).padStart(2, '0')}***81${String(15 + uIdx).slice(-2)}`,
          unitIds: [unitId],
          moveInDate: t.date,
          status: 'Aktif',
          kvkkConsent: true,
          smsOptIn: true,
          notes: 'Kira sözleşmesi dosyada mevcut.',
        });
      }

      const isEmpty = uIdx === 21;
      const monthlyFeeOverride = isShop ? 1850 : isDuplex ? 3150 : (type === '3+1' ? 2550 : 2150);

      units.push({
        id: unitId,
        blockId: blk.id,
        doorNo: isShop ? `Dük-${door}` : String(door),
        floor,
        type,
        grossM2,
        netM2,
        shareNum,
        shareDenom: 2450,
        status: isEmpty ? 'Boş' : (tenantId ? 'Kiracı' : 'Malik'),
        ownerId,
        tenantId: isEmpty ? '' : tenantId,
        occupantCount: isEmpty ? 0 : isShop ? 3 : isDuplex ? 4 : (door % 2 === 0 ? 3 : 2),
        monthlyFeeOverride,
        exemptFuel: isShop,
        exemptElevator: isShop,
        petNote: uIdx === 6 ? '1 Kedi (aşı kartlı)' : uIdx === 18 ? '1 Küçük ırk köpek' : '',
        emergencyContact: '',
        notes: isShop ? 'Ticari bölüm (Eczane / Kırtasiye) — ısıtma bağımsız.' : isEmpty ? 'Tadilat sonrası kiralama bekliyor.' : '',
      });

      if (uIdx <= plates.length) {
        const activeRes = tenantId ? tenantMap[uIdx].name : ownerNames[uIdx - 1];
        vehicles.push({
          id: `veh_${uIdx}`,
          plate: plates[uIdx - 1],
          unitId,
          ownerName: activeRes,
          brandModel: carModels[uIdx % carModels.length],
          color: carColors[uIdx % carColors.length],
          parkingSpot: `${blk.name[0]}-${String(uIdx).padStart(2, '0')}`,
          tagType: isShop ? 'Ticari' : 'Kayıtlı',
          notes: '',
        });
      }
    }
  }

  const accounts = [
    { id: 'acc_cash', name: 'Merkez Nakit Kasa', type: 'Kasa', bankName: '', iban: '', openingBalance: 14250, color: '#0f766e', isDefault: false, notes: 'Yönetim odası kasası' },
    { id: 'acc_bank', name: 'İş Bankası Aidat Hesabı', type: 'Banka', bankName: 'Türkiye İş Bankası', iban: settings.iban, openingBalance: 68400, color: '#1d4ed8', isDefault: true, notes: 'Ana işletme ve aidat hesabı' },
    { id: 'acc_fund', name: 'Demirbaş & Yatırım Fonu', type: 'Fon', bankName: 'Türkiye İş Bankası', iban: 'TR71 0006 4000 0011 2345 6789 02', openingBalance: 124000, color: '#7c3aed', isDefault: false, notes: 'Dış cephe ve asansör yenileme fonu' },
    { id: 'acc_sev', name: 'Kıdem Tazminatı Fonu', type: 'Fon', bankName: 'VakıfBank', iban: 'TR19 0001 5001 5800 7291 3405 11', openingBalance: 48500, color: '#d97706', isDefault: false, notes: 'Personel kıdem karşılık hesabı' },
  ];

  const suppliers = [
    { id: 'sup_1', name: 'Marmara Asansör Sistemleri', category: 'Asansör Bakım', contactName: 'Kemal Aras', phone: '0216 445 12 30', email: 'servis@marmaraasansor.example', taxNo: '6120348811', iban: 'TR12 0006 2000 1230 0006 2912 34', contractEnd: addDays(today, 95), rating: 5, notes: 'A, B, C blok aylık periyodik bakım sözleşmesi.' },
    { id: 'sup_2', name: 'Bosphorus Temizlik & Hijyen', category: 'Temizlik & Sarf', contactName: 'Nevin Toprak', phone: '0216 332 88 90', email: 'info@bosphorustemizlik.example', taxNo: '1890452310', iban: 'TR55 0001 0001 9988 1234 5678 01', contractEnd: addDays(today, 140), rating: 4, notes: 'Merdiven temizliği ve sarf malzeme.' },
    { id: 'sup_3', name: 'Kuzey Enerji & Doğalgaz', category: 'Doğalgaz / Isıtma', contactName: 'Müşteri Hattı', phone: '444 0 187', email: 'kurumsal@kuzeyenerji.example', taxNo: '5020112233', iban: '', contractEnd: addDays(today, 300), rating: 4, notes: 'Merkezi kazan dairesi aboneliği.' },
    { id: 'sup_4', name: 'Anadolu Teknik Tesisat', category: 'Bakım & Onarım', contactName: 'Süleyman Çakır', phone: '0532 910 44 20', email: 'usta@anadoluteknik.example', taxNo: '3240987611', iban: 'TR88 0004 6001 2388 8000 1029 44', contractEnd: '', rating: 5, notes: 'Acil su ve hidrofor arızaları.' },
    { id: 'sup_5', name: 'GüvenSigorta Acenteliği', category: 'Bina Sigortası', contactName: 'Sibel Erdem', phone: '0216 551 77 10', email: 'poliçe@guvensigorta.example', taxNo: '4410876542', iban: 'TR04 0006 4000 0011 8877 6655 01', contractEnd: addDays(today, 48), rating: 5, notes: 'Ortak alan yangın/deprem/3. şahıs mali mesuliyet poliçesi.' },
    { id: 'sup_6', name: 'YeşilVadi Peyzaj', category: 'Bahçe & Peyzaj', contactName: 'Tarık Bilgin', phone: '0536 741 22 09', email: 'peyzaj@yesilvadi.example', taxNo: '9820134567', iban: '', contractEnd: addDays(today, 180), rating: 4, notes: 'Aylık çim biçme, budama ve sulama bakımı.' },
  ];

  // Generate 6 months of dues and payments (months -5 .. 0)
  const dues = [];
  const payments = [];
  let seq = 1001;

  for (let mOff = -5; mOff <= 0; mOff++) {
    const per = p(mOff);
    const dueDate = `${per}-10`;
    for (const u of units) {
      const unitNum = Number(u.id.replace('u_', ''));
      const dueId = `due_${per}_${u.id}`;
      const amt = u.monthlyFeeOverride;

      // Realistic payment behavior: a few chronic late debtors + partial current month
      let paidAmt = amt;
      let status = 'Ödendi';
      let payDate = `${per}-${String(Math.min(28, 3 + (unitNum % 9))).padStart(2, '0')}`;

      if (mOff === 0) {
        if ([3, 5, 8, 12, 14, 17, 19, 21, 24].includes(unitNum)) {
          paidAmt = 0;
          status = 'Bekliyor';
        } else if ([7, 15].includes(unitNum)) {
          paidAmt = round2(amt / 2);
          status = 'Kısmi';
          payDate = `${per}-12`;
        }
      } else if (mOff === -1) {
        if ([5, 14, 19, 21].includes(unitNum)) {
          paidAmt = 0;
          status = 'Bekliyor';
        } else if (unitNum === 12) {
          paidAmt = 1000;
          status = 'Kısmi';
          payDate = `${per}-19`;
        }
      } else if (mOff === -2) {
        if ([5, 19].includes(unitNum)) {
          paidAmt = 0;
          status = 'Bekliyor';
        }
      } else if (mOff === -3) {
        if (unitNum === 19) {
          paidAmt = 0;
          status = 'Bekliyor';
        }
      }

      dues.push({
        id: dueId,
        unitId: u.id,
        blockId: u.blockId,
        period: per,
        type: 'Aidat',
        description: `${per} dönemi işletme aidatı`,
        amount: amt,
        paidAmount: paidAmt,
        dueDate,
        status,
        createdAt: `${per}-01T09:00:00.000Z`,
      });

      if (paidAmt > 0) {
        const res = residents.find((r) => r.id === (u.tenantId || u.ownerId));
        const method = unitNum % 6 === 0 ? 'Nakit' : unitNum % 5 === 0 ? 'Otomatik Ödeme' : unitNum % 7 === 0 ? 'Kredi Kartı' : 'Havale/EFT';
        payments.push({
          id: `pay_${per}_${u.id}`,
          receiptNo: `MKB-${curYear}-${seq++}`,
          unitId: u.id,
          blockId: u.blockId,
          payerName: res?.fullName || 'Malik',
          date: payDate > today ? today : payDate,
          amount: paidAmt,
          method,
          accountId: method === 'Nakit' ? 'acc_cash' : 'acc_bank',
          allocations: [{ dueId, amount: paidAmt }],
          reference: method === 'Havale/EFT' ? `EFT-${seq}` : '',
          note: status === 'Kısmi' ? 'Kısmi ödeme alındı.' : '',
          status: 'Geçerli',
          createdAt: `${payDate > today ? today : payDate}T12:00:00.000Z`,
        });
      }
    }
  }

  // Extra Demirbaş (fixture) accrual 2 months ago
  for (const u of units.slice(0, 24)) {
    const unitNum = Number(u.id.replace('u_', ''));
    const dueId = `due_dem_${u.id}`;
    const amt = u.type === 'Dükkan' ? 900 : 1200;
    const paid = [5, 14, 19, 21].includes(unitNum) ? 0 : amt;
    dues.push({
      id: dueId,
      unitId: u.id,
      blockId: u.blockId,
      period: p(-2),
      type: 'Demirbaş',
      description: 'Güvenlik kamera sistemi ve dış kapı otomasyon yenileme payı',
      amount: amt,
      paidAmount: paid,
      dueDate: pd(-2, 20),
      status: paid >= amt ? 'Ödendi' : 'Bekliyor',
      createdAt: `${pd(-2, 1)}T10:00:00.000Z`,
    });
    if (paid > 0) {
      const res = residents.find((r) => r.id === (u.tenantId || u.ownerId));
      payments.push({
        id: `pay_dem_${u.id}`,
        receiptNo: `MKB-${curYear}-${seq++}`,
        unitId: u.id,
        blockId: u.blockId,
        payerName: res?.fullName || 'Malik',
        date: pd(-2, Math.min(27, 10 + (unitNum % 14))),
        amount: paid,
        method: 'Havale/EFT',
        accountId: 'acc_fund',
        allocations: [{ dueId, amount: paid }],
        reference: `FON-${seq}`,
        note: 'Demirbaş fon tahsilatı',
        status: 'Geçerli',
        createdAt: `${pd(-2, 15)}T14:00:00.000Z`,
      });
    }
  }

  settings.lastReceiptSeq = seq;

  // Expenses across 6 months
  const expenses = [];
  let eIdx = 1;
  for (let mOff = -5; mOff <= 0; mOff++) {
    const per = p(mOff);
    const items = [
      { cat: 'Personel Maaş & SGK', desc: `${per} Site görevlisi maaş + SGK`, amt: 28400, sup: '', fund: 'İşletme', day: 2, acc: 'acc_bank' },
      { cat: 'Doğalgaz / Isıtma', desc: `${per} Merkezi kazan doğalgaz faturası`, amt: mOff >= -1 ? 18600 : mOff >= -3 ? 6400 : 11200, sup: 'sup_3', fund: 'İşletme', day: 14, acc: 'acc_bank' },
      { cat: 'Elektrik', desc: `${per} Ortak alan, asansör ve aydınlatma elektriği`, amt: 5400 + (mOff + 5) * 260, sup: '', fund: 'İşletme', day: 12, acc: 'acc_bank' },
      { cat: 'Asansör Bakım', desc: `${per} A/B/C blok aylık asansör periyodik bakım`, amt: 4200, sup: 'sup_1', fund: 'İşletme', day: 16, acc: 'acc_bank' },
      { cat: 'Temizlik & Sarf', desc: `${per} Temizlik hizmeti ve sarf malzemeleri`, amt: 3850, sup: 'sup_2', fund: 'İşletme', day: 18, acc: 'acc_cash' },
    ];
    for (const it of items) {
      const pending = mOff === 0 && (it.cat === 'Doğalgaz / Isıtma' || it.cat === 'Asansör Bakım');
      expenses.push({
        id: `exp_${eIdx++}`,
        date: `${per}-${String(it.day).padStart(2, '0')}`,
        dueDate: `${per}-${String(Math.min(28, it.day + 7)).padStart(2, '0')}`,
        category: it.cat,
        fundType: it.fund,
        description: it.desc,
        supplierId: it.sup,
        invoiceNo: `FT-${curYear}-${String(eIdx).padStart(3, '0')}`,
        amount: it.amt,
        status: pending ? 'Bekliyor' : 'Ödendi',
        accountId: pending ? '' : it.acc,
        paidDate: pending ? '' : `${per}-${String(it.day).padStart(2, '0')}`,
        attachment: '',
        notes: '',
      });
    }
  }
  // Extra investments / repairs
  expenses.push(
    { id: `exp_${eIdx++}`, date: pd(-2, 11), dueDate: pd(-2, 20), category: 'Demirbaş / Yatırım', fundType: 'Demirbaş', description: '12 kameralı IP güvenlik sistemi ve NVR kurulumu', supplierId: 'sup_4', invoiceNo: 'DM-2026-041', amount: 24500, status: 'Ödendi', accountId: 'acc_fund', paidDate: pd(-2, 19), attachment: '', notes: 'Genel kurul kararı #2026/04' },
    { id: `exp_${eIdx++}`, date: pd(-3, 8), dueDate: pd(-3, 18), category: 'Bahçe & Peyzaj', fundType: 'İşletme', description: 'Otomatik sulama hattı ve mevsimlik çiçeklendirme', supplierId: 'sup_6', invoiceNo: 'PY-2026-019', amount: 6800, status: 'Ödendi', accountId: 'acc_bank', paidDate: pd(-3, 14), attachment: '', notes: '' },
    { id: `exp_${eIdx++}`, date: pd(-4, 5), dueDate: pd(-4, 15), category: 'Bina Sigortası', fundType: 'İşletme', description: 'Ortak alan yıllık yangın / deprem / mali mesuliyet poliçesi', supplierId: 'sup_5', invoiceNo: 'POL-88120', amount: 14200, status: 'Ödendi', accountId: 'acc_bank', paidDate: pd(-4, 10), attachment: '', notes: 'Yenileme tarihi yaklaşıyor.' },
    { id: `exp_${eIdx++}`, date: pd(-1, 22), dueDate: pd(-1, 28), category: 'Bakım & Onarım', fundType: 'İşletme', description: 'B Blok hidrofor genleşme tankı değişimi', supplierId: 'sup_4', invoiceNo: 'AT-2026-112', amount: 7450, status: 'Ödendi', accountId: 'acc_bank', paidDate: pd(-1, 24), attachment: '', notes: '' },
  );

  const transfers = [
    { id: 'tr_1', date: pd(-2, 5), fromAccountId: 'acc_bank', toAccountId: 'acc_sev', amount: 4500, description: 'Aylık kıdem tazminatı karşılığı aktarımı', reference: 'VRM-104' },
    { id: 'tr_2', date: pd(-1, 20), fromAccountId: 'acc_cash', toAccountId: 'acc_bank', amount: 8000, description: 'Nakit kasa fazlasının banka hesabına yatırılması', reference: 'VRM-109' },
  ];

  // Sample heat meter readings (last month)
  const meters = [];
  const lastPeriod = p(-1);
  const residentialUnits = units.filter((u) => !u.exemptFuel);
  const billTotal = 18600;
  const fixedPct = 30;
  const fixedPool = billTotal * (fixedPct / 100);
  const varPool = billTotal - fixedPool;
  const totalM2 = residentialUnits.reduce((s, u) => s + u.grossM2, 0);
  const sampleReadings = residentialUnits.map((u, idx) => {
    const prev = 1100 + idx * 45;
    const delta = 18 + (idx % 7) * 5;
    return { u, prev, curr: prev + delta, delta };
  });
  const totalDelta = sampleReadings.reduce((s, x) => s + x.delta, 0);
  sampleReadings.forEach((r) => {
    const shared = round2(fixedPool * (r.u.grossM2 / totalM2));
    const cons = round2(varPool * (r.delta / totalDelta));
    meters.push({
      id: `mtr_${lastPeriod}_${r.u.id}`,
      period: lastPeriod,
      type: 'Isıtma',
      unitId: r.u.id,
      prevReading: r.prev,
      currReading: r.curr,
      unitPrice: round2(varPool / totalDelta),
      fixedPct,
      billTotal,
      sharedAmount: shared,
      consumptionAmount: cons,
      totalAmount: round2(shared + cons),
      billedDueId: '',
      readDate: pd(-1, 28),
    });
  });

  const tickets = [
    { id: 'tkt_1', code: 'ARZ-1041', unitId: 'u_14', blockId: 'blk_b', reporterName: 'Merve Aksoy', category: 'Su Tesisatı', priority: 'Acil', status: 'Atandı', title: 'B Blok 3. kat şaftta su sızıntısı', description: 'Mutfak şaft boşluğundan alt kata damlama tespit edildi. Anadolu Teknik çağrıldı.', assigneeId: 'sup_4', assigneeName: 'Anadolu Teknik Tesisat', estimatedCost: 2800, actualCost: 0, attachment: '', createdAt: addDays(today, -2) + 'T10:15:00Z', updatedAt: addDays(today, -1) + 'T14:20:00Z', resolvedAt: '' },
    { id: 'tkt_2', code: 'ARZ-1042', unitId: 'u_6', blockId: 'blk_a', reporterName: 'Ayşe Şahin', category: 'Asansör', priority: 'Yüksek', status: 'İnceleniyor', title: 'A Blok asansör kapı sensörü gecikmeli kapanıyor', description: '2. katta durduğunda kapı yaklaşık 15 saniye açık kalıyor.', assigneeId: 'sup_1', assigneeName: 'Marmara Asansör Sistemleri', estimatedCost: 1200, actualCost: 0, attachment: '', createdAt: addDays(today, -3) + 'T16:40:00Z', updatedAt: addDays(today, -2) + 'T09:10:00Z', resolvedAt: '' },
    { id: 'tkt_3', code: 'ARZ-1043', unitId: 'u_19', blockId: 'blk_c', reporterName: 'Tolga Sarı', category: 'Elektrik', priority: 'Orta', status: 'Yeni', title: 'Otopark giriş projektörü yanmıyor', description: 'C Blok tarafı akşam saatlerinde karanlık kalıyor, fotoselli lamba kontrol edilmeli.', assigneeId: '', assigneeName: '', estimatedCost: 450, actualCost: 0, attachment: '', createdAt: addDays(today, -1) + 'T19:05:00Z', updatedAt: addDays(today, -1) + 'T19:05:00Z', resolvedAt: '' },
    { id: 'tkt_4', code: 'ARZ-1044', unitId: 'u_11', blockId: 'blk_b', reporterName: 'İbrahim Kılıç', category: 'Bahçe / Peyzaj', priority: 'Düşük', status: 'Çözüldü', title: 'Kamelya kenarı çit budama talebi', description: 'Yürüyüş yoluna taşan dallar temizlendi.', assigneeId: 'sup_6', assigneeName: 'YeşilVadi Peyzaj', estimatedCost: 0, actualCost: 0, attachment: '', createdAt: addDays(today, -14) + 'T11:00:00Z', updatedAt: addDays(today, -10) + 'T15:30:00Z', resolvedAt: addDays(today, -10) },
    { id: 'tkt_5', code: 'ARZ-1045', unitId: 'u_22', blockId: 'blk_c', reporterName: 'Pınar Koçak', category: 'Güvenlik / Kamera', priority: 'Orta', status: 'Çözüldü', title: 'Görüntülü diyafon zil sesi çok kısık', description: 'Kablo terminali yenilendi ve ses seviyesi ayarlandı.', assigneeId: 'sup_4', assigneeName: 'Anadolu Teknik Tesisat', estimatedCost: 350, actualCost: 350, attachment: '', createdAt: addDays(today, -20) + 'T08:45:00Z', updatedAt: addDays(today, -18) + 'T13:00:00Z', resolvedAt: addDays(today, -18) },
    { id: 'tkt_6', code: 'ARZ-1046', unitId: 'u_9', blockId: 'blk_b', reporterName: 'Hüseyin Arslan', category: 'Öneri / Talep', priority: 'Düşük', status: 'Yeni', title: 'Bisiklet park alanı genişletme talebi', description: 'B Blok girişindeki bisikletlik kapasitesi yetersiz kalıyor.', assigneeId: '', assigneeName: '', estimatedCost: 3500, actualCost: 0, attachment: '', createdAt: addDays(today, -4) + 'T12:15:00Z', updatedAt: addDays(today, -4) + 'T12:15:00Z', resolvedAt: '' },
  ];

  const maintenance = [
    { id: 'mnt_1', assetName: 'A Blok Asansör Aylık Bakım', category: 'Asansör', blockId: 'blk_a', supplierId: 'sup_1', intervalDays: 30, lastDate: addDays(today, -24), nextDate: addDays(today, 6), cost: 1400, status: 'Yaklaşıyor', notes: 'Mavi etiket yenileme 4 ay sonra.' },
    { id: 'mnt_2', assetName: 'B & C Blok Asansör Aylık Bakım', category: 'Asansör', blockId: 'blk_b', supplierId: 'sup_1', intervalDays: 30, lastDate: addDays(today, -33), nextDate: addDays(today, -3), cost: 2800, status: 'Gecikti', notes: 'Servis randevusu teyit edilecek.' },
    { id: 'mnt_3', assetName: 'Yangın Söndürme Tüpleri Dolum Kontrolü', category: 'Yangın Güvenliği', blockId: '', supplierId: '', intervalDays: 180, lastDate: addDays(today, -160), nextDate: addDays(today, 20), cost: 4200, status: 'Yaklaşıyor', notes: '18 adet 6kg KKT tüp.' },
    { id: 'mnt_4', assetName: 'Su Deposu Temizlik & Klorlama', category: 'Su & Hidrofor', blockId: '', supplierId: 'sup_4', intervalDays: 180, lastDate: addDays(today, -95), nextDate: addDays(today, 85), cost: 5500, status: 'Planlı', notes: 'Sağlık Bakanlığı onaylı firma ile yapılır.' },
    { id: 'mnt_5', assetName: 'Merkezi Kazan Brülör Bakımı', category: 'Isıtma', blockId: '', supplierId: 'sup_3', intervalDays: 365, lastDate: addDays(today, -70), nextDate: addDays(today, 295), cost: 6200, status: 'Planlı', notes: 'Kış sezonu öncesi tamamlandı.' },
    { id: 'mnt_6', assetName: 'Site İçi Haşere & Kemirgen İlaçlama', category: 'Sağlık & Hijyen', blockId: '', supplierId: 'sup_2', intervalDays: 90, lastDate: addDays(today, -45), nextDate: addDays(today, 45), cost: 2400, status: 'Planlı', notes: 'Sığınak ve rögarlar dahil.' },
  ];

  const staff = [
    { id: 'stf_1', fullName: 'Ramazan Yılmaz', role: 'Site Görevlisi (Kapıcı)', phone: '0534 111 22 33', idNo: '345***9012', startDate: '2021-03-01', salary: 22104, sgkStatus: 'Aktif / 4A', workDays: 'Pzt–Cmt (08:00–17:00)', leaveUsed: 8, leaveTotal: 14, status: 'Aktif', notes: 'Lojmanda ikamet ediyor, servis ve çöp toplama sorumlusu.' },
    { id: 'stf_2', fullName: 'Sevgi Taş', role: 'Temizlik Görevlisi (Yarı Zamanlı)', phone: '0545 222 33 44', idNo: '298***5541', startDate: '2023-09-15', salary: 9500, sgkStatus: 'Aktif / Kısmi', workDays: 'Salı, Perşembe, Cumartesi', leaveUsed: 4, leaveTotal: 14, status: 'Aktif', notes: 'Blok merdivenleri ve giriş holleri.' },
    { id: 'stf_3', fullName: 'Yusuf Karataş', role: 'Bahçıvan / Teknik Yardımcı', phone: '0537 555 66 77', idNo: '412***7780', startDate: '2024-04-01', salary: 7200, sgkStatus: 'Hizmet Alımı', workDays: 'Haftada 2 gün', leaveUsed: 0, leaveTotal: 10, status: 'Aktif', notes: 'Peyzaj ve ufak ortak alan onarımları.' },
  ];

  const announcements = [
    { id: 'ann_1', title: 'Asansör Periyodik Bakım ve Güvenlik Bilgilendirmesi', content: 'Sayın sakinlerimiz, bu hafta Perşembe günü saat 10:00–13:00 arasında A, B ve C blok asansörlerinde periyodik bakım yapılacaktır. Her blokta sırayla yaklaşık 45 dakikalık kesinti yaşanacaktır. Anlayışınız için teşekkür ederiz.', priority: 'Önemli', target: 'Tüm Site', pinned: true, author: 'Site Yönetimi', createdAt: addDays(today, -2), expiresAt: addDays(today, 14) },
    { id: 'ann_2', title: 'Merkezi Isıtma Sistemi ve Payölçer Okuma Tarihi', content: 'Isı gider paylaşımı için sayaç okumaları her ayın son iş günü uzaktan (RF) alınmaktadır. Petek önlerinin kapatılmaması ve oda vanalarının 2. kademeden aşağı düşürülmemesi rica olunur.', priority: 'Normal', target: 'Tüm Site', pinned: false, author: 'Site Yönetimi', createdAt: addDays(today, -7), expiresAt: addDays(today, 30) },
    { id: 'ann_3', title: 'Kapalı Otopark Çizgi ve Misafir Park Kuralı', content: 'B ve C blok arası acil müdahale şeridine araç park edilmemesi önemle rica olunur. Misafir araçlar yalnızca M1–M4 kodlu alanları kullanmalıdır.', priority: 'Acil', target: 'Tüm Site', pinned: true, author: 'Site Yönetimi', createdAt: addDays(today, -1), expiresAt: addDays(today, 20) },
  ];

  const decisions = [
    { id: 'dec_1', number: `${curYear}/01`, meetingType: 'Olağan Genel Kurul', date: `${curYear}-01-18`, title: `${curYear} Yılı İşletme Projesi ve Aidat Onayı`, agenda: '2026 bütçesinin görüşülmesi, personel ücret düzenlemesi, aidat dağılımı.', quorumText: '19/24 kat maliki (%81 arsa payı)', voteType: 'Oy Çokluğu', summary: 'Yıllık işletme bütçesi ve daire tiplerine göre 2.150 TL / 2.550 TL / 3.150 TL aidat tarifesi kabul edildi. Dükkanlara yakıt muafiyeti devam eder.', status: 'Uygulamada' },
    { id: 'dec_2', number: `${curYear}/04`, meetingType: 'Olağanüstü Genel Kurul', date: pd(-3, 12), title: 'IP Güvenlik Kamera Sistemi Yatırımı', agenda: 'Eski analog kameraların 12 adet gece görüşlü IP kamera ile yenilenmesi.', quorumText: '20/24 kat maliki (%84 arsa payı)', voteType: 'Oy Birliği', summary: 'Daire başı 1.200 TL (dükkanlar 900 TL) demirbaş avansı toplanarak kamera sistemi kurulmasına karar verildi.', status: 'Tamamlandı' },
    { id: 'dec_3', number: `${curYear}/07`, meetingType: 'Yönetim Kurulu', date: pd(-1, 8), title: 'Bina Sigortası Yenileme Tekliflerinin Değerlendirilmesi', agenda: 'Üç acenteden alınan teminat ve prim karşılaştırması.', quorumText: '3/3 yönetim kurulu üyesi', voteType: 'Oy Birliği', summary: 'Ortak alan yangın, deprem ve 3. şahıs mali mesuliyet kapsamının %15 artırılarak yenilenmesine karar verildi.', status: 'Planlandı' },
  ];

  const polls = [
    {
      id: 'pol_1',
      title: 'Bahçe Kamelya Alanına Güneş Enerjili Aydınlatma Kurulsun mu?',
      description: 'Yaklaşık maliyet 9.600 TL olup mevcut işletme fonundan karşılanabilecektir.',
      options: [
        { id: 'o1', label: 'Evet, kurulsun', votes: 14 },
        { id: 'o2', label: 'Hayır, gerek yok', votes: 3 },
        { id: 'o3', label: 'Gelecek yıla ertelensin', votes: 4 },
      ],
      endsAt: addDays(today, 12),
      status: 'Aktif',
      createdAt: addDays(today, -5),
    },
    {
      id: 'pol_2',
      title: 'Otopark Girişine Elektrikli Araç Şarj İstasyonu (2 Soket)',
      description: 'Kurulum maliyeti kullanıcı katkılı veya demirbaş fonundan değerlendirilecektir.',
      options: [
        { id: 'o1', label: 'Kullanıcı katkılı kurulsun', votes: 11 },
        { id: 'o2', label: 'Ortak bütçeden kurulsun', votes: 6 },
        { id: 'o3', label: 'Şimdilik kurulmasın', votes: 5 },
      ],
      endsAt: addDays(today, 20),
      status: 'Aktif',
      createdAt: addDays(today, -3),
    },
  ];

  const amenities = [
    { id: 'am_1', name: 'Bahçe Kamelya & Barbekü Alanı', capacity: 20, fee: 0, deposit: 500, openHours: '09:00 – 22:30', rules: '22:30 sonrası ses kısıtlaması uygulanır. Alan temiz teslim edilmelidir.', color: '#0f766e' },
    { id: 'am_2', name: 'Çok Amaçlı Toplantı / Etkinlik Salonu', capacity: 45, fee: 400, deposit: 1000, openHours: '10:00 – 23:00', rules: 'En az 3 gün önceden rezervasyon yapılmalıdır.', color: '#1d4ed8' },
    { id: 'am_3', name: 'Misafir Otopark Alanı (M1–M4)', capacity: 4, fee: 0, deposit: 0, openHours: '24 Saat', rules: 'Maksimum 48 saat aralıksız park izni vardır.', color: '#7c3aed' },
    { id: 'am_4', name: 'Fitness & Spor Odası', capacity: 8, fee: 0, deposit: 0, openHours: '07:00 – 22:00', rules: 'Temiz spor ayakkabısı ve havlu zorunludur.', color: '#d97706' },
  ];

  const reservations = [
    { id: 'rsv_1', amenityId: 'am_2', unitId: 'u_4', residentName: 'Zeynep Karahan', date: addDays(today, 4), startTime: '14:00', endTime: '18:00', guests: 18, status: 'Onaylandı', fee: 400, depositNote: '1.000 TL depozito alındı', note: 'Doğum günü etkinliği' },
    { id: 'rsv_2', amenityId: 'am_1', unitId: 'u_10', residentName: 'Ece Tunç', date: addDays(today, 6), startTime: '17:00', endTime: '21:30', guests: 12, status: 'Bekliyor', fee: 0, depositNote: '500 TL depozito bekleniyor', note: 'Aile yemeği' },
    { id: 'rsv_3', amenityId: 'am_3', unitId: 'u_7', residentName: 'Burak Keskin', date: addDays(today, 1), startTime: '09:00', endTime: '20:00', guests: 1, status: 'Onaylandı', fee: 0, depositNote: '', note: 'Araç: 06 ABC 421 (Misafir)' },
  ];

  const budgets = [
    { id: 'bgt_1', year: curYear, category: 'Personel Maaş & SGK', fundType: 'İşletme', plannedAnnual: 360000, note: 'Kapıcı, yarı zamanlı temizlik, bahçıvan' },
    { id: 'bgt_2', year: curYear, category: 'Doğalgaz / Isıtma', fundType: 'İşletme', plannedAnnual: 165000, note: 'Merkezi kazan 7 aylık tüketim tahmini' },
    { id: 'bgt_3', year: curYear, category: 'Elektrik', fundType: 'İşletme', plannedAnnual: 78000, note: 'Ortak alan + asansör + hidrofor' },
    { id: 'bgt_4', year: curYear, category: 'Asansör Bakım', fundType: 'İşletme', plannedAnnual: 54000, note: '3 asansör yıllık bakım + yıllık muayene' },
    { id: 'bgt_5', year: curYear, category: 'Temizlik & Sarf', fundType: 'İşletme', plannedAnnual: 52000, note: 'Temizlik hizmeti + malzeme' },
    { id: 'bgt_6', year: curYear, category: 'Bakım & Onarım', fundType: 'İşletme', plannedAnnual: 36000, note: 'Beklenmedik tesisat ve ortak alan tamiratı' },
    { id: 'bgt_7', year: curYear, category: 'Bina Sigortası', fundType: 'İşletme', plannedAnnual: 18000, note: 'Yıllık site ortak alan poliçesi' },
    { id: 'bgt_8', year: curYear, category: 'Bahçe & Peyzaj', fundType: 'İşletme', plannedAnnual: 16000, note: 'Mevsimlik bakım ve çiçeklendirme' },
    { id: 'bgt_9', year: curYear, category: 'Demirbaş / Yatırım', fundType: 'Demirbaş', plannedAnnual: 30000, note: 'Kamera sistemi ve kapı otomasyonu' },
  ];

  const auditLog = [
    { id: 'aud_1', ts: new Date().toISOString(), action: 'Sistem', entity: 'all', summary: 'Güneşli Bahçe Sitesi örnek verileri yüklendi (3 Blok, 24 Bağımsız Bölüm).', user: settings.managerName },
    { id: 'aud_2', ts: addDays(today, -1) + 'T14:20:00Z', action: 'Güncelleme', entity: 'tickets', summary: 'ARZ-1041 arıza kaydı Anadolu Teknik Tesisat ekibine atandı.', user: settings.managerName },
    { id: 'aud_3', ts: addDays(today, -2) + 'T09:15:00Z', action: 'Duyuru', entity: 'announcements', summary: 'Asansör periyodik bakım duyurusu yayınlandı.', user: settings.managerName },
  ];

  return {
    settings,
    blocks,
    units,
    residents,
    residentHistory: [
      { id: 'hst_1', unitId: 'u_10', residentName: 'Serdar Uslu', role: 'Kiracı', moveInDate: pd(-30, 1), moveOutDate: pd(-6, 4), exitBalance: 0, note: 'Borçsuz olarak çıkış yaptı, depozito iade edildi.' },
    ],
    dues,
    payments,
    expenses,
    suppliers,
    accounts,
    transfers,
    meters,
    tickets,
    maintenance,
    staff,
    vehicles,
    announcements,
    decisions,
    polls,
    amenities,
    reservations,
    budgets,
    auditLog,
  };
}
