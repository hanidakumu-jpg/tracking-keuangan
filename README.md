# Tracking Keuangan — Paket Siap Hosting (GitHub Pages, TANPA LOGIN)

Web tracking keuangan berbahasa Indonesia, **tanpa login, tanpa akun, tanpa server**: buka web, buat profil dengan nama tampilan saja, dan datanya tersimpan di perangkat masing-masing — terpisah per profil.

> **Judul aplikasi:** “Laporan Keuangan username” — username ditulis langsung tanpa kurung di belakang judul, misalnya “Laporan Keuangan Pochiie”.
>
> **Versi paket ini: v2026.12.10-4** — tertulis juga di footer halaman web, jadi bisa dicek apakah HP sudah memuat file terbaru. Kalau footer masih menampilkan versi lama setelah upload, berarti browser masih memakai cache lama — lihat “Setelah upload, tampilan masih lama” di Troubleshooting.

## Desain (harus sama persis dengan rancangan yang disetujui)

- **Tema default Hijau Gelap:** latar gelap kehijauan, kartu saldo hijau teal dengan kilau terang di kanan atas, teks putih, Pemasukan bertitik hijau dan Pengeluaran bertitik merah muda.
- **Layout dua kolom di desktop** (persis screenshot versi final): kiri kartu saldo + Pengeluaran per kategori + Riwayat transaksi; kanan Catat transaksi + Budget bulan ini. Di HP jadi satu kolom.
- **Header:** judul “Laporan Keuangan nama profil” di kiri, dan di kanan ada tombol toggle tema **☀/☾** (sekali pencet ganti tema) di samping pill **“● Profil: Pochiie”** — tanpa dropdown Tema.
- **Catat transaksi:** toggle **Pengeluaran / Pemasukan** (bukan dropdown), field Nominal berawalan Rp, **chip kategori** (Makan / Transport / Jajan / Langganan / Hiburan / Belanja / Lainnya), Catatan + Tanggal, tombol hijau **“+ Tambah pengeluaran”**.
- **Pemilih bulan** `< Desember 2026 >` dengan label bulan lebar tetap 132px rata tengah, jadi tombol ‹ › tidak bergeser saat pindah bulan.
- **Tanpa bottom nav** — semua bagian (Template, Laporan, Profil, Cadangan) ada dalam satu halaman yang bisa di-scroll.
- **Tema bisa diganti pakai SATU tombol toggle** di kanan atas header (dan tombol yang sama di halaman pilih profil): sekali pencet ganti **Gelap (Hijau Gelap, bawaan)** <-> **Terang (Sage/Lime: latar `#eef0e6`, hijau zaitun `#5c8a00`, lime `#86c400`)**. Tema mengganti seluruh aplikasi dan tersimpan per profil di perangkat ini — tetap dipakai setelah halaman dimuat ulang. Tema juga disimpan di kunci global `tk-theme-v1`, jadi toggle tetap bisa bolak-balik di layar pilih/buat profil sebelum ada profil aktif; begitu profil dibuat/dibuka, tema itu ikut tersimpan di profil tersebut.

## Cara data tersimpan

- Semua profil + data disimpan di satu kunci localStorage: `tk-profiles-v1`.
- Satu perangkat bisa punya **banyak profil** (mis. “Pochiie”, “Budi”). Tiap profil punya data sendiri yang **terpisah total**: transaksi, budget per bulan, template yang dipakai, dan tema. Ganti profil → dashboard dan semua log langsung berubah ke data profil itu. Profil aktif terakhir diingat, jadi membuka web lagi langsung masuk ke profil itu.
- Buat profil cukup dengan **Nama tampilan** saja — tanpa username, tanpa kata sandi, tanpa email.

**Konsekuensi yang harus dipahami:** data hanya ada di perangkat/browser tempat profil dibuat. Ganti HP, ganti browser, atau hapus cache → data hilang, kecuali sudah dicadangkan (lihat “Cadangan data” di bawah). Data tidak ikut ke perangkat lain karena tidak ada akun yang mengikatnya.

## Fitur

