// js/supabase-client.js
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import {
    getAuth,
    onAuthStateChanged,
    signOut,
    setPersistence,
    browserLocalPersistence
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";
import {
    getFirestore,
    doc,
    getDoc
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

const SUPABASE_URL = "https://upvpkggwwgzxuashzmuh.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVwdnBrZ2d3d2d6eHVhc2h6bXVoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcyNzc5MTgsImV4cCI6MjExMjg1MzkxOH0.d_W8nxupkdrkmIAHVreMQjFFW4Jmy4E_63_KN_aQN6Q";

const firebaseConfig = {
    apiKey: "AIzaSyAej1I-XTtLTrOBC-qx_omRByTkmQroBZE",
    authDomain: "login-page-dashboard.firebaseapp.com",
    projectId: "login-page-dashboard",
    storageBucket: "login-page-dashboard.firebasestorage.app",
    messagingSenderId: "817524864615",
    appId: "1:817524864615:web:fc27233cbf881e726e06c2",
    measurementId: "G-CLG98RXRNT"
};

const app = initializeApp(firebaseConfig);
const firestore = getFirestore(app);
export const auth = getAuth(app);
window.auth = auth;
window.firebaseAuth = auth;

export const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false
    },
    accessToken: async () => {
        await auth.authStateReady();
        const user = auth.currentUser;
        if (!user) return null;
        return await user.getIdToken(false);
    }
});
window.db = db;
const pathLower = window.location.pathname.toLowerCase();

// 1. Deklarasikan isAdminSubPage DULU
const isAdminSubPage =
    pathLower.includes("master-dinasan.html") ||
    pathLower.includes("import-asp.html");

// 2. Baru dipakai di isPenyeliaPage
const isPenyeliaPage =
    !isAdminSubPage && (
        pathLower.includes("jadwal-dinasan") ||
        pathLower.includes("penyelia-dinas")
    );

// Hanya halaman ini yang boleh dibuka tanpa login Firebase
const isPublicPenyeliaViewer =
    pathLower.includes("penyelia-dinas/login.html") ||
    pathLower.includes("jadwal-dinasan-viewer") ||
    pathLower.includes("edit-premi") ||
    pathLower.includes("premi.html");

const LOGIN_URL = isPenyeliaPage
    ? "../penyelia-dinas/login.html"
    : "../login-admin.html";

window.handleLogout = async function () {
    localStorage.removeItem("lastActiveTime");
    await signOut(auth);
    window.location.href = LOGIN_URL;
};

const TIMEOUT_LIMIT = 15 * 60 * 1000;

function updateLastActiveTimestamp() {
    localStorage.setItem("lastActiveTime", Date.now().toString());
}

window.addEventListener("beforeunload", updateLastActiveTimestamp);
document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") updateLastActiveTimestamp();
});

// --- TAMBAHKAN SEC-06 DI SINI ---
["click", "keydown", "scroll", "mousemove"].forEach((evt) => {
    document.addEventListener(evt, updateLastActiveTimestamp, { passive: true });
});

setInterval(async () => {
    if (!auth.currentUser) return;
    const lastActive = parseInt(localStorage.getItem("lastActiveTime") || "0", 10);
    if (lastActive && (Date.now() - lastActive > TIMEOUT_LIMIT)) {
        localStorage.removeItem("lastActiveTime");
        await signOut(auth);
        window.location.href = `${LOGIN_URL}?redirect=${encodeURIComponent(window.location.href)}`;
    }
}, 60 * 1000);

(async () => {
    try {
        await setPersistence(auth, browserLocalPersistence);
    } catch (e) {
        console.warn("Persistence error:", e);
    }

    onAuthStateChanged(auth, async (user) => {
        const redirectTarget = encodeURIComponent(window.location.href);

        if (!user) {
            if (!isPublicPenyeliaViewer) {
                window.location.href = `${LOGIN_URL}?redirect=${redirectTarget}`;
                return;
            }
            if (typeof window.initPageData === "function") {
                window.initPageData(null);
            }
            return;
        }

        const lastActive = localStorage.getItem("lastActiveTime");
        const now = Date.now();

        if (lastActive && (now - parseInt(lastActive, 10) > TIMEOUT_LIMIT)) {
            localStorage.removeItem("lastActiveTime");
            await signOut(auth);
            window.location.href = `${LOGIN_URL}?redirect=${redirectTarget}`;
            return;
        }

        updateLastActiveTimestamp();
        window.currentUserEmail = user.email;
        window.currentFirebaseUser = user;

        await user.getIdToken(true);

        // --- GATEKEEPER: Cek isApproved di Firestore ---
        if (!isPublicPenyeliaViewer) {
            try {
                const userSnap = await getDoc(doc(firestore, "users", user.uid));
                const userData = userSnap.exists() ? userSnap.data() : null;
                const isApproved = userData?.isApproved === true;

                // Simpan role secara global agar halaman lain (mis. homepage-admin / kelola-user) bisa pakai
                window.currentUserRole = userData?.role || "admin";

                if (!isApproved) {
                    localStorage.removeItem("lastActiveTime");
                    await signOut(auth);
                    window.location.href = `${LOGIN_URL}?error=not_approved`;
                    return;
                }
            } catch (err) {
                console.error("Gagal memverifikasi status approval:", err);
                await signOut(auth);
                window.location.href = `${LOGIN_URL}?error=auth_check_failed`;
                return;
            }
        }

        // --- END GATEKEEPER ---

        const emailLabel = document.getElementById("admin-email");
        if (emailLabel && user.email) emailLabel.textContent = user.email;

        if (typeof window.initPageData === "function") {
            window.initPageData(user);
        }
    });
})();