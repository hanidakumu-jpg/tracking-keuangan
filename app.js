// Tracking Keuangan — VERSI FINAL TANPA LOGIN (10 Des 2026)
// Tanpa akun, tanpa Supabase, tanpa backend, tanpa CDN.
// Semua data tersimpan di localStorage perangkat masing-masing,
// terpisah per profil. Grafik digambar dengan canvas, Excel/PDF/CSV
// dibuat murni di JS (penulis .xlsx asli di dalam file ini), jadi
// aplikasi jalan penuh walau offline.
//
// Aturan yang disetujui Pochiie:
// - Tanggal & bulan realtime WIB (Asia/Jakarta), tidak bisa ke masa depan.
// - Riwayat max 10 per halaman, bisa digeser kiri/kanan, tinggi daftar
//   terkunci setinggi 10 baris di Semua/Pemasukan/Pengeluaran.
// - Pemilih bulan bisa ke bulan lalu, tidak bisa ke bulan depan.
// - Rebalance: ubah satu kategori budget saat template aktif ->
//   kategori lain di grup yang SAMA disesuaikan proporsional supaya
//   total grup tetap (contoh: Langganan 75rb -> 340rb, Makan jadi 200rb,
//   Belanja 137rb, Transport 73rb, total Kebutuhan tetap 750rb).

'use strict';

// Versi rilis paket hosting — NAIKKAN setiap kali ZIP baru dibuat, dan
// samakan dengan ?v= di index.html (styles.css + app.js). Footer halaman
// menampilkan versi ini, jadi Pochiie bisa memastikan HP-nya memuat
// file terbaru, bukan cache lama.
const APP_VERSION = '2026.12.10-4';

// ---------- Deteksi iOS (bug WebKit, perbaikan r3 ala Bulking Tracker) ----------
// iPhone Safari merender <input type="date|month"> sebagai inline-flex
// dengan box-sizing content-box: padding+border ditambahkan DI ATAS
// width:100%/height:48px, jadi input meluber ke kanan dan lebih tinggi
// dari input lain, dan teks tanggalnya ketengah. appearance:textfield
// saja TIDAK memperbaiki ini (sudah dibuktikan di Bulking r2).
// Dua class dipakai supaya perbaikan tidak bergantung pada satu deteksi:
//  - body.ios-ua : dari UA iOS saja. Dipakai HANYA untuk kompensasi
//    LEBAR (width calc(100%-26px)) — kalau ternyata engine-nya
//    border-box, efek salahnya cuma input jadi 26px lebih sempit,
//    tidak pernah meluber. Jadi tanggal TIDAK PERNAH bisa lewat batas
//    di iPhone apa pun, walau probe di bawah gagal.
//  - body.is-ios : dari UA iOS DAN probe runtime yang membuktikan
//    browser ini benar-benar merender input date sebagai content-box.
//    Dipakai untuk kompensasi TINGGI (height 22px) — yang ini tidak
//    boleh salah, karena di engine border-box tinggi 22px akan membuat
//    input jadi terlalu pendek.
// CATATAN v2026.12.10-4: tinggi & lebar total 48px input date/month
// kini dijamin oleh CSS (content-box + height:22px + width:calc(100%-26px))
// di SEMUA engine — tidak lagi bergantung pada probe/class di bawah ini.
// Probe & class dipertahankan sebagai sinyal/pengaman saja: di iPhone
// asli probe ternyata tidak menyala (field bulan tetap ~74px di
// screenshot Pochiie 10 Des 11.57), jadi perbaikan tidak boleh menunggu
// probe lagi.
// markIOS() dipanggil langsung saat script dimuat, di init(), dan
// diulang saat window load + pageshow + 600ms kemudian, supaya
// perbaikan tetap aktif walau CSS/UA terlambat tersedia.
function markIOS() {
  try {
    if (typeof document === 'undefined' || !document.body) return;
    const ua = (typeof navigator !== 'undefined' && navigator.userAgent) || '';
    const isIOS = /iPad|iPhone|iPod/.test(ua) ||
      (typeof navigator !== 'undefined' && navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (isIOS) document.body.classList.add('ios-ua');
    if (isIOS && dateInputIsContentBox()) document.body.classList.add('is-ios');  } catch (e) { /* abaikan — tanpa class, tampilan tetap seperti sebelumnya */ }
}
function dateInputIsContentBox() {
  try {
    if (typeof document === 'undefined' || !document.body) return false;
    // Bandingkan input date vs input teks dengan gaya yang SAMA (tanpa
    // box-sizing inline — PENTING: jangan paksa box-sizing:border-box
    // inline di probe, karena !important inline akan mengalahkan
    // perilaku content-box bawaan UA dan probe jadi selalu negatif).
    // Di iOS Safari, date dirender content-box (lebar total 226) dan
    // teks border-box (200) -> selisih ~26px. Di engine border-box,
    // keduanya 200 -> selisih 0. markIOS() diulang saat load/pageshow/
    // 600ms supaya styles.css (* {box-sizing:border-box}) pasti sudah
    // termuat saat probe berjalan.
    const mk = (type) => {
      const el = document.createElement('input');
      el.type = type;
      el.setAttribute('aria-hidden', 'true');
      el.tabIndex = -1;
      el.style.cssText = 'position:absolute !important;left:-9999px !important;top:0 !important;width:200px !important;height:48px !important;padding:12px !important;border:1px solid #000 !important;margin:0 !important;';
      return el;
    };
    const dateProbe = mk('date');
    const textProbe = mk('text');
    document.body.appendChild(dateProbe);
    document.body.appendChild(textProbe);
    const diff = dateProbe.offsetWidth - textProbe.offsetWidth;
    dateProbe.remove();
    textProbe.remove();
    return diff >= 10;
  } catch (e) { return false; }
}
markIOS();
if (typeof window !== 'undefined') {
  window.addEventListener('load', () => { markIOS(); applyDateLimits(); });
  window.addEventListener('pageshow', () => { markIOS(); applyDateLimits(); });
  setTimeout(() => { markIOS(); applyDateLimits(); }, 600);
}

// ---------- Penyimpanan lokal ----------
const STORE_KEY = 'tk-profiles-v1';
function blankStore() { return { version: 1, activeProfileId: null, profiles: [] }; }
function loadStore() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return blankStore();
    const s = JSON.parse(raw);
    if (!s || !Array.isArray(s.profiles)) return blankStore();
    return { version: 1, activeProfileId: s.activeProfileId || null, profiles: s.profiles };
  } catch (e) { console.error('Gagal membaca data lokal:', e); return blankStore(); }
}
function saveStore() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); }
  catch (e) { toast('Penyimpanan perangkat penuh — cadangkan datamu (Profil > Cadangan data).'); console.error(e); }
}
function uid() { return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 9); }
let store = (typeof localStorage !== 'undefined') ? loadStore() : blankStore();
function activeProfile() { return store.profiles.find((p) => p.id === store.activeProfileId) || null; }

// ---------- Kategori & template ----------
const GROUPS = { needs: 'Kebutuhan', wants: 'Keinginan', future: 'Masa Depan' };
const CATS = [
  { id: 'makan', label: 'Makan', group: 'needs', color: '#f59e0b' },
  { id: 'belanja', label: 'Belanja', group: 'needs', color: '#f97316' },
  { id: 'transport', label: 'Transport', group: 'needs', color: '#60a5fa' },
  { id: 'langganan', label: 'Langganan', group: 'needs', color: '#a78bfa' },
  { id: 'jajan', label: 'Jajan', group: 'wants', color: '#f472b6' },
  { id: 'hiburan', label: 'Hiburan', group: 'wants', color: '#2dd4bf' },
  { id: 'lainnya', label: 'Lainnya', group: 'wants', color: '#9ca3af' },
  { id: 'dana-darurat', label: 'Dana darurat, tabungan & cicilan', group: 'future', color: '#60a5fa' },
];
const INCOME_CATS = [
  { id: 'gaji', label: 'Gaji' },
  { id: 'pemasukan-lainnya', label: 'Pemasukan lainnya' },
];
const CAT_LABEL = {};
CATS.forEach((c) => { CAT_LABEL[c.id] = c.label; });
INCOME_CATS.forEach((c) => { CAT_LABEL[c.id] = c.label; });
const GROUP_CATS = { needs: ['makan', 'belanja', 'transport', 'langganan'], wants: ['jajan', 'hiburan', 'lainnya'], future: ['dana-darurat'] };

// shares = % dari pemasukan bulanan per kategori (total selalu 100)
const TEMPLATES = [
  { id: 'seimbang-klasik', name: 'Seimbang Klasik', needs: 50, wants: 30, future: 20,
    desc: 'Kebutuhan: tagihan & internet, belanja, transport. Keinginan: makan di luar, streaming, hiburan. Masa depan: dana darurat, tabungan, cicilan.',
    shares: { makan: 22, belanja: 15, transport: 8, langganan: 5, jajan: 10, hiburan: 10, lainnya: 10, 'dana-darurat': 20 } },
  { id: 'fokus-tabungan', name: 'Fokus Tabungan', needs: 40, wants: 30, future: 30,
    desc: 'Kebutuhan ditekan ke 40% supaya masa depan naik ke 30% — buat yang lagi ngejar target tabungan atau dana darurat.',
    shares: { makan: 18, belanja: 12, transport: 6, langganan: 4, jajan: 10, hiburan: 10, lainnya: 10, 'dana-darurat': 30 } },
  { id: 'awal-mandiri', name: 'Awal Mandiri', needs: 60, wants: 25, future: 15,
    desc: 'Kos, makan, dan transport makan porsi besar di awal kerja, tapi tetap sisihkan 15% buat masa depan.',
    shares: { makan: 26, belanja: 18, transport: 10, langganan: 6, jajan: 9, hiburan: 8, lainnya: 8, 'dana-darurat': 15 } },
  { id: 'siaga-fleksibel', name: 'Siaga Fleksibel', needs: 50, wants: 20, future: 30,
    desc: 'Buat freelancer dan penghasilan naik-turun: keinginan ditekan ke 20%, masa depan 30% dengan dana darurat lebih besar buat bulan sepi.',
    shares: { makan: 22, belanja: 15, transport: 8, langganan: 5, jajan: 7, hiburan: 7, lainnya: 6, 'dana-darurat': 30 } },
  { id: 'langkah-ringan', name: 'Langkah Ringan', needs: 60, wants: 30, future: 10,
    desc: 'Kebutuhan 60%, keinginan 30%, masa depan 10% — ringan buat yang baru mulai budgeting.',
    shares: { makan: 26, belanja: 18, transport: 10, langganan: 6, jajan: 10, hiburan: 10, lainnya: 10, 'dana-darurat': 10 } },
  { id: 'sisihkan-dulu', name: 'Sisihkan Dulu', needs: 55, wants: 25, future: 20, ratio: '80 / 20',
    desc: 'Paling simpel: kebutuhan + keinginan maksimal 80%, 20% langsung disisihkan di awal bulan.',
    shares: { makan: 24, belanja: 16, transport: 9, langganan: 6, jajan: 9, hiburan: 8, lainnya: 8, 'dana-darurat': 20 } },
];
// ---------- Template custom (buatan sendiri, per profil) ----------
// Disimpan di profile.customTemplates (di dalam store, jadi otomatis ikut
// cadangan/pulihkan JSON dan tersimpan per profil). Satu profil boleh
// punya beberapa template custom. shares = % dari pemasukan per kategori,
// needs/wants/future = % pembagian grup — total keduanya harus 100.
function customTemplates(p) { if (!p) return []; if (!Array.isArray(p.customTemplates)) p.customTemplates = []; return p.customTemplates; }
function allTemplates(p) { return TEMPLATES.concat(customTemplates(p)); }
function findTemplate(id, p) {
  const list = allTemplates(p || profile);
  return list.find((t) => t.id === id) || null;
}
function templateById(id) { return findTemplate(id) || TEMPLATES[0]; }
function isCustomTemplate(id) { return !TEMPLATES.some((t) => t.id === id); }

