/**
 * Almoosa Retail Hub - Web Push Notifications Helper
 * يتعامل مع تفعيل/إلغاء ومزامنة اشتراكات Web Push مع ERPNext (save_push_subscription)
 */
(function (global) {
    "use strict";

    const DEFAULT_SERVER_URL = "https://87-237-225-155.nip.io";
    const DEFAULT_SUBSCRIBE_METHOD = "/api/method/save_push_subscription";
    const DEFAULT_VAPID_METHOD = "/api/method/get_vapid_public_key";
    const DEFAULT_VAPID_PUBLIC_KEY = "BGMYK5qeCci0HGNhchg7lyNGGEZYV_ZR2s3QEYNmR6osN23td-hnPnQh2fC6vOpHhgMOCikKtUBB8TLI5zfVmfQ";
    const PUSH_DISABLED_STORAGE_KEY = "almoosa_push_disabled";

    const BRANCH_LOOKUP = {
        "001": { code: "001", name: "001 - Almoosa Outlet Unaizah", warehouse: "001 - Unaizah - Almoosa - MAATC" },
        "002": { code: "002", name: "002 - Almoosa Unaizah Men", warehouse: "002 - Unaizah - Almoosa - MAATC" },
        "004": { code: "004", name: "004 - Almousa - Alrass", warehouse: "004 - Alras - Almoosa - MAATC" },
        "005": { code: "005", name: "005 - Jeddah - Colins", warehouse: "005 - Jeddah- Colins - MAATC" },
        "006": { code: "006", name: "006 - Almousa Hufuf", warehouse: "006 - Alhfof - Almoosa - MAATC" },
        "007": { code: "007", name: "007 - Almousa Buraidah Al Khubaib", warehouse: "007 - Buridah - Almoosa - MAATC" },
        "011": { code: "011", name: "011 - Almousa Hail", warehouse: "011 - Hail - Almoosa - MAATC" },
        "015": { code: "015", name: "015 - Jeddah - Almoosa Almahmal", warehouse: "015 - Jeddah- Almoosa Almahmal - MAATC" },
        "019": { code: "019", name: "019 - Geel Alnaka", warehouse: "019 - Geel Alnaka - MAATC" },
        "028": { code: "028", name: "028 - Buraidah North", warehouse: "028 - North of Buridah Almoosa - MAATC" },
        "031": { code: "031", name: "031 - Al Mousa Tabuk", warehouse: "031 - Al Mousa Tabuk - MAATC" },
        "032": { code: "032", name: "032 - ONLINE POS", warehouse: "032 - ONLINE POS - MAATC" },
        "034": { code: "034", name: "034 - Lacaly Jeddah", warehouse: "034 - Lacaly Jeddah - MAATC" },
        "035": { code: "035", name: "035 - Lacaly Hail", warehouse: "035 - Lacaly Hail - MAATC" },
        "036": { code: "036", name: "036 - Lacaly Dareen Mall", warehouse: "036 - Lacaly Dareen Mall - MAATC" },
        "037": { code: "037", name: "037 - Lacaly AlMahmal", warehouse: "037 - Lacaly AlMahmal - MAATC" }
    };

    function isManuallyDisabled() {
        try {
            return localStorage.getItem(PUSH_DISABLED_STORAGE_KEY) === "1";
        } catch (_) {
            return false;
        }
    }

    function setManuallyDisabled(disabled) {
        try {
            if (disabled) {
                localStorage.setItem(PUSH_DISABLED_STORAGE_KEY, "1");
            } else {
                localStorage.removeItem(PUSH_DISABLED_STORAGE_KEY);
            }
        } catch (_) {}
    }

    function getServerUrl() {
        return (typeof global.SERVER_URL === "string" && global.SERVER_URL.trim())
            ? global.SERVER_URL.trim().replace(/\/+$/, "")
            : DEFAULT_SERVER_URL;
    }

    function getAuthTokenHeader() {
        if (global.authHeaders && global.authHeaders.Authorization) {
            return global.authHeaders.Authorization;
        }
        if (typeof global.API_KEY === "string" && typeof global.API_SECRET === "string" && global.API_KEY && global.API_SECRET) {
            return `token ${global.API_KEY}:${global.API_SECRET}`;
        }
        return "";
    }

    function extractBranchCode(val) {
        if (!val) return "";
        const m = String(val).match(/\d{3}/);
        return m ? m[0] : "";
    }

    function resolveCurrentUserMeta(overrides = {}) {
        const email = (overrides.email !== undefined ? overrides.email : (localStorage.getItem("erp_user_email") || "")).trim();
        const fullname = (overrides.fullname !== undefined ? overrides.fullname : (localStorage.getItem("erp_user_fullname") || email)).trim();
        const savedBranch = (overrides.branch !== undefined ? overrides.branch : (localStorage.getItem("erp_user_branch") || "")).trim();

        let isActive;
        if (overrides.is_active !== undefined) {
            isActive = overrides.is_active ? 1 : 0;
        } else {
            isActive = isManuallyDisabled() ? 0 : 1;
        }

        let branchCode = (overrides.branch_code || overrides.branchCode || "").trim();
        if (!branchCode && isActive) {
            branchCode = extractBranchCode(savedBranch) || extractBranchCode(email) || "";
        }

        const mapped = branchCode ? BRANCH_LOOKUP[branchCode] : null;
        const branchName = isActive
            ? (savedBranch || (mapped ? mapped.warehouse : ""))
            : "";

        return {
            email: email,
            fullname: fullname || email,
            branch: branchName,
            branch_code: isActive ? branchCode : "",
            lang: overrides.lang || localStorage.getItem("app_lang") || "ar",
            is_active: isActive,
            page: window.location.pathname
        };
    }

    function urlBase64ToUint8Array(base64String) {
        const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
        const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
        const rawData = window.atob(base64);
        const outputArray = new Uint8Array(rawData.length);
        for (let i = 0; i < rawData.length; ++i) {
            outputArray[i] = rawData.charCodeAt(i);
        }
        return outputArray;
    }

    async function fetchVapidPublicKey() {
        if (typeof global.VAPID_PUBLIC_KEY === "string" && global.VAPID_PUBLIC_KEY.trim()) {
            return global.VAPID_PUBLIC_KEY.trim();
        }
        if (typeof global.ALMOOSA_VAPID_PUBLIC_KEY === "string" && global.ALMOOSA_VAPID_PUBLIC_KEY.trim()) {
            return global.ALMOOSA_VAPID_PUBLIC_KEY.trim();
        }
        if (DEFAULT_VAPID_PUBLIC_KEY) {
            return DEFAULT_VAPID_PUBLIC_KEY;
        }

        const token = getAuthTokenHeader();
        const headers = { "Accept": "application/json" };
        if (token) headers["Authorization"] = token;

        const res = await fetch(`${getServerUrl()}${DEFAULT_VAPID_METHOD}`, {
            method: "GET",
            headers
        });
        if (!res.ok) {
            throw new Error(`Failed to load VAPID key (${res.status})`);
        }
        const data = await res.json();
        const key = (data.message && (data.message.public_key || data.message.vapid_public_key || data.message)) || "";
        if (!key || typeof key !== "string") {
            throw new Error("Invalid VAPID public key response");
        }
        return key.trim();
    }

    async function sendSubscriptionToServer(subscription, metaOverrides = {}) {
        if (!subscription) return false;

        const subObj = typeof subscription.toJSON === "function" ? subscription.toJSON() : subscription;
        const meta = resolveCurrentUserMeta(metaOverrides);
        const endpoint = (subObj && subObj.endpoint) ? String(subObj.endpoint).trim() : "";
        if (!endpoint) return false;

        const subJson = JSON.stringify(subObj || {});
        const metaJson = JSON.stringify(meta || {});

        const params = new URLSearchParams();
        params.set("subscription", subJson);
        params.set("meta", metaJson);
        params.set("endpoint", endpoint);
        if (meta.email) params.set("user_email", meta.email);
        params.set("branch", meta.branch || "");
        params.set("branch_code", meta.branch_code || "");
        if (meta.lang) params.set("lang", meta.lang);
        params.set("is_active", String(meta.is_active));

        const headers = {
            "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
            "Accept": "application/json"
        };
        const token = getAuthTokenHeader();
        if (token) headers["Authorization"] = token;

        const res = await fetch(`${getServerUrl()}${DEFAULT_SUBSCRIBE_METHOD}`, {
            method: "POST",
            headers,
            body: params.toString()
        });

        let data = null;
        try {
            data = await res.json();
        } catch (_) {}

        if (!res.ok || (data && (data.exc || data._server_messages))) {
            let detail = "";
            if (data && data._server_messages) {
                try {
                    const msgs = JSON.parse(data._server_messages);
                    detail = Array.isArray(msgs) ? msgs.map(m => {
                        try { return JSON.parse(m).message || m; } catch (_) { return m; }
                    }).join(" | ") : String(data._server_messages);
                } catch (_) {
                    detail = String(data._server_messages);
                }
            } else if (data && data.message) {
                detail = typeof data.message === "string" ? data.message : JSON.stringify(data.message);
            }
            throw new Error(`save_push_subscription failed with status ${res.status}${detail ? `: ${detail}` : ""}`);
        }
        return true;
    }

    async function syncExistingPushSubscription(metaOverrides = {}) {
        try {
            if (!("serviceWorker" in navigator) || !("PushManager" in window)) return false;
            const reg = await navigator.serviceWorker.ready;
            const sub = await reg.pushManager.getSubscription();
            if (!sub) return false;

            let targetActive;
            if (metaOverrides.is_active !== undefined) {
                targetActive = metaOverrides.is_active ? 1 : 0;
            } else if (metaOverrides.isActive !== undefined) {
                targetActive = metaOverrides.isActive ? 1 : 0;
            } else {
                targetActive = isManuallyDisabled() ? 0 : 1;
            }

            if (targetActive === 1) {
                setManuallyDisabled(false);
            } else {
                setManuallyDisabled(true);
            }

            return await sendSubscriptionToServer(sub, {
                ...metaOverrides,
                is_active: targetActive
            });
        } catch (err) {
            console.warn("[PushNotifications] syncExistingPushSubscription error:", err);
            return false;
        }
    }

    async function enablePushNotifications(metaOverrides = {}) {
        if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
            throw new Error("هذا المتصفح لا يدعم إشعارات Push");
        }

        let permission = Notification.permission;
        if (permission === "default") {
            permission = await Notification.requestPermission();
        }
        if (permission !== "granted") {
            throw new Error("تم رفض إذن الإشعارات من المتصفح");
        }

        const reg = await navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" });
        await navigator.serviceWorker.ready;

        let sub = await reg.pushManager.getSubscription();
        if (!sub) {
            const vapidKey = await fetchVapidPublicKey();
            sub = await reg.pushManager.subscribe({
                userVisibleOnly: true,
                applicationServerKey: urlBase64ToUint8Array(vapidKey)
            });
        }

        setManuallyDisabled(false);
        await sendSubscriptionToServer(sub, { ...metaOverrides, is_active: 1 });
        return sub;
    }

    async function disablePushNotifications(metaOverrides = {}) {
        try {
            setManuallyDisabled(true);
            if (!("serviceWorker" in navigator) || !("PushManager" in window)) return true;
            const reg = await navigator.serviceWorker.ready;
            const sub = await reg.pushManager.getSubscription();
            if (sub) {
                await sendSubscriptionToServer(sub, {
                    ...metaOverrides,
                    branch: "",
                    branch_code: "",
                    is_active: 0
                });
            }
            return true;
        } catch (err) {
            console.warn("[PushNotifications] disablePushNotifications error:", err);
            return false;
        }
    }

    async function getPushSubscriptionStatus() {
        if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
            return { supported: false, permission: "unsupported", subscribed: false, manuallyDisabled: isManuallyDisabled() };
        }
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.getSubscription();
        return {
            supported: true,
            permission: Notification.permission,
            subscribed: Boolean(sub),
            manuallyDisabled: isManuallyDisabled()
        };
    }

    window.addEventListener("DOMContentLoaded", () => {
        if ("serviceWorker" in navigator) {
            navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" }).catch(() => {});
        }
        const activeState = isManuallyDisabled() ? 0 : 1;
        syncExistingPushSubscription({ is_active: activeState });
    });

    global.syncExistingPushSubscription = syncExistingPushSubscription;
    global.enablePushNotifications = enablePushNotifications;
    global.disablePushNotifications = disablePushNotifications;
    global.getPushSubscriptionStatus = getPushSubscriptionStatus;
    global.VAPID_PUBLIC_KEY = global.VAPID_PUBLIC_KEY || DEFAULT_VAPID_PUBLIC_KEY;
    global.AlmoosaPush = {
        sync: syncExistingPushSubscription,
        enable: enablePushNotifications,
        disable: disablePushNotifications,
        status: getPushSubscriptionStatus,
        resolveMeta: resolveCurrentUserMeta,
        setManuallyDisabled: setManuallyDisabled,
        isManuallyDisabled: isManuallyDisabled,
        vapidPublicKey: DEFAULT_VAPID_PUBLIC_KEY
    };
})(window);
