#!/usr/bin/env node
/**
 * nonii のお知らせ管理 (nonii.co.jp の /admin/) で「おいもフェス」を選んだ記事を取り込む。
 *
 *   node scripts/build-news.mjs
 *
 * - site/information/<記事ID>/index.html を作る。頭・ヘッダー・フッターは site/privacy/index.html から写す
 * - site/information/index.html の NEWS:START 〜 NEWS:END に一覧を書く
 * - 前に作って、今回のデータに無い記事のページは消す (data/news-pages.json に作った ID を残す)
 *
 * 本文は文字と写真だけで届く。HTML として解釈せず、すべて文字に直してから書き込む。
 * 読めない・形が違うときは、何も変えずに失敗する。
 */
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FEED_URL = "https://www.nonii.co.jp/feeds/oimofes.json";
const IMAGE_BASE = "https://www.nonii.co.jp/images/";
const ORIGIN = "https://oimofes.jp";
const FEED_VERSION = 1;
const TIMEOUT_MS = 20_000;
const NEWS_BLOCK = /<!-- NEWS:START[^>]*-->[\s\S]*?<!-- NEWS:END -->/;
const NEWS_START = "<!-- NEWS:START (scripts/build-news.mjs が生成。直接編集しない) -->";

const isText = (value) => typeof value === "string";
const isImage = (value) => isText(value) && value.startsWith(IMAGE_BASE);

