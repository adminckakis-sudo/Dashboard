(function () {
  const STORAGE_KEY = 'kai_alarm_nipp';
  const ALARM_ID_BASE = 2000;
  const MAX_ALARM_SLOTS = 20;

  function getPlugin() {
    return window.Capacitor &&
      window.Capacitor.isNativePlatform &&
      window.Capacitor.isNativePlatform() &&
      window.Capacitor.Plugins &&
      window.Capacitor.Plugins.LocalNotifications
      ? window.Capacitor.Plugins.LocalNotifications
      : null;
  }

  function cleanText(val, maxLen = 60) {
    return String(val ?? '')
      .replace(/[\r\n\t<>]/g, ' ')
      .trim()
      .slice(0, maxLen);
  }

  function isValidNipp(nipp) {
    return /^\d{4,18}$/.test(String(nipp || '').trim());
  }

  function getSavedNipp() {
    const val = localStorage.getItem(STORAGE_KEY) || '';
    return isValidNipp(val) ? val : '';
  }

  function setSavedNipp(rawNipp) {
    const nipp = String(rawNipp || '').trim();
    if (!nipp) {
      localStorage.removeItem(STORAGE_KEY);
      return '';
    }
    if (!isValidNipp(nipp)) {
      throw new Error('NIPP harus berupa angka (4–18 digit).');
    }
    localStorage.setItem(STORAGE_KEY, nipp);
    return nipp;
  }

  // Mendukung format jam "HH:mm", "HH.mm", atau "HH:mm:ss"
  function parseAlarmTime(tanggalStr, jamStr) {
    const tMatch = String(tanggalStr || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
    const jMatch = String(jamStr || '').trim().match(/^(\d{1,2})[:.](\d{2})/);
    if (!tMatch || !jMatch) return null;

    const year = Number(tMatch[1]);
    const month = Number(tMatch[2]) - 1;
    const day = Number(tMatch[3]);
    const hour = Number(jMatch[1]);
    const minute = Number(jMatch[2]);

    if (hour > 23 || minute > 59) return null;

    const start = new Date(year, month, day, hour, minute, 0, 0);
    if (Number.isNaN(start.getTime())) return null;

    // H-2 jam sebelum mulai_dinas
    return new Date(start.getTime() - 2 * 60 * 60 * 1000);
  }

  async function ensurePermission(plugin) {
    const status = await plugin.checkPermissions();
    if (status.display === 'granted') return true;
    const req = await plugin.requestPermissions();
    return req.display === 'granted';
  }

  async function clearPreviousAlarms(plugin) {
    const ids = Array.from({ length: MAX_ALARM_SLOTS }, (_, i) => ({
      id: ALARM_ID_BASE + i
    }));
    await plugin.cancel({ notifications: ids });
  }

  // Cocokkan NIPP pada tabel jadwal_dinasan_harian / jadwal_dinasan / jadwal_dinasan_published
  function matchRole(row, nipp) {
    if (!row || typeof row !== 'object') return null;
    if (String(row.masinis_nipp || '').trim() === nipp) return 'Masinis';
    if (String(row.asisten_nipp || '').trim() === nipp) return 'Asisten Masinis';
    if (String(row.nipp || '').trim() === nipp) return 'Awak KA';
    return null;
  }

  async function syncMobileAlarmFromSchedule(rows) {
    const plugin = getPlugin();
    if (!plugin) return { ok: false, reason: 'not-native' };

    const nipp = getSavedNipp();
    if (!nipp) return { ok: false, reason: 'nipp-not-set' };

    const allowed = await ensurePermission(plugin);
    if (!allowed) return { ok: false, reason: 'permission-denied' };

    await clearPreviousAlarms(plugin);

    const now = Date.now();
    const notifications = [];

    for (const row of Array.isArray(rows) ? rows : []) {
      if (notifications.length >= MAX_ALARM_SLOTS) break;

      const role = matchRole(row, nipp);
      if (!role) continue;

      // Skip jika status dinas dibatalkan/kosong
      const status = String(row.status || '').toUpperCase();
      if (status === 'BATAL' || status === 'LIBUR') continue;

      const alarmDate = parseAlarmTime(row.tanggal, row.mulai_dinas);
      if (!alarmDate || alarmDate.getTime() <= now) continue;

      const kode = cleanText(row.kode_dinasan || '', 20);
      const ka = cleanText(row.nomor_ka || '', 20);
      const lintas = cleanText(row.lintas || '', 30);
      const jam = cleanText(row.mulai_dinas || '', 10);

      const detail = [kode, ka ? `KA ${ka}` : '', lintas].filter(Boolean).join(' • ') || 'Dinas KA';

      notifications.push({
        id: ALARM_ID_BASE + notifications.length,
        title: `Pengingat Dinas ${role} (${jam})`,
        body: `2 jam lagi: ${detail}`,
        schedule: { at: alarmDate, allowWhileIdle: true }
      });
    }

    if (notifications.length > 0) {
      await plugin.schedule({ notifications });
    }
    return { ok: true, scheduled: notifications.length };
  }

  async function testAlarm10Seconds() {
    const plugin = getPlugin();
    if (!plugin) return { ok: false, reason: 'not-native' };
    const allowed = await ensurePermission(plugin);
    if (!allowed) return { ok: false, reason: 'permission-denied' };

    await plugin.schedule({
      notifications: [
        {
          id: ALARM_ID_BASE + 99,
          title: 'Test Alarm Dinasan',
          body: 'Notifikasi lokal Capacitor berhasil berjalan di Xiaomi 14.',
          schedule: { at: new Date(Date.now() + 10000), allowWhileIdle: true }
        }
      ]
    });
    return { ok: true };
  }

  window.MobileAlarm = {
    getSavedNipp,
    setSavedNipp,
    syncMobileAlarmFromSchedule,
    testAlarm10Seconds
  };
})();