- **Profil tanpa login:** pilih/buat profil di halaman awal. Judul berubah jadi “Laporan Keuangan nama profil”.
- **Catat transaksi:** toggle Pengeluaran/Pemasukan, chip kategori, tanggal (WIB), jumlah Rupiah, catatan. Bisa **ubah (✎)** dan hapus transaksi. Cari dan saring Semua / Pemasukan / Pengeluaran.
- **Tanggal realtime WIB, tanpa tanggal masa depan:** semua tanggal default memakai tanggal WIB (`Asia/Jakarta`, bukan UTC). Input tanggal punya batas `max` = hari ini dan pemilih bulan punya `max` = bulan berjalan — picker native iOS langsung mengabu-abu-kan tanggal/bulan masa depan sehingga tidak bisa dipilih. Batas dipasang ulang tiap 30 detik, saat kembali ke tab, saat fokus kembali ke jendela, dan **setiap kali field tanggal/bulan disentuh** (sebelum picker dibuka). Tanggal/bulan masa depan yang somehow terisi/diketik ditolak **langsung saat diubah** dengan pesan merah dan dikembalikan ke hari ini — tidak pernah tersimpan.
- **Kolom tanggal tidak pernah lewat batas di iPhone:** input tanggal/bulan memakai kompensasi khusus iOS (deteksi UA + probe runtime content-box, `width: calc(100% - 26px)` + `height: 22px` bila terdeteksi content-box, kompensasi lebar berbasis UA saja sebagai pengaman) dan pengaman lapis kedua (`overflow: hidden` di label/baris/kartu), jadi kolom Tanggal selalu pas selebar kolom Catatan di dalam kartu, teks rata kiri.
- **Pemilih bulan:** bisa ke bulan-bulan sebelumnya; tombol › **mati** di bulan berjalan (Desember 2026).
- **Riwayat max 10 per halaman:** tombol panah kiri/kanan, titik halaman, indikator “Halaman 1 dari 2 · 1–10 dari 11 transaksi”, dan **geser (swipe) kiri/kanan** di HP. Tinggi daftar **terkunci setinggi 10 baris** di Semua, Pemasukan, dan Pengeluaran — tidak mengecil walau halamannya cuma berisi 1 transaksi.
- **Grafik pengeluaran per kategori** (canvas, tanpa library) + batang per kategori.
- **Grafik saldo harian** (garis, di bawah Pengeluaran per kategori): saldo naik-turun tiap tanggal di bulan yang dipilih, mengikuti transaksi yang dicatat.
- **Grafik pemasukan vs pengeluaran per bulan** (batang berkelompok, di bagian Laporan): 6 bulan terakhir yang ada datanya, selalu termasuk bulan berjalan. Kedua grafik ikut tema Gelap/Terang dan ikut berubah saat ganti bulan/profil.
- **Budget bulan ini:** sisa budget tiap kategori, bisa diubah manual lewat tombol **Ubah**.
- **6 template budget** (nama sudah dirapikan): **Seimbang Klasik 50/30/20** (bawaan, mengikuti contoh Februari), **Fokus Tabungan 40/30/30**, **Awal Mandiri 60/25/15**, **Siaga Fleksibel 50/20/30**, **Langkah Ringan 60/30/10**, **Sisihkan Dulu 80/20**. Masing-masing punya bar pembagian Kebutuhan/Keinginan/Masa Depan, rincian per kategori dari input pemasukan sebulan, dan tombol **Pakai template** yang menerapkan batas ke budget bulan ini.
- **Template custom (buat sendiri):** tombol **+ Buat template sendiri** di bawah daftar template. Beri nama (mis. “Template Ku”), lalu atur tiap kategori dengan **% DAN nominal Rp bersamaan** — keduanya tampil di tiap baris kategori dan **selalu sinkron dua arah**: ubah % maka Rp ikut berubah mengikuti pemasukan sebulan, ubah Rp (dengan titik ribuan saat mengetik) maka % ikut berubah. % grup bisa diubah juga (kategori di grup itu diskalakan proporsional). Total batas pengeluaran dan sisa dari pemasukan dihitung **live** saat salah satu diubah; total yang melebihi pemasukan ditolak dengan **peringatan merah**. Nominal Rupiah adalah sumber kebenaran saat disimpan — jadi Makan Rp40.000 dan Transport Rp8.000 tetap Rp40.000 / Rp8.000 saat **Pakai template**, berapa pun pemasukan bulan itu. Template custom tampil di daftar dengan badge **Custom**, bisa dipilih, dipakai, diubah, dan dihapus (klik Hapus dua kali untuk konfirmasi). Tersimpan per profil dan ikut cadangan/pulihkan JSON. Aturan rebalance tetap berlaku untuk template custom.
- **Rebalance (aturan Pochiie):** kalau satu kategori budget diubah saat template aktif, kategori lain **di grup yang sama** disesuaikan otomatis secara proporsional supaya **total grup tetap**. Contoh: Langganan Rp75.000 → Rp340.000, maka Makan jadi Rp200.000, Belanja Rp137.000, Transport Rp73.000 — total Kebutuhan tetap Rp750.000. Sebelum disimpan ada **pratinjau penyesuaian**; nilai yang melebihi total grup **ditolak dengan penjelasan**. Menurunkan satu kategori akan menaikkan kategori lain di grupnya.
- **Laporan bulanan (.xlsx asli, PDF, CSV):** pilih bulan lalu unduh. File Excel adalah **.xlsx asli** (dibuat murni di JS, tanpa library CDN — tidak ada peringatan “format dan ekstensi tidak cocok” seperti file `.xls` palsu). Satu sheet bersih yang mencakup semuanya: ringkasan bulan, % rincian, ringkasan pendapatan, arus kas, tabel Kebutuhan/Keinginan/Masa Depan (direncanakan vs aktual), grafik Direncanakan vs Aktual + pie Rincian Aktual + grafik saldo selebar tabel (label tanggal tiap 5 hari, miring), rincian pengeluaran, dan daftar transaksi lengkap dengan total. Kolom Rupiah dilebarkan dan tanpa desimal sehingga tidak ada lagi `###`. Layout disusun ulang supaya rapi — **tidak menyalin file spreadsheet salinan 50/30/20 apa adanya**.
- **Cadangan data (.json) — penting, di bagian Profil:** tombol **Cadangkan data (.json)** mengunduh SEMUA profil + data di perangkat ini dalam satu file. Tombol **Pulihkan cadangan (.json)** membaca file itu kembali (profil baru ditambah, profil dengan id sama diperbarui). **Pakai ini untuk pindah HP:** di HP lama, unduh cadangan → kirim file-nya ke HP baru → di HP baru, buka web lalu Pulihkan cadangan. Tanpa cadangan, data tidak bisa pindah HP.
- **Pesan error merah yang terlihat** bila ada yang gagal dimuat — aplikasi tidak pernah gagal diam-diam.
- **Double-tap zoom mati di mana-mana:** `touch-action: manipulation` di html, body, dan semua elemen, viewport `maximum-scale=1, user-scalable=no`, plus pengaman event (dblclick dibatalkan; tap kedua yang cepat di area non-interaktif dibatalkan). Double tap cepat di tombol, teks, kartu, atau latar tidak lagi nge-zoom — tap biasa, swipe riwayat, dan input tidak terganggu.

