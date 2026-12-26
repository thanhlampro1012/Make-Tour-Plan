import { useEffect, useMemo, useState } from "react";
import { initializeApp } from "firebase/app";
import { getAuth, getRedirectResult, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signInWithRedirect, signOut, type User } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import TravelApp from "../app/travel-app";
import { accountStore } from "./firebase-data";

const app = initializeApp({
  apiKey:"AIzaSyCHk7UxzxhqvaZZbHCszpB84ZQ0-T_FXlc",
  authDomain:"make-tour-plan.firebaseapp.com",
  projectId:"make-tour-plan",
  appId:"1:204471470701:web:5c3c4fe306dcf169be8d64"
}, "make-tour-plan");
const auth = getAuth(app);
const db = getFirestore(app);
const google = new GoogleAuthProvider();
google.setCustomParameters({prompt:"select_account"});

export function shouldPreferRedirectAuth(userAgent: string, isStandalone: boolean): boolean {
  const isIOS = /iPhone|iPad|iPod/i.test(userAgent);
  const isWebView = /FBAN|FBAV|Instagram|Line\/|Zalo|\bwv\b/i.test(userAgent);
  return (isIOS && isStandalone) || isWebView;
}

export function shouldFallbackToRedirect(code?: string): boolean {
  return code === "auth/popup-blocked" || code === "auth/operation-not-supported-in-this-environment";
}

function isStandaloneDisplayMode(): boolean {
  if (typeof window === "undefined") return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return Boolean(nav.standalone) || Boolean(window.matchMedia?.("(display-mode: standalone)").matches);
}

export default function GoogleAccount() {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    void getRedirectResult(auth).catch((err) => {
      if (!active) return;
      const code = (err as { code?: string })?.code;
      if (code !== "auth/popup-closed-by-user" && code !== "auth/cancelled-popup-request") {
        setMessage("Chưa hoàn tất đăng nhập Google sau khi chuyển hướng. Kiểm tra mạng rồi thử lại.");
      }
    });
    const unsub = onAuthStateChanged(auth, next => {setUser(next);setMessage("");}, () => {
      setMessage("Chưa mở được phiên Google trên trình duyệt này."); setUser(null);
    });
    return () => { active = false; unsub(); };
  }, []);
  const remote = useMemo(() => user ? accountStore(db, auth, user.uid) : undefined, [user]);
  async function toggleAccount() {
    setBusy(true);setMessage("");
    try {
      if (user) {
        await signOut(auth);
      } else if (shouldPreferRedirectAuth(typeof navigator !== "undefined" ? navigator.userAgent : "", isStandaloneDisplayMode())) {
        setMessage("Đang chuyển sang trang đăng nhập Google…");
        await signInWithRedirect(auth, google);
      } else {
        try {
          await signInWithPopup(auth, google);
        } catch (popupErr) {
          const code = (popupErr as { code?: string })?.code;
          if (shouldFallbackToRedirect(code)) {
            setMessage("Trình duyệt chặn cửa sổ bật lên — đang chuyển sang trang đăng nhập Google…");
            await signInWithRedirect(auth, google);
            return;
          }
          throw popupErr;
        }
      }
    } catch (err) {
      const code=(err as {code?:string}).code;
      if (code !== "auth/popup-closed-by-user" && code !== "auth/cancelled-popup-request")
        setMessage(code==="auth/popup-blocked"?"Trình duyệt đã chặn cửa sổ Google. Hãy mở bằng trình duyệt mặc định rồi thử lại.":"Chưa kết nối được với Google. Kiểm tra mạng rồi thử lại.");
    } finally {setBusy(false);}
  }
  if (user === undefined) return <main className="loading-page" role="status">Đang mở tài khoản…</main>;
  const account = user ? {id:user.uid,name:user.displayName || user.email || "Google"} : null;
  return <TravelApp key={user?.uid ?? "guest"} user={account} mode="standalone" assetBase={import.meta.env.BASE_URL}
    googleAccount={{ remote, label:user?.email || user?.displayName || "", busy, message, toggle:toggleAccount }}/>
}
