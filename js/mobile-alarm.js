(function () {
  const STORAGE_NIPP_KEY = "user_nipp_pengingat";
  const NOTIF_CHANNEL_ID = "dinasan_h1_channel";

  function cleanNipp(val) {
    return String(val || "").replace(/\D/g, "").trim();
  }

  function isNativeAndroid() {
    return Boolean(window.Capacitor && typeof window.Capacitor.isNativePlatform === "function" && window.Capacitor.isNativePlatform());
  }

  function getLocalNotificationsPlugin() {
    return window.Capacitor?.Plugins?.LocalNotifications || null;
  }

  function parseStartDate(tanggalStr, jamStr) {
    const [y, m, d] = String(tanggalStr || "").split("-").map(Number);
    const [hh, mm] = String(jamStr || "00:00").replace(".", ":").split(":").map(Number);
    if (!y || !m || !d) return null;
    return new Date(y, m - 1, d, hh || 0, mm || 0, 0);
  }

  function getSavedNipp() {
    return cleanNipp(localStorage.getItem(STORAGE_NIPP_KEY));
  }

  function ensureNippForApp() {
    let nipp = getSavedNipp();
    if (!nipp && isNativeAndroid()) {
      const input = window.prompt("Masukkan NIPP Anda untuk mengaktifkan pengingat dinasan H-1 jam:");
      nipp = cleanNipp(input);
      if (nipp) localStorage.setItem(STORAGE_NIPP_KEY, nipp);
    }
    return nipp;
  }

  async function ensurePermissionAndChannel(LocalNotifications) {
    const perm = await LocalNotifications.requestPermissions();
    if (perm.display !== "granted") return false;

    await LocalNotifications.createChannel({
      id: NOTIF_CHANNEL_ID,
      name: "Pengingat Dinasan H-1 Jam",
      description: "Alarm otomatis 1 jam sebelum jam masuk dinas",
      importance: 5, // HIGH / heads-up
      visibility: 1, // PUBLIC
      vibration: true
    });
    return true;
  }

  async function syncMobileAlarmFromSchedule(records) {
    if (!isNativeAndroid()) return { ok: true, scheduled: 0, mode: "web" };

    const LocalNotifications = getLocalNotificationsPlugin();
    if (!LocalNotifications) return { ok: false, scheduled: 0, error: "Plugin LocalNotifications tidak tersedia" };

    const nipp = ensureNippForApp();
    if (!nipp) return { ok: false, scheduled: 0, error: "NIPP belum diisi" };

    const granted = await ensurePermissionAndChannel(LocalNotifications);
    if (!granted) return { ok: false, scheduled: 0, error: "Izin notifikasi ditolak" };

    // Batalkan alarm lama yang tersimpan agar tidak duplikat
    const pending = await LocalNotifications.getPending();
    if (pending?.notifications?.length) {
      await LocalNotifications.cancel({
        notifications: pending.notifications.map((n) => ({ id: n.id }))
      });
    }

    const nowMs = Date.now();
    const toSchedule = [];
    let notifId = 1001;

    (Array.isArray(records) ? records : []).forEach((r) => {
      const isMatch = cleanNipp(r.masinis_nipp) === nipp || cleanNipp(r.asisten_nipp) === nipp;
      const isLibur = String(r.kode_dinasan || "").toUpperCase().includes("LIBUR");
      const kat = String(r.kategori || "").toUpperCase();
      const isNonDinas = kat.includes("CUTI") || kat.includes("DIKLAT") || kat.includes("CSK");
      if (!isMatch || isLibur || isNonDinas || !r.tanggal || !r.mulai_dinas) return;

      const start = parseStartDate(r.tanggal, r.mulai_dinas);
      if (!start) return;

      const triggerAt = new Date(start.getTime() - 60 * 60 * 1000); // H-1 jam
      if (triggerAt.getTime() <= nowMs) return;

      const jamText = String(r.mulai_dinas).replace(".", ":");
      const kode = r.kode_dinasan || r.nomor_ka || "Awak KA";

      toSchedule.push({
        id: notifId++,
        title: `Pengingat Dinas: ${kode}`,
        body: `1 jam lagi masuk dinas pukul ${jamText} WIB (NIPP ${nipp}).`,
        channelId: NOTIF_CHANNEL_ID,
        schedule: { at: triggerAt, allowWhileIdle: true },
        extra: { tanggal: r.tanggal, kode, nipp }
      });
    });

    if (toSchedule.length > 0) {
      await LocalNotifications.schedule({ notifications: toSchedule });
    }

    return { ok: true, scheduled: toSchedule.length, mode: "android" };
  }

  window.MobileAlarm = {
    getSavedNipp,
    syncMobileAlarmFromSchedule
  };
})();