## Teknologi

Frontend statis tanpa build step (`index.html` + `styles.css` + `app.js`), **tanpa backend, tanpa database server, tanpa CDN**. Semua path aset relatif (`./styles.css`, `./app.js`) supaya jalan di subpath GitHub Pages `https://<username>.github.io/<repo>/`.

## Struktur file

```
tracking-keuangan-hosting/
├── index.html                  # Aplikasi satu halaman (pilih profil, saldo, catat, grafik, riwayat, budget, template, laporan, profil)
├── styles.css                  # 2 tema: Gelap Hijau Gelap (bawaan) / Terang Sage-Lime, layout dua kolom
├── app.js                      # Semua logika: profil localStorage, transaksi, budget, template, rebalance, export Excel/PDF/CSV, cadangan JSON
├── .github/workflows/deploy-pages.yml   # Deploy otomatis ke GitHub Pages tiap push ke main
└── README.md                   # File ini
```

---

## Langkah 1 — Buat repo GitHub baru

1. Di GitHub, klik **New repository**.
2. Nama repo misalnya `tracking-keuangan` — boleh publik atau privat (Pages gratis untuk keduanya).
3. Klik **Create repository**. **Jangan** centang “Add a README file” (nanti bentrok dengan README di paket ini).

## Langkah 2 — Upload semua file ini ke repo

