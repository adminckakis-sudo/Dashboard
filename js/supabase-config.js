// js/supabase-config.js
const SUPABASE_URL = 'https://upvpkggwwgzxuashzmuh.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVwdnBrZ2d3d2d6eHVhc2h6bXVoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcyNzc5MTgsImV4cCI6MjExMjg1MzkxOH0.d_W8nxupkdrkmIAHVreMQjFFW4Jmy4E_63_KN_aQN6Q';

async function getFirebaseIdToken() {
    const auth = window.auth;
    if (!auth) return null;

    // Tunggu Firebase selesai memulihkan sesi login (penting saat reload / pindah halaman)
    if (!auth.currentUser) {
        await new Promise((resolve) => {
            if (typeof auth.authStateReady === 'function') {
                auth.authStateReady().then(resolve).catch(resolve);
                return;
            }
            const unsub = auth.onAuthStateChanged(
                () => { unsub(); resolve(); },
                () => resolve()
            );
        });
    }

    const user = auth.currentUser;
    if (!user) return null;

    try {
        return await user.getIdToken();
    } catch (err) {
        console.warn('Gagal mengambil Firebase ID token:', err?.code || err?.message);
        return null;
    }
}

if (!window.supabase) {
    console.error('SDK @supabase/supabase-js belum dimuat di halaman HTML.');
} else if (!window.supabaseClient) {
    window.supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        accessToken: getFirebaseIdToken
    });
}