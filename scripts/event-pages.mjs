// ポータルのイベント (slug) と、その内容を書き込むページ (site/ からの相対パス) の対応表。
//
// fetch-hp-exhibitors.mjs / fetch-hp-sponsors.mjs / fetch-display-slots.mjs が使う。
// イベントごとにページを分けているので、終わったイベントの取り込みがトップを書き換えることはない。
// 次のイベントで取り込みを使うときは、
//   1. ここに 1 行足す
//   2. そのページに目印 (SHOPS / SPONSORS / SLOT) を置く
//   3. リポジトリの Variables の OIMO_EVENT_SLUG を新しい slug にする
export const EVENT_PAGES = {
  'oimo-fes-fujicity-2026': 'fujicity-2026/index.html',
  'oimo-fes-2027': 'index.html',
};

/** slug に対応するページ。表に無いときは止める (別のイベントのページを壊さないため) */
export function eventPage(slug) {
  const page = EVENT_PAGES[slug];
  if (!page) {
    console.error(`!! scripts/event-pages.mjs に "${slug}" のページがありません`);
    process.exit(1);
  }
  return page;
}

/** そのページから site/ へ戻る相対パス ("./" や "../") */
export function rootPrefix(page) {
  const depth = page.split('/').length - 1;
  return depth ? '../'.repeat(depth) : './';
}
