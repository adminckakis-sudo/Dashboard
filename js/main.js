// ==========================================================================
// DASHBOARD REKAPITULASI UPT CREW KA
// Modul Logika Data & Interaktivitas Antarmuka (Terintegrasi Supabase)
// ==========================================================================

(function() {
    if (!document.currentScript) return;
    const iconUrl = new URL('../favicon.ico', document.currentScript.src).href;
    let link = document.querySelector("link[rel~='icon']");
    if (!link) {
        link = document.createElement('link');
        link.rel = 'icon';
        document.head.appendChild(link);
    }
    link.href = iconUrl;
})();

function getSupabase(silent = false) {
    if (!window.supabaseClient) {
        if (!silent) {
            console.error('Supabase client belum terinisialisasi. Pastikan supabase-config.js dimuat sebelum main.js.');
        }
        return null;
    }
    return window.supabaseClient;
}

function escapeHtmlMain(unsafe) {
    return String(unsafe ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function formatTanggalISO(dateObj) {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, '0');
    const d = String(dateObj.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

// ==========================================================================
// ATURAN PENGURUTAN JABATAN & NIPP TERKECIL
// 1. KUPT Crew KA -> 2. Penyelia Instruktur -> 3. Penyelia Dinas
// -> 4. Masinis Madya -> 5. Masinis Muda -> 6. Masinis Pertama (NIPP terkecil)
// ==========================================================================
function getBobotJabatan(jabatan) {
    const j = String(jabatan || '').toUpperCase().trim();
    if (j.includes('KUPT')) return 1;
    if (j.includes('PENYELIA INSTRUKTUR')) return 2;
    if (j.includes('PENYELIA DINAS')) return 3;
    if (j.includes('MASINIS MADYA')) return 4;
    if (j.includes('MASINIS MUDA')) return 5;
    if (j.includes('MASINIS PERTAMA')) return 6;
    return 99;
}

function urutkanDataPegawai(dataArray) {
    if (!Array.isArray(dataArray)) return [];
    return [...dataArray].sort((a, b) => {
        const bobotA = getBobotJabatan(a.jabatan);
        const bobotB = getBobotJabatan(b.jabatan);
        if (bobotA !== bobotB) {
            return bobotA - bobotB;
        }
        const nippA = parseInt(String(a.nipp || '').replace(/\D/g, ''), 10) || Number.MAX_SAFE_INTEGER;
        const nippB = parseInt(String(b.nipp || '').replace(/\D/g, ''), 10) || Number.MAX_SAFE_INTEGER;
        return nippA - nippB;
    });
}

// 1. JAM & TANGGAL REAL-TIME
function updateWaktu() {
    const sekarang = new Date();
    const namaHari = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
    const namaBulan = [
        'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
        'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
    ];

    const hari = namaHari[sekarang.getDay()];
    const tanggal = sekarang.getDate();
    const bulan = namaBulan[sekarang.getMonth()];
    const tahun = sekarang.getFullYear();

    const jam = String(sekarang.getHours()).padStart(2, '0');
    const menit = String(sekarang.getMinutes()).padStart(2, '0');
    const detik = String(sekarang.getSeconds()).padStart(2, '0');

    const elHari = document.getElementById('hari-ini');
    const elTanggal = document.getElementById('tanggal-ini');
    const elJam = document.getElementById('jam-ini');

    if (elHari) elHari.textContent = `${hari}, `;
    if (elTanggal) elTanggal.textContent = `${tanggal} ${bulan} ${tahun}`;
    if (elJam) elJam.textContent = `${jam}:${menit}:${detik} WIB`;
}

updateWaktu();
setInterval(updateWaktu, 1000);


// 2. KONSTANTA BULAN, CACHE & PENYIMPANAN NIPP PER BULAN BUKU CUTI
const NAMA_BULAN_LENGKAP = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

const NAMA_BULAN_PENDEK = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

const DEFAULT_SPREADSHEET_CUTI_ID = '';
const DEFAULT_GID_BULAN_CUTI = {};

function getSpreadsheetCutiId() {
    const cfg = window.SYSTEM_CONFIG || {};
    if (cfg.SPREADSHEET_CUTI_ID) return String(cfg.SPREADSHEET_CUTI_ID).trim();

    // Fallback: ambil ID otomatis dari URL_BUKU_CUTI jika SPREADSHEET_CUTI_ID kosong
    const m = String(cfg.URL_BUKU_CUTI || '').match(/\/d\/([a-zA-Z0-9_-]+)/);
    return m ? m[1] : DEFAULT_SPREADSHEET_CUTI_ID;
}

function getGidBulanCuti() {
    const raw = (window.SYSTEM_CONFIG || {}).GID_BULAN_CUTI;
    if (!raw) return DEFAULT_GID_BULAN_CUTI;
    try {
        const parsed = JSON.parse(raw);
        return (parsed && typeof parsed === 'object') ? parsed : DEFAULT_GID_BULAN_CUTI;
    } catch (e) {
        console.warn('Format JSON GID_BULAN_CUTI tidak valid:', e);
        return DEFAULT_GID_BULAN_CUTI;
    }
}

let cacheDataPegawai = [];
let cacheNippBukuCutiPerBulan = {}; // Format: { "2027-1-<sheetId>-<gid>": Set([...]) }

function parseCsvLine(line) {
    const result = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
            inQuotes = !inQuotes;
        } else if (ch === ',' && !inQuotes) {
            result.push(current.trim());
            current = '';
        } else {
            current += ch;
        }
    }
    result.push(current.trim());
    return result;
}

// Ambil daftar NIPP yang terdaftar pada sheet bulan tertentu di Buku Cuti (1..12)
async function getDaftarNippBukuCutiBulan(bulanSql, tahun = new Date().getFullYear()) {
    const spreadsheetId = getSpreadsheetCutiId();
    const gidMap = getGidBulanCuti();
    const gid = gidMap[bulanSql];
    if (!spreadsheetId || !gid) return null;

    const key = `${tahun}-${bulanSql}-${spreadsheetId}-${gid}`;
    if (cacheNippBukuCutiPerBulan[key]) {
        return cacheNippBukuCutiPerBulan[key];
    }

    const storageKey = `buku_cuti_nipp_${key}`;
    const cachedRaw = sessionStorage.getItem(storageKey);
    if (cachedRaw) {
        try {
            const parsedArr = JSON.parse(cachedRaw);
            const setDariCache = new Set(parsedArr);
            cacheNippBukuCutiPerBulan[key] = setDariCache;
            return setDariCache;
        } catch (e) {
            // Abaikan jika JSON rusak, lanjut fetch ulang
        }
    }

    try {
        const url = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/export?format=csv&gid=${gid}&_t=${Date.now()}`;
        const res = await fetch(url);
        if (!res.ok) return null;

        const text = await res.text();
        const lines = text.split(/\r?\n/);
        const nippSet = new Set();

        for (const line of lines) {
            if (!line.trim()) continue;
            const kolom = parseCsvLine(line);
            if (kolom.length < 3) continue;

            const nipp = (kolom[2] || '').replace(/\D/g, '');
            if (nipp.length >= 4) {
                nippSet.add(nipp);
            }
        }

        if (nippSet.size > 0) {
            cacheNippBukuCutiPerBulan[key] = nippSet;
            sessionStorage.setItem(storageKey, JSON.stringify([...nippSet]));
            return nippSet;
        }
    } catch (err) {
        console.warn(`Gagal memeriksa daftar NIPP sheet bulan ${bulanSql}:`, err);
    }

    return null;
}


// 3. INTEGRASI DATA DASHBOARD HARIAN (DASHBOARD-CUTI.HTML)
async function muatDataDashboard() {
    const db = getSupabase();
    if (!db) return;

    try {
        const sekarang = new Date();
        const hariIniStr = formatTanggalISO(sekarang);
        const bulanSekarangSql = sekarang.getMonth() + 1;
        const tahunSekarang = sekarang.getFullYear();

        const [resPegawai, resJadwal, nippTerdaftarBulanIni] = await Promise.all([
            db.from('pegawai')
                .select('nipp, nama, jabatan, kelompok, kedudukan, urutan_tampil')
                .eq('status_aktif', true)
                .eq('kedudukan', 'KIS'),
            db.from('jadwal_harian')
                .select('nipp, kode_program, kode_real, catatan')
                .eq('tanggal', hariIniStr),
            getDaftarNippBukuCutiBulan(bulanSekarangSql, tahunSekarang)
        ]);

        if (resPegawai.error) throw resPegawai.error;
        if (resJadwal.error) throw resJadwal.error;

        const mapJadwalHariIni = {};
        (resJadwal.data || []).forEach(j => {
            mapJadwalHariIni[String(j.nipp).trim()] = j;
        });

        let totalAsp = 0;
        let madya = 0;
        let muda = 0;
        let pertama = 0;

        let listCutiHariIni = [];
        let listSakitHariIni = [];
        let listItmbHariIni = [];
        let listTmsHarian = [];
        let listMangkirHarian = [];

        cacheDataPegawai = [];

        const pegawaiTerfilter = (resPegawai.data || []).filter(p => {
            const nippClean = String(p.nipp || '').replace(/\D/g, '').trim();
            if (nippTerdaftarBulanIni && nippTerdaftarBulanIni.size > 0) {
                return nippTerdaftarBulanIni.has(nippClean);
            }
            return true;
        });

        const pegawaiTerurut = urutkanDataPegawai(pegawaiTerfilter);

        pegawaiTerurut.forEach(p => {
            const nipp = String(p.nipp || '').trim();
            const nama = String(p.nama || '').trim();
            const jabatan = String(p.jabatan || '').toUpperCase();
            const kelompok = String(p.kelompok || '').toUpperCase();

            const isAsp = kelompok === 'ASP' || jabatan.includes('MASINIS') || jabatan.includes('ASP');
            if (!isAsp) return;

            totalAsp++;
            if (jabatan.includes('MADYA')) madya++;
            else if (jabatan.includes('MUDA')) muda++;
            else if (jabatan.includes('PERTAMA')) pertama++;

            const jadwal = mapJadwalHariIni[nipp];
            const kodeAktif = jadwal
                ? String(jadwal.kode_real || jadwal.kode_program || '').trim().toUpperCase()
                : '';
            const catatan = jadwal && jadwal.catatan ? jadwal.catatan : '';

            const dataPegawaiObj = {
                nama,
                nipp,
                jabatan,
                keterangan: catatan || (kodeAktif ? `Kode: ${kodeAktif}` : '-')
            };
            cacheDataPegawai.push(dataPegawaiObj);

            if (kodeAktif === 'CT') {
                listCutiHariIni.push(dataPegawaiObj);
            } else if (kodeAktif === 'CSK') {
                listSakitHariIni.push(dataPegawaiObj);
            } else if (kodeAktif === 'ITMB' || kodeAktif === 'SPKA' || kodeAktif === 'CP') {
                listItmbHariIni.push(dataPegawaiObj);
            } else if (kodeAktif === 'TMS') {
                listTmsHarian.push(dataPegawaiObj);
            } else if (kodeAktif === 'M') {
                listMangkirHarian.push(dataPegawaiObj);
            }
        });

        const nippBerhalangan = new Set([
            ...listCutiHariIni,
            ...listSakitHariIni,
            ...listItmbHariIni,
            ...listTmsHarian,
            ...listMangkirHarian
        ].map(p => p.nipp));

        const listHadir = cacheDataPegawai.filter(p => !nippBerhalangan.has(p.nipp));

        const setEl = (id, val) => {
            const el = document.getElementById(id);
            if (el) el.textContent = val;
        };

        setEl('val-asp', totalAsp);
        setEl('val-madya', madya);
        setEl('val-muda', muda);
        setEl('val-pertama', pertama);
        setEl('val-cuti', listCutiHariIni.length);
        setEl('val-sakit', listSakitHariIni.length);
        setEl('val-itmb', listItmbHariIni.length);
        setEl('val-tms', listTmsHarian.length);
        setEl('val-mangkir', listMangkirHarian.length);
        setEl('val-hadir', listHadir.length);

        setupModalTrigger('tabel-crew', 'Seluruh Personel ASP UPT Kisaran', cacheDataPegawai);
        setupModalTrigger('tabel-hadir', 'Daftar Pegawai Hadir Hari Ini', listHadir);
        setupModalTrigger('tabel-cuti', 'Daftar Pegawai Cuti Tahunan (CT) Hari Ini', listCutiHariIni);
        setupModalTrigger('tabel-sakit', 'Daftar Pegawai Sakit (CSK) Hari Ini', listSakitHariIni);
        setupModalTrigger('tabel-itmb', 'Daftar Pegawai Cuti Penting (ITMB/CP) Hari Ini', listItmbHariIni);
        setupModalTrigger('tabel-tms', 'Daftar Pegawai Tidak Memenuhi Syarat (TMS) Hari Ini', listTmsHarian);
        setupModalTrigger('tabel-mangkir', 'Daftar Pegawai Mangkir Hari Ini', listMangkirHarian);

    } catch (error) {
        console.error('Gagal memuat data dashboard dari Supabase:', error);
    }
}


// 4. REKAPITULASI LAPORAN PER BULAN (REKAP-BULANAN.HTML)
let cacheRekapBulanan = [];

async function muatRekapBulanan(bulanIdx, tahunParam = new Date().getFullYear()) {
    const db = getSupabase();
    if (!db) return;

    const bulanSql = bulanIdx + 1;
    const namaBulanStr = NAMA_BULAN_LENGKAP[bulanIdx];

    const containerHasil = document.getElementById('hasil-rekap-bulanan');
    const tbodyRekap = document.getElementById('tabel-rekap-bulanan-body');
    const labelCount = document.getElementById('label-jumlah-rekap');

    if (containerHasil) containerHasil.style.display = 'block';
    if (tbodyRekap) {
        tbodyRekap.innerHTML = `<tr><td colspan="10" class="cell-center" style="padding: 24px; color: var(--text-muted);">Memuat rekapitulasi ${escapeHtmlMain(namaBulanStr)} ${escapeHtmlMain(tahunParam)}...</td></tr>`;
    }

    try {
        const [resRekap, nippTerdaftarBulanIni] = await Promise.all([
            db.from('v_rekap_presensi_bulanan')
                .select('nipp, nama, jabatan, kedudukan, urutan_jabatan, hadir, cuti_tahunan, cuti_sakit, cuti_penting, tms, mangkir')
                .eq('kedudukan', 'KIS')
                .eq('tahun', tahunParam)
                .eq('bulan', bulanSql),
            getDaftarNippBukuCutiBulan(bulanSql, tahunParam)
        ]);

        if (resRekap.error) throw resRekap.error;

        const dataTerfilter = (resRekap.data || []).filter(row => {
            const nippClean = String(row.nipp || '').replace(/\D/g, '').trim();
            if (nippTerdaftarBulanIni && nippTerdaftarBulanIni.size > 0) {
                return nippTerdaftarBulanIni.has(nippClean);
            }
            return true;
        });

        const dataTerurut = urutkanDataPegawai(dataTerfilter);

        cacheRekapBulanan = [];
        let sumCuti = 0;
        let sumSakit = 0;
        let sumTms = 0;
        let sumMangkir = 0;
        let totalHariMasukSemua = 0;

        dataTerurut.forEach(row => {
            const hadir = Number(row.hadir || 0);
            const cuti = Number(row.cuti_tahunan || 0);
            const sakit = Number(row.cuti_sakit || 0);
            const penting = Number(row.cuti_penting || 0);
            const tms = Number(row.tms || 0);
            const mangkir = Number(row.mangkir || 0);

            sumCuti += cuti;
            sumSakit += sakit;
            sumTms += tms;
            sumMangkir += mangkir;
            totalHariMasukSemua += hadir;

            cacheRekapBulanan.push({
                nama: row.nama,
                nipp: row.nipp,
                jabatan: row.jabatan,
                hadir,
                cuti,
                sakit,
                penting,
                tms,
                mangkir
            });
        });

        const totalPegawai = cacheRekapBulanan.length;
        const setEl = (id, val) => {
            const el = document.getElementById(id);
            if (el) el.textContent = val;
        };

        setEl('sum-total-pegawai', totalPegawai);
        setEl('sum-total-cuti', sumCuti);
        setEl('sum-total-sakit', sumSakit);
        setEl('sum-total-tms', sumTms);
        setEl('sum-total-mangkir', sumMangkir);

        const rataRataHadir = totalPegawai > 0 ? ((totalHariMasukSemua / (totalPegawai * 25)) * 100).toFixed(1) : 0;
        setEl('sum-rata-hadir', `${rataRataHadir > 100 ? 100 : rataRataHadir}%`);

        if (labelCount) {
            labelCount.textContent = `Menampilkan ${totalPegawai} personel periode ${namaBulanStr} ${tahunParam}`;
        }

        const btnEksporPdf = document.getElementById('btn-ekspor-pdf');
        if (btnEksporPdf) {
            btnEksporPdf.href = `./cetak-pdf.html?bulan=${bulanIdx}&tahun=${tahunParam}`;
        }

        renderTabelRekapBulanan(cacheRekapBulanan);

    } catch (error) {
        console.error('Gagal memuat rekap bulanan dari Supabase:', error);
        if (tbodyRekap) {
            tbodyRekap.innerHTML = `<tr><td colspan="10" class="cell-center" style="padding: 24px; color: var(--status-mangkir);">Gagal memuat rekapitulasi bulan ${escapeHtmlMain(namaBulanStr)}. Periksa koneksi database.</td></tr>`;
        }
    }
}

function renderTabelRekapBulanan(dataList) {
    const tbodyRekap = document.getElementById('tabel-rekap-bulanan-body');
    if (!tbodyRekap) return;
    tbodyRekap.innerHTML = '';

    if (dataList.length === 0) {
        tbodyRekap.innerHTML = `<tr><td colspan="10" class="cell-center" style="padding: 24px; color: var(--text-muted);">Belum ada data jadwal/presensi untuk periode ini.</td></tr>`;
        return;
    }

    dataList.forEach((pegawai, index) => {
        const row = document.createElement('tr');
        row.innerHTML = `
            <td class="cell-center">${index + 1}</td>
            <td style="font-weight: 600; color: var(--text-primary);">${escapeHtmlMain(pegawai.nama)}</td>
            <td class="cell-center" style="font-variant-numeric: tabular-nums;">${escapeHtmlMain(pegawai.nipp)}</td>
            <td>${escapeHtmlMain(pegawai.jabatan)}</td>
            <td class="cell-center val-nonzero-hadir">${pegawai.hadir}</td>
            <td class="cell-center">${pegawai.cuti}</td>
            <td class="cell-center">${pegawai.sakit}</td>
            <td class="cell-center">${pegawai.penting}</td>
            <td class="cell-center ${pegawai.tms > 0 ? 'val-nonzero-tms' : ''}">${pegawai.tms}</td>
            <td class="cell-center ${pegawai.mangkir > 0 ? 'val-nonzero-mangkir' : ''}">${pegawai.mangkir}</td>
        `;
        tbodyRekap.appendChild(row);
    });
}

const btnTampilkanBulan = document.getElementById('btn-tampilkan-bulan');
if (btnTampilkanBulan) {
    btnTampilkanBulan.addEventListener('click', function() {
        const selectBulan = document.getElementById('select-pilih-bulan');
        if (selectBulan) {
            muatRekapBulanan(parseInt(selectBulan.value, 10));
        }
    });
}

const inputCariBulan = document.getElementById('input-cari-bulan');
if (inputCariBulan) {
    inputCariBulan.addEventListener('input', function(e) {
        const keyword = e.target.value.toLowerCase().trim();
        const filtered = cacheRekapBulanan.filter(p =>
            p.nama.toLowerCase().includes(keyword) || p.nipp.toLowerCase().includes(keyword)
        );
        renderTabelRekapBulanan(filtered);

        const labelCount = document.getElementById('label-jumlah-rekap');
        if (labelCount) {
            labelCount.textContent = `Menampilkan ${filtered.length} dari ${cacheRekapBulanan.length} personel`;
        }
    });
}


// 5. MODAL POP-UP DETAIL
let currentModalData = [];

function renderModalRows(dataList) {
    const modalTableBody = document.getElementById('modal-table-body');
    const modalCountInfo = document.getElementById('modal-count-info');
    if (!modalTableBody) return;
    modalTableBody.innerHTML = '';

    if (dataList.length === 0) {
        modalTableBody.innerHTML = `<tr><td colspan="4" class="cell-center" style="padding: 24px; color: var(--text-muted);">Tidak ada personel yang sesuai dalam kategori ini.</td></tr>`;
        if (modalCountInfo) modalCountInfo.textContent = '0 personel ditemukan';
        return;
    }

    dataList.forEach((pegawai, index) => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td class="cell-center">${index + 1}</td>
            <td style="font-weight: 600; color: var(--text-primary);">${escapeHtmlMain(pegawai.nama)}</td>
            <td class="cell-center" style="font-variant-numeric: tabular-nums;">${escapeHtmlMain(pegawai.nipp)}</td>
            <td>${escapeHtmlMain(pegawai.jabatan)}</td>
        `;
        modalTableBody.appendChild(tr);
    });

    if (modalCountInfo) {
        modalCountInfo.textContent = `Menampilkan ${dataList.length} personel`;
    }
}

