const VAPID_PUBLIC_KEY = "BGMYK5qeCci0HGNhchg7lyNGGEZYV_ZR2s3QEYNmR6osN23td-hnPnQh2fC6vOpHhgMOCikKtUBB8TLI5zfVmfQ";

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

async function subscribePushDevice(userMeta = {}, askPermission = true) {
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    throw new Error("المتصفح لا يدعم Web Push Notifications");
  }

  let permission = Notification.permission;
  if (permission === "default" && askPermission) {
    permission = await Notification.requestPermission();
  }

  if (permission !== "granted") {
    throw new Error("صلاحية الإشعارات غير مفعلة");
  }

  const registration = await navigator.serviceWorker.register("./sw.js", { scope: "./" });
  await navigator.serviceWorker.ready;

  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY)
    });
  }

  const res = await fetch("/api/method/save_push_subscription", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Frappe-CSRF-Token": window.frappe?.csrf_token || ""
    },
    body: JSON.stringify({
      subscription: subscription.toJSON(),
      meta: {
        email: userMeta.email || "",
        fullname: userMeta.fullname || "",
        branch: userMeta.branch || "",
        branch_code: userMeta.branch_code || "",
        lang: userMeta.lang || "ar",
        page: window.location.pathname
      }
    })
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error("فشل حفظ الاشتراك في السيرفر: " + errText);
  }

  return await res.json();
}

// استدعاء صامت لتحديث بيانات الاشتراك إذا كان المستخدم قد فعّل الإشعارات مسبقًا
async function syncExistingPushSubscription(userMeta = {}) {
  if (!("Notification" in window) || Notification.permission !== "granted") {
    return null;
  }
  return await subscribePushDevice(userMeta, false);
}