        // js/system-config.js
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
                if (divre && uptSingkat) {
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