function bukaModalPopUp(judulModal, dataList) {
    const modal = document.getElementById('modal-detail');
    const modalTitle = document.getElementById('modal-title');
    const searchInput = document.getElementById('modal-search-input');
    const modalSearchWrapper = document.querySelector('.modal-search-wrapper');

    if (!modal) return;

    currentModalData = urutkanDataPegawai(dataList || []);
    if (modalTitle) modalTitle.textContent = judulModal;
    if (searchInput) searchInput.value = '';

    const modalTableHead = document.querySelector('.modal-data-table thead');
    if (modalTableHead) {
        modalTableHead.innerHTML = `
            <tr>
                <th scope="col" class="cell-center">No</th>
                <th scope="col">Nama</th>
                <th scope="col" class="cell-center">NIPP</th>
                <th scope="col">Jabatan</th>
            </tr>
        `;
    }

    if (modalSearchWrapper) modalSearchWrapper.style.display = 'block';

    renderModalRows(currentModalData);
    modal.style.display = 'flex';

    setTimeout(() => {
        if (searchInput) searchInput.focus();
    }, 100);
}

function setupModalTrigger(targetId, judulModal, dataList) {
    const card = document.getElementById(targetId) || document.querySelector(`a[href="#${targetId}"]`);
    if (card) {
        card.onclick = function(e) {
            e.preventDefault();
            bukaModalPopUp(judulModal, dataList);
        };
    }
}

