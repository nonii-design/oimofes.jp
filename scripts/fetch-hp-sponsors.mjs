#!/usr/bin/env node
// =============================================================================
// イベント管理ポータルの「HPのスポンサー欄」を取得して、トップページの「スポンサー企業」を書き換える
// スクリプト (依存パッケージなし)
//
//   HP_EXHIBITORS_TOKEN=xxxx node scripts/fetch-hp-sponsors.mjs
//
// やること:
//   1. GET /api/public/hp-sponsors?event=<slug> で、ポータルで「HPに載せる」にしたロゴを取得
//   2. ロゴ画像を site/wp-content/uploads/portal/<slug>/sponsors/ に保存 (使わなくなった画像は消す)
//   3. イベントのページ (scripts/event-pages.mjs) の <!-- SPONSORS:START --> 〜 <!-- SPONSORS:END --> の中を作り直す
//      段 (協賛プラン) ごとに 1 行。ロゴの枠の大きさは段ごとにポータルで決めた横幅 (高さはその半分)。
//      行の style に --oimo-sponsor-w / --oimo-sponsor-h として書き、custom.css の .oimo-sponsor-logos が使う
//
// 載せるロゴが 0 社のときは何もしない (いまの HTML がそのまま残る)。
// トークンが無い場合も何もせず正常終了する。
//
// 環境変数:
//   HP_EXHIBITORS_TOKEN  ポータルの公開 API のトークン (必須。出店者一覧と同じ)
//   HP_PORTAL_URL        ポータルの URL   (既定: https://event-portal.nonii.co.jp)
//   OIMO_EVENT_SLUG      イベントの slug  (既定: oimo-fes-fujicity-2026)
//   OUT_DIR              サイトのディレクトリ (既定: site)
//
// 対応する API: GET /api/public/hp-sponsors?event=<slug>
//   → { event, generatedAt, showTierNames,
//       tiers: [{ key, name, gap, width, height, sponsors: [{ name, url, logoUrl }] }] }
//   width・height はロゴの枠 (px、パソコン)。スマホは CSS で 0.62 倍にする
// =============================================================================
import { mkdir, readFile, readdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { eventPage, rootPrefix } from './event-pages.mjs';

const TOKEN = process.env.HP_EXHIBITORS_TOKEN || '';
const PORTAL = (process.env.HP_PORTAL_URL || 'https://event-portal.nonii.co.jp').replace(/\/$/, '');
const EVENT_SLUG = process.env.OIMO_EVENT_SLUG || 'oimo-fes-fujicity-2026';
const OUT_DIR = process.env.OUT_DIR || 'site';

// 書き込み先はイベントごとのページ (scripts/event-pages.mjs)
const INDEX = path.join(OUT_DIR, eventPage(EVENT_SLUG));
const IMAGE_DIR_REL = `wp-content/uploads/portal/${EVENT_SLUG}/sponsors`;
const IMAGE_DIR = path.join(OUT_DIR, IMAGE_DIR_REL);
const START = '<!-- SPONSORS:START';
const END = '<!-- SPONSORS:END -->';
// 枠の大きさの範囲 (ポータルの src/lib/hp-sponsor-display.ts と同じ)。以前の形式 (size: L/M/S) も読む
const LEGACY_WIDTH = { L: 240, M: 170, S: 120 };
function boxOf(tier) {
  const raw = Number(tier.width) || LEGACY_WIDTH[tier.size] || 120;
  const w = Math.min(320, Math.max(80, Math.round(raw)));
  const h = Math.min(160, Math.max(40, Math.round(Number(tier.height) || w / 2)));
  // ロゴ同士の余白 (0〜80px)。無ければ 32px
  const g = Number.isFinite(Number(tier.gap)) && tier.gap !== null && tier.gap !== '' ? Math.min(80, Math.max(0, Math.round(Number(tier.gap)))) : 32;
  return { w, h, g };
}
const IMAGE_EXT = /\.(png|jpe?g|webp|gif)$/i;

const esc = (v) =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const safeUrl = (v) => (/^https?:\/\/[^\s"<>]+$/i.test(String(v ?? '')) ? String(v) : '');

/** ポータルの公開URLのファイル名をそのまま使う (中身が変わるとポータル側で名前が変わる) */
function fileNameFor(logoUrl, index) {
  const base = decodeURIComponent(new URL(logoUrl).pathname.split('/').pop() || '');
  const ext = (base.match(IMAGE_EXT)?.[0] || '.png').toLowerCase();
  const folder = new URL(logoUrl).pathname.split('/').slice(-2, -1)[0] || `logo${index}`;
  return `${folder}-${base.replace(IMAGE_EXT, '')}`.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 120) + ext;
}

async function download(url, dest) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`画像を取得できませんでした (HTTP ${res.status}): ${url}`);
  await writeFile(dest, Buffer.from(await res.arrayBuffer()));
}

