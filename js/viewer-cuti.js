(function () {
    'use strict';

    const DATA_START_ROW = 6; // Baris pertama data pegawai (1-indexed)
    const DAY_COL_START = 4;  // Kolom E = index 4 (0-based)
    const DAY_COUNT = 31;     // Tanggal 1..31
    const DEFAULT_SHEET_TYPE = 'ASP';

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

    function getMonthLabel(sheetVal) {
        const found = MONTHS.find((m) => m.value === sheetVal);
        return found ? found.label : sheetVal;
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

    async function callReadApi(payload) {
        if (!window.SYSTEM_CONFIG?.GAS_WEBAPP_URL && typeof window.loadDynamicConfig === 'function') {
            await window.loadDynamicConfig();
        }

        const url = window.SYSTEM_CONFIG?.GAS_WEBAPP_URL;
        if (!url) throw new Error('GAS_WEBAPP_URL belum diatur di system_settings.');

        const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify(payload)
        });

        const json = await res.json();
        if (!json.ok) throw new Error(json.error || 'Gagal memuat data spreadsheet.');
        return json;
    }

    function populateMonths() {
        const monthSelect = getEl('monthSelect');
        if (!monthSelect) return;
        monthSelect.innerHTML = MONTHS.map((m) =>
            `<option value="${m.value}">${m.label}</option>`
        ).join('');
    }

    function renderLegend() {
        const legendEl = getEl('legendBar');
        if (!legendEl) return;
        const codes = typeof window.getConfigList === 'function'
            ? window.getConfigList('CUTI_CODES', ['CT', 'ITMB', 'CSK', 'TMS', 'M'])
            : ['CT', 'ITMB', 'CSK', 'TMS', 'M'];

        legendEl.innerHTML = codes.map((c) =>
            `<span class="legend-chip ${codeClass(c)}">${escapeHtml(c)}</span>`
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
                <td class="cell-day ${codeClass(val)}" title="${escapeHtml(r.nama)} - Tgl ${i + 1}: ${escapeHtml(val || 'Kosong')}">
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
        const btnLoad = getEl('btnLoad');
        const activeMonthLabel = getEl('activeMonthLabel');
        if (!monthSelect) return;

        const sheetName = monthSelect.value;
        const monthLabel = getMonthLabel(sheetName);

        sessionStorage.setItem('viewer_cuti_sheet_name', sheetName);

        if (btnLoad) btnLoad.disabled = true;
        const tableBody = getEl('tableBody');
        const statusBar = getEl('statusBar');

        if (btnLoad) btnLoad.disabled = true;
        if (statusBar) statusBar.className = 'status-bar';
        if (tableBody) {
            tableBody.innerHTML = `
                <tr>
                    <td colspan="${4 + DAY_COUNT}">
                        <div class="loading-state">
                            <div class="swirl-loader" aria-hidden="true"></div>
                            <span>Memuat data bulan ${escapeHtml(monthLabel)}...</span>
                        </div>
                    </td>
                </tr>
            `;
        }

        try {
            const json = await callReadApi({
                action: 'read',
                sheetType: DEFAULT_SHEET_TYPE,
                sheetName
            });
            const raw = Array.isArray(json.data) ? json.data : [];

            if (raw.length < DATA_START_ROW) {
                crewRows = [];
                renderTable();
                showStatus(`Data bulan ${monthLabel} belum tersedia.`, 'info');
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
                    no: String(row[0] ?? '').trim(),
                    nama,
                    nipp: String(row[2] ?? '').trim(),
                    jabatan: String(row[3] ?? '').trim(),
                    days
                });
            }

            if (activeMonthLabel) activeMonthLabel.textContent = monthLabel;
            renderTable();
            showStatus(`Berhasil memuat ${crewRows.length} pegawai (${monthLabel}).`, 'ok');
        } catch (err) {
            showStatus(err.message, 'err');
        } finally {
            if (btnLoad) btnLoad.disabled = false;
        }
    }

    document.addEventListener('DOMContentLoaded', async function () {
        getEl('btn-toggle-menu')?.addEventListener('click', () => {
            getEl('app-sidebar')?.classList.toggle('collapsed');
        });
        getEl('btnLoad')?.addEventListener('click', loadMonth);
        getEl('monthSelect')?.addEventListener('change', loadMonth);
        getEl('searchInput')?.addEventListener('input', renderTable);

        populateMonths();

        if (typeof window.loadDynamicConfig === 'function') {
            await window.loadDynamicConfig();
        }

        const cfg = window.SYSTEM_CONFIG || {};
        const upt = cfg.SITE_NAMA_UPT || cfg.instansi_upt || 'UPT CREW KA';
        const badgeEl = getEl('banner-upt-badge');
        if (badgeEl) badgeEl.textContent = upt;
        document.title = `Matriks Cuti • ${upt}`;

        renderLegend();

        const savedMonth = sessionStorage.getItem('viewer_cuti_sheet_name');
        const currentMonthIdx = new Date().getMonth();
        if (savedMonth && MONTHS.some((m) => m.value === savedMonth)) {
            getEl('monthSelect').value = savedMonth;
        } else if (MONTHS[currentMonthIdx]) {
            getEl('monthSelect').value = MONTHS[currentMonthIdx].value;
        }

        const configDot = getEl('configDot');
        const configStatus = getEl('configStatus');
        if (getWebAppUrl()) {
            configDot?.classList.add('ok');
            if (configStatus) configStatus.textContent = 'Terhubung';
            loadMonth();
        } else {
            configDot?.classList.add('err');
            if (configStatus) configStatus.textContent = 'GAS_WEBAPP_URL belum diatur';
        }
    });
})();