function closeModal() {
    const modal = document.getElementById('modal-detail');
    if (modal) modal.style.display = 'none';
}

document.addEventListener('DOMContentLoaded', () => {
    const closeBtn = document.getElementById('modal-close');
    if (closeBtn) closeBtn.addEventListener('click', closeModal);

    const closeActionBtn = document.getElementById('modal-close-action');
    if (closeActionBtn) closeActionBtn.addEventListener('click', closeModal);

    window.addEventListener('click', function(event) {
        const modal = document.getElementById('modal-detail');
        if (event.target === modal) closeModal();
    });

    window.addEventListener('keydown', function(event) {
        if (event.key === 'Escape') closeModal();
    });

    const modalSearchInput = document.getElementById('modal-search-input');
    if (modalSearchInput) {
        modalSearchInput.addEventListener('input', function(e) {
            const q = e.target.value.toLowerCase().trim();
            const filtered = currentModalData.filter(p =>
                p.nama.toLowerCase().includes(q) ||
                p.nipp.toLowerCase().includes(q) ||
                p.jabatan.toLowerCase().includes(q)
            );
            renderModalRows(filtered);
        });
    }
});


// 6. TREN CUTI TAHUNAN (VIEW v_rekap_presensi_bulanan)
function gambarSvgChartBulanan(svgElement, dataPerBulan, keyNilai, tipe) {
    if (!svgElement) return;

    const values = dataPerBulan.map(d => d[keyNilai]);
    const maxVal = Math.max(...values, tipe === 'people' ? 3 : 5);

    const svgWidth = 840;
    const svgHeight = 245;
    const paddingTop = 32;
    const paddingBottom = 38;
    const paddingX = 46;
    const usableWidth = svgWidth - (paddingX * 2);
    const usableHeight = svgHeight - paddingTop - paddingBottom;

    const points = dataPerBulan.map((item, idx) => {
        const x = paddingX + (idx * (usableWidth / 11));
        const y = paddingTop + usableHeight - ((item[keyNilai] / maxVal) * usableHeight);
        return { x, y, val: item[keyNilai], ...item };
    });

    const pointsString = points.map(p => `${p.x},${p.y}`).join(' ');
    const firstX = points[0].x;
    const lastX = points[points.length - 1].x;
    const bottomY = paddingTop + usableHeight;
    const areaString = `${firstX},${bottomY} ${pointsString} ${lastX},${bottomY}`;

    const areaClass = tipe === 'people' ? 'chart-area-people' : 'chart-area';
    const lineClass = tipe === 'people' ? 'chart-line-people' : 'chart-line';
    const dotClass = tipe === 'people' ? 'chart-dot-people' : 'chart-dot';

    let svgContent = `
        <line x1="${paddingX}" y1="${paddingTop}" x2="${svgWidth - paddingX}" y2="${paddingTop}" class="chart-grid-line" />
        <line x1="${paddingX}" y1="${paddingTop + (usableHeight / 2)}" x2="${svgWidth - paddingX}" y2="${paddingTop + (usableHeight / 2)}" class="chart-grid-line" />
        <line x1="${paddingX}" y1="${bottomY}" x2="${svgWidth - paddingX}" y2="${bottomY}" class="chart-grid-line" />

        <polygon points="${areaString}" class="${areaClass}" />
        <polyline points="${pointsString}" class="${lineClass}" />
    `;

    points.forEach(p => {
        const tooltip = tipe === 'people'
            ? `${p.namaLengkap}: ${p.pegawaiCuti} orang cuti (${p.cuti} hari)`
            : `${p.namaLengkap}: ${p.cuti} hari cuti (${p.pegawaiCuti} orang)`;

        svgContent += `
            <circle cx="${p.x}" cy="${p.y}" r="4.5" class="${dotClass}">
                <title>${escapeHtmlMain(tooltip)}</title>
            </circle>
            <text x="${p.x}" y="${p.y - 11}" class="chart-text-value">${escapeHtmlMain(p.val)}</text>
            <text x="${p.x}" y="${svgHeight - 12}" class="chart-text-month">${escapeHtmlMain(p.bulan)}</text>
        `;
    });

    svgElement.innerHTML = svgContent;
}