> ⚠️ **Folder `.github` tidak bisa di-upload lewat drag-drop** — GitHub menolak folder tersembunyi (“This file is hidden”). Jadi folder `.github/workflows/deploy-pages.yml` harus dibuat **manual** di GitHub (lihat langkah 3 di bawah). File lain (`index.html`, `styles.css`, `app.js`, `README.md`) bisa di-upload biasa.

**Cara A — lewat web GitHub (paling gampang):**
1. Buka repo baru → klik **Add file → Upload files**.
2. Seret file `index.html`, `styles.css`, `app.js`, dan `README.md` dari folder paket ini (jangan sertakan folder `.github` di seretan ini).
3. Klik **Commit changes**.

**Cara B — lewat git di komputer:**
```bash
git init
git add index.html styles.css app.js README.md
git commit -m "Tracking Keuangan: versi final tanpa login"
git branch -M main
git remote add origin https://github.com/<username>/tracking-keuangan.git
git push -u origin main
```
Ganti `<username>` dengan username GitHub-mu dan `tracking-keuangan` dengan nama repomu.

## Langkah 3 — Buat file workflow `.github/workflows/deploy-pages.yml` secara manual

1. Di repo, klik **Add file → Create new file**.
2. Di kotak nama file, ketik persis: `.github/workflows/deploy-pages.yml` (GitHub akan membuat foldernya otomatis).
3. Salin-tempel isi file `.github/workflows/deploy-pages.yml` dari paket ini ke editor itu.
4. Klik **Commit changes**.

Isi file itu (untuk referensi cepat):
```yaml
name: Deploy ke GitHub Pages
on:
  push: { branches: ["main"] }
  workflow_dispatch:
permissions: { contents: read, pages: write, id-token: write }
concurrency: { group: "pages", cancel-in-progress: false }
jobs:
  deploy:
    environment: { name: github-pages, url: ${{ steps.deployment.outputs.page_url }} }
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/configure-pages@v5
      - uses: actions/upload-pages-artifact@v3
        with: { path: "." }
      - uses: actions/deploy-pages@v4
        id: deployment
```

## Langkah 4 — Aktifkan GitHub Pages

1. Buka repo di GitHub → **Settings → Pages**.
2. Di **Build and deployment → Source**, pilih **GitHub Actions** (bukan “Deploy from a branch”).
3. Push apa pun ke branch `main` (atau jalankan workflow manual di tab **Actions**) — workflow akan men-deploy otomatis.
4. Tunggu sampai workflow hijau, lalu buka URL-mu:
   `https://<username>.github.io/<repo>/`

## Langkah 5 — Cara pakai (tanpa login)

1. Buka URL GitHub Pages-mu. Halaman awal menampilkan “LAPORAN KEUANGAN USERNAME.”
2. Buat profil pertama: isi **Nama tampilan** (misalnya `Pochiie`), klik **Buat profil** → judul berubah jadi “Laporan Keuangan Pochiie”.
3. Di Beranda, catat pemasukan (mis. Gaji Rp6.500.000 tanggal hari ini) dan pengeluaran (mis. Makan Rp68.000) → saldo dan grafik langsung berubah, riwayat menampilkan transaksinya.
4. Di tab **Budget**, coba template: isi pemasukan sebulan, klik **Pakai template Seimbang Klasik** → batas tiap kategori terisi. Coba **Ubah** Langganan jadi Rp340.000 → pratinjau menampilkan Makan Rp200.000, Belanja Rp137.000, Transport Rp73.000, total Kebutuhan tetap Rp750.000.
5. Di tab **Laporan**, pilih bulan berjalan, klik **Download Excel (.xlsx)** — file harus terbuka di Excel **tanpa peringatan format**, satu sheet rapi berisi ringkasan, tabel kategori, grafik, dan daftar transaksi.
6. Uji tema: di header, klik tombol toggle tema sekali → Terang (Sage/Lime), klik lagi → kembali Gelap. Coba juga di layar pilih/buat profil (sebelum ada profil): toggle harus bisa bolak-balik dua arah. Muat ulang halaman → tema yang dipilih tetap dipakai.
7. Uji pemisahan profil: di tab **Profil**, buat profil kedua → dashboard dan riwayatnya harus kosong, tidak melihat data profil pertama. Beralih kembali ke profil pertama → datanya kembali seperti semula.
8. Uji cadangan: di tab **Profil**, klik **Cadangkan data (.json)** dan simpan file-nya. Lalu (untuk tes) hapus profil atau bersihkan data browser, lalu **Pulihkan cadangan (.json)** dengan file tadi → profil dan datanya harus kembali.

