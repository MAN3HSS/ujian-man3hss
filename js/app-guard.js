/**
 * APP GUARD — PORTAL UJIAN MAN 3 HSS
 * ------------------------------------------------------------------
 * Aturan:
 *   - HP / tablet  : portal HANYA bisa dibuka lewat Aplikasi Ujian MAN 3 HSS.
 *   - PC / laptop  : tidak terpengaruh, bisa dibuka seperti biasa.
 *
 * Cara kerja: aplikasi Android memasang objek window.ExamAppBridge
 * (lihat AppBridge.kt). Browser biasa (Chrome, Firefox, dll.) tidak punya objek ini.
 *
 * File ini dipasang di <head> setiap halaman, SEBELUM script lain,
 * supaya halaman yang diblokir tidak sempat memuat apa pun.
 *
 * CATATAN: ini penghalang di sisi browser, bukan jaminan mutlak.
 * Orang yang mengakali browser/membongkar aplikasi masih mungkin lolos.
 * ------------------------------------------------------------------
 */
(function () {
  'use strict';

  // ===================== PENGATURAN (ubah di sini) =====================

  // 'enforce' = blokir HP yang bukan dari aplikasi | 'off' = matikan penjaga
  var GUARD_MODE = 'enforce';

  // true  = aplikasi LAMA (v1.1, belum punya ExamAppBridge) masih boleh masuk.
  //         Pakai ini selama masa peralihan sampai semua siswa memperbarui aplikasi.
  // false = hanya aplikasi v1.2 ke atas yang boleh (disarankan setelah semua update).
  var ALLOW_LEGACY_WEBVIEW = false;

  // Versi minimal aplikasi (versionCode di app/build.gradle). 0 = tidak dibatasi.
  // v1.2 = 3. Isi 3 kalau ingin memaksa semua siswa memakai v1.2 ke atas.
  var MIN_APP_VERSION_CODE = 0;

  // Halaman yang dikecualikan dari penjaga (nama file). Contoh: ['admin.html', 'login.html']
  // agar proktor tetap bisa membuka portal admin dari browser HP.
  var EXEMPT_PAGES = ['admin.html', 'login.html'];

  // (Opsional) Link unduh aplikasi, wajib diawali https://. Kosongkan jika belum ada.
  var APP_DOWNLOAD_URL = '';

  // =====================================================================

  if (GUARD_MODE !== 'enforce') return;

  var ua = navigator.userAgent || '';

  function currentPage() {
    var path = (location.pathname || '').split('/').pop();
    return path || 'index.html';
  }

  function isExemptPage() {
    var page = currentPage().toLowerCase();
    for (var i = 0; i < EXEMPT_PAGES.length; i++) {
      if (String(EXEMPT_PAGES[i]).toLowerCase() === page) return true;
    }
    return false;
  }

  // HP / tablet? Termasuk "Situs Desktop" di Chrome HP dan iPad (UA mirip Mac).
  function isPhoneOrTablet() {
    if (/Android|iPhone|iPad|iPod|Mobile|Windows Phone|IEMobile|Opera Mini|BlackBerry/i.test(ua)) {
      return true;
    }
    var coarse = false;
    try { coarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches); } catch (e) {}
    var touch = (navigator.maxTouchPoints || 0) > 0;
    var shortSide = Math.min(window.screen ? screen.width : 9999, window.screen ? screen.height : 9999);
    return coarse && touch && shortSide <= 1100;
  }

  // Apakah dibuka dari aplikasi? Mengembalikan { ok, via, versionCode }
  function detectApp() {
    try {
      var b = window.ExamAppBridge;
      if (b && typeof b.isApp === 'function' && b.isApp() === true) {
        var vc = 0;
        try { vc = parseInt(b.getVersionCode(), 10) || 0; } catch (e) {}
        return { ok: true, via: 'bridge', versionCode: vc };
      }
    } catch (e) {}

    // Aplikasi lama v1.1: belum punya jembatan, tapi berupa Android WebView ("; wv)").
    // Chrome / browser HP biasa TIDAK punya tanda ini, jadi tetap terblokir.
    if (ALLOW_LEGACY_WEBVIEW && /Android/i.test(ua) && /;\s*wv\)/.test(ua)) {
      return { ok: true, via: 'legacy', versionCode: 0 };
    }
    return { ok: false, via: null, versionCode: 0 };
  }

  function block(reason) {
    try { window.stop(); } catch (e) {}

    var update = reason === 'update';
    var title = update ? 'Perbarui Aplikasi Ujian' : 'Buka Lewat Aplikasi Ujian';
    var msg = update
      ? 'Versi aplikasi di HP Anda sudah tidak didukung. Pasang versi terbaru Aplikasi Ujian MAN 3 HSS, lalu buka kembali.'
      : 'Di HP atau tablet, portal ujian hanya bisa dibuka melalui Aplikasi Ujian MAN 3 HSS. Buka aplikasinya, lalu masuk dari sana. Jika belum memiliki aplikasinya, hubungi proktor atau panitia ujian.';

    var dl = '';
    if (/^https:\/\//i.test(APP_DOWNLOAD_URL)) {
      dl = '<a class="btn" href="' + APP_DOWNLOAD_URL.replace(/"/g, '&quot;') + '">Unduh Aplikasi</a>';
    }

    var css =
      'html,body{height:100%;margin:0}' +
      'body{display:flex;align-items:center;justify-content:center;padding:24px;box-sizing:border-box;' +
      'background:#f0fdf4;color:#052e16;font-family:system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif}' +
      '.g{max-width:420px;text-align:center;background:#fff;border:1px solid #bbf7d0;border-radius:20px;' +
      'padding:32px 24px;box-shadow:0 10px 30px rgba(5,46,22,.08)}' +
      '.ic{font-size:48px;line-height:1;margin-bottom:12px}' +
      'h1{font-size:20px;margin:0 0 10px}' +
      'p{font-size:15px;line-height:1.55;margin:0 0 18px;color:#14532d}' +
      '.btn{display:inline-block;margin:0 4px 12px;padding:10px 18px;border-radius:10px;border:0;' +
      'background:#047857;color:#fff;font-size:14px;font-weight:700;text-decoration:none;cursor:pointer}' +
      'small{display:block;font-size:12px;color:#4d7c5f}' +
      '@media (prefers-color-scheme:dark){body{background:#052e16;color:#dcfce7}' +
      '.g{background:#0a3d22;border-color:#14532d}p{color:#bbf7d0}small{color:#86efac}}';

    document.documentElement.innerHTML =
      '<head><meta charset="UTF-8">' +
      '<meta name="viewport" content="width=device-width, initial-scale=1">' +
      '<title>' + title + '</title><style>' + css + '</style></head>' +
      '<body><main class="g"><div class="ic">📱</div><h1>' + title + '</h1><p>' + msg + '</p>' +
      dl + '<button class="btn" type="button" onclick="location.reload()">Muat Ulang</button>' +
      '<small>Komputer / laptop tetap dapat membuka portal ini seperti biasa.</small></main></body>';
  }

  if (isExemptPage()) return;
  if (!isPhoneOrTablet()) return;

  var app = detectApp();
  if (!app.ok) { block('open-app'); return; }
  if (MIN_APP_VERSION_CODE > 0 && app.versionCode < MIN_APP_VERSION_CODE) { block('update'); return; }
})();