async function muatTrenCutiTahunan(tahunParam = new Date().getFullYear()) {
    const svgChartHari = document.getElementById('tren-line-chart');
    const svgChartOrang = document.getElementById('tren-orang-cuti-chart');
    if (!svgChartHari && !svgChartOrang) return;

    const db = getSupabase();
    if (!db) return;

    const elTotalCutiTahun = document.getElementById('val-total-cuti-tahun');
    const elRataCutiBulan = document.getElementById('val-rata-cuti-bulan');
    const elStatAvgPegawaiBulan = document.getElementById('val-stat-avg-pegawai-bulan');
    const elPuncakCuti = document.getElementById('val-puncak-cuti');

    const dataPerBulan = NAMA_BULAN_LENGKAP.map((namaLengkap, idx) => ({
        index: idx,
        bulan: NAMA_BULAN_PENDEK[idx],
        namaLengkap,
        cuti: 0,
        pegawaiCuti: 0,
        hasData: false
    }));

    try {
        const { data, error } = await db
            .from('v_rekap_presensi_bulanan')
            .select('bulan, cuti_tahunan')
            .eq('kedudukan', 'KIS')
            .eq('tahun', tahunParam);

        if (error) throw error;

        (data || []).forEach(row => {
            const bulanIdx = Number(row.bulan) - 1;
            if (bulanIdx >= 0 && bulanIdx < 12) {
                const hariCuti = Number(row.cuti_tahunan || 0);
                dataPerBulan[bulanIdx].hasData = true;
                dataPerBulan[bulanIdx].cuti += hariCuti;
                if (hariCuti > 0) {
                    dataPerBulan[bulanIdx].pegawaiCuti += 1;
                }
            }
        });

        const bulanAktif = dataPerBulan.filter(d => d.hasData);
        const jumlahBulanAktif = bulanAktif.length || 12;

        const totalKeseluruhanCuti = dataPerBulan.reduce((sum, item) => sum + item.cuti, 0);
        const totalPegawaiCuti = dataPerBulan.reduce((sum, item) => sum + item.pegawaiCuti, 0);

        const rataRataHariBulan = parseFloat((totalKeseluruhanCuti / jumlahBulanAktif).toFixed(1));
        const rataRataOrangBulan = parseFloat((totalPegawaiCuti / jumlahBulanAktif).toFixed(1));

        let bulanPuncak = dataPerBulan[0];
        dataPerBulan.forEach(d => {
            if (d.cuti > bulanPuncak.cuti) bulanPuncak = d;
        });

        if (elTotalCutiTahun) elTotalCutiTahun.textContent = totalKeseluruhanCuti;
        if (elRataCutiBulan) elRataCutiBulan.textContent = rataRataHariBulan;
        if (elStatAvgPegawaiBulan) elStatAvgPegawaiBulan.textContent = rataRataOrangBulan;
        if (elPuncakCuti) {
            elPuncakCuti.textContent = totalKeseluruhanCuti > 0
                ? `${bulanPuncak.namaLengkap} (${bulanPuncak.cuti} Hari / ${bulanPuncak.pegawaiCuti} Org)`
                : 'Belum ada data';
        }

        gambarSvgChartBulanan(svgChartHari, dataPerBulan, 'cuti', 'days');
        gambarSvgChartBulanan(svgChartOrang, dataPerBulan, 'pegawaiCuti', 'people');

    } catch (error) {
        console.error('Gagal memuat tren cuti tahunan dari Supabase:', error);
    }
}