function render(data, files) {
  const lines = [
    `${START} (ポータルの「HPのスポンサー欄」から scripts/fetch-hp-sponsors.mjs が書き換える。手で編集しない) -->`,
    '    <div class="oimo-sponsors" data-reveal>',
  ];
  for (const tier of data.tiers) {
    const { w, h, g } = boxOf(tier);
    if (data.showTierNames && tier.name) lines.push(`      <p class="oimo-sponsors__tier">${esc(tier.name)}</p>`);
    lines.push(`      <div class="oimo-sponsor-logos" style="--oimo-sponsor-w: ${w}px; --oimo-sponsor-h: ${h}px; --oimo-sponsor-gap: ${g}px">`);
    for (const s of tier.sponsors) {
      const img = `<img src="${rootPrefix(eventPage(EVENT_SLUG))}${IMAGE_DIR_REL}/${esc(files.get(s.logoUrl))}" alt="${esc(s.name)}" loading="lazy" decoding="async" width="${w}" height="${h}">`;
      const href = safeUrl(s.url);
      lines.push(
        href
          ? `        <a class="oimo-sponsor-logos__item" href="${esc(href)}" target="_blank" rel="noopener">${img}</a>`
          : `        <span class="oimo-sponsor-logos__item">${img}</span>`,
      );
    }
    lines.push('      </div>');
  }
  lines.push('    </div>', `    ${END}`);
  return lines.join('\n');
}

async function main() {
  if (!TOKEN) {
    console.log('HP_EXHIBITORS_TOKEN が無いため、スポンサー欄は今のままにします。');
    return;
  }
  const api = `${PORTAL}/api/public/hp-sponsors?event=${encodeURIComponent(EVENT_SLUG)}`;
  const res = await fetch(api, { headers: { Authorization: `Bearer ${TOKEN}` } });
  if (!res.ok) {
    console.error(`ポータルから取得できませんでした (HTTP ${res.status}): ${api}`);
    if (res.status === 401) console.error('   HP_EXHIBITORS_TOKEN がポータルの HP_EXHIBITORS_PUBLIC_TOKEN と同じか確認してください。');
    process.exit(1);
  }
  const data = await res.json();
  const tiers = (Array.isArray(data.tiers) ? data.tiers : [])
    .map((t) => ({ ...t, sponsors: (t.sponsors || []).filter((s) => safeUrl(s.logoUrl)) }))
    .filter((t) => t.sponsors.length > 0);
  const count = tiers.reduce((n, t) => n + t.sponsors.length, 0);
  console.log(`==> ${EVENT_SLUG}: HPに載せるロゴ ${count} 社`);
  if (count === 0) {
    console.log('   0 社のため、スポンサー欄は今のままにします。');
    return;
  }

  const html = await readFile(INDEX, 'utf8');
  const s = html.indexOf(START);
  const e = html.indexOf(END);
  if (s < 0 || e < s) throw new Error(`${INDEX} に ${START} 〜 ${END} が見つかりません`);

  await mkdir(IMAGE_DIR, { recursive: true });
  const files = new Map();
  for (const [i, s2] of tiers.flatMap((t) => t.sponsors).entries()) {
    if (files.has(s2.logoUrl)) continue;
    const name = fileNameFor(s2.logoUrl, i);
    files.set(s2.logoUrl, name);
    await download(s2.logoUrl, path.join(IMAGE_DIR, name));
  }
  const keep = new Set(files.values());
  for (const f of await readdir(IMAGE_DIR)) {
    if (!keep.has(f)) await unlink(path.join(IMAGE_DIR, f));
  }

  const next = html.slice(0, s) + render({ ...data, tiers }, files) + html.slice(e + END.length);
  if (next !== html) {
    await writeFile(INDEX, next);
    console.log('   スポンサー欄を書き換えました。');
  } else {
    console.log('   スポンサー欄に変更はありませんでした。');
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
