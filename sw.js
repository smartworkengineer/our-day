/* 둘의 하루: 휴대폰 알림 담당. 화면 파일은 저장하지 않아 항상 최신이 열립니다. */
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });

function box() { return caches.open('dul'); }
function get(k) { return box().then(function (c) { return c.match(k); }).then(function (r) { return r ? r.json() : null; }); }
function put(k, v) { return box().then(function (c) { return c.put(k, new Response(JSON.stringify(v))); }); }

function news(cfg) {
  var ctl = new AbortController(), t = setTimeout(function () { ctl.abort(); }, 8000);
  return fetch(cfg.api, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ me: cfg.me, action: 'news' }), signal: ctl.signal })
    .then(function (r) { return r.json(); }).then(function (r) { clearTimeout(t); return r.news || []; });
}
function show(n, again) {
  return self.registration.showNotification(n.title, { body: n.body, tag: n.id, icon: 'icon-192.png', silent: !!again, data: { go: n.go } });
}
self.addEventListener('push', function (e) {
  e.waitUntil(get('cfg').then(function (cfg) {
    if (!cfg) throw 0;
    return Promise.all([news(cfg), get('seen')]).then(function (a) {
      var list = a[0], seen = a[1] || 0, fresh = list.filter(function (n) { return n.at > seen && n.at > Date.now() - 864e5; }).slice(-3);
      if (!list.length) throw 0;
      var last = list[list.length - 1];
      return put('seen', last.at).then(function () {
        // 아이폰은 신호마다 알림을 꼭 띄워야 하므로, 새 소식이 없으면 마지막 것을 조용히 다시 띄웁니다.
        return (fresh.length ? Promise.all(fresh.map(function (n) { return show(n); })) : show(last, true)).then(function () { return fresh; });
      });
    });
  }).catch(function () {
    return show({ id: 'new', title: '둘의 하루', body: '새 소식이 있어요. 눌러서 확인하세요.', go: 'today' });
  }).then(function (fresh) {
    return self.clients.matchAll({ type: 'window' }).then(function (l) { l.forEach(function (c) { c.postMessage({ sync: 1, news: Array.isArray(fresh) ? fresh : [] }); }); });
  }));
});
self.addEventListener('notificationclick', function (e) {
  var go = (e.notification.data || {}).go || 'today'; e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (l) {
    if (l[0]) { l[0].postMessage({ sync: 1, go: go }); return l[0].focus(); }
    return get('cfg').then(function (cfg) { return self.clients.openWindow(cfg ? cfg.home.replace('#', '&go=' + go + '#') : './'); });
  }));
});