export function escapeHtml(value) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** 文の中の URL をリンクにし、改行を残す。 */
export function renderText(text) {
  return text
    .split(/(https?:\/\/[\w\-./?=&%#~+:@!$*,;]+)/)
    .map((part) => {
      const safe = escapeHtml(part);
      return /^https?:\/\//.test(part) ? `<a href="${safe}" target="_blank" rel="noopener noreferrer">${safe}</a>` : safe;
    })
    .join("")
    .replace(/\n/g, "<br>");
}

const renderPhoto = (src, alt) => `<img class="oimo-news__photo" src="${escapeHtml(src)}" alt="${escapeHtml(alt)}" loading="lazy" decoding="async">`;

function renderBlock(block) {
  if (block?.type === "image" && isImage(block.src)) return renderPhoto(block.src, isText(block.alt) ? block.alt : "");
  if (block?.type === "h2" && isText(block.text)) return `<h2>${escapeHtml(block.text)}</h2>`;
  if (block?.type === "p" && isText(block.text)) return `<p>${renderText(block.text)}</p>`;
  if (block?.type === "list" && Array.isArray(block.items)) {
    return `<ul>${block.items.filter(isText).map((item) => `<li>${renderText(item)}</li>`).join("")}</ul>`;
  }
  return "";
}

/** 形の合わない記事は止める (黙って消すと、出したはずの記事が無いことに気づけない)。 */
export function parseFeed(feed) {
  if (feed?.version !== FEED_VERSION || !Array.isArray(feed.articles)) throw new Error("お知らせのデータの形が違います");
  return feed.articles.map((raw) => {
    const isValid = /^[a-z0-9][a-z0-9-]*$/.test(raw?.id ?? "") && /^\d{4}-\d{2}-\d{2}$/.test(raw.date ?? "")
      && isText(raw.title) && Array.isArray(raw.blocks);
    if (!isValid) throw new Error(`お知らせの記事の形が違います: ${raw?.id}`);
    return {
      id: raw.id, date: raw.date, title: raw.title, blocks: raw.blocks,
      label: isText(raw.label) ? raw.label : "お知らせ",
      description: isText(raw.description) ? raw.description : "",
      photo: isImage(raw.photo) ? raw.photo : null,
      url: isText(raw.url) && raw.url.startsWith("https://") ? raw.url : null,
    };
  });
}

const meta = ({ date, label }) => `<time datetime="${date}">${date.replaceAll("-", ".")}</time>　${escapeHtml(label)}`;

export function renderList(articles) {
  if (!articles.length) return `${NEWS_START}<!-- NEWS:END -->`;
  const items = articles.map((article) => `      <li><a href="./${article.id}/">
        ${article.photo ? `<img src="${escapeHtml(article.photo)}" alt="" loading="lazy" decoding="async">` : ""}
        <span class="oimo-news__meta">${meta(article)}</span>
        <strong>${escapeHtml(article.title)}</strong>
      </a></li>`);
  return `${NEWS_START}
<section class="oimo-section oimo-news" aria-label="新しいお知らせ">
  <div class="oimo-section__inner">
    <ul class="oimo-news__list">
${items.join("\n")}
    </ul>
  </div>
</section>
<!-- NEWS:END -->`;
}

function replaceOnce(html, pattern, replacement) {
  if (!pattern.test(html)) throw new Error(`ひな形に ${pattern} が見つかりません`);
  return html.replace(pattern, () => replacement);
}

/** template は site/privacy/index.html。1段深い場所に置くので、相対パスを直す。 */
export function renderPage(template, article) {
  const hasCover = article.photo && !article.blocks.some((block) => block?.src === article.photo);
  const main = `<main id="main">
<section class="oimo-section">
  <div class="oimo-section__inner oimo-section__inner--narrow">
    <article class="oimo-policy oimo-news__article">
      <p class="oimo-news__meta">${meta(article)}</p>
      <h1>${escapeHtml(article.title)}</h1>
      ${[hasCover ? renderPhoto(article.photo, "") : "", ...article.blocks.map(renderBlock)].filter(Boolean).join("\n      ")}
      <p class="oimo-news__back"><a href="../">お知らせ一覧へ</a></p>
    </article>
  </div>
</section>
</main>`;
  const canonical = article.url ?? `${ORIGIN}/information/${article.id}/`;
  return [
    [/<title>[\s\S]*?<\/title>/, `<title>${escapeHtml(article.title)} - おいもフェス</title>`],
    [/<meta name="description"[^>]*>/, `<meta name="description" content="${escapeHtml(article.description)}">`],
    [/<link rel="canonical"[^>]*>/, `<link rel="canonical" href="${escapeHtml(canonical)}">`],
    [/<main id="main">[\s\S]*<\/main>/, main],
  ].reduce((html, [pattern, replacement]) => replaceOnce(html, pattern, replacement), template.replaceAll('"../', '"../../'));
}

export async function buildNews(feed, root = ROOT) {
  const articles = parseFeed(feed);
  const listDir = path.join(root, "site/information");
  const listFile = path.join(listDir, "index.html");
  const pagesFile = path.join(root, "data/news-pages.json");
  const template = await readFile(path.join(root, "site/privacy/index.html"), "utf8");
  const previous = JSON.parse(await readFile(pagesFile, "utf8"));
  // 途中で失敗して半端に残らないよう、書く前に全部作る
  const list = replaceOnce(await readFile(listFile, "utf8"), NEWS_BLOCK, renderList(articles));
  const pages = articles.map((article) => ({ id: article.id, html: renderPage(template, article) }));

  for (const { id, html } of pages) {
    await mkdir(path.join(listDir, id), { recursive: true });
    await writeFile(path.join(listDir, id, "index.html"), html);
  }
  await writeFile(listFile, list);
  const ids = pages.map(({ id }) => id).sort();
  const stale = previous.filter((id) => /^[a-z0-9][a-z0-9-]*$/.test(id) && !ids.includes(id));
  await Promise.all(stale.map((id) => rm(path.join(listDir, id), { recursive: true, force: true })));
  await writeFile(pagesFile, `${JSON.stringify(ids, null, 2)}\n`);
  return { count: ids.length, removed: stale };
}

async function main() {
  const response = await fetch(FEED_URL, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) throw new Error(`お知らせを読めませんでした (${response.status})`);
  const { count, removed } = await buildNews(await response.json());
  console.log(`お知らせ ${count} 件を書き出しました${removed.length ? ` (消したページ: ${removed.join(", ")})` : ""}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) await main();