## Pindah HP (cadangan JSON)

1. Di HP lama: tab **Profil → Cadangkan data (.json)** → simpan/kirim file `.json`-nya ke HP baru (mis. via chat/email/Drive).
2. Di HP baru: buka web Tracking Keuangan → buat profil apa saja dulu (boleh nama apa saja) → tab **Profil → Pulihkan cadangan (.json)** → pilih file cadangan dari HP lama.
3. Profil dan semua datanya dari HP lama muncul di HP baru. Profil yang tadi dibuat untuk membuka web boleh dihapus setelahnya.

## Troubleshooting umum

| Gejala | Penyebab & perbaikan |
|---|---|
| Halaman putih / 404 di Pages | Pastikan Source Pages = **GitHub Actions**, workflow di tab Actions hijau, dan URL memakai `/<repo>/` di belakangnya. |
| Data hilang setelah hapus cache / ganti HP | Itu sifat penyimpanan lokal — data hanya ada di perangkat/browser itu. Pulihkan dari file cadangan JSON (lihat “Pindah HP”). Kalau tidak ada cadangan, data tidak bisa dikembalikan. |
| Excel tidak terunduh / rusak | File Excel dibuat murni di JS tanpa CDN — tidak butuh internet. Kalau tetap gagal, akan muncul pesan merah di bagian Laporan. Coba muat ulang halaman. |
| Laporan bulanan semua 0 / kosong | Itu normal kalau bulan yang dipilih belum ada transaksi — isi transaksi dulu lalu unduh lagi. |
| Tampilan berantakan di HP | Pastikan membuka URL Pages (bukan membuka `index.html` langsung dari file explorer tanpa server). |
| Input Tanggal di iPhone melebar/terpotong | `styles.css` memakai `appearance: textfield` + `width/max-width 100%`, `min-width: 0` di semua rantai (label, grid, kartu), `box-sizing: border-box`, dan `overflow-x: clip` di kartu/container, plus kompensasi khusus iOS (deteksi UA + probe content-box + kompensasi lebar berbasis UA saja + `overflow: hidden` di label/baris/kartu sebagai pengaman lapis kedua) — mengetuk field tetap membuka date picker iOS. Kalau masih terlihat lama, lihat baris “Setelah upload, tampilan masih lama” di bawah — kemungkinan besar file lama masih di-cache. |
| Setelah upload, tampilan/fitur masih lama (tanggal masih bisa pilih masa depan, kolom masih meluber, dsb.) | **PENTING — ini hampir selalu cache, bukan bug baru.** `index.html` memuat `styles.css?v=20261210-4` dan `app.js?v=20261210-4` (angka `?v=` naik tiap rilis) supaya browser memuat file baru, tapi HTML-nya sendiri bisa masih di-cache. Lakukan ini berurutan: (1) cek footer halaman — harus tertulis **v2026.12.10-4**; kalau masih versi lama, file baru belum termuat. (2) Tutup tab sepenuhnya, buka tab **Private** baru, lalu buka URL Pages dari sana. (3) Kalau masih lama juga, tunggu ~10 menit (cache GitHub Pages) lalu ulangi langkah 2. Jangan menilai perbaikan sebelum footer menampilkan versi terbaru. |
| Tema kembali ke Hijau Gelap setelah reload | Tema tersimpan di kunci global `tk-theme-v1` dan per profil. Kalau membuka tanpa profil aktif, tema terakhir yang dipilih tetap dipakai (tidak lagi kembali ke bawaan). |
| Profil kedua melihat data profil pertama | Seharusnya tidak terjadi — data tiap profil terpisah total di localStorage. Kalau terjadi, kirim screenshot daftar profil + dashboard-nya. |
