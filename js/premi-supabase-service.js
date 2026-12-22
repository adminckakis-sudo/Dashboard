/**
 * js/premi-supabase-service.js
 * Pengganti API_URL Google Apps Script untuk premi.html & edit-premi.html
 * Menggunakan Supabase Client + Edge Function sync-o241
 */
(function () {
  function getClient() {
    // Prioritaskan window.db dari supabase-client.js karena membawa accessToken Firebase
    const client = window.db;
    if (!client || typeof client.from !== "function") {
      throw new Error(
        "window.db belum siap. Pastikan supabase-client.js dimuat sebelum premi-supabase-service.js."
      );
    }
    return client;
  }

  function normKa(val) {
    return String(val || "")
      .trim()
      .toUpperCase()
      .replace(/^KA\s*[:#-]?\s*/i, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function getDuplicateDinasanAlert(rows) {
    const grouped = {};
    (rows || []).forEach((r) => {
      const noDinas = String(r.no_dinasan || "").trim().toUpperCase();
      const pos = String(r.posisi || "").trim().toUpperCase();
      if (!noDinas || pos === "R" || noDinas === "R") return;
      const SEREP_CODES = ["15", "16", "18", "20", "21"];
      if (SEREP_CODES.includes(noDinas)) return;
      if (noDinas.includes("SEREP") || noDinas === "KLB" || noDinas.startsWith("KLB")) return;
      if (noDinas === "LD" || noDinas.startsWith("LD ")) return;
      

      const key = `${r.tanggal}|${noDinas}`;
      if (!grouped[key]) {
        grouped[key] = { tanggal: r.tanggal, no_dinasan: noDinas, mas: [], asmas: [] };
      }
      const label = r.nipp ? `${r.nama} (${r.nipp})` : r.nama;
      if (pos === "ATAS" && label && !grouped[key].mas.includes(label)) {
        grouped[key].mas.push(label);
      } else if (pos === "BAWAH" && label && !grouped[key].asmas.includes(label)) {
        grouped[key].asmas.push(label);
      }
    });

    return Object.values(grouped)
      .filter((g) => g.mas.length > 1 || g.asmas.length > 1)
      .map((g) => ({
        tanggal: g.tanggal,
        no_dinasan: g.no_dinasan,
        jumlah_input: Math.max(g.mas.length, g.asmas.length),
        masinis_list: g.mas,
        asmas_list: g.asmas,
      }));
  }

  async function fetchDinasanByDate(tanggal) {
    const sb = getClient();
    const { data, error } = await sb
      .from("premi_db_dinasan")
      .select("*")
      .eq("tanggal", tanggal)
      .order("id", { ascending: true });
    if (error) throw error;

    return (data || []).map((r) => ({
      id: r.id,
      tanggal: r.tanggal,
      no_dinasan: r.no_dinasan || r.kode_dinasan_ref || "",
      posisi: String(r.posisi || "").toUpperCase(),
      jabatan: String(r.jabatan || "").toUpperCase(),
      nama: r.nama || "",
      nipp: String(r.nipp || "").replace(/\D/g, ""),
      no_ka: r.no_ka || "",
      relasi: r.relasi || "",
      premi_1: Number(r.premi_1) || 0,
      premi_2: Number(r.premi_2) || 0,
      keterangan: r.keterangan || "Sudah Diinput",
      sumber_data: r.sumber_data || "",
      updated_at: r.updated_at || "",
      catatan: r.catatan || "",
      status_edit: r.status_edit || "",
    }));
  }

  function getNextDateIso(tanggalYMD) {
    const [y, m, d] = String(tanggalYMD).split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + 1));
    return dt.toISOString().slice(0, 10);
  }

  function getWibHourFromTimestamp(ts) {
    if (!ts) return -1;
    const dt = new Date(ts);
    if (isNaN(dt.getTime())) return -1;
    const hStr = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Jakarta",
      hour: "2-digit",
      hour12: false,
    }).format(dt);
    return parseInt(hStr, 10);
  }

  function parsePenyeliaString(rawStr) {
    const s = String(rawStr || "").trim();
    if (!s || s === "-") return { nama: "-", nipp: "-" };
    const m = s.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
    if (m) {
      return {
        nama: m[1].trim() || "-",
        nipp: m[2].trim() || "-",
      };
    }
    return { nama: s, nipp: "-" };
  }

  async function fetchPenyeliaByDate(tanggal) {
    const sb = getClient();
    const result = {
      pagi: { nama: "-", nipp: "-" },
      siang: { nama: "-", nipp: "-" },
      malam: { nama: "-", nipp: "-" },
    };

    try {
      const tanggalBesok = getNextDateIso(tanggal);
      const [awalHariIni, akhirHariIni, awalBesok, akhirBesok] = await Promise.all([
        sb
          .from("form_awal_dinas")
          .select("penyelia, dinasan_penyelia, tanggal_manual, waktu_input")
          .eq("tanggal", tanggal)
          .order("tanggal_manual", { ascending: true, nullsFirst: false })
          .order("id", { ascending: true }),
        sb
          .from("form_akhir_dinas")
          .select("penyelia, dinasan_penyelia, tanggal_manual, waktu_input")
          .eq("tanggal", tanggal)
          .order("tanggal_manual", { ascending: true, nullsFirst: false })
          .order("id", { ascending: true }),
        sb
          .from("form_awal_dinas")
          .select("penyelia, dinasan_penyelia, tanggal_manual, waktu_input")
          .eq("tanggal", tanggalBesok)
          .order("tanggal_manual", { ascending: true, nullsFirst: false }),
        sb
          .from("form_akhir_dinas")
          .select("penyelia, dinasan_penyelia, tanggal_manual, waktu_input")
          .eq("tanggal", tanggalBesok)
          .order("tanggal_manual", { ascending: true, nullsFirst: false }),
      ]);

      const rowsHariIni = [...(awalHariIni.data || []), ...(akhirHariIni.data || [])];
      const rowsBesok = [...(awalBesok.data || []), ...(akhirBesok.data || [])];

      // 1. Pagi & Siang dari tanggal hari ini (H); Malam dari H jam 22:00-23:59 WIB
      rowsHariIni.forEach((r) => {
        const shift = String(r.dinasan_penyelia || "").trim().toLowerCase();
        const info = parsePenyeliaString(r.penyelia);
        if (info.nama === "-" && info.nipp === "-") return;

        if (shift.includes("pagi") && result.pagi.nama === "-") {
          result.pagi = info;
        } else if (shift.includes("siang") && result.siang.nama === "-") {
          result.siang = info;
        } else if (shift.includes("malam") && result.malam.nama === "-") {
          const hour = getWibHourFromTimestamp(r.tanggal_manual || r.waktu_input);
          if (hour >= 22 || hour === -1) {
            result.malam = info;
          }
        }
      });

      // 2. Jika Malam belum terisi di H, cari di H+1 jam 00:00-05:59 WIB
      if (result.malam.nama === "-") {
        rowsBesok.forEach((r) => {
          if (result.malam.nama !== "-") return;
          const shift = String(r.dinasan_penyelia || "").trim().toLowerCase();
          if (!shift.includes("malam")) return;

          const hour = getWibHourFromTimestamp(r.tanggal_manual || r.waktu_input);
          if (hour >= 0 && hour < 6) {
            const info = parsePenyeliaString(r.penyelia);
            if (info.nama !== "-" || info.nipp !== "-") {
              result.malam = info;
            }
          }
        });
      }
    } catch (err) {
      console.warn("Gagal memuat penyelia dinas:", err);
    }
    return result;
  }

  async function fetchMasterDinasan(tanggal) {
    const sb = getClient();
    const { data, error } = await sb
      .from("master_template_dinasan")
      .select("*")
      .order("urutan", { ascending: true });
    if (error) throw error;

    // Pilih versi tanggal_aktif terbaru <= tanggal
    const refDate = tanggal || new Date().toISOString().slice(0, 10);
    let activeVer = "0000-00-00";
    (data || []).forEach((r) => {
      const t = r.tanggal_aktif ? String(r.tanggal_aktif).slice(0, 10) : "0000-00-00";
      if (t <= refDate && t > activeVer) activeVer = t;
    });

    return (data || []).filter((r) => {
      const t = r.tanggal_aktif ? String(r.tanggal_aktif).slice(0, 10) : "0000-00-00";
      return t === activeVer;
    });
  }

  async function fetchCrewList() {
    const sb = getClient();
    const { data, error } = await sb
      .from("pegawai")
      .select("nama, nipp, jabatan, kedudukan")
      .or("kedudukan.ilike.%UPT CREW KA KIS%,kedudukan.ilike.%KISARAN%,kedudukan.eq.KIS")
      .order("nama", { ascending: true });
    if (error) {
      console.warn("Gagal mengambil database pegawai:", error);
      return [];
    }
    return (data || []).map((c) => ({
      nama: String(c.nama || "").trim().toUpperCase(),
      nipp: String(c.nipp || "").replace(/\D/g, ""),
      jabatan: String(c.jabatan || "").trim().toUpperCase(),
      kedudukan: String(c.kedudukan || "").trim().toUpperCase(),
    }));
  }

    async function saveDinasanManual(tanggal, items) {
    const sb = getClient();
    const entries = [];

    for (const item of items || []) {
      const noDinas = String(item.no_dinasan || "").trim().toUpperCase();
      if (!noDinas) continue;

      const slots = [
        { pos: "ATAS", jab: "MAS", obj: item.mas },
        { pos: "BAWAH", jab: "ASMAS", obj: item.asmas },
        { pos: "R", jab: "", obj: item.r },
      ];

      for (const slot of slots) {
        if (!slot.obj) continue;
        const c = slot.obj;
        const origNoDinas = String(c._orig_no_dinasan || item._orig_no_dinasan || noDinas).trim().toUpperCase();
        entries.push({
          orig_no_dinasan: origNoDinas,
          orig_posisi: String(c._orig_posisi || slot.pos).trim().toUpperCase(),
          orig_nama: String(c._orig_nama || "").trim().toUpperCase(),
          orig_nipp: String(c._orig_nipp || "").replace(/\D/g, ""),
          no_dinasan: noDinas,
          posisi: slot.pos,
          jabatan: slot.jab,
          nama: String(c.nama || "").trim().toUpperCase(),
          nipp: String(c.nipp || "").replace(/\D/g, ""),
          no_ka: normKa(c.no_ka),
          relasi: String(c.relasi || "").trim().toUpperCase(),
          premi_1: Number(c.premi_1 || c.premi_2) || 0,
          keterangan: item.keterangan || "Sudah Diinput",
          sumber_data: item.is_extra ? "MANUAL_EXTRA" : "MANUAL_WEB",
          catatan: String(c.catatan || "").trim(),
          status_edit: origNoDinas && origNoDinas !== noDinas ? `DIEDIT|ORIG:${origNoDinas}` : "DIEDIT",
        });
      }
    }

    const { data, error } = await sb.rpc("save_premi_dinasan_manual", {
      p_tanggal: tanggal,
      p_entries: entries,
    });
    if (error) throw error;
    return data;
  }

  async function markAllTerkirimByDate(tanggal) {
    const sb = getClient();
    const { data, error } = await sb
      .from("premi_db_dinasan")
      .update({
        keterangan: "Terkirim Ke Payroll",
        updated_at: new Date().toISOString(),
      })
      .eq("tanggal", tanggal)
      .select("id");
    if (error) throw error;

    const count = (data || []).length;
    if (count === 0) {
      return { status: "error", message: `Tidak ditemukan baris dinasan pada tanggal ${tanggal}.` };
    }
    return {
      status: "success",
      message: `Seluruh status premi tanggal ${tanggal} (${count} baris) berhasil diubah menjadi Terkirim Ke Payroll.`,
    };
  }

  async function deleteDinasanRow(payload) {
    const sb = getClient();
    let q = sb
      .from("premi_db_dinasan")
      .delete()
      .eq("tanggal", payload.tanggal)
      .eq("no_dinasan", String(payload.no_dinasan || "").trim().toUpperCase());

    if (payload.jabatan) q = q.eq("jabatan", String(payload.jabatan).trim().toUpperCase());
    if (payload.nama) q = q.eq("nama", String(payload.nama).trim().toUpperCase());

    const { error } = await q;
    if (error) throw error;
    return {
      status: "success",
      message: `Data dinasan ${payload.no_dinasan} berhasil dihapus!`,
    };
  }

  async function syncO241(tanggal) {
    const sb = getClient();
    const headers = {};
    if (window.auth?.currentUser) {
      const idToken = await window.auth.currentUser.getIdToken(false);
      if (idToken) {
        headers.Authorization = `Bearer ${idToken}`;
      }
    }

    const { data, error } = await sb.functions.invoke("sync-o241", {
      body: { tanggal: tanggal || "" },
      headers,
    });
    if (error) throw error;
    return data;
  }

  window.PremiSupabaseService = {
    async getDinasan(tanggal) {
      const [rows, penyelia, master] = await Promise.all([
        fetchDinasanByDate(tanggal),
        fetchPenyeliaByDate(tanggal),
        fetchMasterDinasan(tanggal),
      ]);

      // Buat peta urutan dari master_template_dinasan
      const orderMap = {};
      (master || []).forEach((m, idx) => {
        const kd = String(m.no_dinasan || m.kode_dinasan || "").trim().toUpperCase();
        const urut = m.urutan !== undefined && m.urutan !== "" && !isNaN(Number(m.urutan))
          ? Number(m.urutan)
          : idx + 1;
        if (kd && (orderMap[kd] === undefined || urut < orderMap[kd])) {
          orderMap[kd] = urut;
        }
      });

      const posOrder = (p, j) => {
        const pos = String(p || "").toUpperCase();
        const jab = String(j || "").toUpperCase();
        if (pos === "ATAS" || jab === "MAS") return 1;
        if (pos === "BAWAH" || jab === "ASMAS") return 2;
        return 3;
      };

      const sortedRows = (rows || []).slice().sort((a, b) => {
        const dA = String(a.no_dinasan || "").trim().toUpperCase();
        const dB = String(b.no_dinasan || "").trim().toUpperCase();
        const oA = orderMap[dA] !== undefined ? orderMap[dA] : 99999;
        const oB = orderMap[dB] !== undefined ? orderMap[dB] : 99999;
        if (oA !== oB) return oA - oB;
        if (dA !== dB) return dA.localeCompare(dB);
        return posOrder(a.posisi, a.jabatan) - posOrder(b.posisi, b.jabatan);
      });

      return {
        status: "success",
        tanggal,
        data: sortedRows,
        penyelia,
        unregistered: [],
        duplicates: getDuplicateDinasanAlert(sortedRows),
      };
    },
    async getEditPremiInit(tanggal) {
      const [crew, master, rows] = await Promise.all([
        fetchCrewList(),
        fetchMasterDinasan(tanggal),
        fetchDinasanByDate(tanggal),
      ]);
      const penyeliaR = crew.filter(
        (c) => c.jabatan.includes("PENYELIA DINAS") || c.jabatan.includes("PENYELIA INSTRUKTUR")
      );
      return {
        status: "success",
        tanggal,
        crew: crew.map((c) => ({ nama: c.nama, nipp: c.nipp, jabatan: c.jabatan })),
        penyeliaR,
        masterDinasan: master,
        data: rows,
        unregistered: [],
        duplicates: getDuplicateDinasanAlert(rows),
      };
    },
    getCrewKisaran: async () => ({ status: "success", data: await fetchCrewList() }),
    getPenyeliaRList: async () => {
      const crew = await fetchCrewList();
      return {
        status: "success",
        data: crew.filter(
          (c) => c.jabatan.includes("PENYELIA DINAS") || c.jabatan.includes("PENYELIA INSTRUKTUR")
        ),
      };
    },
    getMasterDinasan: async (tanggal) => ({
      status: "success",
      data: await fetchMasterDinasan(tanggal),
    }),
    saveDinasanManual,
    markAllTerkirimByDate,
    deleteDinasanRow,
    syncO241,
  };
})();