// 7. MODUL MONITORING SISA CUTI TAHUNAN (VIEW v_monitoring_sisa_cuti + jadwal_harian)
async function muatDataSisaCuti(tahunParam = new Date().getFullYear()) {
    const tbody = document.getElementById('tabel-sisa-cuti-body');
    const labelCount = document.getElementById('label-jumlah-cuti');
    if (!tbody) return;

    const db = getSupabase();
    if (!db) return;

    const bulanSekarangIdx = new Date().getMonth();
    const bulanSekarangSql = bulanSekarangIdx + 1;
    const namaBulanAktif = NAMA_BULAN_LENGKAP[bulanSekarangIdx];

    try {
        const [resSisaCuti, resTanggalCuti, nippTerdaftarBulanIni] = await Promise.all([
            db.from('v_monitoring_sisa_cuti')
                .select('nipp, nama, jabatan, kelompok, kedudukan, urutan_jabatan, hak_cuti, sisa_cuti_lalu, cuti_terpakai, sisa_cuti_total')
                .eq('kedudukan', 'KIS')
                .eq('tahun', tahunParam),
            db.from('jadwal_harian')
                .select('nipp, tanggal, kode_program, kode_real')
                .gte('tanggal', `${tahunParam}-01-01`)
                .lte('tanggal', `${tahunParam}-12-31`)
                .or('kode_real.eq.CT,and(kode_real.is.null,kode_program.eq.CT)')
                .order('tanggal', { ascending: true }),
            getDaftarNippBukuCutiBulan(bulanSekarangSql, tahunParam)
        ]);

        if (resSisaCuti.error) throw resSisaCuti.error;
        if (resTanggalCuti.error) throw resTanggalCuti.error;

        const mapRiwayatTanggal = {};
        (resTanggalCuti.data || []).forEach(item => {
            const nipp = String(item.nipp).trim();
            if (!mapRiwayatTanggal[nipp]) mapRiwayatTanggal[nipp] = [];
            const parts = String(item.tanggal).split('-');
            if (parts.length === 3) {
                const tglNum = parseInt(parts[2], 10);
                const blnIdx = parseInt(parts[1], 10) - 1;
                mapRiwayatTanggal[nipp].push(`${tglNum} ${NAMA_BULAN_PENDEK[blnIdx]}`);
            }
        });

        const dataTerfilter = (resSisaCuti.data || []).filter(row => {
            const nippClean = String(row.nipp || '').replace(/\D/g, '').trim();
            if (nippTerdaftarBulanIni && nippTerdaftarBulanIni.size > 0) {
                return nippTerdaftarBulanIni.has(nippClean);
            }
            return true;
        });

        const dataTerurut = urutkanDataPegawai(dataTerfilter);

        const dataFinal = dataTerurut.map(row => {
            const nipp = String(row.nipp).trim();
            const hakTotal = Number(row.hak_cuti || 0) + Number(row.sisa_cuti_lalu || 0);
            const cutiTerpakai = Number(row.cuti_terpakai || 0);
            const sisaCuti = Number(row.sisa_cuti_total ?? Math.max(0, hakTotal - cutiTerpakai));
            const riwayatArr = mapRiwayatTanggal[nipp] || [];

            return {
                nama: row.nama,
                nipp,
                jabatan: row.jabatan,
                hakCuti: hakTotal,
                cutiTerpakai,
                sisaCuti,
                riwayatStr: riwayatArr.length > 0 ? riwayatArr.join(', ') : '-'
            };
        });

        window.cacheSisaCuti = dataFinal;
        renderTabelSisaCuti(dataFinal);

        if (labelCount) {
            labelCount.textContent = `Menampilkan ${dataFinal.length} personel (Periode ${namaBulanAktif} ${tahunParam})`;
        }

        inialisasiPencarianSisaCuti();

    } catch (error) {
        console.error('Gagal memproses data sisa cuti dari Supabase:', error);
        tbody.innerHTML = `<tr><td colspan="7" class="cell-center" style="padding: 30px; color: var(--status-mangkir);">Gagal memuat database sisa cuti. Periksa kembali koneksi Anda.</td></tr>`;
    }
}

