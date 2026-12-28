/**
 * おいもフェス お問い合わせフォーム
 * ===========================================================================
 * 入力内容をイベント管理ポータルへ送る。届いた内容は event@nonii.co.jp に通知され、
 * ポータルの「HP お問い合わせ」(/admin/hp-inquiries) から返信できる。
 * 受け口の決まり (種類の文字・文字数・受け付けるドメイン) は、
 * event-nonii-portal の src/lib/hp-contact.ts にある。
 * ===========================================================================
 */
(function () {
  'use strict';

  var ENDPOINT = 'https://event-portal.nonii.co.jp/api/public/hp-contact';
  var SITE_KEY = 'oimofes';
  var MAIL_TO = 'event@nonii.co.jp';
  var FALLBACK = '送信できませんでした。お手数ですが ' + MAIL_TO + ' 宛にメールでお問い合わせください。';

  var form = document.getElementById('oimo-contact');
  if (!form) return;

  var status = document.getElementById('oimo-status');
  var submit = form.querySelector('.oimo-form__submit');
  var message = document.getElementById('oimo-message');
  var counter = document.getElementById('oimo-count');
  // 開いてすぐの送信は、ポータルが機械とみなす。その判定に使う
  var startedAt = Date.now();

  // 文字数の表示
  if (message && counter) {
    message.addEventListener('input', function () {
      counter.textContent = String(message.value.length);
    });
  }

  function show(text, kind) {
    if (!status) return;
    status.textContent = text;
    status.className = 'oimo-form__note' + (kind ? ' is-' + kind : '');
  }

  function findError() {
    var fields = form.elements;
    if (!fields.name.value.trim()) return { field: fields.name, text: 'お名前をご入力ください。' };
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.email.value.trim())) {
      return { field: fields.email, text: 'メールアドレスの形式をご確認ください。' };
    }
    if (!fields.category.value) return { field: fields.category, text: 'お問い合わせ内容をお選びください。' };
    if (!fields.message.value.trim()) return { field: fields.message, text: 'メッセージをご入力ください。' };
    return null;
  }

  form.addEventListener('submit', function (ev) {
    ev.preventDefault();

    var error = findError();
    if (error) {
      show(error.text, 'error');
      error.field.focus();
      return;
    }

    var data = new FormData(form);
    data.set('site', SITE_KEY);
    data.set('elapsed', String(Date.now() - startedAt));

    submit.disabled = true;
    show('送信しています…', 'busy');

    fetch(ENDPOINT, { method: 'POST', body: data, mode: 'cors', credentials: 'omit' })
      .then(function (res) { return res.json(); })
      .then(function (result) {
        if (!result || !result.ok) {
          show((result && result.error) || FALLBACK, 'error');
          return;
        }
        form.reset();
        if (counter) counter.textContent = '0';
        show('送信しました。ご入力のメールアドレスに受付のメールをお送りしています。', 'done');
        // アクセス解析 (oimo-analytics.js) に送信完了を知らせる。内容は渡さない
        document.dispatchEvent(new CustomEvent('oimo:contact-sent'));
      })
      .catch(function (err) {
        console.error('お問い合わせの送信に失敗しました', err);
        show(FALLBACK, 'error');
      })
      .then(function () {
        submit.disabled = false;
      });
  });
})();
