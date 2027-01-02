(function () {
    'use strict';

    const DATA_START_ROW = 6; // Baris pertama data pegawai (1-indexed)
    const DAY_COL_START = 4;  // Kolom E = index 4 (0-based)
    const DAY_COUNT = 31;     // Tanggal 1..31

    const MONTHS = [
        { value: 'JAN',  label: 'Januari' },
        { value: 'FEB',  label: 'Februari' },
        { value: 'MAR',  label: 'Maret' },
        { value: 'APR',  label: 'April' },
        { value: 'MEI',  label: 'Mei' },
        { value: 'JUNI', label: 'Juni' },
        { value: 'JULI', label: 'Juli' },
        { value: 'AGST', label: 'Agustus' },
        { value: 'SEPT', label: 'September' },
        { value: 'OKT',  label: 'Oktober' },
        { value: 'NOV',  label: 'November' },
        { value: 'DES',  label: 'Desember' }
    ];

    let crewRows = [];

    function getEl(id) {
        return document.getElementById(id);
    }

    function getWebAppUrl() {
        return (window.SYSTEM_CONFIG || {}).GAS_WEBAPP_URL || '';
    }

    function getToken() {
        const inputEl = getEl('tokenInput');
        return (inputEl ? inputEl.value : sessionStorage.getItem('cuti_gas_token') || '').trim();
    }

    function getMonthLabel(sheetVal) {
        const found = MONTHS.find((m) => m.value === sheetVal);
        return found ? found.label : sheetVal;
    }
    function getSheetType() {
        const el = getEl('sheetTypeSelect');
        return el ? String(el.value || 'ASP').toUpperCase() : 'ASP';
    }

    function getSheetTypeLabel(type) {
        return String(type || getSheetType()).toUpperCase() === 'MANAGEMENT'
            ? 'Cuti Management'
            : 'Cuti ASP';
    }

    function escapeHtml(str) {
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function showStatus(msg, type = 'info') {
        const bar = getEl('statusBar');
        if (!bar) return;
        bar.textContent = msg;
        bar.className = `status-bar show ${type}`;
    }

    function codeClass(val) {
        const v = String(val || '').trim().toUpperCase();
        if (!v) return '';
        if (v === 'CT') return 'code-CT';
        if (v === 'ITMB') return 'code-ITMB';
        if (v === 'CSK') return 'code-CSK';
        if (v === 'TMS') return 'code-TMS';
        if (v === 'M') return 'code-M';
        return 'code-OTHER';
    }

    async function callSheetApi(payload) {
        // Tunggu config jika belum selesai dimuat
        if (!window.SYSTEM_CONFIG?.GAS_WEBAPP_URL && typeof window.loadDynamicConfig === 'function') {
            await window.loadDynamicConfig();
        }

        const url = window.SYSTEM_CONFIG?.GAS_WEBAPP_URL;
        if (!url) throw new Error('GAS_WEBAPP_URL belum diatur di system_settings.');

        const user = window.auth?.currentUser;
        if (!user) throw new Error('Sesi login Firebase tidak aktif. Silakan login ulang.');

        const idToken = await user.getIdToken(true);

        const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({
                ...payload,
                idToken
            })
        });

        const json = await res.json();
        if (!json.ok) throw new Error(json.error || 'Gagal mengakses spreadsheet.');
        return json;
    }
    window.callSheetApi = callSheetApi;

    function populateMonths() {
        const monthSelect = getEl('monthSelect');
        if (!monthSelect) return;
        monthSelect.innerHTML = MONTHS.map((m) =>
            `<option value="${m.value}">${m.label}</option>`
        ).join('');
    }

    function populateCutiCodes() {
        const codeSelect = getEl('codeSelect');
        if (!codeSelect) return;
        const codes = typeof window.getConfigList === 'function'
            ? window.getConfigList('CUTI_CODES', ['CT', 'ITMB', 'CSK', 'TMS', 'M'])
            : ['CT', 'ITMB', 'CSK', 'TMS', 'M'];

        codeSelect.innerHTML = codes.map((c) =>
            `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`
        ).join('') + `<option value="">Kosongkan (Hapus Status)</option>`;
    }

    function populateCrewSelect() {
        const crewSelect = getEl('crewSelect');
        if (!crewSelect) return;
        crewSelect.innerHTML = crewRows.map((r) =>
            `<option value="${r.sheetRow}">${escapeHtml(r.nama)} (${escapeHtml(r.nipp)}) &mdash; ${escapeHtml(r.jabatan)}</option>`
        ).join('');
    }

    function renderTable() {
        const searchInput = getEl('searchInput');
        const metaCount = getEl('metaCount');
        const tableHead = getEl('tableHead');
        const tableBody = getEl('tableBody');
        if (!tableHead || !tableBody) return;

        const kw = (searchInput ? searchInput.value : '').trim().toLowerCase();
        const filtered = kw
            ? crewRows.filter((r) =>
                r.nama.toLowerCase().includes(kw) ||
                r.nipp.toLowerCase().includes(kw) ||
                r.jabatan.toLowerCase().includes(kw)
            )
            : crewRows;

        if (metaCount) metaCount.textContent = `${filtered.length} dari ${crewRows.length} pegawai`;

        const dayHeaders = Array.from({ length: DAY_COUNT }, (_, i) =>
            `<th class="tabular-nums">${i + 1}</th>`
        ).join('');

        tableHead.innerHTML = `
            <tr>
                <th>NO</th>
                <th class="col-nama">NAMA</th>
                <th>NIPP</th>
                <th>JABATAN</th>
                ${dayHeaders}
            </tr>
        `;

        if (filtered.length === 0) {
            tableBody.innerHTML = `<tr><td colspan="${4 + DAY_COUNT}" class="empty-state">Tidak ada pegawai yang cocok.</td></tr>`;
            return;
        }

        tableBody.innerHTML = filtered.map((r) => {
            const dayCells = r.days.map((val, i) => `
                <td class="cell-day ${codeClass(val)}" data-row="${r.sheetRow}" data-day="${i + 1}" title="${escapeHtml(r.nama)} - Tgl ${i + 1}">
                    ${escapeHtml(val)}
                </td>
            `).join('');

            return `
                <tr>
                    <td class="col-no tabular-nums">${escapeHtml(r.no)}</td>
                    <td class="col-nama">${escapeHtml(r.nama)}</td>
                    <td class="col-nipp tabular-nums">${escapeHtml(r.nipp)}</td>
                    <td class="col-jabatan">${escapeHtml(r.jabatan)}</td>
                    ${dayCells}
                </tr>
            `;
        }).join('');
    }

    async function loadMonth() {
        const monthSelect = getEl('monthSelect');
        const tokenInput = getEl('tokenInput');
        const btnLoad = getEl('btnLoad');
        const inputCard = getEl('inputCard');
        const activeMonthLabel = getEl('activeMonthLabel');
        if (!monthSelect) return;

        const sheetType = getSheetType();
        const sheetTypeLabel = getSheetTypeLabel(sheetType);
        const sheetName = monthSelect.value;
        const monthLabel = getMonthLabel(sheetName);

        sessionStorage.setItem('cuti_sheet_type', sheetType);
        sessionStorage.setItem('cuti_sheet_name', sheetName);
        if (tokenInput && tokenInput.value.trim()) {
            sessionStorage.setItem('cuti_gas_token', tokenInput.value.trim());
        }

        if (btnLoad) btnLoad.disabled = true;
        showStatus(`Memuat data ${sheetTypeLabel} bulan ${monthLabel}...`, 'info');

        try {
            const json = await callSheetApi({ action: 'read', sheetType, sheetName });
            const raw = Array.isArray(json.data) ? json.data : [];

            if (raw.length < DATA_START_ROW) {
                crewRows = [];
                inputCard?.classList.add('hidden');
                renderTable();
                showStatus(`Tab ${sheetTypeLabel} bulan ${monthLabel} belum memiliki data pegawai.`, 'info');
                return;
            }

            crewRows = [];
            for (let i = DATA_START_ROW - 1; i < raw.length; i++) {
                const row = raw[i] || [];
                const nama = String(row[1] ?? '').trim();
                if (!nama) continue;

                const days = [];
                for (let d = 0; d < DAY_COUNT; d++) {
                    days.push(String(row[DAY_COL_START + d] ?? '').trim());
                }

                crewRows.push({
                    sheetRow: i + 1,
                    no: String(row[0] ?? '').trim(),
                    nama,
                    nipp: String(row[2] ?? '').trim(),
                    jabatan: String(row[3] ?? '').trim(),
                    days
                });
            }

            if (activeMonthLabel) activeMonthLabel.textContent = `${sheetTypeLabel} — ${monthLabel}`;
            populateCrewSelect();
            renderTable();
            inputCard?.classList.remove('hidden');
            showStatus(`Berhasil memuat ${crewRows.length} pegawai ${sheetTypeLabel} (${monthLabel}).`, 'ok');
        } catch (err) {
            showStatus(err.message, 'err');
        } finally {
            if (btnLoad) btnLoad.disabled = false;
        }
    }
    async function handleSaveCuti(e) {
        e.preventDefault();
        const sheetType = getSheetType();
        const sheetTypeLabel = getSheetTypeLabel(sheetType);
        const sheetName = getEl('monthSelect').value;
        const monthLabel = getMonthLabel(sheetName);
        const sheetRow = parseInt(getEl('crewSelect').value, 10);
        const startDay = parseInt(getEl('dayStart').value, 10);
        const endDay = parseInt(getEl('dayEnd').value, 10);
        const value = getEl('codeSelect').value;
        const btnSave = getEl('btnSave');

        if (!sheetRow || startDay < 1 || endDay > 31 || startDay > endDay) {
            showStatus('Rentang tanggal tidak valid (pastikan Dari ≤ Sampai, antara 1–31).', 'err');
            return;
        }

        const startCol = DAY_COL_START + startDay; // 1-indexed (E = 5)
        const numCols = endDay - startDay + 1;

        if (btnSave) btnSave.disabled = true;
        try {
            showStatus(`Menyimpan status "${value || 'KOSONG'}" ${sheetTypeLabel} (${startDay}–${endDay} ${monthLabel})...`, 'info');
            await callSheetApi({
                action: 'updateCell',
                sheetType,
                sheetName,
                row: sheetRow,
                startCol,
                numCols,
                value
            });
            await loadMonth();
            showStatus(`Berhasil diperbarui (${startDay}–${endDay} ${monthLabel}).`, 'ok');
        } catch (err) {
            showStatus(err.message, 'err');
        } finally {
            if (btnSave) btnSave.disabled = false;
        }
    }

    window.initInputCutiPage = async function () {
        if (window.__inputCutiInitialized) return;
        window.__inputCutiInitialized = true;

        getEl('btn-toggle-menu')?.addEventListener('click', () => {
            getEl('app-sidebar')?.classList.toggle('collapsed');
        });
        getEl('btnLoad')?.addEventListener('click', loadMonth);
        getEl('searchInput')?.addEventListener('input', renderTable);
        getEl('cutiForm')?.addEventListener('submit', handleSaveCuti);
        getEl('sheetTypeSelect')?.addEventListener('change', () => {
            const typeLabel = getSheetTypeLabel();
            const cfg = window.SYSTEM_CONFIG || {};
            const upt = cfg.SITE_NAMA_UPT || cfg.instansi_upt || 'UPT Crew KA';
            const pageTitle = getEl('pageTitle');
            if (pageTitle) pageTitle.textContent = `Input ${typeLabel} • ${upt}`;
            document.title = `Input ${typeLabel} • ${upt}`;

            // Muat ulang otomatis sesuai jenis cuti & bulan yang sedang dipilih
            if (crewRows.length > 0 || getEl('activeMonthLabel')?.textContent !== '-') {
                loadMonth();
            }
        });

        getEl('tableBody')?.addEventListener('click', (e) => {
            const cell = e.target.closest('td.cell-day');
            if (!cell) return;
            getEl('crewSelect').value = cell.dataset.row;
            getEl('dayStart').value = cell.dataset.day;
            getEl('dayEnd').value = cell.dataset.day;
            getEl('inputCard')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        });

        populateMonths();

        if (typeof window.loadDynamicConfig === 'function') {
            await window.loadDynamicConfig();
        }

        const cfg = window.SYSTEM_CONFIG || {};
        const upt = cfg.SITE_NAMA_UPT || cfg.instansi_upt || 'UPT Crew KA';
        document.title = `Input Status Cuti • ${upt}`;
        const pageTitle = getEl('pageTitle');
        if (pageTitle) pageTitle.textContent = `Input Status Cuti • ${upt}`;

        populateCutiCodes();

        const savedSheet = sessionStorage.getItem('cuti_sheet_name');
        const savedType = sessionStorage.getItem('cuti_sheet_type');
        if (savedType && ['ASP', 'MANAGEMENT'].includes(savedType) && getEl('sheetTypeSelect')) {
            getEl('sheetTypeSelect').value = savedType;
        }
        const savedToken = sessionStorage.getItem('cuti_gas_token');
        if (savedSheet && MONTHS.some((m) => m.value === savedSheet)) {
            getEl('monthSelect').value = savedSheet;
        }
        if (savedToken && getEl('tokenInput')) {
            getEl('tokenInput').value = savedToken;
        }

        const configDot = getEl('configDot');
        const configStatus = getEl('configStatus');
        if (getWebAppUrl()) {
            configDot?.classList.add('ok');
            if (configStatus) configStatus.textContent = 'Terhubung ke system_settings';
        } else {
            configDot?.classList.add('err');
            if (configStatus) configStatus.textContent = 'GAS_WEBAPP_URL belum diatur';
        }
    };
    
})();