function renderTabelSisaCuti(dataList) {
    const tbody = document.getElementById('tabel-sisa-cuti-body');
    if (!tbody) return;
    tbody.innerHTML = '';

    if (!dataList || dataList.length === 0) {
        tbody.innerHTML = `<tr><td colspan="7" class="cell-center" style="padding: 30px; color: var(--text-muted);">Data pegawai tidak ditemukan pada Buku Cuti bulan aktif.</td></tr>`;
        return;
    }

    dataList.forEach((p, idx) => {
        let warnaSisa = 'var(--status-hadir)';
        let bgSisa = 'var(--status-hadir-bg)';

        if (p.sisaCuti === 0) {
            warnaSisa = 'var(--status-mangkir)';
            bgSisa = 'var(--status-mangkir-bg)';
        } else if (p.sisaCuti >= 1 && p.sisaCuti <= 5) {
            warnaSisa = 'var(--status-sakit)';
            bgSisa = 'var(--status-sakit-bg)';
        }

        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td class="cell-center">${idx + 1}</td>
            <td style="font-weight: 600; color: var(--text-primary);">${escapeHtmlMain(p.nama)}</td>
            <td class="cell-center" style="font-variant-numeric: tabular-nums;">${escapeHtmlMain(p.nipp)}</td>
            <td class="cell-center" style="font-weight: 700;">${p.hakCuti} Hari</td>
            <td class="cell-center" style="color: var(--status-cuti); font-weight: 700;">${p.cutiTerpakai} Hari</td>
            <td class="cell-center">
                <span style="display: inline-block; padding: 3px 10px; border-radius: var(--radius-sm); font-weight: 800; color: ${warnaSisa}; background-color: ${bgSisa};">
                    ${p.sisaCuti} Hari
                </span>
            </td>
            <td style="font-size: 0.8rem; color: var(--text-muted); max-width: 320px; white-space: normal;">${escapeHtmlMain(p.riwayatStr)}</td>
        `;
        tbody.appendChild(tr);
    });
}

function inialisasiPencarianSisaCuti() {
    const inputCari = document.getElementById('input-cari-sisa-cuti') || document.getElementById('global-search-input');
    const labelCount = document.getElementById('label-jumlah-cuti');

    if (!inputCari) return;

    function prosesCari() {
        const keyword = inputCari.value.toLowerCase().trim();
        const dataSumber = window.cacheSisaCuti || [];

        if (keyword === '') {
            renderTabelSisaCuti(dataSumber);
            if (labelCount) labelCount.textContent = `Menampilkan ${dataSumber.length} personel`;
            return;
        }

        const hasilFilter = dataSumber.filter(p => {
            const nama = String(p.nama || '').toLowerCase();
            const nipp = String(p.nipp || '').toLowerCase();
            return nama.includes(keyword) || nipp.includes(keyword);
        });

        renderTabelSisaCuti(hasilFilter);

        if (labelCount) {
            labelCount.textContent = `Menampilkan ${hasilFilter.length} dari ${dataSumber.length} personel`;
        }
    }

    inputCari.addEventListener('input', prosesCari);
}


// 8. CETAK PDF (CETAK-PDF.HTML)
async function muatDataCetakPDF(bulanIdx, tahunParam = new Date().getFullYear()) {
    const tbodyCetak = document.getElementById('tabel-cetak-body');
    if (!tbodyCetak) return;

    const db = getSupabase();
    if (!db) return;

    const bulanSql = bulanIdx + 1;

    try {
        const [resRekap, resKupt, nippTerdaftarBulanIni] = await Promise.all([
            db.from('v_rekap_presensi_bulanan')
                .select('nipp, nama, jabatan, urutan_jabatan, hadir, cuti_tahunan, cuti_sakit, cuti_penting, tms, mangkir')
                .eq('kedudukan', 'KIS')
                .eq('tahun', tahunParam)
                .eq('bulan', bulanSql),
            db.from('pegawai')
                .select('nipp, nama')
                .eq('kedudukan', 'KIS')
                .eq('status_aktif', true)
                .ilike('jabatan', '%KUPT%')
                .limit(1),
            getDaftarNippBukuCutiBulan(bulanSql, tahunParam)
        ]);

        if (resRekap.error) throw resRekap.error;

        if (resKupt.data && resKupt.data.length > 0) {
            const kupt = resKupt.data[0];
            const sigBox = document.querySelector('.doc-signatures .sig-box');
            if (sigBox) {
                const pTags = sigBox.querySelectorAll('p');
                if (pTags.length >= 4) {
                    pTags[2].innerHTML = `<u><strong>${escapeHtmlMain(kupt.nama)}</strong></u>`;
                    pTags[3].textContent = `NIPP. ${kupt.nipp}`;
                }
            }
        }

        const dataTerfilter = (resRekap.data || []).filter(row => {
            const nippClean = String(row.nipp || '').replace(/\D/g, '').trim();
            if (nippTerdaftarBulanIni && nippTerdaftarBulanIni.size > 0) {
                return nippTerdaftarBulanIni.has(nippClean);
            }
            return true;
        });

        const dataCetakList = urutkanDataPegawai(dataTerfilter);
        tbodyCetak.innerHTML = '';

        if (dataCetakList.length === 0) {
            tbodyCetak.innerHTML = `<tr><td colspan="10" style="text-align: center; padding: 20px;">Belum ada data presensi untuk bulan ini.</td></tr>`;
            return;
        }

        dataCetakList.forEach((pegawai, index) => {
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td style="text-align: center;">${index + 1}</td>
                <td><strong>${escapeHtmlMain(pegawai.nama)}</strong></td>
                <td style="text-align: center;">${escapeHtmlMain(pegawai.nipp)}</td>
                <td>${escapeHtmlMain(pegawai.jabatan)}</td>
                <td style="text-align: center;">${pegawai.hadir || 0}</td>
                <td style="text-align: center;">${pegawai.cuti_tahunan || 0}</td>
                <td style="text-align: center;">${pegawai.cuti_sakit || 0}</td>
                <td style="text-align: center;">${pegawai.cuti_penting || 0}</td>
                <td style="text-align: center;">${pegawai.tms || 0}</td>
                <td style="text-align: center;">${pegawai.mangkir || 0}</td>
            `;
            tbodyCetak.appendChild(tr);
        });

    } catch (error) {
        console.error('Gagal memuat data untuk halaman cetak dari Supabase:', error);
        tbodyCetak.innerHTML = `<tr><td colspan="10" style="text-align: center; color: red; padding: 20px;">Gagal mengambil data dari database. Silakan coba lagi.</td></tr>`;
    }
}


// 9. FUNGSIONALITAS REKAM JEJAK 12 BULAN PERIODE PEGAWAI (DASHBOARD-CUTI.HTML)
async function ambilRekamJejakSetahun(nippTarget, tahunParam = new Date().getFullYear()) {
    const targetNippStr = String(nippTarget).trim();

    const rekapBulan = NAMA_BULAN_LENGKAP.map((namaBulan, idx) => ({
        bulanIdx: idx,
        namaBulan,
        hadir: 0,
        ct: 0,
        csk: 0,
        itmb: 0,
        tms: 0,
        mangkir: 0
    }));

    const db = getSupabase();
    if (!db) return rekapBulan;

    try {
        const { data, error } = await db
            .from('v_rekap_presensi_bulanan')
            .select('bulan, hadir, cuti_tahunan, cuti_sakit, cuti_penting, tms, mangkir')
            .eq('nipp', targetNippStr)
            .eq('tahun', tahunParam);

        if (error) throw error;

        (data || []).forEach(row => {
            const idx = Number(row.bulan) - 1;
            if (idx >= 0 && idx < 12) {
                rekapBulan[idx].hadir = Number(row.hadir || 0);
                rekapBulan[idx].ct = Number(row.cuti_tahunan || 0);
                rekapBulan[idx].csk = Number(row.cuti_sakit || 0);
                rekapBulan[idx].itmb = Number(row.cuti_penting || 0);
                rekapBulan[idx].tms = Number(row.tms || 0);
                rekapBulan[idx].mangkir = Number(row.mangkir || 0);
            }
        });
    } catch (e) {
        console.warn('Gagal memuat rekam jejak setahun dari Supabase:', e);
    }

    return rekapBulan;
}

