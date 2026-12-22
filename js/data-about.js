function escapeHtml(unsafe) {
    return String(unsafe ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

// Helper penentu jalur relatif folder assets sesuai lokasi halaman
function getBasePath() {
    const path = window.location.pathname;
    if (path.includes('/personel/') || path.includes('/cuti/') || path.includes('/sertifikasi/')) {
        return '../assets/struktur-organisasi/';
    }
    return 'assets/struktur-organisasi/';
}

// Penanganan error bertingkat jika foto tidak ditemukan
window.handleAvatarLoadError = function(img, nama, cleanNipp) {
    const base = getBasePath();
    const nippBersih = String(cleanNipp).replace(/\D/g, '').trim();

    if (!img.dataset.caseAttempt) {
        img.dataset.caseAttempt = 'upper';
        img.src = `${base}${nippBersih}.PNG`;
    } else if (img.dataset.caseAttempt === 'upper') {
        img.dataset.caseAttempt = 'jpg';
        img.src = `${base}${nippBersih}.jpg`;
    } else if (img.dataset.caseAttempt === 'jpg') {
        img.dataset.caseAttempt = 'done';
        img.src = `${base}default.jpg`;
    }
};

// Fungsi pembuat elemen tag <img> dengan pembersihan NIPP menyeluruh
function renderAvatar(nama, nipp, extraClass = '') {
    const cleanNipp = nipp ? String(nipp).replace(/\D/g, '').trim() : '00000';
    const safeNamaAttr = escapeHtml(String(nama || ''));
    const safeExtraClass = escapeHtml(extraClass);
    const basePath = escapeHtml(getBasePath());

    return `
        <div class="so-avatar-wrapper" data-nama="${safeNamaAttr}" data-nipp="${cleanNipp}">
            <img src="${basePath}${cleanNipp}.png"
                 alt="${safeNamaAttr}"
                 class="so-avatar ${safeExtraClass}"
                 data-nipp="${cleanNipp}">
        </div>
    `;
}

async function loadAndRenderStrukturOrganisasi() {
    const db = window.supabaseClient;
    if (!db) {
        console.error('Supabase client belum terinisialisasi.');
        return;
    }

    try {
        const { data: pegawaiList, error } = await db
            .from('pegawai')
            .select('nipp, nama, jabatan, kelompok, kedudukan, binaan, urutan_tampil')
            .eq('status_aktif', true)
            .eq('kedudukan', 'KIS')
            .order('urutan_tampil', { ascending: true })
            .order('nama', { ascending: true });

        if (error) throw error;

        let total = 0, kuptCount = 0, instrukturCount = 0, penyeliaCount = 0;
        let madya = 0, muda = 0, pertama = 0;

        const kuptCardEl = document.querySelector('.card-kupt-node');
        const kuptNameEl = document.getElementById('so-kupt-name');
        const kuptNippEl = document.getElementById('so-kupt-nipp');
        const instrukturWrapper = document.getElementById('so-instruktur-wrapper');
        const penyeliaWrapper = document.getElementById('so-penyelia-wrapper');

        if (instrukturWrapper) instrukturWrapper.innerHTML = '';
        if (penyeliaWrapper) penyeliaWrapper.innerHTML = '';

        const listInstruktur = [];
        const listPenyelia = [];
        const listMasinis = [];

        (pegawaiList || []).forEach(row => {
            const nama = String(row.nama || '').trim();
            const nippClean = String(row.nipp || '').replace(/\D/g, '').trim();
            const jabatan = String(row.jabatan || '').trim().toUpperCase();
            const kelompok = String(row.kelompok || '').trim().toUpperCase();
            const binaan = String(row.binaan || '').trim().toUpperCase();

            if (!nippClean || nippClean.length < 4) return;

            total++;

            if (jabatan.includes('KUPT')) {
                kuptCount++;
                if (kuptCardEl) {
                    kuptCardEl.innerHTML = `
                        ${renderAvatar(nama, nippClean)}
                        <div class="so-role">KUPT CREW KA KELAS C KISARAN</div>
                        <div class="so-name" id="so-kupt-name">${escapeHtml(nama)}</div>
                        <div class="so-nipp" id="so-kupt-nipp">NIPP. ${escapeHtml(nippClean)}</div>
                    `;
                } else {
                    if (kuptNameEl) kuptNameEl.textContent = nama;
                    if (kuptNippEl) kuptNippEl.textContent = `NIPP. ${nippClean}`;
                }
            } else if (jabatan.includes('INSTRUKTUR')) {
                instrukturCount++;
                listInstruktur.push({ nama, nipp: nippClean, jabatan });
            } else if (jabatan.includes('PENYELIA') && !jabatan.includes('INSTRUKTUR')) {
                penyeliaCount++;
                listPenyelia.push({ nama, nipp: nippClean, jabatan });
            } else if (
                kelompok === 'ASP' ||
                jabatan.includes('MASINIS') ||
                jabatan.includes('ASISTEN MASINIS') ||
                jabatan.includes('ASP')
            ) {
                if (jabatan.includes('MADYA')) madya++;
                else if (jabatan.includes('MUDA')) muda++;
                else if (jabatan.includes('PERTAMA')) pertama++;

                listMasinis.push({ nama, nipp: nippClean, jabatan, binaan });
            }
        });

        // 1. Render Penyelia Dinas
        if (penyeliaWrapper) {
            listPenyelia.forEach(p => {
                penyeliaWrapper.innerHTML += `
                    <div class="so-node-card card-penyelia-node">
                        ${renderAvatar(p.nama, p.nipp)}
                        <div class="so-info">
                            <div class="so-role">PENYELIA DINAS</div>
                            <div class="so-name">${escapeHtml(p.nama)}</div>
                            <div class="so-nipp">NIPP. ${escapeHtml(p.nipp)}</div>
                        </div>
                    </div>
                `;
            });
        }

        // 2. Render Kolom Instruktur dan Binaan
        if (instrukturWrapper && listInstruktur.length > 0) {
            listInstruktur.forEach(ins => {
                const safeNameId = escapeHtml(ins.nama.toLowerCase().replace(/[^a-z0-9]/g, '-'));
                const colId = `grid-binaan-${safeNameId}`;

                instrukturWrapper.innerHTML += `
                    <div class="so-instruktur-column">
                        <div class="so-node-card card-instruktur-node">
                            ${renderAvatar(ins.nama, ins.nipp)}
                            <div class="so-info">
                                <div class="so-role">PENYELIA INSTRUKTUR</div>
                                <div class="so-name">${escapeHtml(ins.nama)}</div>
                                <div class="so-nipp">NIPP. ${escapeHtml(ins.nipp)}</div>
                            </div>
                        </div>

                        <div class="line-v-center" style="height: 16px;"></div>

                        <div class="binaan-container">
                            <div class="binaan-header">BINAAN</div>
                            <div class="so-asp-grid" id="${colId}"></div>
                        </div>
                    </div>
                `;
            });

            listMasinis.forEach(m => {
                let targetGrid = null;

                if (m.binaan) {
                    listInstruktur.forEach(ins => {
                        if (ins.nama.toUpperCase().includes(m.binaan) || m.binaan.includes(ins.nama.toUpperCase())) {
                            const safeNameId = ins.nama.toLowerCase().replace(/[^a-z0-9]/g, '-');
                            targetGrid = document.getElementById(`grid-binaan-${safeNameId}`);
                        }
                    });
                }

                if (!targetGrid) {
                    const defaultSafeNameId = listInstruktur[0].nama.toLowerCase().replace(/[^a-z0-9]/g, '-');
                    targetGrid = document.getElementById(`grid-binaan-${defaultSafeNameId}`);
                }

                if (targetGrid) {
                    targetGrid.innerHTML += `
                        <div class="card-asp">
                            ${renderAvatar(m.nama, m.nipp)}
                            <div class="so-role">${escapeHtml(m.jabatan)}</div>
                            <div class="so-name">${escapeHtml(m.nama)}</div>
                            <div class="so-nipp">NIPP. ${escapeHtml(m.nipp)}</div>
                        </div>
                    `;
                }
            });
        }

        // Update Elemen Statistik
        if (document.getElementById('stat-total')) document.getElementById('stat-total').textContent = total;
        if (document.getElementById('stat-kupt')) document.getElementById('stat-kupt').textContent = kuptCount;
        if (document.getElementById('stat-instruktur')) document.getElementById('stat-instruktur').textContent = instrukturCount;
        if (document.getElementById('stat-penyelia')) document.getElementById('stat-penyelia').textContent = penyeliaCount;
        if (document.getElementById('stat-madya')) document.getElementById('stat-madya').textContent = madya;
        if (document.getElementById('stat-muda')) document.getElementById('stat-muda').textContent = muda;
        if (document.getElementById('stat-pertama')) document.getElementById('stat-pertama').textContent = pertama;

    } catch (error) {
        console.error('Gagal memuat struktur organisasi dari Supabase:', error);
    }
}

document.addEventListener('DOMContentLoaded', loadAndRenderStrukturOrganisasi);
// Pasang handler error avatar secara aman tanpa inline JS
document.addEventListener('error', function (e) {
    const target = e.target;
    if (target && target.tagName === 'IMG' && target.classList.contains('so-avatar')) {
        window.handleAvatarLoadError(target, target.alt || '', target.dataset.nipp || '');
    }
}, true);