// ---------- Tanggal realtime (WIB) ----------
const WIB_TZ = 'Asia/Jakarta';
function todayStr() {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: WIB_TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  } catch (e) {
    return new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
  }
}
const currentMonthStr = () => todayStr().slice(0, 7);
const FUTURE_DATE_MSG = 'Tanggal tidak boleh di masa depan — pilih hari ini atau sebelumnya.';
const FUTURE_MONTH_MSG = 'Bulan tidak boleh di masa depan — pilih bulan berjalan atau sebelumnya.';
const isFutureDate = (iso) => typeof iso === 'string' && iso.length >= 10 && iso > todayStr();
const isFutureMonth = (ym) => typeof ym === 'string' && ym.length >= 7 && ym > currentMonthStr();
function monthLabel(ym) {
  const [y, m] = ym.split('-').map(Number);
  const names = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  return names[m - 1] + ' ' + y;
}
function shiftMonth(ym, delta) {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0');
}
function daysInMonth(ym) {
  const [y, m] = ym.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

// ---------- Format ----------
function fmtRp(n) {
  const v = Math.round(Number(n) || 0);
  return 'Rp' + v.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}
function fmtNum(n) { return (Math.round(Number(n) || 0)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
// Format % dengan maksimal 2 desimal, tanpa nol berlebih: 22 -> "22",
// 0.61538 -> "0,62". forInput=true memakai titik (untuk value input
// type="number" yang hanya menerima titik sebagai desimal).
function fmtPct(n, forInput) {
  const r = Math.round((Number(n) || 0) * 100) / 100;
  const s = String(r);
  return forInput ? s : s.replace('.', ',');
}
function pctOf(amount, income) { return income > 0 ? (Number(amount) || 0) / income * 100 : 0; }
// Rupiah ringkas untuk label sumbu grafik: Rp2,5 jt / Rp500 rb / Rp0.
function fmtRpShort(n) {
  const v = Math.round(Number(n) || 0);
  const neg = v < 0, a = Math.abs(v);
  let s;
  if (a >= 1000000) s = (a / 1000000).toFixed(1).replace('.', ',').replace(/,0$/, '') + ' jt';
  else if (a >= 1000) s = Math.round(a / 1000) + ' rb';
  else s = String(a);
  return (neg ? '−Rp' : 'Rp') + s;
}

// ---------- Format ribuan live di input angka ----------
// Tampilan memakai titik pemisah ribuan (id-ID): ketik 10000 -> "10.000".
// Nilai yang disimpan/dihitung SELALU angka murni (tanpa titik), jadi
// tidak ada NaN. Input harus type="text" + inputmode="numeric" karena
// input type="number" tidak bisa menampilkan titik pemisah ribuan.
function digitsOnly(s) { return String(s == null ? '' : s).replace(/\D/g, ''); }
function formatThousands(v) { const d = digitsOnly(v); return d ? d.replace(/\B(?=(\d{3})+(?!\d))/g, '.') : ''; }
function parseFormatted(s) { const d = digitsOnly(s); return d ? Number(d) : 0; }
function attachThousandsInput(el) {
  if (!el) return;
  if (el.value) el.value = formatThousands(el.value);
  el.addEventListener('input', () => {
    const raw = el.value;
    let caret = null;
    try { caret = el.selectionStart; } catch (e) { caret = null; }
    const digitsBefore = caret == null ? null : digitsOnly(raw.slice(0, caret)).length;
    el.value = formatThousands(raw);
    // Kembalikan kursor ke posisi digit yang sama seperti sebelum
    // diformat, supaya mengetik/menghapus di tengah tidak meloncat.
    if (digitsBefore != null) {
      let pos = 0, seen = 0;
      while (pos < el.value.length && seen < digitsBefore) { if (/\d/.test(el.value[pos])) seen++; pos++; }
      try { el.setSelectionRange(pos, pos); } catch (e) {}
    }
  });
}
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function round1000(n) { return Math.round(n / 1000) * 1000; }

// ---------- Budget per bulan ----------
// budgets[ym] = { templateId, income, limits: {catId: amount} }
function profileBudgets(p) { if (!p.budgets) p.budgets = {}; return p.budgets; }
function monthBudget(p, ym) {
  const b = profileBudgets(p);
  if (!b[ym]) {
    // Belum ada budget bulan ini: pakai template bawaan dari pemasukan
    // bulan itu (tidak langsung disimpan sampai template dipakai/diubah).
    const income = monthTransactions(p, ym).filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
    b[ym] = templateLimits(TEMPLATES[0], income);
  }
  return b[ym];
}
function templateLimits(tpl, income) {
  // Template CUSTOM dengan nominal absolut (amounts): nominal Rupiah
  // itulah yang dipakai apa adanya sebagai budget — TIDAK diskalakan
  // dengan pemasukan dan TIDAK dikoreksi pembulatan. Jadi Makan
  // Rp40.000 di template custom tetap Rp40.000 saat Pakai, berapa pun
  // pemasukan bulan itu. (Template bawaan + custom lama tanpa amounts
  // tetap memakai jalur % di bawah.)
  if (tpl && tpl.amounts) {
    const limits = {};
    CATS.forEach((c) => { limits[c.id] = Math.max(0, Math.round(Number(tpl.amounts[c.id]) || 0)); });
    return { templateId: tpl.id, income: Math.round(income), limits };
  }
  const limits = {};
  let assigned = 0;
  CATS.forEach((c) => { limits[c.id] = round1000(income * (tpl.shares[c.id] || 0) / 100); assigned += limits[c.id]; });
  // Koreksi pembulatan supaya total = income (selisih ke kategori terbesar).
  const diff = Math.round(income) - assigned;
  if (diff !== 0) {
    let biggest = 'makan';
    CATS.forEach((c) => { if (limits[c.id] > limits[biggest]) biggest = c.id; });
    limits[biggest] = Math.max(0, limits[biggest] + diff);
  }
  return { templateId: tpl.id, income: Math.round(income), limits };
}
function groupTotal(limits, group) { return GROUP_CATS[group].reduce((s, id) => s + (limits[id] || 0), 0); }

// Rebalance: ubah satu kategori, kategori lain di grup yang SAMA
// disesuaikan proporsional supaya total grup tetap.
// Mengembalikan { ok, limits, preview } atau { ok:false, reason }.
function rebalanceGroup(limits, catId, newVal) {
  const cat = CATS.find((c) => c.id === catId);
  if (!cat) return { ok: false, reason: 'Kategori tidak dikenal.' };
  const group = cat.group;
  const ids = GROUP_CATS[group];
  const total = groupTotal(limits, group);
  const val = Math.round(Number(newVal) || 0);
  if (val < 0) return { ok: false, reason: 'Budget tidak boleh negatif.' };
  if (val > total) return { ok: false, reason: 'Budget ' + cat.label + ' ' + fmtRp(val) + ' melebihi total grup ' + GROUPS[group] + ' (' + fmtRp(total) + '). Kurangi dulu kategori lain di grup ini, atau naikkan pemasukan.' };
  const out = Object.assign({}, limits);
  out[catId] = val;
  const others = ids.filter((id) => id !== catId);
  const othersOldTotal = others.reduce((s, id) => s + (limits[id] || 0), 0);
  const othersNewTotal = total - val;
  if (others.length === 0) return { ok: true, limits: out };
  if (othersOldTotal === 0) {
    const each = round1000(othersNewTotal / others.length);
    others.forEach((id, i) => { out[id] = each; });
    let fix = othersNewTotal - others.reduce((s, id) => s + out[id], 0);
    if (fix !== 0) out[others[0]] = Math.max(0, out[others[0]] + fix);
  } else {
    others.forEach((id) => { out[id] = round1000((limits[id] || 0) * othersNewTotal / othersOldTotal); });
    let fix = othersNewTotal - others.reduce((s, id) => s + out[id], 0);
    if (fix !== 0) {
      let biggest = others[0];
      others.forEach((id) => { if (out[id] > out[biggest]) biggest = id; });
      out[biggest] = Math.max(0, out[biggest] + fix);
    }
  }
  return { ok: true, limits: out };
}
function rebalancePreview(limits, catId, newVal) {
  const r = rebalanceGroup(limits, catId, newVal);
  if (!r.ok) return r;
  const cat = CATS.find((c) => c.id === catId);
  const parts = GROUP_CATS[cat.group].filter((id) => id !== catId).map((id) => CAT_LABEL[id] + ' ' + fmtRp(r.limits[id]));
  return { ok: true, limits: r.limits, text: parts.join(' · ') + ' — total ' + GROUPS[cat.group] + ' tetap ' + fmtRp(groupTotal(r.limits, cat.group)) };
}

// ---------- Transaksi ----------
function profileTransactions(p) { if (!p.transactions) p.transactions = []; return p.transactions; }
function monthTransactions(p, ym) {
  return profileTransactions(p).filter((t) => typeof t.date === 'string' && t.date.slice(0, 7) === ym);
}
function monthTotals(p, ym) {
  let income = 0, expense = 0;
  monthTransactions(p, ym).forEach((t) => { if (t.type === 'income') income += t.amount; else expense += t.amount; });
  return { income, expense, balance: income - expense };
}
function categoryActual(p, ym) {
  const out = {};
  CATS.forEach((c) => { out[c.id] = 0; });
  monthTransactions(p, ym).forEach((t) => { if (t.type === 'expense' && out[t.category] != null) out[t.category] += t.amount; });
  return out;
}
function newProfile(name) {
  const p = { id: uid(), name, created_at: new Date().toISOString(), theme: currentTheme(), transactions: [], budgets: {} };
  store.profiles.push(p); store.activeProfileId = p.id; saveStore(); return p;
}
function deleteProfile(id) {
  store.profiles = store.profiles.filter((p) => p.id !== id);
  if (store.activeProfileId === id) store.activeProfileId = store.profiles.length ? store.profiles[0].id : null;
  saveStore();
}

// ---------- State tampilan ----------
let profile = null;
let viewMonth = currentMonthStr();
let txFilter = 'all';
let txSearch = '';
let txPage = 1;
let txType = 'expense';
let txCat = 'makan';
let editingTxId = null;
const PAGE_SIZE = 10;
let editingBudgetCat = null;
let selectedTemplateId = null; // template yang dipilih di daftar kiri (detail kanan mengikutinya)

// ---------- Helper DOM (hanya jalan di browser) ----------
const $ = (id) => (typeof document !== 'undefined' ? document.getElementById(id) : null);
function show(el, on) { if (el) el.classList.toggle('hidden', !on); }
function toast(msg) {
  const el = $('toast'); if (!el) return;
  el.textContent = msg; el.classList.remove('hidden');
  clearTimeout(toast._t); toast._t = setTimeout(() => el.classList.add('hidden'), 3000);
}
function showLoadError(msg) {
  const el = $('loadError'); if (!el) return;
  el.textContent = 'Terjadi kesalahan: ' + msg; el.classList.remove('hidden');
}
if (typeof window !== 'undefined') {
  window.addEventListener('error', (e) => { showLoadError(e.message || 'Gagal memuat aplikasi. Muat ulang halaman.'); });
}

// ---------- Tema ----------
// Tema disimpan di DUA tempat supaya toggle selalu bisa bolak-balik:
// (1) key global 'tk-theme-v1' — dipakai saat belum ada profil aktif
//     (layar pilih/buat profil) dan sebagai sumber saat halaman dimuat;
// (2) profile.theme — tema per profil, disinkronkan dari/ke key global.
// Penyebab bug lama: currentTheme() membaca profile.theme saja, jadi
// tanpa profil aktif ia selalu mengembalikan 'hijau' dan toggle hanya
// bisa Gelap -> Terang, tidak pernah bisa kembali.
const THEMES = ['hijau', 'terang'];
const THEME_KEY = 'tk-theme-v1';
let themeName = 'hijau';
function loadGlobalTheme() {
  try {
    const t = (typeof localStorage !== 'undefined') ? localStorage.getItem(THEME_KEY) : null;
    if (THEMES.includes(t)) return t;
  } catch (e) {}
  return 'hijau';
}
function saveGlobalTheme(t) {
  try { if (typeof localStorage !== 'undefined') localStorage.setItem(THEME_KEY, t); } catch (e) {}
}
themeName = loadGlobalTheme();
function applyTheme(name) {
  const t = THEMES.includes(name) ? name : 'hijau';
  themeName = t;
  if (typeof document !== 'undefined') document.documentElement.setAttribute('data-theme', t);
  // Semua tombol toggle (header + layar profil) ikut diperbarui.
  document.querySelectorAll('[data-theme-toggle]').forEach((b) => {
    b.textContent = t === 'hijau' ? '\u2600 Mode Terang' : '\u263E Mode Gelap';
  });
  saveGlobalTheme(t);
  if (profile) {
    profile.theme = t; saveStore();
    // Grafik canvas menyimpan piksel, bukan gaya — jadi setelah ganti
    // tema semua grafik harus digambar ulang supaya warnanya ikut tema.
    try { renderCatChart(); renderDailyBalChart(); renderMonthlyBarChart(); } catch (e) {}
  }
}
function toggleTheme() { applyTheme(currentTheme() === 'hijau' ? 'terang' : 'hijau'); }
function currentTheme() { return themeName; }

// ---------- Matikan double-tap zoom DI MANA-MANA ----------
// touch-action: manipulation (CSS, html/body/semua elemen) sudah
// mematikan zoom dari double-tap di browser modern. Sebagai pengaman,
// cegah juga lewat event: dblclick dibatalkan, dan tap kedua yang
// cepat (<300ms) di area NON-interaktif dibatalkan supaya tidak memicu
// zoom. Tap biasa, tombol/input/chip/kartu template, swipe riwayat,
// dan keyboard TIDAK disentuh: elemen interaktif dikecualikan dari
// guard touchend, dan guard tidak pernah membatalkan tap pertama.
function preventDoubleTapZoom() {
  if (typeof document === 'undefined') return;
  document.addEventListener('dblclick', (e) => { e.preventDefault(); }, { passive: false });
  let lastTap = 0;
  document.addEventListener('touchend', (e) => {
    const now = Date.now();
    const t = e.target;
    const interactive = t && t.closest && t.closest('button, input, select, textarea, a, label, .chip, .template-card, [role="button"]');
    if (!interactive && now - lastTap < 300) { e.preventDefault(); }
    lastTap = now;
  }, { passive: false });
}

// ---------- Batas tanggal realtime ----------
// max=HARI INI (WIB) dipasang sebagai ATRIBUT dan properti di SEMUA
// input tanggal/bulan, supaya date picker native (iOS Safari) langsung
// mengabu-abu-kan / tidak bisa memilih tanggal/bulan masa depan —
// bukan cuma ditolak saat Simpan. Dipanggil saat script dimuat, di
// init(), tiap 30 detik, saat kembali ke tab/fokus, dan SETIAP KALI
// field tanggal/bulan disentuh (focus/click), jadi max selalu segar
// walau halaman dibiarkan terbuka melewati tengah malam.
// AKAR MASALAH BUG 1: sebelumnya max hanya dipasang sekali di init()
// sebagai properti, tanpa penolakan langsung saat diubah, dan tanpa
// cache-busting — jadi kalau file app.js yang ter-deploy di HP masih
// versi lama (cache GitHub Pages / belum re-upload), picker tetap
// membiarkan tanggal masa depan dipilih. Sekarang max dipasang
// berulang-ulang + ditolak langsung saat change + ada ?v= di URL file
// (lihat index.html) supaya HP pasti memuat kode terbaru.
function applyDateLimits() {
  const today = todayStr();
  const d = $('txDate');
  if (d) { d.max = today; try { d.setAttribute('max', today); } catch (e) {} }
  const mp = $('monthPicker');
  if (mp) { mp.max = currentMonthStr(); try { mp.setAttribute('max', currentMonthStr()); } catch (e) {} }
}
// Tolak langsung saat tanggal diubah (bukan cuma saat Simpan): kalau
// tanggal masa depan somehow terisi/diketik, tampilkan pesan merah dan
// kembalikan ke hari ini — transaksi tidak pernah tersimpan dengan
// tanggal masa depan.
function rejectFutureTxDate() {
  const d = $('txDate'); if (!d) return;
  applyDateLimits();
  const v = d.value;
  if (v && isFutureDate(v)) {
    const err = $('txError');
    if (err) { err.textContent = FUTURE_DATE_MSG; err.classList.remove('hidden'); }
    d.value = todayStr();
  }
}

// ---------- Render: profil ----------
function renderProfileView() {
  const list = $('profileList'); if (!list) return;
  if (!store.profiles.length) { list.innerHTML = '<p class="muted">Belum ada profil di perangkat ini.</p>'; return; }
  list.innerHTML = store.profiles.map((p) => {
    const n = profileTransactions(p).length;
    return '<div class="list-item"><div><strong>' + esc(p.name) + '</strong><br><span class="muted small">' + n + ' transaksi</span></div>' +
      '<button class="btn secondary btn-sm" type="button" data-open-profile="' + esc(p.id) + '">Buka</button></div>';
  }).join('');
  list.querySelectorAll('[data-open-profile]').forEach((b) => b.addEventListener('click', () => openProfile(b.getAttribute('data-open-profile'))));
}
function renderProfileSwitch() {
  const list = $('profileSwitchList'); if (!list) return;
  list.innerHTML = store.profiles.map((p) => {
    const active = p.id === store.activeProfileId;
    return '<div class="list-item"><div><strong>' + esc(p.name) + '</strong>' + (active ? ' <span class="muted small">(aktif)</span>' : '') + '</div>' +
      (active ? '' : '<button class="btn secondary btn-sm" type="button" data-open-profile="' + esc(p.id) + '">Buka</button>') + '</div>';
  }).join('');
  list.querySelectorAll('[data-open-profile]').forEach((b) => b.addEventListener('click', () => openProfile(b.getAttribute('data-open-profile'))));
}
function openProfile(id) {
  const p = store.profiles.find((x) => x.id === id);
  if (!p) return;
  store.activeProfileId = id; profile = p; saveStore();
  viewMonth = currentMonthStr(); txPage = 1;
  // Profil yang sudah punya tema memakai temanya; kalau belum ada
  // (profil lama/backup), ia mewarisi tema global yang sedang aktif.
  applyTheme(p.theme || currentTheme());
  show($('profileView'), false); show($('appView'), true); show($('profilePill'), true);
  document.body.classList.remove('is-auth');
  renderAll();
}

// ---------- Render: beranda ----------
function filteredTransactions() {
  let list = monthTransactions(profile, viewMonth).slice().sort((a, b) => (b.date + b.id).localeCompare(a.date + a.id));
  if (txFilter !== 'all') list = list.filter((t) => t.type === txFilter);
  if (txSearch) {
    const q = txSearch.toLowerCase();
    list = list.filter((t) => (CAT_LABEL[t.category] || '').toLowerCase().includes(q) || (t.note || '').toLowerCase().includes(q) || fmtRp(t.amount).toLowerCase().includes(q));
  }
  return list;
}
const AVATAR_BG = ['#fde68a', '#bfdbfe', '#fbcfe8', '#bbf7d0', '#ddd6fe', '#fed7aa', '#a7f3d0', '#fecaca'];
function avatarColor(catId) {
  let h = 0; for (const ch of String(catId)) h = (h * 31 + ch.charCodeAt(0)) % 997;
  return AVATAR_BG[h % AVATAR_BG.length];
}
function renderBalance() {
  const t = monthTotals(profile, viewMonth);
  $('headerTitle').textContent = 'Laporan Keuangan ' + profile.name;
  if (typeof document !== 'undefined') document.title = 'Laporan Keuangan ' + profile.name + ' — Tracking Keuangan';
  const pillName = $('profilePillName'); if (pillName) pillName.textContent = profile.name;
  $('headerSub').textContent = 'Laporan bulan ' + monthLabel(viewMonth);
  $('monthLabel').textContent = monthLabel(viewMonth);
  $('balanceValue').textContent = fmtRp(t.balance);
  $('incomeValue').textContent = fmtRp(t.income);
  $('expenseValue').textContent = fmtRp(t.expense);
  $('nextMonthBtn').disabled = viewMonth >= currentMonthStr();
}
function drawBarChart(canvas, labels, values, color) {
  if (!canvas) return;
  let ctx = null;
  try { ctx = canvas.getContext && canvas.getContext('2d'); } catch (e) { return; }
  if (!ctx) return;
  const W = canvas.width, H = canvas.height, padL = 8, padB = 22, padT = 10;
  ctx.clearRect(0, 0, W, H);
  const max = Math.max.apply(null, values.concat([1]));
  const bw = (W - padL * 2) / Math.max(labels.length, 1);
  const cs = window.getComputedStyle ? getComputedStyle(document.documentElement) : null;
  const barColor = color || (cs ? cs.getPropertyValue('--accent').trim() || '#2f9e6e' : '#2f9e6e');
  const textColor = cs ? cs.getPropertyValue('--dim').trim() || '#8aa396' : '#8aa396';
  ctx.fillStyle = textColor; ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'center';
  labels.forEach((lab, i) => {
    const h = (values[i] / max) * (H - padT - padB);
    const x = padL + bw * i + bw * 0.15, w = bw * 0.7;
    ctx.fillStyle = barColor;
    ctx.fillRect(x, H - padB - h, w, h);
    ctx.fillStyle = textColor;
    ctx.fillText(String(lab).slice(0, 10), padL + bw * i + bw / 2, H - 7);
  });
}
function fmtDateId(iso) {
  if (!iso) return '';
  const parts = iso.split('-'); if (parts.length < 3) return iso;
  const short = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  return Number(parts[2]) + ' ' + short[Number(parts[1]) - 1] + ' ' + parts[0];
}
function renderCatChart() {
  const actual = categoryActual(profile, viewMonth);
  const totalExp = Object.values(actual).reduce((a, b) => a + b, 0);
  const sub = $('catChartSub'); if (sub) sub.textContent = monthLabel(viewMonth) + ', dari yang terbesar.';
  const cv = $('catChart'); if (cv) cv.style.display = totalExp ? '' : 'none';
  if (!totalExp) {
    $('catBars').innerHTML = '<p class="muted" style="text-align:center;padding:28px 0">Belum ada pengeluaran.</p>';
    return;
  }
  const labels = CATS.map((c) => c.label);
  const values = CATS.map((c) => actual[c.id]);
  drawBarChart(cv, labels, values);
  const max = Math.max.apply(null, values.concat([1]));
  $('catBars').innerHTML = CATS.map((c) => {
    const pct = max ? Math.round(actual[c.id] / max * 100) : 0;
    return '<div class="cat-bar-row"><span>' + esc(c.label) + '</span>' +
      '<span class="cat-bar-track"><span style="width:' + pct + '%"></span></span>' +
      '<span style="text-align:right;font-weight:700">' + fmtRp(actual[c.id]) + '</span></div>';
  }).join('');
}
// ---------- Grafik saldo harian bulan ini ----------
// Garis saldo naik-turun tiap tanggal di bulan yang dipilih: mulai dari
// Rp0 di tanggal 1, lalu naik saat ada pemasukan dan turun saat ada
// pengeluaran. Mengikuti transaksi yang dicatat — tambah transaksi di
// tanggal berbeda, garisnya langsung berubah. Warna diambil dari token
// tema (--accent/--dim/--border) supaya ikut Gelap/Terang.
function renderDailyBalChart() {
  const cv = $('dailyBalChart'), empty = $('dailyBalEmpty'), sub = $('dailyBalSub');
  if (!cv) return;
  if (sub) sub.textContent = 'Saldo naik-turun tiap tanggal di ' + monthLabel(viewMonth) + '.';
  const txs = monthTransactions(profile, viewMonth);
  const hasTx = txs.length > 0;
  cv.style.display = hasTx ? '' : 'none';
  if (empty) empty.classList.toggle('hidden', hasTx);
  if (!hasTx) return;
  let ctx = null;
  try { ctx = cv.getContext && cv.getContext('2d'); } catch (e) { return; }
  if (!ctx) return;
  const days = daysInMonth(viewMonth);
  const byDay = {};
  txs.forEach((t) => {
    const d = Number(t.date.slice(8, 10));
    byDay[d] = (byDay[d] || 0) + (t.type === 'income' ? t.amount : -t.amount);
  });
  let bal = 0; const pts = [];
  for (let d = 1; d <= days; d++) { bal += (byDay[d] || 0); pts.push(bal); }
  const W = cv.width, H = cv.height, padL = 56, padR = 10, padB = 22, padT = 12;
  const cs = getComputedStyle(document.documentElement);
  const line = (cs.getPropertyValue('--accent').trim() || '#2f9e6e');
  const text = (cs.getPropertyValue('--dim').trim() || '#8aa396');
  const grid = (cs.getPropertyValue('--border').trim() || '#223329');
  const min = Math.min.apply(null, pts.concat([0])), max = Math.max.apply(null, pts.concat([1]));
  const span = Math.max(max - min, 1);
  const X = (i) => padL + (i / Math.max(days - 1, 1)) * (W - padL - padR);
  const Y = (v) => padT + (1 - (v - min) / span) * (H - padT - padB);
  ctx.clearRect(0, 0, W, H);
  // Garis grid + label sumbu Y (bawah, tengah, atas) — ringkas, tidak bertumpuk.
  ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'right';
  [min, (min + max) / 2, max].forEach((v) => {
    const y = Y(v);
    ctx.strokeStyle = grid; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(W - padR, y); ctx.stroke();
    ctx.fillStyle = text; ctx.fillText(fmtRpShort(v), padL - 6, y + 4);
  });
  // Isi area di bawah garis (transparan).
  ctx.beginPath();
  pts.forEach((v, i) => { if (i === 0) ctx.moveTo(X(i), Y(v)); else ctx.lineTo(X(i), Y(v)); });
  ctx.lineTo(X(days - 1), H - padB); ctx.lineTo(X(0), H - padB); ctx.closePath();
  ctx.fillStyle = line; ctx.globalAlpha = 0.14; ctx.fill(); ctx.globalAlpha = 1;
  // Garis saldo + titik di ujung (saldo akhir bulan).
  ctx.beginPath();
  pts.forEach((v, i) => { if (i === 0) ctx.moveTo(X(i), Y(v)); else ctx.lineTo(X(i), Y(v)); });
  ctx.strokeStyle = line; ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.beginPath(); ctx.arc(X(days - 1), Y(pts[days - 1]), 3.5, 0, Math.PI * 2); ctx.fillStyle = line; ctx.fill();
  // Label tanggal tiap 5 hari saja (1, 6, 11, 16, 21, 26, terakhir)
  // supaya tidak bertumpuk di HP.
  ctx.fillStyle = text; ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'center';
  const marks = [];
  for (let d = 1; d <= days; d += 5) marks.push(d);
  if (marks[marks.length - 1] !== days) marks.push(days);
  marks.forEach((d) => ctx.fillText(String(d), X(d - 1), H - 7));
}

// ---------- Grafik pemasukan vs pengeluaran per bulan ----------
// Batang berkelompok per bulan: pemasukan (hijau) vs pengeluaran (merah).
// Menampilkan 6 bulan terakhir yang ada datanya, selalu termasuk bulan
// berjalan — tambah transaksi di bulan lalu, batangnya langsung berubah.
function renderMonthlyBarChart() {
  const cv = $('monthlyBarChart'), empty = $('monthlyBarEmpty'), sub = $('monthlyBarSub'), legend = $('monthlyBarLegend');
  if (!cv) return;
  const SHORT_M = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const cur = currentMonthStr();
  const withData = [];
  for (let back = 11; back >= 0; back--) {
    const ym = shiftMonth(cur, -back);
    const t = monthTotals(profile, ym);
    if (t.income > 0 || t.expense > 0) withData.push(ym);
  }
  let list = withData.slice(-6);
  if (list.indexOf(cur) === -1) list.push(cur);
  list = list.slice(-6);
  const hasData = withData.length > 0;
  cv.style.display = hasData ? '' : 'none';
  if (legend) legend.style.display = hasData ? '' : 'none';
  if (empty) empty.classList.toggle('hidden', hasData);
  if (sub) {
    if (hasData) {
      const f = list[0].split('-'), l = list[list.length - 1].split('-');
      sub.textContent = 'Pemasukan (hijau) vs pengeluaran (merah) — ' + SHORT_M[Number(f[1]) - 1] + ' ' + f[0] + ' s.d. ' + SHORT_M[Number(l[1]) - 1] + ' ' + l[0] + '.';
    } else sub.textContent = '6 bulan terakhir.';
  }
  if (!hasData) return;
  const labels = list.map((ym) => { const p = ym.split('-'); return SHORT_M[Number(p[1]) - 1] + ' ’' + p[0].slice(2); });
  const inc = list.map((ym) => monthTotals(profile, ym).income);
  const exp = list.map((ym) => monthTotals(profile, ym).expense);
  let ctx = null;
  try { ctx = cv.getContext && cv.getContext('2d'); } catch (e) { return; }
  if (!ctx) return;
  const W = cv.width, H = cv.height, padL = 56, padR = 10, padB = 22, padT = 12;
  const cs = getComputedStyle(document.documentElement);
  const cIn = (cs.getPropertyValue('--income').trim() || '#4ade80');
  const cOut = (cs.getPropertyValue('--expense').trim() || '#fb7185');
  const text = (cs.getPropertyValue('--dim').trim() || '#8aa396');
  const grid = (cs.getPropertyValue('--border').trim() || '#223329');
  const max = Math.max.apply(null, inc.concat(exp, [1]));
  const n = list.length, gw = (W - padL - padR) / n, bw = Math.min(24, gw * 0.3);
  const Y = (v) => padT + (1 - v / max) * (H - padT - padB);
  ctx.clearRect(0, 0, W, H);
  ctx.font = '11px system-ui, sans-serif';
  [0, max / 2, max].forEach((v) => {
    ctx.strokeStyle = grid; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(padL, Y(v)); ctx.lineTo(W - padR, Y(v)); ctx.stroke();
    ctx.fillStyle = text; ctx.textAlign = 'right'; ctx.fillText(fmtRpShort(v), padL - 6, Y(v) + 4);
  });
  list.forEach((_, i) => {
    const cx = padL + gw * i + gw / 2;
    ctx.fillStyle = cIn;
    ctx.fillRect(cx - bw - 2, Y(inc[i]), bw, H - padB - Y(inc[i]));
    ctx.fillStyle = cOut;
    ctx.fillRect(cx + 2, Y(exp[i]), bw, H - padB - Y(exp[i]));
    ctx.fillStyle = text; ctx.textAlign = 'center';
    ctx.fillText(labels[i], cx, H - 7);
  });
}

function renderHistory() {
  const list = filteredTransactions();
  const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
  if (txPage > pages) txPage = pages;
  const start = (txPage - 1) * PAGE_SIZE;
  const pageItems = list.slice(start, start + PAGE_SIZE);
  const el = $('txList');
  if (!pageItems.length) {
    el.innerHTML = '<div class="tx-empty">Belum ada transaksi di bulan ini.</div>';
  } else {
    el.innerHTML = pageItems.map((t) => {
      const sign = t.type === 'income' ? '+' : '−';
      const cls = t.type === 'income' ? 'in' : 'out';
      const initial = (CAT_LABEL[t.category] || '?').charAt(0).toUpperCase();
      return '<div class="tx-row"><span class="tx-avatar" style="background:' + avatarColor(t.category) + '">' + esc(initial) + '</span>' +
        '<div class="tx-main"><div class="tx-name">' + esc(t.note || CAT_LABEL[t.category] || '') + '</div>' +
        '<div class="tx-meta">' + esc(CAT_LABEL[t.category] || '') + ' · ' + esc(fmtDateId(t.date)) + '</div></div>' +
        '<span class="tx-amount ' + cls + '">' + sign + fmtRp(t.amount) + '</span>' +
        '<button class="tx-edit" type="button" data-edit-tx="' + esc(t.id) + '" aria-label="Ubah transaksi">✎</button>' +
        '<button class="tx-del" type="button" data-del-tx="' + esc(t.id) + '" aria-label="Hapus transaksi">×</button></div>';
    }).join('');
  }
  el.querySelectorAll('[data-edit-tx]').forEach((b) => b.addEventListener('click', () => startEditTx(b.getAttribute('data-edit-tx'))));
  el.querySelectorAll('[data-del-tx]').forEach((b) => b.addEventListener('click', () => {
    const p = profile; p.transactions = profileTransactions(p).filter((t) => t.id !== b.getAttribute('data-del-tx'));
    saveStore(); renderAll(); toast('Transaksi dihapus.');
  }));
  $('txPageLabel').textContent = 'Halaman ' + txPage + ' dari ' + pages + ' · ' + (start + 1) + '–' + Math.min(start + PAGE_SIZE, list.length) + ' dari ' + list.length + ' transaksi';
  $('txPrevBtn').disabled = txPage <= 1;
  $('txNextBtn').disabled = txPage >= pages;
  const dots = $('txPageDots');
  dots.innerHTML = Array.from({ length: pages }, (_, i) =>
    '<button type="button" class="page-dot' + (i + 1 === txPage ? ' active' : '') + '" data-page="' + (i + 1) + '" aria-label="Halaman ' + (i + 1) + '"></button>').join('');
  dots.querySelectorAll('[data-page]').forEach((b) => b.addEventListener('click', () => { txPage = Number(b.getAttribute('data-page')); renderHistory(); }));
}

// ---------- Render: budget & template ----------
function renderBudget() {
  const b = monthBudget(profile, viewMonth);
  const actual = categoryActual(profile, viewMonth);
  const tpl = templateById(b.templateId);
  $('budgetTemplateNote').textContent = b.templateId ? ('Memakai template ' + tpl.name + ' · pemasukan ' + fmtRp(b.income) + '. Mengubah satu kategori menyesuaikan kategori lain di grup yang sama, total grupnya tetap.') : '';
  $('budgetList').innerHTML = CATS.map((c) => {
    const limit = b.limits[c.id] || 0;
    const spent = actual[c.id] || 0;
    const remain = limit - spent;
    const pct = limit > 0 ? Math.min(100, Math.round(spent / limit * 100)) : 0;
    const over = spent > limit;
    return '<div class="budget-row"><div class="budget-head"><strong>' + esc(c.label) + '</strong>' +
      '<span class="budget-amount"><span class="budget-figures">' + fmtRp(spent) + ' dari ' + fmtRp(limit) + '</span><button class="btn ghost btn-sm budget-edit-btn" type="button" data-edit-budget="' + esc(c.id) + '">Ubah</button></span></div>' +
      '<div class="budget-bar' + (over ? ' over' : '') + '"><span style="width:' + pct + '%"></span></div>' +
      '<div class="muted small">Sisa ' + fmtRp(remain) + (over ? ' · <span style="color:var(--danger);font-weight:700">Melebihi budget</span>' : '') + '</div></div>';
  }).join('');
  $('budgetList').querySelectorAll('[data-edit-budget]').forEach((btn) => btn.addEventListener('click', () => openBudgetEdit(btn.getAttribute('data-edit-budget'))));
}
// Template budget: dua kolom seperti screenshot versi final —
// kiri: daftar 6 kartu ringkas (nama + rasio + deskripsi + bar);
// kanan: SATU panel detail template yang dipilih (pemasukan, rincian
// per grup dengan % dan Rp, batas pengeluaran vs disisihkan, tombol Pakai).
function renderTemplates() {
  const income = parseFormatted($('templateIncome').value);
  const activeId = profileBudgets(profile)[viewMonth] ? profileBudgets(profile)[viewMonth].templateId : 'seimbang-klasik';
  if (!selectedTemplateId || !findTemplate(selectedTemplateId, profile)) selectedTemplateId = activeId;
  const sel = templateById(selectedTemplateId);
  const ratioOf = (t) => t.ratio || (fmtPct(t.needs) + ' / ' + fmtPct(t.wants) + ' / ' + fmtPct(t.future));
  // --- Daftar kiri (ringkas, tanpa rincian kategori) ---
  // Template custom tampil di daftar yang sama, dengan badge "Custom"
  // dan tombol Ubah/Hapus. Template bawaan tidak bisa diubah/dihapus.
  $('templateList').innerHTML = allTemplates(profile).map((t) => {
    const bar = '<div class="split-bar"><span style="width:' + t.needs + '%"></span><span style="width:' + t.wants + '%"></span><span style="width:' + t.future + '%"></span></div>';
    const custom = isCustomTemplate(t.id);
    const actions = custom
      ? '<div class="card-actions"><button class="btn secondary btn-sm" type="button" data-edit-custom="' + esc(t.id) + '">✎ Ubah</button>' +
        '<button class="btn ghost btn-sm" type="button" data-del-custom="' + esc(t.id) + '">Hapus</button></div>'
      : '';
    return '<div class="template-card' + (t.id === selectedTemplateId ? ' active' : '') + '" role="button" tabindex="0" data-select-template="' + esc(t.id) + '" aria-pressed="' + (t.id === selectedTemplateId) + '">' +
      '<h3><span>' + esc(t.name) + (custom ? '<span class="badge-custom">Custom</span>' : '') + '</span><span class="ratio">' + esc(ratioOf(t)) + '</span></h3>' +
      '<p class="muted small">' + esc(t.desc) + '</p>' + bar +
      '<div class="split-legend"><span>● Kebutuhan ' + fmtPct(t.needs) + '%</span><span>● Keinginan ' + fmtPct(t.wants) + '%</span><span>● Masa Depan ' + fmtPct(t.future) + '%</span></div>' + actions + '</div>';
  }).join('');
  $('templateList').querySelectorAll('[data-select-template]').forEach((el) => {
    const pick = () => { selectedTemplateId = el.getAttribute('data-select-template'); renderTemplates(); };
    el.addEventListener('click', pick);
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
  });
  // Tombol Ubah/Hapus di kartu custom: jangan ikut memilih template.
  $('templateList').querySelectorAll('[data-edit-custom]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); openCustomEditor(b.getAttribute('data-edit-custom')); }));
  $('templateList').querySelectorAll('[data-del-custom]').forEach((b) => b.addEventListener('click', (e) => {
    e.stopPropagation();
    // Hapus dua langkah (tanpa confirm() — tidak andal di semua browser):
    // klik pertama mempersenjatai tombol, klik kedua dalam 4 detik menghapus.
    if (b.getAttribute('data-armed') === '1') { deleteCustomTemplate(b.getAttribute('data-del-custom')); return; }
    b.setAttribute('data-armed', '1');
    b.textContent = 'Yakin hapus?';
    setTimeout(() => { if (b.isConnected) { b.removeAttribute('data-armed'); b.textContent = 'Hapus'; } }, 4000);
  }));
  // --- Panel detail kanan (template yang dipilih) ---
  // % di sini SELALU dihitung dari nominal/pemasukan (limits[id]/income),
  // supaya template custom bernominal absolut pun tampil konsisten:
  // Makan Rp40.000 dari pemasukan Rp6.500.000 tampil "0,62%".
  const limits = templateLimits(sel, income).limits;
  const groupBlock = (g) => {
    const total = groupTotal(limits, g);
    const rows = GROUP_CATS[g].map((id) => {
      const c = CATS.find((x) => x.id === id);
      return '<div class="tpl-row"><span class="tpl-dot" style="background:' + (c.color || 'var(--accent)') + '"></span>' +
        '<span>' + esc(c.label) + '</span><span class="pct">' + fmtPct(pctOf(limits[id], income)) + '%</span><strong>' + fmtRp(limits[id]) + '</strong></div>';
    }).join('');
    return '<div class="tpl-group-head"><span>' + GROUPS[g] + ' ' + fmtPct(pctOf(total, income)) + '%</span><span>' + fmtRp(total) + '</span></div>' + rows;
  };
  const futureAmt = groupTotal(limits, 'future');
  const spendLimit = Math.max(0, Math.round(income) - futureAmt);
  $('templateDetailBody').innerHTML =
    groupBlock('needs') + groupBlock('wants') + groupBlock('future') +
    '<div class="tpl-foot"><span>Batas pengeluaran <strong>' + fmtRp(spendLimit) + '</strong> (' + fmtPct(pctOf(spendLimit, income)) + '%)</span>' +
    '<span>Disisihkan <strong>' + fmtRp(futureAmt) + '</strong> (' + fmtPct(pctOf(futureAmt, income)) + '%)</span></div>';
  const note = $('templateDetailNote');
  if (note) note.textContent = 'Masa depan (' + fmtPct(pctOf(futureAmt, income)) + '%) tidak masuk batas pengeluaran — disisihkan di awal bulan untuk dana darurat, tabungan, dan cicilan.';
  const applyBtn = $('templateApplyBtn');
  applyBtn.textContent = 'Pakai template ' + sel.name;
  applyBtn.onclick = () => {
    const inc = parseFormatted($('templateIncome').value);
    profileBudgets(profile)[viewMonth] = templateLimits(sel, inc);
    saveStore(); renderBudget(); renderTemplates();
    toast('Template ' + sel.name + ' dipakai untuk ' + monthLabel(viewMonth) + '.');
  };
  // Template custom yang dipilih: tampilkan tombol Ubah/Hapus di panel detail.
  const detailActions = $('customTplDetailActions');
  if (detailActions) detailActions.classList.toggle('hidden', !isCustomTemplate(sel.id));
}

// ---------- Editor template custom ----------
// Template custom menyimpan NOMINAL RUPIAH per kategori (amounts) —
// itulah sumber kebenaran. % diturunkan dari nominal terhadap
// pemasukan sebulan (acuan). Di editor, tiap baris kategori menampilkan
// % DAN Rp bersamaan dan keduanya bisa diedit langsung, selalu sinkron
// dua arah: ubah % -> Rp ikut berubah mengikuti pemasukan; ubah Rp ->
// % ikut berubah. % grup = jumlah % kategori di grup itu (turunan).
// Total batas pengeluaran + sisa dari pemasukan dihitung live dari
// gabungan keduanya. Validasi: total nominal tidak boleh melebihi
// pemasukan (peringatan merah bila over). Total TIDAK harus 100% —
// pengguna boleh hanya menganggarkan sebagian pemasukan, sisanya
// adalah sisa. Template custom lama (hanya %) tetap dibaca: nominalnya
// diturunkan dari % x pemasukan saat dibuka.
let editingCustomId = null;
const CUSTOM_DEFAULT = { needs: 50, wants: 30, future: 20, shares: { makan: 22, belanja: 15, transport: 8, langganan: 5, jajan: 10, hiburan: 10, lainnya: 10, 'dana-darurat': 20 } };
function customRefIncome() { return parseFormatted($('templateIncome').value); }
function parsePctInput(v) { const n = parseFloat(String(v == null ? '' : v).replace(',', '.')); return Number.isFinite(n) ? n : 0; }
function customEditorValues() {
  const name = ($('customTplName').value || '').trim();
  const groups = {};
  document.querySelectorAll('#customTplGroups [data-group-pct]').forEach((el) => { groups[el.getAttribute('data-group-pct')] = parsePctInput(el.value); });
  const shares = {};
  document.querySelectorAll('#customTplCats [data-cat-pct]').forEach((el) => { shares[el.getAttribute('data-cat-pct')] = parsePctInput(el.value); });
  const amounts = {};
  document.querySelectorAll('#customTplCats [data-cat-amt]').forEach((el) => { amounts[el.getAttribute('data-cat-amt')] = parseFormatted(el.value); });
  return { name, groups, shares, amounts, refIncome: customRefIncome() };
}
function validateCustom(values) {
  if (!values.name) return 'Isi nama template dulu (mis. "Template Ku").';
  // Defensif: template custom lama / pemanggil lama mungkin tidak punya
  // amounts — perlakukan yang hilang sebagai 0, jangan lempar error.
  const amounts = values.amounts || {};
  const shares = values.shares || {};
  for (const c of CATS) {
    if (!((amounts[c.id] || 0) >= 0)) return 'Nominal ' + c.label + ' harus Rp0 atau lebih.';
    if (!((shares[c.id] || 0) >= 0)) return '% ' + c.label + ' harus angka 0 atau lebih.';
  }
  // Cek total dulu (sebelum rentang grup): kalau total nominal sudah
  // melebihi pemasukan, itulah pesan yang paling membantu — % grup yang
  // ikut >100% hanyalah akibatnya, bukan penyebabnya.
  const total = CATS.reduce((s, c) => s + (amounts[c.id] || 0), 0);
  if (values.refIncome > 0 && total > values.refIncome) return 'Total budget ' + fmtRp(total) + ' melebihi pemasukan ' + fmtRp(values.refIncome) + ' — kurangi nominal atau % kategorinya.';
  const g = values.groups;
  if (!['needs', 'wants', 'future'].every((k) => Number.isFinite(g[k]) && g[k] >= 0 && g[k] <= 100)) return 'Pembagian tiap grup harus angka 0–100.';
  return null;
}
// Sinkron dua arah % <-> Rp per kategori. Mengatur value input lain
// secara programatik TIDAK memicu event 'input', jadi tidak ada loop.
function syncCustomCatFromPct(pctEl) {
  const row = pctEl.closest('.custom-cat-row'); if (!row) return;
  const amtEl = row.querySelector('[data-cat-amt]'); if (!amtEl) return;
  amtEl.value = formatThousands(Math.round(customRefIncome() * parsePctInput(pctEl.value) / 100));
  updateCustomTotals();
}
function syncCustomCatFromAmt(amtEl) {
  const row = amtEl.closest('.custom-cat-row'); if (!row) return;
  const pctEl = row.querySelector('[data-cat-pct]'); if (!pctEl) return;
  pctEl.value = fmtPct(pctOf(parseFormatted(amtEl.value), customRefIncome()), true);
  updateCustomTotals();
}
// Ubah % grup: kategori di grup itu diskalakan proporsional mengikuti %
// grup yang baru (nominal Rp ikut berubah). Kalau grup tadinya 0,
// dibagi rata.
function syncCustomGroupFromPct(groupEl) {
  const grp = groupEl.getAttribute('data-group-pct');
  const newPct = parsePctInput(groupEl.value);
  const ids = GROUP_CATS[grp];
  const oldSum = ids.reduce((s, id) => { const el = document.querySelector('#customTplCats [data-cat-pct="' + id + '"]'); return s + (el ? parsePctInput(el.value) : 0); }, 0);
  if (oldSum > 0) {
    ids.forEach((id) => {
      const el = document.querySelector('#customTplCats [data-cat-pct="' + id + '"]');
      if (!el) return;
      el.value = fmtPct(parsePctInput(el.value) * newPct / oldSum, true);
      syncCustomCatFromPct(el);
    });
  } else if (ids.length) {
    const each = newPct / ids.length;
    ids.forEach((id) => {
      const el = document.querySelector('#customTplCats [data-cat-pct="' + id + '"]');
      if (!el) return;
      el.value = fmtPct(each, true);
      syncCustomCatFromPct(el);
    });
  }
  updateCustomTotals();
}
// Kalau pemasukan acuan berubah saat editor terbuka: nominal tetap,
// % dihitung ulang dari nominal.
function refreshCustomPctFromAmounts() {
  const income = customRefIncome();
  document.querySelectorAll('#customTplCats [data-cat-pct]').forEach((el) => {
    const row = el.closest('.custom-cat-row');
    const amtEl = row ? row.querySelector('[data-cat-amt]') : null;
    if (amtEl) el.value = fmtPct(pctOf(parseFormatted(amtEl.value), income), true);
  });
  updateCustomTotals();
}
function updateCustomTotals() {
  const v = customEditorValues();
  const income = v.refIncome;
  // % grup = jumlah % kategori di grup itu. Jangan timpa input grup yang
  // sedang diketik (activeElement) — nanti angkanya meloncat saat mengetik.
  ['needs', 'wants', 'future'].forEach((grp) => {
    const sum = GROUP_CATS[grp].reduce((s, id) => s + (v.shares[id] || 0), 0);
    const el = document.querySelector('#customTplGroups [data-group-pct="' + grp + '"]');
    if (el && document.activeElement !== el) el.value = fmtPct(sum, true);
  });
  const totalAmt = CATS.reduce((s, c) => s + (v.amounts[c.id] || 0), 0);
  const totalPct = CATS.reduce((s, c) => s + (v.shares[c.id] || 0), 0);
  const sisa = income - totalAmt;
  const over = income > 0 && totalAmt > income;
  const gt = $('customTplGroupTotal');
  if (gt) {
    gt.innerHTML = 'Total batas pengeluaran: <strong>' + fmtRp(totalAmt) + '</strong> (' + fmtPct(totalPct) + '%) · Sisa dari pemasukan: <span class="' + (over ? 'tpl-total-bad' : 'tpl-total-ok') + '">' + fmtRp(sisa) + '</span>' + (over ? ' — melebihi pemasukan, kurangi nominal atau % kategorinya.' : ' — sudah pas, bisa disimpan.');
  }
  const ct = $('customTplCatTotal');
  if (ct) {
    const parts = ['needs', 'wants', 'future'].map((grp) => {
      const amt = GROUP_CATS[grp].reduce((s, id) => s + (v.amounts[id] || 0), 0);
      const pct = GROUP_CATS[grp].reduce((s, id) => s + (v.shares[id] || 0), 0);
      return GROUPS[grp] + ' ' + fmtRp(amt) + ' (' + fmtPct(pct) + '%)';
    });
    ct.textContent = 'Per grup: ' + parts.join(' · ') + '.';
  }
}
function renderCustomEditorInputs(values) {
  const gWrap = $('customTplGroups');
  gWrap.innerHTML = ['needs', 'wants', 'future'].map((grp) =>
    '<label>' + GROUPS[grp] + ' (%)<input type="number" min="0" max="100" step="0.01" inputmode="decimal" data-group-pct="' + grp + '" value="' + fmtPct(values.groups[grp], true) + '"></label>').join('');
  const cWrap = $('customTplCats');
  cWrap.innerHTML = ['needs', 'wants', 'future'].map((grp) => {
    const rows = GROUP_CATS[grp].map((id) => {
      const c = CATS.find((x) => x.id === id);
      return '<div class="custom-cat-row"><span>' + esc(c.label) + '</span>' +
        '<input type="number" min="0" max="100" step="0.01" inputmode="decimal" data-cat-pct="' + id + '" value="' + fmtPct(values.shares[id] || 0, true) + '" aria-label="% ' + esc(c.label) + '">' +
        '<span>%</span>' +
        '<input type="text" inputmode="numeric" autocomplete="off" data-cat-amt="' + id + '" value="' + formatThousands(values.amounts[id] || 0) + '" aria-label="Rp ' + esc(c.label) + '">' +
        '<span>Rp</span></div>';
    }).join('');
    return '<div class="custom-cat-group">' + GROUPS[grp] + '</div>' + rows;
  }).join('');
  gWrap.querySelectorAll('input').forEach((el) => el.addEventListener('input', () => syncCustomGroupFromPct(el)));
  cWrap.querySelectorAll('[data-cat-pct]').forEach((el) => el.addEventListener('input', () => syncCustomCatFromPct(el)));
  cWrap.querySelectorAll('[data-cat-amt]').forEach((el) => { attachThousandsInput(el); el.addEventListener('input', () => syncCustomCatFromAmt(el)); });
}
function openCustomEditor(id) {
  editingCustomId = id || null;
  const existing = id ? findTemplate(id, profile) : null;
  const base = existing && isCustomTemplate(existing.id) ? existing : null;
  $('customTplEditorTitle').textContent = base ? 'Ubah template: ' + base.name : 'Buat template sendiri';
  $('customTplName').value = base ? base.name : '';
  const income = customRefIncome();
  let values;
  if (base) {
    // Nominal tersimpan adalah sumber kebenaran; template custom lama
    // yang hanya punya % diturunkan nominalnya dari % x pemasukan kini.
    const amounts = {};
    CATS.forEach((c) => { amounts[c.id] = base.amounts ? Math.max(0, Math.round(Number(base.amounts[c.id]) || 0)) : Math.round(income * (base.shares[c.id] || 0) / 100); });
    const shares = {};
    CATS.forEach((c) => { shares[c.id] = pctOf(amounts[c.id], income); });
    const groups = {};
    ['needs', 'wants', 'future'].forEach((grp) => { groups[grp] = GROUP_CATS[grp].reduce((s, i2) => s + (shares[i2] || 0), 0); });
    values = { name: base.name, groups, shares, amounts };
  } else {
    const amounts = {};
    CATS.forEach((c) => { amounts[c.id] = Math.round(income * (CUSTOM_DEFAULT.shares[c.id] || 0) / 100); });
    values = { name: '', groups: { needs: CUSTOM_DEFAULT.needs, wants: CUSTOM_DEFAULT.wants, future: CUSTOM_DEFAULT.future }, shares: Object.assign({}, CUSTOM_DEFAULT.shares), amounts };
  }
  renderCustomEditorInputs(values);
  $('customTplError').classList.add('hidden');
  show($('customTplEditor'), true);
  updateCustomTotals();
  $('customTplEditor').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  $('customTplName').focus();
}
function saveCustomTemplate() {
  const v = customEditorValues();
  const err = validateCustom(v);
  const errEl = $('customTplError');
  if (err) { errEl.textContent = err; errEl.classList.remove('hidden'); return; }
  errEl.classList.add('hidden');
  // Simpan nominal sebagai sumber kebenaran; % dan % grup diturunkan
  // dari nominal terhadap pemasukan acuan saat menyimpan.
  const shares = {};
  CATS.forEach((c) => { shares[c.id] = Math.round(pctOf(v.amounts[c.id], v.refIncome) * 100) / 100; });
  const groups = {};
  ['needs', 'wants', 'future'].forEach((grp) => { groups[grp] = Math.round(GROUP_CATS[grp].reduce((s, i2) => s + (shares[i2] || 0), 0) * 100) / 100; });
  const list = customTemplates(profile);
  if (editingCustomId) {
    const t = list.find((x) => x.id === editingCustomId);
    if (t) { t.name = v.name; t.needs = groups.needs; t.wants = groups.wants; t.future = groups.future; t.shares = shares; t.amounts = Object.assign({}, v.amounts); t.refIncome = v.refIncome; }
  } else {
    const t = { id: 'custom-' + uid(), name: v.name, needs: groups.needs, wants: groups.wants, future: groups.future, desc: 'Template custom buatan sendiri — nominal tiap kategori ditentukan sendiri.', shares, amounts: Object.assign({}, v.amounts), refIncome: v.refIncome };
    list.push(t);
    editingCustomId = t.id;
  }
  saveStore();
  selectedTemplateId = editingCustomId;
  show($('customTplEditor'), false);
  renderTemplates();
  toast('Template "' + v.name + '" disimpan.');
}
function deleteCustomTemplate(id) {
  const list = customTemplates(profile);
  const t = list.find((x) => x.id === id);
  if (!t || !isCustomTemplate(id)) return;
  customTemplates(profile).splice(list.indexOf(t), 1);
  saveStore();
  if (selectedTemplateId === id) selectedTemplateId = 'seimbang-klasik';
  show($('customTplEditor'), false);
  renderTemplates();
  toast('Template "' + t.name + '" dihapus.');
}

// ---------- Dialog ubah budget ----------
function openBudgetEdit(catId) {
  editingBudgetCat = catId;
  const b = monthBudget(profile, viewMonth);
  $('budgetEditCat').textContent = CAT_LABEL[catId];
  $('budgetEditAmount').value = formatThousands(b.limits[catId] || 0);
  $('budgetEditPreview').textContent = '';
  $('budgetEditError').classList.add('hidden');
  show($('budgetEditCard'), true);
  updateBudgetPreview();
  $('budgetEditCard').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}
function updateBudgetPreview() {
  if (!editingBudgetCat) return;
  const b = monthBudget(profile, viewMonth);
  const val = parseFormatted($('budgetEditAmount').value);
  const prev = rebalancePreview(b.limits, editingBudgetCat, val);
  const err = $('budgetEditError');
  if (!prev.ok) {
    err.textContent = prev.reason; err.classList.remove('hidden');
    $('budgetEditPreview').textContent = '';
    $('budgetEditSave').disabled = true;
  } else {
    err.classList.add('hidden');
    $('budgetEditPreview').textContent = 'Pratinjau: ' + prev.text;
    $('budgetEditSave').disabled = false;
  }
}
function saveBudgetEdit() {
  if (!editingBudgetCat) return;
  const b = monthBudget(profile, viewMonth);
  const val = parseFormatted($('budgetEditAmount').value);
  const r = rebalanceGroup(b.limits, editingBudgetCat, val);
  if (!r.ok) { const err = $('budgetEditError'); err.textContent = r.reason; err.classList.remove('hidden'); return; }
  b.limits = r.limits; saveStore();
  show($('budgetEditCard'), false); editingBudgetCat = null;
  renderBudget(); toast('Budget ' + CAT_LABEL[editingBudgetCat] + ' diubah, total grup tetap.');
}

function startEditTx(id) {
  const t = profileTransactions(profile).find((x) => x.id === id);
  if (!t) return;
  editingTxId = id; txType = t.type; txCat = t.category;
  $('txDate').value = t.date; $('txAmount').value = formatThousands(t.amount); $('txNote').value = t.note || '';
  if (window.__renderTypeToggle) window.__renderTypeToggle();
  const card = $('catatCard'); if (card) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ---------- Render: laporan ----------
function reportData(ym) {
  const t = monthTotals(profile, ym);
  const actual = categoryActual(profile, ym);
  const b = monthBudget(profile, ym);
  const tpl = templateById(b.templateId);
  let topCat = null, topAmt = 0;
  CATS.forEach((c) => { if (actual[c.id] > topAmt) { topAmt = actual[c.id]; topCat = c.label; } });
  return { ym, income: t.income, expense: t.expense, balance: t.balance, count: monthTransactions(profile, ym).length, actual, budget: b, template: tpl, topCat: topCat || '—', topAmt };
}
function renderReport() {
  const ym = $('monthPicker').value || viewMonth;
  const r = reportData(ym);
  $('reportSummary').innerHTML =
    '<div class="stat-box"><small>Saldo</small><strong>' + fmtRp(r.balance) + '</strong></div>' +
    '<div class="stat-box"><small>Pemasukan</small><strong>' + fmtRp(r.income) + '</strong></div>' +
    '<div class="stat-box"><small>Pengeluaran</small><strong>' + fmtRp(r.expense) + '</strong></div>' +
    '<div class="stat-box"><small>Transaksi</small><strong>' + r.count + '</strong></div>' +
    '<div class="stat-box"><small>Kategori terbesar</small><strong>' + esc(r.topCat) + ' · ' + fmtRp(r.topAmt) + '</strong></div>' +
    '<div class="stat-box"><small>Template</small><strong>' + esc(r.template.name) + ' ' + r.template.needs + '/' + r.template.wants + '/' + r.template.future + '</strong></div>';
}
function renderAll() {
  if (!profile) return;
  renderBalance(); renderCatChart(); renderDailyBalChart(); renderMonthlyBarChart(); renderHistory(); renderBudget(); renderTemplates(); renderReport(); renderProfileSwitch();
  $('profileSummary').innerHTML = '<p><strong>' + esc(profile.name) + '</strong><br><span class="muted small">' + profileTransactions(profile).length + ' transaksi · ' + store.profiles.length + ' profil di perangkat ini</span></p>';
}

// ---------- Download helpers ----------
function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 500);
}
function downloadText(text, filename, mime) { downloadBlob(new Blob([text], { type: mime }), filename); }

// ---------- CSV ----------
function buildCsv(r) {
  const rows = [['Laporan Keuangan ' + profile.name + ' — ' + monthLabel(r.ym)], [], ['Ringkasan'], ['Pemasukan', r.income], ['Pengeluaran', r.expense], ['Saldo', r.balance], ['Jumlah transaksi', r.count], [],
    ['Kategori', 'Kelompok', 'Direncanakan', 'Aktual', 'Sisa']];
  CATS.forEach((c) => { rows.push([c.label, GROUPS[c.group], r.budget.limits[c.id] || 0, r.actual[c.id] || 0, (r.budget.limits[c.id] || 0) - (r.actual[c.id] || 0)]); });
  rows.push([], ['Tanggal', 'Jenis', 'Kategori', 'Catatan', 'Jumlah (Rp)']);
  monthTransactions(profile, r.ym).slice().sort((a, b) => a.date.localeCompare(b.date)).forEach((t) => {
    rows.push([t.date, t.type === 'income' ? 'Pemasukan' : 'Pengeluaran', CAT_LABEL[t.category] || '', t.note || '', t.amount]);
  });
  return rows.map((row) => row.map((v) => '"' + String(v).replace(/"/g, '""') + '"').join(',')).join('\r\n');
}

// ---------- PDF minimal (murni JS, tanpa library) ----------
function buildPdf(r) {
  const lines = [];
  lines.push([monthLabel(r.ym) + '  ·  Template ' + r.template.name + ' ' + r.template.needs + '/' + r.template.wants + '/' + r.template.future, 12]);
  lines.push(['', 10]);
  lines.push(['Ringkasan', 14]);
  lines.push(['Pemasukan: ' + fmtRp(r.income) + '    Pengeluaran: ' + fmtRp(r.expense) + '    Saldo: ' + fmtRp(r.balance) + '    Transaksi: ' + r.count, 11]);
  lines.push(['', 10]);
  lines.push(['Budget per kategori (Direncanakan / Aktual / Sisa)', 14]);
  CATS.forEach((c) => {
    const lim = r.budget.limits[c.id] || 0, act = r.actual[c.id] || 0;
    lines.push([c.label + ' (' + GROUPS[c.group] + '): ' + fmtRp(lim) + ' / ' + fmtRp(act) + ' / ' + fmtRp(lim - act), 11]);
  });
  lines.push(['', 10]);
  lines.push(['Daftar transaksi', 14]);
  const txs = monthTransactions(profile, r.ym).slice().sort((a, b) => a.date.localeCompare(b.date));
  if (!txs.length) lines.push(['(Belum ada transaksi bulan ini)', 11]);
  txs.forEach((t) => lines.push([t.date + '  ' + (t.type === 'income' ? '+' : '-') + fmtRp(t.amount) + '  ' + (CAT_LABEL[t.category] || '') + '  ' + (t.note || ''), 11]));
  return pdfFromLines(lines, 'Laporan Keuangan ' + profile.name + ' — ' + monthLabel(r.ym));
}
function pdfEscape(s) { return String(s).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)').replace(/[^\x20-\x7E]/g, '?'); }
function pdfFromLines(lines, title) {
  // Halaman A4 potret, font Helvetica, multi-halaman. Teks non-ASCII diganti '?'.
  const pages = [[]];
  let y = 770;
  pages[0].push('BT /F1 20 Tf 50 800 Td (' + pdfEscape(title) + ') Tj ET');
  lines.forEach(([text, size]) => {
    if (!text) { y -= size; return; }
    if (y < 60) { pages.push([]); y = 790; }
    pages[pages.length - 1].push('BT /F1 ' + size + ' Tf 50 ' + y + ' Td (' + pdfEscape(text) + ') Tj ET');
    y -= size + 6;
  });
  const n = pages.length;
  // Objek: 1 Catalog, 2 Pages, 3..3+n-1 Page, lalu Contents, lalu Font.
  const objects = {};
  objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  const kids = [];
  for (let i = 0; i < n; i++) kids.push((3 + i) + ' 0 R');
  objects[2] = '<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + n + ' >>';
  const fontObj = 3 + 2 * n;
  for (let i = 0; i < n; i++) {
    const contentObj = 3 + n + i;
    objects[3 + i] = '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 ' + fontObj + ' 0 R >> >> /Contents ' + contentObj + ' 0 R >>';
    const stream = pages[i].join('\n') + '\n';
    objects[contentObj] = '<< /Length ' + stream.length + ' >>\nstream\n' + stream + 'endstream';
  }
  objects[fontObj] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>';
  const total = fontObj;
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (let i = 1; i <= total; i++) {
    offsets[i] = pdf.length;
    pdf += i + ' 0 obj\n' + objects[i] + '\nendobj\n';
  }
  const xrefPos = pdf.length;
  pdf += 'xref\n0 ' + (total + 1) + '\n0000000000 65535 f \n';
  for (let i = 1; i <= total; i++) pdf += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
  pdf += 'trailer\n<< /Size ' + (total + 1) + ' /Root 1 0 R >>\nstartxref\n' + xrefPos + '\n%%EOF';
  const bytes = new Uint8Array(pdf.length);
  for (let i = 0; i < pdf.length; i++) bytes[i] = pdf.charCodeAt(i) & 0xff;
  return bytes;
}

// ---------- Penulis .xlsx asli (murni JS, tanpa CDN) ----------
// ZIP "stored" (tanpa kompresi) + XML SpreadsheetML. File yang dihasilkan
// adalah .xlsx asli (PK zip) — Excel membukanya tanpa peringatan format.
const CRC_TABLE = (function () {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1); t[n] = c >>> 0; }
  return t;
})();
function crc32(buf) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}
function strToBytes(s) {
  if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(s);
  const u = unescape(encodeURIComponent(s));
  const b = new Uint8Array(u.length);
  for (let i = 0; i < u.length; i++) b[i] = u.charCodeAt(i);
  return b;
}
function buildZip(files) {
  // files: [{name, data: Uint8Array}]
  const chunks = []; const central = []; let offset = 0;
  const dosTime = 0x4000, dosDate = 0x5D21; // 2026-01-01-ish, tetap
  files.forEach((f) => {
    const crc = crc32(f.data);
    const nameBytes = strToBytes(f.name);
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0, true);
    lh.setUint16(8, 0, true); lh.setUint16(10, dosTime, true); lh.setUint16(12, dosDate, true);
    lh.setUint32(14, crc, true); lh.setUint32(18, f.data.length, true); lh.setUint32(22, f.data.length, true);
    lh.setUint16(26, nameBytes.length, true); lh.setUint16(28, 0, true);
    chunks.push(new Uint8Array(lh.buffer), nameBytes, f.data);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true);
    ch.setUint16(8, 0, true); ch.setUint16(10, 0, true); ch.setUint16(12, dosTime, true); ch.setUint16(14, dosDate, true);
    ch.setUint32(16, crc, true); ch.setUint32(20, f.data.length, true); ch.setUint32(24, f.data.length, true);
    ch.setUint16(28, nameBytes.length, true); ch.setUint16(30, 0, true); ch.setUint16(32, 0, true);
    ch.setUint16(34, 0, true); ch.setUint16(36, 0, true); ch.setUint32(38, 0, true); ch.setUint32(42, offset, true);
    central.push(new Uint8Array(ch.buffer), nameBytes);
    offset += 30 + nameBytes.length + f.data.length;
  });
  const cdSize = central.reduce((s, c) => s + c.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
  end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
  const all = chunks.concat(central, [new Uint8Array(end.buffer)]);
  const total = all.reduce((s, c) => s + c.length, 0);
  const out = new Uint8Array(total); let pos = 0;
  all.forEach((c) => { out.set(c, pos); pos += c.length; });
  return out;
}
function xmlEsc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function colLetter(i) { let s = ''; i += 1; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }

// Satu sheet laporan bersih (bukan salinan template):
// ringkasan, % rincian, ringkasan pendapatan, arus kas, tabel
// Kebutuhan/Keinginan/Masa Depan, grafik (gambar PNG dari canvas),
// rincian pengeluaran, daftar transaksi + total.
function buildXlsx(r, chartImages) {
  // chartImages: [{png: 'data:image/png;base64,...', row, col, w, h}] (opsional)
  const S = {
    title: 0, header: 1, label: 2, money: 3, moneyBold: 4, pct: 5, total: 6, subhead: 7, plain: 8,
  };
  const stylesXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<numFmts count="3"><numFmt numFmtId="165" formatCode="#,##0"/><numFmt numFmtId="166" formatCode="&quot;Rp&quot; #,##0"/><numFmt numFmtId="167" formatCode="0.0%"/></numFmts>' +
    '<fonts count="4"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="16"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>' +
    '<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0F5C46"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE8F0EC"/></patternFill></fill></fills>' +
    '<borders count="2"><border><left/><right/><top/><bottom/></border><border><left style="thin"><color rgb="FFB9C9BE"/></left><right style="thin"><color rgb="FFB9C9BE"/></right><top style="thin"><color rgb="FFB9C9BE"/></top><bottom style="thin"><color rgb="FFB9C9BE"/></bottom></border></borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="9">' +
    '<xf numFmtId="0" fontId="1" fillId="0" borderId="0"/>' + // 0 title
    '<xf numFmtId="0" fontId="2" fillId="2" borderId="1"><alignment horizontal="center"/></xf>' + // 1 header
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="1"/>' + // 2 label
    '<xf numFmtId="166" fontId="0" fillId="0" borderId="1"/>' + // 3 money
    '<xf numFmtId="166" fontId="3" fillId="3" borderId="1"/>' + // 4 moneyBold
    '<xf numFmtId="167" fontId="0" fillId="0" borderId="1"/>' + // 5 pct
    '<xf numFmtId="166" fontId="0" fillId="3" borderId="1"/>' + // 6 total
    '<xf numFmtId="0" fontId="2" fillId="2" borderId="1"><alignment horizontal="center"/></xf>' + // 7 subhead
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>' + // 8 plain
    '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
  // rows: array of {cells: [{col, v, t:'s'|'n'|'f', s, f?}], h?}
  const rows = [];
  const R = (cells) => rows.push({ cells });
  const C = (col, v, s, t) => ({ col, v, s, t: t || (typeof v === 'number' ? 'n' : 's') });
  const sheetName = 'LAPORAN ' + monthLabel(r.ym).toUpperCase();
  R([C(0, 'Laporan Keuangan ' + profile.name + ' — ' + monthLabel(r.ym), S.title)]);
  R([C(0, 'Template ' + r.template.name + ' ' + r.template.needs + '/' + r.template.wants + '/' + r.template.future + '  ·  Mata uang Rp  ·  Dibuat ' + todayStr(), S.plain)]);
  R([]);
  R([C(0, 'RINGKASAN', S.header), C(1, '', S.header), C(2, '', S.header)]);
  R([C(0, 'Pemasukan', S.label), C(1, r.income, S.money)]);
  R([C(0, 'Pengeluaran', S.label), C(1, r.expense, S.money)]);
  R([C(0, 'Saldo (Sisa)', S.label), C(1, r.balance, S.moneyBold)]);
  R([C(0, 'Jumlah transaksi', S.label), C(1, r.count, S.label)]);
  R([]);
  R([C(0, '% RINCIAN', S.header), C(1, 'GOAL', S.header), C(2, 'AKTUAL', S.header)]);
  const groups = ['needs', 'wants', 'future'];
  groups.forEach((g) => {
    const goal = r.template[g] / 100;
    const act = r.expense ? (GROUP_CATS[g].reduce((s, id) => s + (r.actual[id] || 0), 0) / r.expense) : 0;
    R([C(0, GROUPS[g], S.label), C(1, goal, S.pct), C(2, act, S.pct)]);
  });
  R([]);
  R([C(0, 'RINGKASAN PENDAPATAN', S.header), C(1, 'DIRENCANAKAN', S.header), C(2, 'AKTUAL', S.header)]);
  R([C(0, 'Pendapatan', S.label), C(1, r.budget.income, S.money), C(2, r.income, S.money)]);
  R([C(0, 'Total Pendapatan', S.label), C(1, r.budget.income, S.moneyBold), C(2, r.income, S.moneyBold)]);
  R([]);
  R([C(0, 'ARUS KAS', S.header), C(1, 'GOAL', S.header), C(2, 'DIRENCANAKAN', S.header), C(3, 'AKTUAL', S.header)]);
  groups.forEach((g) => {
    const goalAmt = Math.round(r.budget.income * r.template[g] / 100);
    const planned = GROUP_CATS[g].reduce((s, id) => s + (r.budget.limits[id] || 0), 0);
    const act = GROUP_CATS[g].reduce((s, id) => s + (r.actual[id] || 0), 0);
    R([C(0, GROUPS[g], S.label), C(1, goalAmt, S.money), C(2, planned, S.money), C(3, act, S.money)]);
  });
  R([C(0, 'SISA', S.label), C(1, '', S.label), C(2, r.budget.income - Object.values(r.budget.limits).reduce((a, b) => a + b, 0), S.money), C(3, r.balance, S.moneyBold)]);
  R([]);
  groups.forEach((g) => {
    R([C(0, GROUPS[g].toUpperCase(), S.header), C(1, 'DUE', S.header), C(2, 'DIRENCANAKAN', S.header), C(3, 'AKTUAL', S.header)]);
    GROUP_CATS[g].forEach((id) => {
      R([C(0, CAT_LABEL[id], S.label), C(1, '', S.label), C(2, r.budget.limits[id] || 0, S.money), C(3, r.actual[id] || 0, S.money)]);
    });
    const pTot = GROUP_CATS[g].reduce((s, id) => s + (r.budget.limits[id] || 0), 0);
    const aTot = GROUP_CATS[g].reduce((s, id) => s + (r.actual[id] || 0), 0);
    R([C(0, 'TOTAL', S.label), C(1, '', S.label), C(2, pTot, S.moneyBold), C(3, aTot, S.moneyBold)]);
    R([]);
  });
  const chartStartRow = rows.length + 1; // 1-based, untuk anchor gambar
  R([C(0, 'GRAFIK', S.header), C(1, '', S.header), C(2, '', S.header), C(3, '', S.header)]);
  R([C(0, 'Direncanakan vs Aktual dan Rincian Aktual tersedia sebagai grafik di bawah (gambar). Data grafik ada di tabel di atas.', S.plain)]);
  R([]); R([]); R([]); R([]); R([]); R([]); R([]); R([]); R([]); R([]); R([]); R([]);
  R([C(0, 'RINCIAN PENGELUARAN', S.header), C(1, 'JUMLAH', S.header), C(2, '%', S.header)]);
  CATS.forEach((c) => {
    const amt = r.actual[c.id] || 0;
    R([C(0, c.label, S.label), C(1, amt, S.money), C(2, r.expense ? amt / r.expense : 0, S.pct)]);
  });
  R([C(0, 'TOTAL', S.label), C(1, r.expense, S.moneyBold), C(2, 1, S.pct)]);
  R([]);
  R([C(0, 'DAFTAR TRANSAKSI', S.header), C(1, '', S.header), C(2, '', S.header), C(3, '', S.header), C(4, '', S.header)]);
  R([C(0, 'Tanggal', S.header), C(1, 'Jenis', S.header), C(2, 'Kategori', S.header), C(3, 'Catatan', S.header), C(4, 'Jumlah (Rp)', S.header)]);
  const txs = monthTransactions(profile, r.ym).slice().sort((a, b) => a.date.localeCompare(b.date));
  txs.forEach((t) => {
    R([C(0, t.date, S.label), C(1, t.type === 'income' ? 'Pemasukan' : 'Pengeluaran', S.label), C(2, CAT_LABEL[t.category] || '', S.label), C(3, t.note || '', S.label), C(4, t.amount * (t.type === 'income' ? 1 : -1), S.money)]);
  });
  if (!txs.length) R([C(0, '(Belum ada transaksi bulan ini)', S.label)]);
  R([C(0, 'TOTAL', S.label), C(4, r.income - r.expense, S.moneyBold)]);
  // Bangun XML sheet
  const widths = [34, 16, 26, 34, 20];
  let sheetXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><cols>';
  widths.forEach((w, i) => { sheetXml += '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>'; });
  sheetXml += '</cols><sheetData>';
  rows.forEach((row, ri) => {
    if (!row.cells || !row.cells.length) { sheetXml += '<row r="' + (ri + 1) + '"/>'; return; }
    sheetXml += '<row r="' + (ri + 1) + '">';
    row.cells.forEach((cell) => {
      const ref = colLetter(cell.col) + (ri + 1);
      if (cell.t === 'n') sheetXml += '<c r="' + ref + '" s="' + cell.s + '"><v>' + cell.v + '</v></c>';
      else if (cell.t === 'f') sheetXml += '<c r="' + ref + '" s="' + cell.s + '"><f>' + xmlEsc(cell.f) + '</f><v>' + cell.v + '</v></c>';
      else sheetXml += '<c r="' + ref + '" s="' + cell.s + '" t="inlineStr"><is><t>' + xmlEsc(cell.v) + '</t></is></c>';
    });
    sheetXml += '</row>';
  });
  sheetXml += '</sheetData>';
  // Merge judul + header section
  sheetXml += '<mergeCells count="1"><mergeCell ref="A1:E1"/></mergeCells>';
  if (chartImages && chartImages.length) sheetXml += '<drawing r:id="rId1"/>';
  sheetXml += '<pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/><sheetProperties><pageSetUpPr fitToPage="1"/></sheetProperties></worksheet>';
  const files = [
    { name: '[Content_Types].xml', data: strToBytes('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' + (chartImages && chartImages.length ? '<Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>' : '') + '</Types>') },
    { name: '_rels/.rels', data: strToBytes('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>') },
    { name: 'xl/workbook.xml', data: strToBytes('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="' + xmlEsc(sheetName).slice(0, 31) + '" sheetId="1" r:id="rId1"/></sheets></workbook>') },
    { name: 'xl/_rels/workbook.xml.rels', data: strToBytes('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>') },
    { name: 'xl/worksheets/sheet1.xml', data: strToBytes(sheetXml) },
    { name: 'xl/styles.xml', data: strToBytes(stylesXml) },
  ];
  if (chartImages && chartImages.length) {
    files[0].data = strToBytes('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/></Types>');
    // rels sheet -> drawing
    files.push({ name: 'xl/worksheets/_rels/sheet1.xml.rels', data: strToBytes('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing1.xml"/></Relationships>') });
    let drawing = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">';
    let drawingRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">';
    chartImages.forEach((img, i) => {
      const b64 = img.png.split(',')[1] || '';
      const bin = (typeof atob !== 'undefined') ? atob(b64) : Buffer.from(b64, 'base64').toString('binary');
      const bytes = new Uint8Array(bin.length);
      for (let j = 0; j < bin.length; j++) bytes[j] = bin.charCodeAt(j);
      files.push({ name: 'xl/media/image' + (i + 1) + '.png', data: bytes });
      const row = (img.row || chartStartRow) + i * 14;
      const cx = (img.w || 640) * 9525, cy = (img.h || 240) * 9525;
      drawing += '<xdr:twoCellAnchor><xdr:from><xdr:col>0</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>' + (row - 1) + '</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:to><xdr:col>4</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>' + (row + 13) + '</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="' + (i + 1) + '" name="Grafik ' + (i + 1) + '"/><xdr:cNvPicPr/></xdr:nvPicPr><xdr:blipFill><a:blip r:embed="rId' + (i + 1) + '"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + cx + '" cy="' + cy + '"/></a:xfrm><a:prstGeom prst="rect"/></xdr:spPr></xdr:pic><xdr:clientData/></xdr:twoCellAnchor>';
      drawingRels += '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image' + (i + 1) + '.png"/>';
    });
    drawing += '</xdr:wsDr>';
    drawingRels += '</Relationships>';
    files.push({ name: 'xl/drawings/drawing1.xml', data: strToBytes(drawing) });
    files.push({ name: 'xl/drawings/_rels/drawing1.xml.rels', data: strToBytes(drawingRels) });
  }
  return buildZip(files);
}

// ---------- Grafik untuk Excel (PNG dari canvas) ----------
function canvasPng(canvas) {
  try { return canvas && canvas.toDataURL ? canvas.toDataURL('image/png') : null; } catch (e) { return null; }
}
function balanceChartPng(r) {
  // Grafik saldo harian bulan itu (canvas offscreen 900x260).
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas'); cv.width = 900; cv.height = 260;
  let ctx = null;
  try { ctx = cv.getContext('2d'); } catch (e) { return null; }
  if (!ctx) return null;
  const days = daysInMonth(r.ym);
  const byDay = {};
  monthTransactions(profile, r.ym).forEach((t) => {
    const d = Number(t.date.slice(8, 10));
    byDay[d] = (byDay[d] || 0) + (t.type === 'income' ? t.amount : -t.amount);
  });
  let bal = 0; const pts = [];
  for (let d = 1; d <= days; d++) { bal += (byDay[d] || 0); pts.push(bal); }
  const min = Math.min.apply(null, pts.concat([0])), max = Math.max.apply(null, pts.concat([1]));
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, 900, 260);
  ctx.strokeStyle = '#0f5c46'; ctx.lineWidth = 2; ctx.beginPath();
  pts.forEach((v, i) => {
    const x = 50 + (i / Math.max(days - 1, 1)) * 820;
    const y = 230 - ((v - min) / Math.max(max - min, 1)) * 200;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.stroke();
  ctx.fillStyle = '#333'; ctx.font = '12px sans-serif'; ctx.textAlign = 'center';
  [1, 6, 11, 16, 21, 26, days].forEach((d) => {
    const x = 50 + ((d - 1) / Math.max(days - 1, 1)) * 820;
    ctx.save(); ctx.translate(x, 252); ctx.rotate(-0.5); ctx.fillText(d + ' Des', 0, 0); ctx.restore();
  });
  ctx.textAlign = 'left'; ctx.fillText('Rp jt', 8, 16);
  return cv.toDataURL('image/png');
}
function pieChartPng(r) {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas'); cv.width = 420; cv.height = 300;
  let ctx = null;
  try { ctx = cv.getContext('2d'); } catch (e) { return null; }
  if (!ctx) return null;
  const colors = ['#0f5c46', '#f59e0b', '#60a5fa', '#fb7185', '#a78bfa', '#34d399', '#f472b6', '#94a3b8'];
  const total = r.expense || 1;
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, 420, 300);
  let a = -Math.PI / 2;
  CATS.forEach((c, i) => {
    const frac = (r.actual[c.id] || 0) / total;
    if (frac <= 0) return;
    ctx.beginPath(); ctx.moveTo(150, 150); ctx.arc(150, 150, 110, a, a + frac * Math.PI * 2); ctx.closePath();
    ctx.fillStyle = colors[i % colors.length]; ctx.fill();
    a += frac * Math.PI * 2;
  });
  ctx.fillStyle = '#333'; ctx.font = '12px sans-serif'; ctx.textAlign = 'left';
  CATS.forEach((c, i) => { ctx.fillStyle = colors[i % colors.length]; ctx.fillRect(290, 30 + i * 24, 12, 12); ctx.fillStyle = '#333'; ctx.fillText(c.label, 308, 41 + i * 24); });
  return cv.toDataURL('image/png');
}

// ---------- Export laporan ----------
function downloadExcelReport() {
  const ym = $('monthPicker').value || viewMonth;
  if (isFutureMonth(ym)) { const e = $('reportError'); e.textContent = FUTURE_MONTH_MSG; e.classList.remove('hidden'); return; }
  $('reportError').classList.add('hidden');
  try {
    const r = reportData(ym);
    const images = [];
    const bal = balanceChartPng(r); if (bal) images.push({ png: bal, w: 900, h: 260 });
    const pie = pieChartPng(r); if (pie) images.push({ png: pie, w: 420, h: 300 });
    const bytes = buildXlsx(r, images);
    downloadBlob(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), 'laporan-keuangan-' + ym + '.xlsx');
    $('reportStatus').textContent = 'laporan-keuangan-' + ym + '.xlsx diunduh.';
    toast('Laporan Excel diunduh.');
  } catch (e) {
    console.error(e);
    const el = $('reportError'); el.textContent = 'Gagal membuat file Excel: ' + (e.message || e); el.classList.remove('hidden');
  }
}
function downloadPdfReport() {
  const ym = $('monthPicker').value || viewMonth;
  if (isFutureMonth(ym)) { const e = $('reportError'); e.textContent = FUTURE_MONTH_MSG; e.classList.remove('hidden'); return; }
  try {
    const bytes = buildPdf(reportData(ym));
    downloadBlob(new Blob([bytes], { type: 'application/pdf' }), 'laporan-keuangan-' + ym + '.pdf');
    $('reportStatus').textContent = 'laporan-keuangan-' + ym + '.pdf diunduh.';
  } catch (e) { const el = $('reportError'); el.textContent = 'Gagal membuat PDF: ' + (e.message || e); el.classList.remove('hidden'); }
}
function downloadCsvReport() {
  const ym = $('monthPicker').value || viewMonth;
  if (isFutureMonth(ym)) { const e = $('reportError'); e.textContent = FUTURE_MONTH_MSG; e.classList.remove('hidden'); return; }
  downloadText(buildCsv(reportData(ym)), 'laporan-keuangan-' + ym + '.csv', 'text/csv;charset=utf-8');
  $('reportStatus').textContent = 'laporan-keuangan-' + ym + '.csv diunduh.';
}

// ---------- Cadangan JSON ----------
function exportBackup() {
  downloadText(JSON.stringify(store, null, 2), 'tracking-keuangan-cadangan.json', 'application/json');
  $('backupStatus').textContent = 'Cadangan diunduh — simpan file ini baik-baik.';
}
function importBackup(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);
      if (!data || !Array.isArray(data.profiles)) throw new Error('File cadangan tidak valid.');
      data.profiles.forEach((p) => {
        if (!p.id || !p.name) return;
        const i = store.profiles.findIndex((x) => x.id === p.id);
        if (i >= 0) store.profiles[i] = p; else store.profiles.push(p);
      });
      if (data.activeProfileId) store.activeProfileId = data.activeProfileId;
      saveStore();
      profile = activeProfile();
      if (profile) { openProfile(profile.id); } else { renderProfileView(); }
      $('backupStatus').textContent = 'Cadangan dipulihkan: ' + data.profiles.length + ' profil.';
      toast('Cadangan dipulihkan.');
    } catch (e) { $('backupStatus').textContent = 'Gagal memulihkan: ' + (e.message || e); }
  };
  reader.onerror = () => { $('backupStatus').textContent = 'Gagal membaca file cadangan.'; };
  reader.readAsText(file);
}

