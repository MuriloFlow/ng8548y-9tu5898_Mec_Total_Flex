/* Total Flex — Service Worker (lembretes + fallback offline leve) */

const SW_VERSION = "tf-v2";
const OFFLINE_URL = "/offline.html";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(SW_VERSION).then((cache) => cache.add(OFFLINE_URL).catch(() => undefined)),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== SW_VERSION).map((key) => caches.delete(key))),
    ).then(() => clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;

  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  const isNavigation = event.request.mode === "navigate" || event.request.destination === "document";
  if (!isNavigation) return;

  event.respondWith(
    fetch(event.request)
      .then((response) => response)
      .catch(async () => {
        const cache = await caches.open(SW_VERSION);
        const offline = await cache.match(OFFLINE_URL);
        return offline ?? Response.error();
      }),
  );
});

self.addEventListener("message", (event) => {
  const { type, reminders, customers, vehicles } = event.data || {};

  if (type === "CHECK_REMINDERS") {
    checkReminders(reminders || [], customers || [], vehicles || []);
  }

  if (type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("periodicsync", (event) => {
  if (event.tag === "check-reminders") {
    event.waitUntil(checkRemindersFromStorage());
  }
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data = event.notification.data || {};

  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url.includes(self.registration.scope) && "focus" in client) {
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(data.url || "/");
      }
    }),
  );
});

async function checkRemindersFromStorage() {
  try {
    const cache = await caches.open("tf-reminders-v1");
    const response = await cache.match("/reminders-data");
    if (response) {
      const data = await response.json();
      checkReminders(data.reminders || [], data.customers || [], data.vehicles || []);
    }
  } catch {
    // ignore
  }
}

function checkReminders(reminders, customers, vehicles) {
  const now = new Date();
  let notified = [];
  try {
    notified = JSON.parse(self._notifiedCache || "[]");
  } catch {
    notified = [];
  }

  const customerMap = {};
  customers.forEach((c) => {
    customerMap[c.id] = c;
  });

  const vehicleMap = {};
  vehicles.forEach((v) => {
    vehicleMap[v.id] = v;
  });

  reminders
    .filter((r) => r.status === "open" && r.dueDate)
    .forEach((reminder) => {
      const dueDate = new Date(reminder.dueDate);
      const diffMs = dueDate.getTime() - now.getTime();
      const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

      if (diffDays <= 3 && diffDays >= -7 && !notified.includes(reminder.id)) {
        const customer = customerMap[reminder.customerId];
        const vehicle = vehicleMap[reminder.vehicleId];

        let body = "";
        if (diffDays < 0) {
          body = `Vencido há ${Math.abs(diffDays)} dia(s)`;
        } else if (diffDays === 0) {
          body = "Vence hoje!";
        } else {
          body = `Vence em ${diffDays} dia(s)`;
        }

        if (customer) body += ` — ${customer.name}`;
        if (vehicle) body += ` · ${vehicle.brand} ${vehicle.model}`;

        self.registration.showNotification("Total Flex — Retorno", {
          body,
          icon: "/assets/logo.png",
          badge: "/assets/logo.png",
          tag: `reminder-${reminder.id}`,
          renotify: true,
          data: { reminderId: reminder.id, url: "/" },
        });

        notified.push(reminder.id);
      }
    });

  self._notifiedCache = JSON.stringify(notified);
}
