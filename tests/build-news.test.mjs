import assert from "node:assert/strict";
import { access, cp, mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { buildNews, parseFeed } from "../scripts/build-news.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const article = {
  id: "fes-001", date: "2026-12-26", label: "イベント", title: "<b>題名</b>", description: "説明 \"引用\"",
  photo: "https://www.nonii.co.jp/images/a.jpg", url: null,
  blocks: [{ type: "h2", text: "見出し" }, { type: "p", text: "<script>x</script>\n詳しくは（https://example.com/a?b=1&c=2）" }, { type: "list", items: ["ひとつ"] }, { type: "image", src: "https://example.com/x.jpg" }],
};
const feed = (...articles) => ({ version: 1, articles });

async function copySite(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), "oimofes-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  for (const file of ["site/information/index.html", "site/privacy/index.html", "data/news-pages.json"]) await cp(path.join(ROOT, file), path.join(root, file));
  return root;
}
const page = (root, id) => path.join(root, "site/information", id, "index.html");

test("記事のページと一覧を作り、外した記事は消す", async (t) => {
  const root = await copySite(t);
  await buildNews(feed(article, { ...article, id: "np-1", url: "https://www.nonii.co.jp/news/np-1.html" }), root);
  const html = await readFile(page(root, "fes-001"), "utf8");
  assert.match(html, /<h1>&lt;b&gt;題名&lt;\/b&gt;<\/h1>/);
  assert.match(html, /&lt;script&gt;x&lt;\/script&gt;<br>詳しくは（<a href="https:\/\/example\.com\/a\?b=1&amp;c=2"/);
  assert.match(html, /rel="canonical" href="https:\/\/oimofes\.jp\/information\/fes-001\/"/);
  assert.match(html, /href="\.\.\/\.\.\/custom\.css"/);
  assert.doesNotMatch(html, /"\.\.\/(custom|oimo|wp-)|example\.com\/x\.jpg|プライバシーポリシーは|制定日/);
  assert.match(await readFile(page(root, "np-1"), "utf8"), /rel="canonical" href="https:\/\/www\.nonii\.co\.jp\/news\/np-1\.html"/);

  const { removed } = await buildNews(feed(article), root);
  assert.deepEqual(removed, ["np-1"]);
  await assert.rejects(access(page(root, "np-1")));
  assert.match(await readFile(path.join(root, "site/information/index.html"), "utf8"), /href="\.\/fes-001\/"/);
});

test("記事が無いときの一覧は、前からのページと変わらない", async (t) => {
  const root = await copySite(t);
  await buildNews(feed(article), root);
  await buildNews(feed(), root);
  assert.doesNotMatch(await readFile(path.join(root, "site/information/index.html"), "utf8"), /oimo-news__list/);
});

test("形の違うデータでは、何も変えずに失敗する", async (t) => {
  const root = await copySite(t);
  for (const bad of [{}, { version: 2, articles: [] }, feed({ ...article, id: "../x" }), feed(null)]) assert.throws(() => parseFeed(bad), /形が違います/);
  await assert.rejects(buildNews(feed(article, { ...article, date: "" }), root));
  await assert.rejects(access(page(root, "fes-001")));
});