// ---------- Satu halaman (tanpa tab / bottom nav) ----------
// Semua bagian (Beranda, Budget, Template, Laporan, Profil) tampil
// dalam satu halaman yang bisa di-scroll, seperti screenshot versi final.

// ---------- Init (browser) ----------
function init() {
  if (typeof document === 'undefined') return;
  markIOS();
  preventDoubleTapZoom();
  try {
    if (!window.localStorage) showLoadError('Penyimpanan lokal tidak tersedia di browser ini.');
  } catch (e) { showLoadError('Penyimpanan lokal tidak tersedia di browser ini.'); }
  // Tema awal dari key global (bukan dipaksa 'hijau') supaya pilihan
  // tema sebelum ada profil tetap dipakai setelah halaman dimuat ulang.
  applyTheme(loadGlobalTheme());
  // Profil
  $('createProfileForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = $('newProfileName').value.trim();
    if (!name) { const err = $('profilePickerError'); err.textContent = 'Isi nama tampilan dulu.'; err.classList.remove('hidden'); return; }
    const p = newProfile(name);
    openProfile(p.id);
  });
  $('profilePill').addEventListener('click', () => {
    const sec = $('profilSection'); if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  $('newProfileBtn').addEventListener('click', () => {
    store.activeProfileId = null; profile = null; saveStore();
    show($('appView'), false); show($('profileView'), true);
    renderProfileView();
  });
  // Tema: SATU tombol toggle — sekali pencet ganti gelap <-> terang.
  document.querySelectorAll('[data-theme-toggle]').forEach((b) => b.addEventListener('click', toggleTheme));
  // Bulan
  $('prevMonthBtn').addEventListener('click', () => { viewMonth = shiftMonth(viewMonth, -1); txPage = 1; renderAll(); });
  $('nextMonthBtn').addEventListener('click', () => {
    if (viewMonth >= currentMonthStr()) return;
    viewMonth = shiftMonth(viewMonth, 1); txPage = 1; renderAll();
  });
  // Transaksi: toggle Pengeluaran/Pemasukan + chip kategori
  const CHIP_ORDER_EXP = ['makan', 'transport', 'jajan', 'langganan', 'hiburan', 'belanja', 'lainnya'];
  const renderTypeToggle = () => {
    $('typeExpenseBtn').classList.toggle('active-expense', txType === 'expense');
    $('typeIncomeBtn').classList.toggle('active-income', txType === 'income');
    const list = txType === 'income' ? INCOME_CATS : CHIP_ORDER_EXP.map((id) => CATS.find((c) => c.id === id));
    if (!list.some((c) => c && c.id === txCat)) txCat = list[0].id;
    $('txChips').innerHTML = list.map((c) =>
      '<button type="button" class="chip' + (c.id === txCat ? ' active' : '') + '" data-chip-cat="' + esc(c.id) + '">' + esc(c.label) + '</button>').join('');
    $('txChips').querySelectorAll('[data-chip-cat]').forEach((b) => b.addEventListener('click', () => { txCat = b.getAttribute('data-chip-cat'); renderTypeToggle(); }));
    $('txSubmitBtn').textContent = editingTxId ? 'Simpan perubahan' : (txType === 'income' ? '+ Tambah pemasukan' : '+ Tambah pengeluaran');
  };
  window.__renderTypeToggle = renderTypeToggle;
  $('typeExpenseBtn').addEventListener('click', () => { txType = 'expense'; editingTxId = null; renderTypeToggle(); });
  $('typeIncomeBtn').addEventListener('click', () => { txType = 'income'; editingTxId = null; renderTypeToggle(); });
  // Pasang max secepatnya (script ada di akhir <body>, DOM sudah ada).
  applyDateLimits();
  renderTypeToggle();
  $('txDate').value = todayStr();
  applyDateLimits();
  // Tanggal: max dipasang ulang SETIAP KALI field disentuh, supaya
  // picker iOS yang dibuka selalu membaca max hari ini yang segar;
  // tanggal masa depan ditolak langsung saat diubah, bukan cuma saat Simpan.
  $('txDate').addEventListener('focus', () => { applyDateLimits(); });
  $('txDate').addEventListener('click', () => { applyDateLimits(); });
  $('txDate').addEventListener('change', rejectFutureTxDate);
  $('txDate').addEventListener('input', rejectFutureTxDate);
  $('txForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const err = $('txError');
    const date = $('txDate').value;
    if (!date) { err.textContent = 'Pilih tanggal dulu.'; err.classList.remove('hidden'); return; }
    if (isFutureDate(date)) { err.textContent = FUTURE_DATE_MSG; err.classList.remove('hidden'); $('txDate').value = todayStr(); return; }
    const amount = Math.round(parseFormatted($('txAmount').value));
    if (amount <= 0) { err.textContent = 'Jumlah harus lebih dari Rp0.'; err.classList.remove('hidden'); return; }
    err.classList.add('hidden');
    if (editingTxId) {
      const t = profileTransactions(profile).find((x) => x.id === editingTxId);
      if (t) { t.date = date; t.type = txType; t.category = txCat; t.amount = amount; t.note = $('txNote').value.trim(); }
      editingTxId = null;
      toast('Transaksi diubah.');
    } else {
      profileTransactions(profile).push({ id: uid(), date, type: txType, category: txCat, amount, note: $('txNote').value.trim() });
      toast('Transaksi ditambahkan.');
    }
    saveStore();
    $('txAmount').value = ''; $('txNote').value = ''; $('txDate').value = todayStr();
    txType = 'expense'; txCat = 'makan'; renderTypeToggle();
    txPage = 1; renderAll();
  });
  // Pencarian & saring riwayat
  $('txSearch').addEventListener('input', (e) => { txSearch = e.target.value; txPage = 1; renderHistory(); });
  document.querySelectorAll('.seg-btn').forEach((b) => b.addEventListener('click', () => {
    document.querySelectorAll('.seg-btn').forEach((x) => x.classList.remove('active'));
    b.classList.add('active'); txFilter = b.getAttribute('data-filter'); txPage = 1; renderHistory();
  }));
  $('txPrevBtn').addEventListener('click', () => { if (txPage > 1) { txPage--; renderHistory(); } });
  $('txNextBtn').addEventListener('click', () => { txPage++; renderHistory(); });
  // Geser (swipe) riwayat kiri/kanan
  const wrap = $('txListWrap');
  let sx = null, sy = null;
  wrap.addEventListener('touchstart', (e) => { const t = e.changedTouches[0]; sx = t.clientX; sy = t.clientY; }, { passive: true });
  wrap.addEventListener('touchend', (e) => {
    if (sx == null) return;
    const t = e.changedTouches[0]; const dx = t.clientX - sx, dy = t.clientY - sy;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      if (dx < 0) $('txNextBtn').click(); else $('txPrevBtn').click();
    }
    sx = null; sy = null;
  }, { passive: true });
  // Format ribuan live di semua input angka (tampil "10.000", nilai tetap angka murni).
  attachThousandsInput($('templateIncome'));
  attachThousandsInput($('txAmount'));
  attachThousandsInput($('budgetEditAmount'));
  // Template custom: buat / ubah / hapus (per profil, tersimpan di localStorage).
  $('newCustomTplBtn').addEventListener('click', () => openCustomEditor(null));
  // Kalau pemasukan acuan berubah saat editor custom terbuka: nominal
  // tetap, % dihitung ulang dari nominal.
  $('templateIncome').addEventListener('input', () => { if (!$('customTplEditor').classList.contains('hidden')) refreshCustomPctFromAmounts(); });
  $('customTplSave').addEventListener('click', saveCustomTemplate);
  $('customTplCancel').addEventListener('click', () => { show($('customTplEditor'), false); editingCustomId = null; });
  $('customTplFillBtn').addEventListener('click', () => {
    const v = customEditorValues();
    const income = customRefIncome();
    const amounts = {};
    CATS.forEach((c) => { amounts[c.id] = Math.round(income * (CUSTOM_DEFAULT.shares[c.id] || 0) / 100); });
    renderCustomEditorInputs({ name: v.name, groups: { needs: CUSTOM_DEFAULT.needs, wants: CUSTOM_DEFAULT.wants, future: CUSTOM_DEFAULT.future }, shares: Object.assign({}, CUSTOM_DEFAULT.shares), amounts });
    updateCustomTotals();
  });
  $('customTplEditBtn').addEventListener('click', () => { if (selectedTemplateId) openCustomEditor(selectedTemplateId); });
  $('customTplDeleteBtn').addEventListener('click', (e) => {
    const b = e.currentTarget;
    if (b.getAttribute('data-armed') === '1') { deleteCustomTemplate(selectedTemplateId); return; }
    b.setAttribute('data-armed', '1');
    b.textContent = 'Yakin hapus template ini?';
    setTimeout(() => { if (b.isConnected) { b.removeAttribute('data-armed'); b.textContent = 'Hapus template ini'; } }, 4000);
  });
  // Budget
  $('templateIncome').addEventListener('input', renderTemplates);
  $('budgetEditAmount').addEventListener('input', updateBudgetPreview);
  $('budgetEditSave').addEventListener('click', saveBudgetEdit);
  $('budgetEditCancel').addEventListener('click', () => { show($('budgetEditCard'), false); editingBudgetCat = null; });
  // Laporan
  $('monthPicker').value = currentMonthStr();
  applyDateLimits();
  $('monthPicker').addEventListener('focus', () => { applyDateLimits(); });
  $('monthPicker').addEventListener('click', () => { applyDateLimits(); });
  $('monthPicker').addEventListener('change', () => {
    const v = $('monthPicker').value;
    if (isFutureMonth(v)) { const e = $('reportError'); e.textContent = FUTURE_MONTH_MSG; e.classList.remove('hidden'); $('monthPicker').value = currentMonthStr(); renderReport(); return; }
    $('reportError').classList.add('hidden'); renderReport();
  });
  $('excelBtn').addEventListener('click', downloadExcelReport);
  $('pdfBtn').addEventListener('click', downloadPdfReport);
  $('csvBtn').addEventListener('click', downloadCsvReport);
  // Cadangan
  $('backupBtn').addEventListener('click', exportBackup);
  $('restoreBtn').addEventListener('click', () => $('restoreFile').click());
  $('restoreFile').addEventListener('change', (e) => { if (e.target.files[0]) importBackup(e.target.files[0]); e.target.value = ''; });
  // Realtime: cek ulang batas tanggal/bulan tiap 30 detik + saat kembali ke tab
  applyDateLimits();
  setInterval(() => { applyDateLimits(); if (profile) renderBalance(); }, 30000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { applyDateLimits(); if (profile) renderBalance(); } });
  window.addEventListener('focus', () => { applyDateLimits(); });
  // Masuk: profil aktif terakhir, atau halaman pilih profil
  renderProfileView();
  const p = activeProfile();
  if (p) { openProfile(p.id); document.body.classList.remove('is-auth'); }
  else { document.body.classList.add('is-auth'); }
}
if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
}

// ---------- Ekspor untuk pengujian Node ----------
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    TEMPLATES, CATS, templateLimits, rebalanceGroup, rebalancePreview, groupTotal,
    templateById, findTemplate, allTemplates, customTemplates, validateCustom,
    todayStr, currentMonthStr, isFutureDate, isFutureMonth, shiftMonth, monthLabel,
    fmtRp, fmtDateId, buildXlsx, buildCsv, buildPdf, pdfFromLines, buildZip, crc32,
    monthTotals, categoryActual, reportData, formatThousands, parseFormatted, digitsOnly, fmtRpShort,
    APP_VERSION, applyDateLimits, rejectFutureTxDate, markIOS, dateInputIsContentBox,
    fmtPct, pctOf,
  };
}
