(function () {
  const KEDUDUKAN_KIS = "UPT CREW KA KIS";

  function getClient() {
    const client = window.supabaseClient || window.db;
    if (!client) {
      throw new Error("Mode offline (Klien Supabase (window.db / window.supabaseClient) belum siap.)");
    }
    return client;
  }

  /**
   * 1. Ambil daftar pegawai KHUSUS kedudukan UPT CREW KA KIS yang aktif
   */
    async function fetchPegawaiKisaran() {
    const sb = getClient();
    const { data, error } = await sb
      .from("pegawai")
      .select("nipp, nama, jabatan, kelompok, kedudukan, status_aktif")
      .eq("kedudukan", "KIS")
      .eq("status_aktif", true)
      .order("nama", { ascending: true });

    if (error) throw error;
    return (data || []).map(p => ({
      nipp: String(p.nipp || "").trim(),
      nama: String(p.nama || "").trim().toUpperCase(),
      jabatan: String(p.jabatan || "").trim().toUpperCase(),
      kelompok: String(p.kelompok || "").trim().toUpperCase(),
      kedudukan: String(p.kedudukan || "KIS").trim().toUpperCase()
    }));
  }

  /**
   * 2. Ambil seluruh data Pola Dinasan Master
   */
  async function fetchPolaMasterAll() {
    const sb = getClient();
    const { data, error } = await sb
      .from("pola_dinasan_master")
      .select("*")
      .order("berlaku_mulai", { ascending: false })
      .order("urutan_tampil", { ascending: true })
      .order("urutan_leg", { ascending: true });

    if (error) throw error;
    return data || [];
  }

/**
   * 3. Simpan batch Pola Dinasan Master untuk tanggal berlaku_mulai tertentu
   */
  async function savePolaMasterBatch({ berlaku_mulai, groups, actor_email }) {
    const sb = getClient();
    if (!berlaku_mulai) throw new Error("Tanggal berlaku_mulai wajib diisi.");

    const rowsToInsert = [];
    (groups || []).forEach((g, gIdx) => {
      const urutanTampil = Number(g.urutan_tampil) || (gIdx + 1);
      const kodeDinasan = String(g.kode_dinasan || "").trim().toUpperCase();
      const legs = Array.isArray(g.legs) && g.legs.length > 0 ? g.legs : [{}];

      legs.forEach((leg, lIdx) => {
        rowsToInsert.push({
          urutan_tampil: urutanTampil,
          kode_dinasan: kodeDinasan,
          urutan_leg: Number(leg.urutan_leg) || (lIdx + 1),
          nomor_ka: String(leg.nomor_ka || "").trim().toUpperCase(),
          lintas: String(leg.lintas || "").trim().toUpperCase(),
          mulai_dinas: String(leg.mulai_dinas || "").trim(),
          habis_dinas: String(leg.habis_dinas || "").trim()
        });
      });
    });

    const { data, error } = await sb.rpc("replace_pola_dinasan_master", {
      p_berlaku_mulai: berlaku_mulai,
      p_rows: rowsToInsert,
      p_actor: actor_email || "admin"
    });
    if (error) throw error;

    return data || { status: "ok", count: rowsToInsert.length };
  }
  /**
   * 3b. Hapus seluruh Pola Dinasan Master berdasarkan tanggal berlaku_mulai
   */
  async function deletePolaMasterByDate(berlakuMulaiKey) {
    const sb = getClient();
    const key = String(berlakuMulaiKey || "").trim();
    if (!key) throw new Error("Tanggal berlaku_mulai tidak valid.");

    let query = sb
      .from("pola_dinasan_master")
      .delete({ count: "exact" });

    if (key === "TANPA_TANGGAL") {
      query = query.or("berlaku_mulai.is.null,berlaku_mulai.eq.");
    } else {
      query = query.eq("berlaku_mulai", key);
    }

    const { count, error } = await query;
    if (error) throw error;
    return { status: "ok", deleted_rows: count || 0 };
  }

  /**
   * 3c. Ambil Referensi Database Dinasan ASP / O.20 dari pola_dinasan_master
   */
  /**
   * 3c. Ambil Referensi Database Dinasan ASP / O.20 dari database_dinasan_asp
   */
  async function fetchDatabaseDinasanAsp() {
    const sb = getClient();
    const { data, error } = await sb
      .from("database_dinasan_asp")
      .select("*")
      .order("kode_dinasan", { ascending: true })
      .order("urutan_leg", { ascending: true });

    if (error) throw error;
    return data || [];
  }

/**
   * 3d. Simpan / Update Referensi Database Dinasan ASP / O.20 ke database_dinasan_asp per kode_dinasan
   */
  async function saveDatabaseDinasanAsp({ kode_dinasan, tanggal_aktif, legs, actor_email }) {
    const sb = getClient();
    const kode = String(kode_dinasan || "").trim().toUpperCase();
    if (!kode) throw new Error("Kode dinasan wajib diisi.");

    const rowsToInsert = (legs || []).map((leg, idx) => ({
      urutan_leg: Number(leg.urutan_leg) || (idx + 1),
      nomor_ka: String(leg.nomor_ka || "").trim().toUpperCase(),
      lintas: String(leg.lintas || "").trim().toUpperCase(),
      mulai_dinas: String(leg.mulai_dinas || "").trim(),
      habis_dinas: String(leg.habis_dinas || "").trim()
    }));

    const { data, error } = await sb.rpc("replace_database_dinasan_asp", {
      p_kode_dinasan: kode,
      p_tanggal_aktif: tanggal_aktif || null,
      p_legs: rowsToInsert,
      p_actor: actor_email || "admin"
    });
    if (error) throw error;

    return data || { status: "ok", count: rowsToInsert.length };
  }
  /**
   * 4. Ambil Draft Jadwal Dinasan berdasarkan periode 'YYYY-MM'
   */
  async function loadJadwalDraft(periode) {
    const sb = getClient();
    const { data, error } = await sb
      .from("jadwal_dinasan_draft")
      .select("*")
      .eq("periode", periode)
      .maybeSingle();

    if (error) throw error;
    return data;
  }

  /**
   * 5. Simpan Draft Jadwal Dinasan ke Supabase
   */
  async function saveJadwalDraft({ periode, payload, actor_email, status }) {
    const sb = getClient();
    const record = {
      periode,
      payload,
      updated_by: actor_email || "admin",
      updated_at: new Date().toISOString()
    };
    if (status) record.status = status;

    const { data, error } = await sb
      .from("jadwal_dinasan_draft")
      .upsert(record, { onConflict: "periode" })
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  /**
   * 6. Publish Jadwal Dinasan (simpan ke jadwal_dinasan_published + update status draft + sync jadwal_harian)
   */
  async function publishJadwalBulanan({ periode, draftPayload, publishedRows, actor_email }) {
    const sb = getClient();
    const nowIso = new Date().toISOString();

    await saveJadwalDraft({
      periode,
      payload: draftPayload,
      actor_email,
      status: "PUBLISHED"
    });

    await sb
      .from("jadwal_dinasan_draft")
      .update({ published_at: nowIso })
      .eq("periode", periode);

    const { error: delErr } = await sb
      .from("jadwal_dinasan_published")
      .delete()
      .eq("periode", periode);
    if (delErr) throw delErr;

    if (Array.isArray(publishedRows) && publishedRows.length > 0) {
      const cleanRows = publishedRows.map(r => ({
        periode,
        tanggal: r.tanggal,
        nipp: String(r.nipp || "").trim(),
        nama: String(r.nama || "").trim().toUpperCase(),
        jabatan: String(r.jabatan || "").trim().toUpperCase(),
        kelompok: String(r.kelompok || "").trim().toUpperCase(),
        kedudukan: KEDUDUKAN_KIS,
        urutan_crew: Number(r.urutan_crew) || 0,
        kode_dinasan: String(r.kode_dinasan || "").trim().toUpperCase(),
        nomor_ka: String(r.nomor_ka || "").trim().toUpperCase(),
        lintas: String(r.lintas || "").trim().toUpperCase(),
        mulai_dinas: String(r.mulai_dinas || "").trim(),
        habis_dinas: String(r.habis_dinas || "").trim(),
        catatan: String(r.catatan || "").trim(),
        updated_at: nowIso
      }));

      const CHUNK = 500;
      for (let i = 0; i < cleanRows.length; i += CHUNK) {
        const slice = cleanRows.slice(i, i + CHUNK);
        const { error: insErr } = await sb
          .from("jadwal_dinasan_published")
          .upsert(slice, { onConflict: "tanggal,nipp" });
        if (insErr) throw insErr;
      }

      try {
        const harianRows = cleanRows
          .filter(r => r.nipp && r.tanggal)
          .map(r => ({
            nipp: r.nipp,
            tanggal: r.tanggal,
            kode_program: r.kode_dinasan || null,
            kode_real: r.kode_dinasan || null,
            catatan: r.catatan || null,
            updated_at: nowIso
          }));
        for (let i = 0; i < harianRows.length; i += CHUNK) {
          await sb
            .from("jadwal_harian")
            .upsert(harianRows.slice(i, i + CHUNK), { onConflict: "nipp,tanggal" });
        }
      } catch (syncErr) {
        console.warn("Opsional sync jadwal_harian dilewati:", syncErr.message);
      }
    }

    return { status: "ok", published_at: nowIso };
  }

  /**
   * 7. Tarik Kembali Publikasi (Unpublish)
   */
  async function unpublishJadwalBulanan({ periode, actor_email }) {
    const sb = getClient();
    const { error: delErr } = await sb
      .from("jadwal_dinasan_published")
      .delete()
      .eq("periode", periode);
    if (delErr) throw delErr;

    const { error: updErr } = await sb
      .from("jadwal_dinasan_draft")
      .update({
        status: "DRAFT",
        published_at: null,
        updated_by: actor_email || "admin",
        updated_at: new Date().toISOString()
      })
      .eq("periode", periode);
    if (updErr) throw updErr;

    return { status: "ok" };
  }

  /**
   * 8. Ambil Jadwal Published untuk halaman Viewer (Publik)
   */
  async function fetchPublishedByPeriode(periode) {
    const sb = getClient();
    const { data, error } = await sb
      .from("jadwal_dinasan_published")
      .select("*")
      .eq("periode", periode)
      .order("urutan_crew", { ascending: true })
      .order("tanggal", { ascending: true });

    if (error) throw error;
    return data || [];
  }

  async function fetchPublishedByTanggal(tanggalIso) {
    const sb = getClient();
    const { data, error } = await sb
      .from("jadwal_dinasan_published")
      .select("*")
      .eq("tanggal", tanggalIso)
      .order("urutan_crew", { ascending: true });

    if (error) throw error;
    return data || [];
  }

/**
   * 9. Ambil Master Dinasan untuk tanggal tertentu (memakai tabel pola_dinasan_master)
   */
  async function fetchPolaMasterByDate(targetDateIso) {
    const [allRows, aspRows] = await Promise.all([
      fetchPolaMasterAll(),
      fetchDatabaseDinasanAsp()
    ]);

    const aspStatusMap = new Map();
    (aspRows || []).forEach(a => {
      const k = String(a.kode_dinasan || "").trim().toUpperCase();
      if (k && a.status_ka) {
        aspStatusMap.set(k, String(a.status_ka).trim().toUpperCase());
      }
    });

    const isValidIso = (d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d || "").trim());
    const activeRows = allRows.filter(r => String(r.status_ka || "JALAN").toUpperCase() !== "DIHAPUS");
    const activeBatchDate = activeRows
      .filter(i => isValidIso(i.berlaku_mulai) && (!targetDateIso || i.berlaku_mulai <= targetDateIso))
      .reduce((maxD, i) => (i.berlaku_mulai > maxD ? i.berlaku_mulai : maxD), "");

    return activeRows
      .filter(item => {
        if (targetDateIso && isValidIso(item.berlaku_mulai) && item.berlaku_mulai > targetDateIso) return false;
        if (activeBatchDate && isValidIso(item.berlaku_mulai) && item.berlaku_mulai < activeBatchDate) return false;
        return true;
      })
      .map(r => {
        const kode = String(r.kode_dinasan || "").trim().toUpperCase();
        return {
          kode_dinasan: kode,
          urutan_leg: Number(r.urutan_leg) || 1,
          nomor_ka: String(r.nomor_ka || "").trim().toUpperCase(),
          lintas: String(r.lintas || "").trim().toUpperCase(),
          mulai_dinas: String(r.mulai_dinas || "").trim(),
          habis_dinas: String(r.habis_dinas || "").trim(),
          status_ka: aspStatusMap.get(kode) || String(r.status_ka || "JALAN").trim().toUpperCase(),
          berlaku_mulai: r.berlaku_mulai || "",
          urutan_tampil: Number(r.urutan_tampil) || 999999
        };
      });
  }

  /**
   * 10. Update Status KA (JALAN / TIDAK JALAN) di database_dinasan_asp
   */
  async function updateStatusKaMaster(kodeDinasan, statusKa, actor_email) {
    const sb = getClient();
    const kode = String(kodeDinasan || "").trim().toUpperCase();
    const statusVal = String(statusKa || "JALAN").toUpperCase();

    const { data, error } = await sb.rpc("update_status_ka_asp", {
      p_kode_dinasan: kode,
      p_status_ka: statusVal,
      p_actor: actor_email || window.currentUserEmail || "admin"
    });

    if (error) throw error;
    if (!data || Number(data.updated) === 0) {
      throw new Error(`Kode dinasan ${kode} tidak ditemukan di database_dinasan_asp.`);
    }
    return data;
  }

  /**
   * 11. Ambil Master Dinasan Penyelia dari pola_dinasan_master
   */
  async function fetchDatabaseDinasanPenyelia() {
    const sb = getClient();
    const { data, error } = await sb
      .from("pola_dinasan_master")
      .select("*")
      .order("urutan_leg", { ascending: true });

    if (error) throw error;
    return data || [];
  }

  function getPeriodeFromTanggal(tanggalIso) {
    const m = String(tanggalIso || "").match(/^(\d{4}-\d{2})-\d{2}$/);
    return m ? m[1] : "";
  }

  /**
   * 12. Ambil Jadwal Harian (H-1, H, H+1) dari jadwal_dinasan_harian
   * dan gabungkan/utamakan draft dari draft_jadwal_dinasan_harian jika ada
   */
  async function fetchJadwalHarianRange(startIso) {
    const sb = getClient();
    let harianQuery = sb.from("jadwal_dinasan_harian").select("*");
    let draftQuery = sb.from("draft_jadwal_dinasan_harian").select("*");

    if (/^\d{4}-\d{2}-\d{2}$/.test(startIso)) {
      const [fy, fm, fd] = startIso.split("-").map(Number);
      const pad = (n) => String(n).padStart(2, "0");
      const toIso = (dt) => `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
      const iso0 = toIso(new Date(fy, fm - 1, fd - 1));
      const iso2 = toIso(new Date(fy, fm - 1, fd + 1));

      harianQuery = harianQuery.gte("tanggal", iso0).lte("tanggal", iso2);
      draftQuery = draftQuery.gte("tanggal", iso0).lte("tanggal", iso2);
    }

    const [{ data: harianData, error: harianErr }, { data: draftData, error: draftErr }] =
      await Promise.all([harianQuery, draftQuery]);

    if (harianErr) throw harianErr;
    if (draftErr) throw draftErr;

    const draftByDate = new Map();
    (draftData || []).forEach(r => {
      const tgl = String(r.tanggal || "").slice(0, 10);
      if (!tgl) return;
      if (!draftByDate.has(tgl)) draftByDate.set(tgl, []);
      draftByDate.get(tgl).push({
        ...r,
        tanggal: tgl,
        status: "DRAFT",
        is_draft: true
      });
    });

    const harianByDate = new Map();
    (harianData || []).forEach(r => {
      const tgl = String(r.tanggal || "").slice(0, 10);
      if (!tgl) return;
      if (!harianByDate.has(tgl)) harianByDate.set(tgl, []);
      const st = String(r.status || "SYNC").trim().toUpperCase();
      harianByDate.get(tgl).push({
        ...r,
        tanggal: tgl,
        status: st,
        is_draft: false
      });
    });

    const allDates = new Set([...harianByDate.keys(), ...draftByDate.keys()]);
    const effectiveRows = [];
    allDates.forEach(tgl => {
      if (draftByDate.has(tgl) && draftByDate.get(tgl).length > 0) {
        effectiveRows.push(...draftByDate.get(tgl));
      } else if (harianByDate.has(tgl)) {
        effectiveRows.push(...harianByDate.get(tgl));
      }
    });

    return effectiveRows;
  }

  /**
   * 13. Simpan Draft Jadwal Harian ke tabel draft_jadwal_dinasan_harian
   */
  async function saveJadwalHarianDraft({ tanggal, records, actor_email }) {
    const sb = getClient();
    const callerNipp = getCallerNipp();

    const { data, error } = await sb.rpc("simpan_draft_jadwal_harian", {
      input_nipp: callerNipp,
      input_tanggal: tanggal,
      input_records: records || [],
      input_actor: actor_email || callerNipp || "admin"
    });

    if (error) throw error;
    return data || { status: "ok" };
  }

  /**
   * 14. Kirim Dinasan Harian:
   * - Hapus data pada draft_jadwal_dinasan_harian untuk tanggal tersebut
   * - Simpan/perbarui jadwal_dinasan_harian berstatus TERKIRIM
   * - Masukkan data awak dinasan ke jadwal_dinasan_published (unique tanggal, nipp)
   */
  async function kirimJadwalHarian({ tanggal, records, actor_email }) {
    const sb = getClient();
    const callerNipp = getCallerNipp();

    if (!records || records.length === 0) {
      throw new Error(`Tidak ada data untuk dikirim pada tanggal ${tanggal}`);
    }

    const { data, error } = await sb.rpc("kirim_jadwal_harian", {
      input_nipp: callerNipp,
      input_tanggal: tanggal,
      input_records: records,
      input_actor: actor_email || callerNipp || "admin"
    });

    if (error) throw error;
    return data || { status: "ok", published_count: 0 };
  }

  async function fetchPenyeliaTerkirimByTanggal(tanggalIso) {
    const sb = getClient();
    const { data, error } = await sb
      .from("jadwal_dinasan_harian")
      .select("*")
      .eq("tanggal", tanggalIso)
      .eq("kategori", "PENYELIA")
      .eq("status", "TERKIRIM")
      .order("no_urut", { ascending: true });

    if (error) throw error;
    return data || [];
  }

    

  /**
   * 15. Panggil Supabase Edge Function 'sync-jadwal-sumber'
   */
  async function syncJadwalDariSumber({ nipp, bulan, tahun, tanggal, force }) {
    const sb = getClient();
    const callerNipp = String(nipp || getCallerNipp()).trim();
    const { data, error } = await sb.functions.invoke("sync-jadwal-sumber", {
      body: { nipp: callerNipp, bulan, tahun, tanggal, force: Boolean(force) }
    });
    if (error) throw new Error(error.message || "Gagal memanggil Edge Function sync-jadwal-sumber");
    if (data && data.status === "error") throw new Error(data.message || "Sinkronisasi gagal");
    return data || { status: "ok", total: 0 };
  }
  /**
   * 16. Ambil akumulasi jam kerja KA per awak sejak LIBUR / CT terdekat
   */
  async function fetchAkumulasiJamKa(tanggalIso, lookbackDays = 14) {
    const sb = getClient();
    const { data, error } = await sb.rpc("get_akumulasi_jam_ka", {
      p_tanggal: tanggalIso || new Date().toISOString().slice(0, 10),
      p_lookback_days: lookbackDays
    });
    if (error) throw error;
    return data || [];
  }

  window.JadwalSupabaseService = {
    KEDUDUKAN_KIS,
    fetchPegawaiKisaran,
    fetchPolaMasterAll,
    savePolaMasterBatch,
    deletePolaMasterByDate,
    fetchDatabaseDinasanAsp,
    saveDatabaseDinasanAsp,
    loadJadwalDraft,
    saveJadwalDraft,
    publishJadwalBulanan,
    unpublishJadwalBulanan,
    fetchPublishedByPeriode,
    fetchPublishedByTanggal,
    fetchPolaMasterByDate,
    updateStatusKaMaster,
    fetchDatabaseDinasanPenyelia,
    fetchJadwalHarianRange,
    saveJadwalHarianDraft,
    kirimJadwalHarian,
    syncJadwalDariSumber,
    fetchPenyeliaTerkirimByTanggal,
    fetchAkumulasiJamKa
  };
  function getCallerNipp() {
    return String(
      sessionStorage.getItem("loggedInUserNipp") ||
      localStorage.getItem("loggedInUserNipp") ||
      sessionStorage.getItem("loggedInNipp") ||
      localStorage.getItem("loggedInNipp") ||
      ""
    ).trim();
  }
})();