/*
 * ことば一撰 ネイティブ用シム
 *
 * Capacitor（Androidアプリ）環境でのみ有効化され、通常のブラウザでは
 * 何もしない（従来動作をそのまま維持する）。
 * バンドラなし構成のため、プラグインは Capacitor.Plugins 経由で呼ぶ。
 *
 * 役割:
 *  1. Blobダウンロード（a[download] + URL.createObjectURL）を横取りし、
 *     Filesystemプラグインでドキュメントフォルダへ書き込む。
 *     Android WebViewでは通常のダウンロードが保存されないため。
 *  2. 外部URLへの window.open を Browserプラグインで開く。
 *  3. navigator.share / navigator.clipboard をプラグインへ寄せる。
 *  4. 「このアプリで開く」で渡されたファイル（appUrlOpen / getLaunchUrl）を
 *     読み込み、.novel は変換エリア、AI会話ログは抽出エリアへ流し込む。
 */
(function () {
  'use strict';

  var Cap = window.Capacitor;
  if (!Cap || typeof Cap.isNativePlatform !== 'function' || !Cap.isNativePlatform()) {
    return; // ブラウザ環境: 何もしない
  }
  var Plugins = Cap.Plugins || {};
  var Filesystem = Plugins.Filesystem;
  var Share = Plugins.Share;
  var Browser = Plugins.Browser;
  var Clipboard = Plugins.Clipboard;
  var App = Plugins.App;

  /* ---------- 画面内トースト ---------- */
  var toastEl = null;
  var toastTimer = null;
  function showToast(message, shareUri, shareTitle) {
    if (!document.body) {
      document.addEventListener('DOMContentLoaded', function () {
        showToast(message, shareUri, shareTitle);
      });
      return;
    }
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.setAttribute('role', 'status');
      toastEl.style.cssText =
        'position:fixed;left:12px;right:12px;bottom:calc(12px + env(safe-area-inset-bottom,0px));' +
        'z-index:9999;background:#22304f;color:#fff;border-radius:10px;padding:12px 14px;' +
        'box-shadow:0 8px 24px rgba(0,0,0,.35);font-size:14px;line-height:1.5;' +
        'display:flex;align-items:center;gap:10px;';
      document.body.appendChild(toastEl);
    }
    toastEl.innerHTML = '';
    var span = document.createElement('span');
    span.style.flex = '1';
    span.textContent = message;
    toastEl.appendChild(span);

    if (shareUri && Share && typeof Share.share === 'function') {
      var shareBtn = document.createElement('button');
      shareBtn.type = 'button';
      shareBtn.textContent = '共有';
      shareBtn.style.cssText =
        'flex:none;background:#fff;color:#22304f;border:0;border-radius:8px;' +
        'padding:8px 14px;font-weight:700;min-height:40px;';
      shareBtn.addEventListener('click', function () {
        Share.share({ title: shareTitle || 'ことば一撰', files: [shareUri] }).catch(function () {
          /* キャンセル時は何もしない */
        });
      });
      toastEl.appendChild(shareBtn);
    }
    var closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.textContent = '閉じる';
    closeBtn.style.cssText =
      'flex:none;background:transparent;color:#fff;border:1px solid rgba(255,255,255,.5);' +
      'border-radius:8px;padding:8px 12px;min-height:40px;';
    closeBtn.addEventListener('click', hideToast);
    toastEl.appendChild(closeBtn);

    toastEl.style.display = 'flex';
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, 10000);
  }
  function hideToast() {
    if (toastEl) toastEl.style.display = 'none';
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = null;
  }

  /* ---------- 1. Blobダウンロードの横取り ---------- */
  function arrayBufferToBase64(buffer) {
    var bytes = new Uint8Array(buffer);
    var binary = '';
    var chunk = 0x8000;
    for (var i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(binary);
  }

  function saveBlobAsFile(filename, blob) {
    var safeName = String(filename || 'kotoba-issen.txt').replace(/[\\/:*?"<>|]/g, '_');
    return blob.arrayBuffer().then(function (buffer) {
      return Filesystem.writeFile({
        path: safeName,
        data: arrayBufferToBase64(buffer),
        directory: 'DOCUMENTS',
        recursive: true,
      });
    }).then(function (result) {
      showToast('「' + safeName + '」をドキュメントフォルダに保存しました。', result && result.uri, safeName);
    }).catch(function (err) {
      showToast('保存に失敗しました: ' + (err && err.message ? err.message : err));
    });
  }

  if (Filesystem && typeof Filesystem.writeFile === 'function') {
    document.addEventListener('click', function (event) {
      var anchor = event.target && event.target.closest
        ? event.target.closest('a[download]')
        : null;
      if (!anchor) return;
      var href = anchor.getAttribute('href') || '';
      if (href.indexOf('blob:') !== 0) return; // Blob以外は従来動作
      event.preventDefault();
      event.stopPropagation();
      var filename = anchor.getAttribute('download') || 'kotoba-issen.txt';
      fetch(href)
        .then(function (res) { return res.blob(); })
        .then(function (blob) { return saveBlobAsFile(filename, blob); })
        .catch(function (err) {
          showToast('保存に失敗しました: ' + (err && err.message ? err.message : err));
        });
    }, true); // capture: 既存ハンドラより先に受ける
  }

  /* ---------- 2. 外部URLはシステムブラウザへ ---------- */
  if (Browser && typeof Browser.open === 'function') {
    var originalOpen = window.open;
    window.open = function (url) {
      if (typeof url === 'string' && /^https?:\/\//i.test(url)) {
        Browser.open({ url: url }).catch(function () {
          if (originalOpen) originalOpen.call(window, url, '_blank');
        });
        return null;
      }
      return originalOpen ? originalOpen.apply(window, arguments) : null;
    };
  }

  /* ---------- 3. share / clipboard をプラグインへ ---------- */
  if (Share && typeof Share.share === 'function') {
    try {
      Object.defineProperty(window.navigator, 'share', {
        configurable: true,
        value: function (data) {
          data = data || {};
          return Share.share({
            title: data.title,
            text: data.text,
            url: data.url,
          });
        },
      });
    } catch (e) { /* 既存フォールバック維持 */ }
  }
  if (Clipboard && typeof Clipboard.write === 'function' && window.navigator.clipboard) {
    try {
      Object.defineProperty(window.navigator.clipboard, 'writeText', {
        configurable: true,
        value: function (text) {
          return Clipboard.write({ string: String(text) });
        },
      });
    } catch (e) { /* 既存フォールバック維持 */ }
  }

  /* ---------- 4. 「このアプリで開く」で渡されたファイル ---------- */
  var lastIncomingUrl = '';
  var lastIncomingAt = 0;

  function fileNameFromUrl(url) {
    try {
      var path = decodeURIComponent(String(url).split(/[?#]/)[0]);
      var name = path.split('/').filter(Boolean).pop() || '';
      // content:// の末尾が数字IDだけの場合はファイル名として使えない
      if (!name || /^\d+$/.test(name)) return '開いたファイル.txt';
      return name;
    } catch (e) {
      return '開いたファイル.txt';
    }
  }

  function looksLikeChatLog(text) {
    return /(^|\n)\s*you asked\s*(\n|$)/i.test(text) &&
      /(^|\n)\s*[A-Za-z][\w ]* response\s*(\n|$)/i.test(text);
  }

  function routeIncomingText(text, fileName) {
    var lower = fileName.toLowerCase();
    var attempts = 0;
    (function tryRoute() {
      attempts++;
      // 既存スクリプトの関数が定義されるまで少し待つ（起動直後対策）
      if (typeof window.handleFiles !== 'function' && attempts < 50) {
        setTimeout(tryRoute, 100);
        return;
      }
      try {
        if (/\.novel$/.test(lower)) {
          window.handleFiles([new File([text], fileName, { type: 'text/plain' })]);
          showToast('「' + fileName + '」を変換エリアに読み込みました。');
        } else if (looksLikeChatLog(text) && typeof window.addLog === 'function') {
          window.addLog(text, fileName);
          var logSection = document.getElementById('logSection');
          if (logSection) logSection.scrollIntoView({ behavior: 'smooth' });
          showToast('「' + fileName + '」をAI会話ログ抽出エリアに読み込みました。');
        } else if (typeof window.handleFiles === 'function') {
          window.handleFiles([new File([text], fileName, { type: 'text/plain' })]);
          showToast('「' + fileName + '」を変換エリアに読み込みました。');
        }
      } catch (err) {
        showToast('ファイルの読み込みに失敗しました: ' + (err && err.message ? err.message : err));
      }
    })();
  }

  function handleIncomingUrl(url) {
    if (!url) return;
    var now = Date.now();
    // 起動直後は getLaunchUrl と appUrlOpen の両方が来ることがある
    if (url === lastIncomingUrl && now - lastIncomingAt < 3000) return;
    lastIncomingUrl = url;
    lastIncomingAt = now;

    var fileName = fileNameFromUrl(url);
    var readViaFilesystem = (Filesystem && typeof Filesystem.readFile === 'function')
      ? Filesystem.readFile({ path: url, encoding: 'utf8' }).then(function (result) {
          return typeof result.data === 'string' ? result.data : String(result.data || '');
        })
      : Promise.reject(new Error('Filesystem unavailable'));

    readViaFilesystem.catch(function () {
      // content:// 等で読めない場合のフォールバック
      if (typeof Cap.convertFileSrc === 'function') {
        return fetch(Cap.convertFileSrc(url)).then(function (res) { return res.text(); });
      }
      throw new Error('このファイルを開けませんでした');
    }).then(function (text) {
      routeIncomingText(text, fileName);
    }).catch(function (err) {
      showToast('ファイルを開けませんでした。アプリ内の「ファイルを選ぶ」から開いてみてください。' +
        (err && err.message ? '（' + err.message + '）' : ''));
    });
  }

  if (App) {
    if (typeof App.addListener === 'function') {
      App.addListener('appUrlOpen', function (event) {
        handleIncomingUrl(event && event.url);
      });
    }
    if (typeof App.getLaunchUrl === 'function') {
      App.getLaunchUrl().then(function (result) {
        if (result && result.url) handleIncomingUrl(result.url);
      }).catch(function () { /* 通常起動 */ });
    }
  }
})();