function tampilkanModalRekamJejak(pegawai, rekapBulan) {
    const modal = document.getElementById('modal-detail');
    const modalTitle = document.getElementById('modal-title');
    const modalTableHead = document.querySelector('.modal-data-table thead');
    const modalTableBody = document.getElementById('modal-table-body');
    const modalCountInfo = document.getElementById('modal-count-info');
    const modalSearchWrapper = document.querySelector('.modal-search-wrapper');

    if (!modal || !modalTableBody) return;

    if (modalTitle) modalTitle.textContent = `Rekam Jejak Kehadiran 1 Tahun - ${pegawai.nama} (${pegawai.nipp})`;
    if (modalSearchWrapper) modalSearchWrapper.style.display = 'none';

    if (modalTableHead) {
        modalTableHead.innerHTML = `
            <tr>
                <th scope="col" class="cell-center">No</th>
                <th scope="col">Bulan</th>
                <th scope="col" class="cell-center">Hadir</th>
                <th scope="col" class="cell-center">Cuti Tahunan (CT)</th>
                <th scope="col" class="cell-center">Cuti Sakit (CSK)</th>
                <th scope="col" class="cell-center">Cuti Penting (ITMB/CP)</th>
                <th scope="col" class="cell-center">TMS</th>
                <th scope="col" class="cell-center">Mangkir</th>
            </tr>
        `;
    }

    modalTableBody.innerHTML = '';

    let totalHadir = 0, totalCt = 0, totalCsk = 0, totalItmb = 0, totalTms = 0, totalMangkir = 0;

    rekapBulan.forEach((rb, index) => {
        totalHadir += rb.hadir;
        totalCt += rb.ct;
        totalCsk += rb.csk;
        totalItmb += rb.itmb;
        totalTms += rb.tms;
        totalMangkir += rb.mangkir;

        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td class="cell-center">${index + 1}</td>
            <td style="font-weight: 600;">${rb.namaBulan}</td>
            <td class="cell-center">${rb.hadir}</td>
            <td class="cell-center ${rb.ct > 0 ? 'val-nonzero-cuti' : ''}">${rb.ct}</td>
            <td class="cell-center ${rb.csk > 0 ? 'val-nonzero-sakit' : ''}">${rb.csk}</td>
            <td class="cell-center ${rb.itmb > 0 ? 'val-nonzero-penting' : ''}">${rb.itmb}</td>
            <td class="cell-center ${rb.tms > 0 ? 'val-nonzero-tms' : ''}">${rb.tms}</td>
            <td class="cell-center ${rb.mangkir > 0 ? 'val-nonzero-mangkir' : ''}">${rb.mangkir}</td>
        `;
        modalTableBody.appendChild(tr);
    });

    const trTotal = document.createElement('tr');
    trTotal.style.fontWeight = '700';
    trTotal.style.backgroundColor = '#f1f5f9';
    trTotal.innerHTML = `
        <td colspan="2" class="cell-center">TOTAL 1 TAHUN</td>
        <td class="cell-center">${totalHadir}</td>
        <td class="cell-center" style="color: var(--status-cuti);">${totalCt} Hari</td>
        <td class="cell-center" style="color: var(--status-sakit);">${totalCsk} Hari</td>
        <td class="cell-center" style="color: var(--status-penting);">${totalItmb} Hari</td>
        <td class="cell-center" style="color: var(--status-tms);">${totalTms} Hari</td>
        <td class="cell-center" style="color: var(--status-mangkir);">${totalMangkir} Hari</td>
    `;
    modalTableBody.appendChild(trTotal);

    if (modalCountInfo) {
        modalCountInfo.textContent = `Rekapitulasi 12 bulan untuk ${pegawai.nama}`;
    }

    modal.style.display = 'flex';
}

function aktifkanPencarianDashboardCuti() {
    const searchInput = document.getElementById('global-search-input');
    const searchResults = document.getElementById('global-search-results');

    if (!searchInput || !searchResults) return;

    searchInput.addEventListener('input', function() {
        const query = this.value.trim().toLowerCase();

        if (query.length === 0) {
            searchResults.innerHTML = '';
            searchResults.style.display = 'none';
            return;
        }

        const dataSumber = (typeof cacheDataPegawai !== 'undefined' && cacheDataPegawai.length > 0)
            ? cacheDataPegawai
            : (window.cacheSisaCuti || []);

        const matched = urutkanDataPegawai(
            dataSumber.filter(p =>
                (p.nama && String(p.nama).toLowerCase().includes(query)) ||
                (p.nipp && String(p.nipp).toLowerCase().includes(query))
            )
        );

        if (matched.length > 0) {
            searchResults.innerHTML = matched.map((p, index) => `
                <div class="search-item-row" data-index="${index}" style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; cursor: pointer; text-align: left; background: #ffffff;">
                    <div style="font-weight: 700; color: #121d42; font-size: 0.88rem;">${escapeHtmlMain(p.nama)}</div>
                    <div style="font-size: 0.75rem; color: #64748b;">NIPP: ${escapeHtmlMain(p.nipp)} &bull; ${escapeHtmlMain(p.jabatan || 'ASP')}</div>
                </div>
            `).join('');
            searchResults.style.display = 'block';

            const rows = searchResults.querySelectorAll('.search-item-row');
            rows.forEach(row => {
                row.addEventListener('click', async function() {
                    const idx = this.getAttribute('data-index');
                    const pegawaiSelected = matched[idx];
                    searchResults.style.display = 'none';

                    const modal = document.getElementById('modal-detail');
                    const modalTitle = document.getElementById('modal-title');
                    const modalTableBody = document.getElementById('modal-table-body');

                    if (modal && modalTableBody) {
                        if (modalTitle) modalTitle.textContent = `Memuat Rekam Jejak - ${pegawaiSelected.nama}...`;
                        modalTableBody.innerHTML = `<tr><td colspan="8" class="cell-center" style="padding: 28px; font-weight: 600;">Sedang menarik rekam jejak 12 bulan dari database...</td></tr>`;
                        modal.style.display = 'flex';
                    }

                    const rekapBulan = await ambilRekamJejakSetahun(pegawaiSelected.nipp);
                    tampilkanModalRekamJejak(pegawaiSelected, rekapBulan);
                });
            });
        } else {
            searchResults.innerHTML = `
                <div style="padding: 12px; font-size: 0.85rem; color: #64748b; text-align: center; background: #ffffff;">
                    Data pegawai tidak ditemukan
                </div>`;
            searchResults.style.display = 'block';
        }
    });

    document.addEventListener('click', function(e) {
        if (!searchInput.contains(e.target) && !searchResults.contains(e.target)) {
            searchResults.style.display = 'none';
        }
    });
}


// 10. SINKRONISASI OTOMATIS GOOGLE SHEETS (BUKU CUTI) -> SUPABASE
let isSyncingBukuCuti = false;

async function sinkronkanBukuCutiKeSupabase(tahun = new Date().getFullYear(), paksa = false) {
    if (isSyncingBukuCuti) return;

    const db = getSupabase();
    if (!db) return;

    const spreadsheetId = getSpreadsheetCutiId();
    const gidMap = getGidBulanCuti();
    const gidEntries = Object.entries(gidMap).filter(([, gid]) => String(gid || '').trim() !== '');
    const statusText = document.getElementById('status-sync-cuti');

    if (!spreadsheetId || gidEntries.length === 0) {
        if (statusText) {
            statusText.textContent = 'SPREADSHEET_CUTI_ID / GID_BULAN_CUTI belum diatur di Pengaturan Sistem.';
        }
        return;
    }

    const configSignature = `${spreadsheetId}|${JSON.stringify(gidMap)}`;
    const storageKey = `last_sync_buku_cuti_${tahun}`;
    const signatureKey = `sig_buku_cuti_${tahun}`;

    const lastSync = parseInt(localStorage.getItem(storageKey) || '0', 10);
    const lastSignature = localStorage.getItem(signatureKey) || '';
    const configBerubah = lastSignature !== configSignature;
    const jedaMs = 5 * 60 * 1000;

    if (configBerubah) {
        // Bersihkan cache NIPP lama di sessionStorage & memori
        Object.keys(sessionStorage).forEach(k => {
            if (k.startsWith('buku_cuti_nipp_')) sessionStorage.removeItem(k);
        });
        cacheNippBukuCutiPerBulan = {};
    }

    if (!paksa && !configBerubah && (Date.now() - lastSync < jedaMs)) {
        return;
    }

    isSyncingBukuCuti = true;
    const btnSync = document.getElementById('btn-sync-cuti');

    if (btnSync) {
        btnSync.disabled = true;
        btnSync.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> <span>Menyinkronkan...</span>';
    }
    if (statusText) {
        statusText.textContent = configBerubah
            ? 'Konfigurasi spreadsheet baru terdeteksi, menyesuaikan database...'
            : 'Menyinkronkan data terbaru dari Google Sheets...';
    }

    try {
        const { data: pegawaiRows, error: errPeg } = await db
            .from('pegawai')
            .select('nipp');

        if (errPeg) throw errPeg;

        const validNippSet = new Set((pegawaiRows || []).map(p => String(p.nipp).trim()));
        const recordsToUpsert = [];
        const activeKeysSet = new Set();
        const berhasilBulan = new Set();

        const fetchPromises = gidEntries.map(async ([bulanStr, gid]) => {
            const bulan = parseInt(bulanStr, 10);
            const url = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/export?format=csv&gid=${gid}&_t=${Date.now()}`;
            const res = await fetch(url);
            if (!res.ok) return;

            const text = await res.text();
            const lines = text.split(/\r?\n/);
            const nippSheetBulanSet = new Set();

            for (const line of lines) {
                if (!line.trim()) continue;
                const kolom = parseCsvLine(line);
                if (kolom.length < 5) continue;

                const nipp = (kolom[2] || '').replace(/\D/g, '');
                if (nipp.length >= 4) {
                    nippSheetBulanSet.add(nipp);
                }

                if (!validNippSet.has(nipp)) continue;

                for (let tgl = 1; tgl <= 31; tgl++) {
                    const kode = (kolom[tgl + 3] || '').toUpperCase().trim();
                    if (!kode) continue;

                    const mm = String(bulan).padStart(2, '0');
                    const dd = String(tgl).padStart(2, '0');
                    const tanggalIso = `${tahun}-${mm}-${dd}`;

                    const cekTgl = new Date(`${tanggalIso}T00:00:00`);
                    if (cekTgl.getMonth() + 1 !== bulan) continue;

                    activeKeysSet.add(`${nipp}|${tanggalIso}`);
                    recordsToUpsert.push({
                        nipp: nipp,
                        tanggal: tanggalIso,
                        kode_real: kode,
                        catatan: 'Sinkronisasi Buku Cuti Google Sheets'
                    });
                }
            }

            berhasilBulan.add(bulan);

            if (nippSheetBulanSet.size > 0) {
                const key = `${tahun}-${bulan}-${spreadsheetId}-${gid}`;
                cacheNippBukuCutiPerBulan[key] = nippSheetBulanSet;
                sessionStorage.setItem(`buku_cuti_nipp_${key}`, JSON.stringify([...nippSheetBulanSet]));
            }
        });

        await Promise.all(fetchPromises);

        // Jika URL/GID berubah dan sheet baru berhasil dibaca, hapus semua data sync lama tahun ini
        if (configBerubah && berhasilBulan.size > 0) {
            const { error: errDelOldConfig } = await db
                .from('jadwal_harian')
                .delete()
                .eq('catatan', 'Sinkronisasi Buku Cuti Google Sheets')
                .gte('tanggal', `${tahun}-01-01`)
                .lte('tanggal', `${tahun}-12-31`);

            if (errDelOldConfig) throw errDelOldConfig;
        }

        for (let i = 0; i < recordsToUpsert.length; i += 500) {
            const batch = recordsToUpsert.slice(i, i + 500);
            const { error: errUpsert } = await db
                .from('jadwal_harian')
                .upsert(batch, { onConflict: 'nipp,tanggal' });

            if (errUpsert) throw errUpsert;
        }

        const { data: existingSyncRows, error: errFetchOld } = await db
            .from('jadwal_harian')
            .select('id, nipp, tanggal')
            .eq('catatan', 'Sinkronisasi Buku Cuti Google Sheets')
            .gte('tanggal', `${tahun}-01-01`)
            .lte('tanggal', `${tahun}-12-31`);

        if (!errFetchOld && existingSyncRows) {
            const idsToDelete = existingSyncRows
                .filter(row => {
                    const bln = parseInt(String(row.tanggal).split('-')[1], 10);
                    return berhasilBulan.has(bln) && !activeKeysSet.has(`${String(row.nipp).trim()}|${row.tanggal}`);
                })
                .map(row => row.id);

            for (let i = 0; i < idsToDelete.length; i += 200) {
                const batchIds = idsToDelete.slice(i, i + 200);
                await db.from('jadwal_harian').delete().in('id', batchIds);
            }
        }
        localStorage.setItem(storageKey, String(Date.now()));
        localStorage.setItem(signatureKey, configSignature);

        if (statusText) {
            const waktu = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
            statusText.textContent = `Tersinkron otomatis (${recordsToUpsert.length} entri • pukul ${waktu})`;
        }

        if (document.getElementById('val-asp')) {
            await muatDataDashboard();
        }
        if (document.getElementById('tren-line-chart')) {
            await muatTrenCutiTahunan();
        }
        const selectBulan = document.getElementById('select-pilih-bulan');
        if (selectBulan && document.getElementById('tabel-rekap-bulanan')) {
            await muatRekapBulanan(parseInt(selectBulan.value, 10));
        }
        if (document.getElementById('tabel-sisa-cuti')) {
            await muatDataSisaCuti();
        }
        if (document.getElementById('tabel-cetak-body') && typeof prosesFilterBulan === 'function') {
            await prosesFilterBulan();
        }
    } catch (err) {
        console.error('Gagal sinkronisasi otomatis Buku Cuti:', err?.message || err, err);
        if (statusText) {
            statusText.textContent = 'Sinkronisasi otomatis tertunda: ' + (err.message || 'Periksa akses sheet');
        }
    } finally {
        isSyncingBukuCuti = false;
        if (btnSync) {
            btnSync.disabled = false;
            btnSync.innerHTML = '<i class="fa-solid fa-rotate"></i> <span>Sinkronkan Sekarang</span>';
        }
    }
}


// 11. INISIALISASI HALAMAN OTOMATIS
window.addEventListener('DOMContentLoaded', async () => {
    if (typeof window.loadDynamicConfig === 'function') {
        await window.loadDynamicConfig();
    }

    // Tambahkan baris ini agar selalu cek & sinkron otomatis saat halaman dibuka
    await sinkronkanBukuCutiKeSupabase();

    if (document.getElementById('val-asp')) {
        muatDataDashboard();
    }
    if (document.getElementById('tren-line-chart')) {
        muatTrenCutiTahunan();
    }

    const selectBulan = document.getElementById('select-pilih-bulan');
    if (selectBulan && document.getElementById('tabel-rekap-bulanan')) {
        const bulanSekarang = new Date().getMonth();
        selectBulan.value = bulanSekarang;
        muatRekapBulanan(bulanSekarang);
    }

    if (document.getElementById('tabel-sisa-cuti')) {
        muatDataSisaCuti();
    }

    if (document.getElementById('global-search-input')) {
        aktifkanPencarianDashboardCuti();
    }
});