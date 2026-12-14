const { test, expect } = require('@playwright/test');

test.describe('Audit Pengujian Modul Sertifikasi & Progress Pengajuan - UPT Crew KA Kisaran', () => {

  // Suntikkan inisialisasi penyimpanan lokal di awal setiap tes
  test.beforeEach(async ({ page }) => {
    await page.goto('http://127.0.0.1:5500/sertifikasi/dashboard-sertifikasi.html');
    await page.evaluate(() => {
      localStorage.setItem("lastActiveTime", Date.now().toString());
    });
  });

  test('1. Uji Halaman Dashboard Sertifikasi (dashboard-sertifikasi.html)', async ({ page }) => {
    await page.goto('http://127.0.0.1:5500/sertifikasi/dashboard-sertifikasi.html', { waitUntil: 'domcontentloaded' });

    // Verifikasi banner judul utama termuat
    await expect(page.locator('.banner-title')).toContainText('DASHBOARD MONITORING SERTIFIKASI');

    // Verifikasi widget KPI/statistik utama muncul
    const statTotal = page.locator('#stat-total');
    await expect(statTotal).toBeVisible();

    // Uji kotak pencarian / filter tingkat sertifikasi
    const searchInput = page.locator('#searchInput');
    await expect(searchInput).toBeVisible();
    await searchInput.fill('Masinis');

    // Uji filter dropdown tingkat
    const filterTingkat = page.locator('#filterTingkat');
    await filterTingkat.selectOption('Madya');
  });

  test('2. Uji Interaksi Modal Detail & Filter Status', async ({ page }) => {
    await page.goto('http://127.0.0.1:5500/sertifikasi/dashboard-sertifikasi.html', { waitUntil: 'domcontentloaded' });

    // Klik widget kartu "Status Aktif" untuk membuka modal detail
    const cardAktif = page.locator('.widget-card.widget-cert-aktif');
    await expect(cardAktif).toBeVisible();
    await cardAktif.click();

    // Verifikasi modal detail muncul
    const detailModal = page.locator('#detailModal');
    await expect(detailModal).toBeVisible();

    // Uji ketik pencarian di dalam modal
    const modalSearch = page.locator('#modalSearchInput');
    await modalSearch.fill('51128');

    // Tutup modal
    await page.click('#detailModal .btn-secondary');
    await expect(detailModal).not.toBeVisible();
  });

  test('3. Uji Halaman Progress Pengajuan (progress-pengajuan.html)', async ({ page }) => {
    await page.goto('http://127.0.0.1:5500/sertifikasi/progress-pengajuan.html', { waitUntil: 'domcontentloaded' });

    // Verifikasi judul bagian progress pengajuan
    await expect(page.locator('.section-title')).toHaveText('Progress Pengajuan Sertifikasi');

    // Verifikasi tombol edit data tersedia
    const btnEdit = page.locator('.btn-edit');
    await expect(btnEdit).toBeVisible();
    await expect(btnEdit).toHaveAttribute('href', '../admin/edit-pengajuan.html');

    // Verifikasi tabel progress perpanjangan dan pengajuan baru termuat
    await expect(page.locator('#count-perpanjangan')).toBeVisible();
    await expect(page.locator('#count-pengajuan-baru')).toBeVisible();
  });

});