#!/usr/bin/env node
// site/ の HTML から site/sitemap.xml を作り直す。
// 公開 (deploy-pages.yml) の直前に毎回実行するので、ページを足しても手で直す必要はない。
//
// - URL は各ページの <link rel="canonical"> をそのまま使う (検索エンジンに伝えている正式な場所と一致させる)
// - robots に noindex があるページは載せない
// - WordPress から引き継いだ自動の一覧ページ (投稿者・カテゴリー・タグ・日付別) は
//   中身が他ページの抜粋だけで薄いため載せない (ページ自体は残すので、リンクからは辿れる)
// - 日本語を含む URL はサイトマップの決まりに合わせてパーセントエンコードする
//
// 使い方: node scripts/build-sitemap.mjs

import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SITE_DIR = path.join(ROOT, "site");
const ORIGIN = "https://oimofes.jp";

/** 載せない一覧ページ (site/ からの相対パスの先頭) */
const EXCLUDED_PREFIXES = ["author/", "category/", "tag/", "wp-content/", "wp-includes/"];
/** 日付別の一覧 (例 2023/07/03/) */
const DATE_ARCHIVE = /^\d{4}\/\d{2}(\/\d{2})?\//;

async function listHtmlFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map(async (entry) => {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) return listHtmlFiles(full);
      return entry.name.endsWith(".html") ? [full] : [];
    }),
  );
  return nested.flat();
}

function isExcluded(relativePath) {
  if (relativePath === "404.html") return true;
  if (DATE_ARCHIVE.test(relativePath)) return true;
  return EXCLUDED_PREFIXES.some((prefix) => relativePath.startsWith(prefix));
}

function canonicalOf(html) {
  const match = html.match(/<link[^>]+rel=["']canonical["'][^>]*>/i);
  if (!match) return null;
  const href = match[0].match(/href=["']([^"']+)["']/i);
  return href ? href[1].trim() : null;
}

function isNoindex(html) {
  const match = html.match(/<meta[^>]+name=["']robots["'][^>]*>/i);
  return Boolean(match && /noindex/i.test(match[0]));
}

/** 日本語などをエンコードし、既にエンコード済みの部分は二重にしない */
function encodeUrl(url) {
  return encodeURI(decodeURI(url));
}

function escapeXml(value) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

async function collectUrls() {
  const files = await listHtmlFiles(SITE_DIR);
  const urls = new Set();
  const skipped = [];
  for (const file of files) {
    const relativePath = path.relative(SITE_DIR, file).split(path.sep).join("/");
    if (isExcluded(relativePath)) continue;
    const html = await readFile(file, "utf8");
    const canonical = canonicalOf(html);
    if (!canonical || !canonical.startsWith(`${ORIGIN}/`)) {
      skipped.push(`${relativePath} (canonical なし、または別のサイト)`);
      continue;
    }
    if (isNoindex(html)) {
      skipped.push(`${relativePath} (noindex)`);
      continue;
    }
    urls.add(encodeUrl(canonical));
  }
  // トップを先頭に、残りは読みやすい順に並べる (毎回同じ順にして差分を出さない)
  const sorted = [...urls].sort((a, b) => {
    if (a === `${ORIGIN}/`) return -1;
    if (b === `${ORIGIN}/`) return 1;
    return a.localeCompare(b);
  });
  return { urls: sorted, skipped };
}

function renderSitemap(urls) {
  const body = urls.map((url) => `  <url>\n    <loc>${escapeXml(url)}</loc>\n  </url>`).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`;
}

async function main() {
  const { urls, skipped } = await collectUrls();
  if (urls.length === 0) {
    throw new Error("サイトマップに載せるページが1つもありません。site/ の中身を確認してください。");
  }
  await writeFile(path.join(SITE_DIR, "sitemap.xml"), renderSitemap(urls), "utf8");
  console.log(`site/sitemap.xml を作りました (${urls.length} ページ)`);
  for (const line of skipped) console.log(`  載せなかった: ${line}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
