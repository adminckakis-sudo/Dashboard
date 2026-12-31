window.SYSTEM_CONFIG = {};

window.loadDynamicConfig = async function () {
    const db = window.db || window.supabaseClient;
    if (!db) return window.SYSTEM_CONFIG;

    try {
        const { data, error } = await db.from("system_settings").select("key, value");
        if (error) throw error;

        (data || []).forEach((row) => {
            window.SYSTEM_CONFIG[row.key] = String(row.value ?? "").trim();
        });

        // 1. Terapkan ke link Buku Cuti (sidebar di halaman cuti)
        const bukuCutiUrl = window.SYSTEM_CONFIG.URL_BUKU_CUTI;
        if (bukuCutiUrl) {
            document.querySelectorAll('a[data-config="buku-cuti"]').forEach((a) => {
                a.href = bukuCutiUrl;
            });
        }

        // 2. Terapkan ke teks Identitas UPT jika elemen diberi atribut data-config
        const divre = window.SYSTEM_CONFIG.SITE_DIVRE;
        const uptSingkat = window.SYSTEM_CONFIG.SITE_NAMA_UPT_SINGKAT;
        if (window.SYSTEM_CONFIG.instansi_divre) {
            document.querySelectorAll(".brand-text").forEach((el) => {
                el.textContent = window.SYSTEM_CONFIG.instansi_divre;
            });
        } else if (divre && uptSingkat) {
            document.querySelectorAll(".brand-text").forEach((el) => {
                el.textContent = `${divre} \u2022 ${uptSingkat}`;
            });
        }

        const alamat = window.SYSTEM_CONFIG.SITE_ALAMAT;
        if (alamat) {
            document.querySelectorAll('[data-config="site-alamat"]').forEach((el) => {
                el.textContent = alamat;
            });
        }

        // 3. Terapkan teks instansi, judul dokumen & logo jika elemen memakai data-config
        const textBindings = {
            "instansi-nama": window.SYSTEM_CONFIG.instansi_nama,
            "instansi-divre": window.SYSTEM_CONFIG.instansi_divre,
            "instansi-upt": window.SYSTEM_CONFIG.instansi_upt,
            "judul-jadwal": window.SYSTEM_CONFIG.dokumen_judul_jadwal
        };
        Object.entries(textBindings).forEach(([attr, val]) => {
            if (!val) return;
            document.querySelectorAll(`[data-config="${attr}"]`).forEach((el) => {
                el.textContent = val;
            });
        });

        const imgBindings = {
            "logo-danantara": window.SYSTEM_CONFIG.logo_danantara_url,
            "logo-kai": window.SYSTEM_CONFIG.logo_kai_url
        };
        Object.entries(imgBindings).forEach(([attr, src]) => {
            if (!src) return;
            document.querySelectorAll(`img[data-config="${attr}"]`).forEach((img) => {
                img.src = src;
            });
        });
    } catch (err) {
        console.warn("Gagal memuat konfigurasi dinamis:", err);
    }

    return window.SYSTEM_CONFIG;
};

window.getConfigList = function (key, fallback = []) {
    const raw = window.SYSTEM_CONFIG[key];
    if (!raw) return fallback;
    return raw.split(",").map((s) => s.trim()).filter(Boolean);
};

window.getConfigNumber = function (key, fallback) {
    const n = Number(window.SYSTEM_CONFIG[key]);
    return Number.isFinite(n) && n > 0 ? n : fallback;
};

window.getKuptConfig = function () {
    return {
        nama: window.SYSTEM_CONFIG.kupt_nama || "",
        nipp: window.SYSTEM_CONFIG.kupt_nipp || "",
        role: window.SYSTEM_CONFIG.kupt_role || "KUPT CREW KA"
    };
};

window.getPenyeliaSlotFallback = function () {
    return {
        PAGI: window.SYSTEM_CONFIG.penyelia_slot_pagi || "4",
        SIANG: window.SYSTEM_CONFIG.penyelia_slot_siang || "5",
        MALAM: window.SYSTEM_CONFIG.penyelia_slot_malam || "6",
        KUPT: window.SYSTEM_CONFIG.penyelia_slot_kupt || "KUPT"
    };
};
window.setPenyeliaFotoFromBucket = function (imgId, nipp, nama) {
  const imgEl = document.getElementById(imgId);
  if (!imgEl || !nipp) return;

  const cleanNipp = String(nipp).trim();
  const fallbackAvatar = `https://ui-avatars.com/api/?name=${encodeURIComponent(nama || "User")}&background=1C2A5F&color=fff`;

  if (!window.supabaseClient || !window.supabaseClient.storage) {
    imgEl.src = fallbackAvatar;
    return;
  }

  const exts = ["jpg", "jpeg", "png", "JPG", "JPEG", "PNG"];
  let attempt = 0;

  const tryLoad = () => {
    if (attempt >= exts.length) {
      imgEl.onerror = null;
      imgEl.src = fallbackAvatar;
      return;
    }
    const { data } = window.supabaseClient.storage
      .from("foto-personel")
      .getPublicUrl(`${cleanNipp}.${exts[attempt]}`);
    attempt++;
    imgEl.src = data.publicUrl;
  };

  imgEl.onerror = tryLoad;
  tryLoad();
};