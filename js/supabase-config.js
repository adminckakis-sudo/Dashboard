// js/supabase-config.js
const SUPABASE_URL = 'https://upvpkggwwgzxuashzmuh.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVwdnBrZ2d3d2d6eHVhc2h6bXVoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcyNzc5MTgsImV4cCI6MjExMjg1MzkxOH0.d_W8nxupkdrkmIAHVreMQjFFW4Jmy4E_63_KN_aQN6Q';

if (!window.supabase) {
    console.error('SDK @supabase/supabase-js belum dimuat di halaman HTML.');
} else if (!window.supabaseClient) {
    window.supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        accessToken: async () => {
            const user = window.auth?.currentUser;
            return user ? await user.getIdToken() : null;
        }
    });
}