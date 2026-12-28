# CLAUDE.md

このリポジトリは、WordPress で構築されていた https://oimofes.jp/ (おいもフェス) を
静的サイトとして複製し、AI と一緒に編集・更新していくためのものです。

## 構成

- `site/` — 公開される静的サイト本体 (HTML / CSS / JS / 画像)。編集対象はここ。
- `PAGES.md` — 全ページの URL・ファイルパス・タイトルの一覧。**ページを探すときはまずこれを読む。**
- `partials/` — 全ページ共通のヘッダー (`header.html`) とフッター (`footer.html`)。**ここを直して `node scripts/sync-partials.mjs`。**
- `data/shops.json` — 店舗一覧のデータ。**ここを直して `node scripts/build-shops.mjs`。**
  `portal` が付いたグループはイベント管理ポータルの「HP掲載 出店者」から
  `scripts/fetch-hp-exhibitors.mjs` が自動で置き換えるので直接編集しない (README「店舗一覧をイベント管理ポータルから自動更新する」)。
- `site/information/<記事ID>/` と、お知らせ一覧の `NEWS:START` 〜 `NEWS:END` — **手で編集しない。**
  nonii のお知らせ管理 (nonii.co.jp の `/admin/`) で「おいもフェス」を選んだ記事を、`scripts/build-news.mjs` が
  1 時間ごとに取り込む (`.github/workflows/news.yml`)。直すのも消すのもお知らせ管理で行う。
  すぐ出したいときは Actions の「Sync news」を手で実行する。試験は `node --test tests/*.test.mjs`。
- `scripts/` — 複製・後処理・生成スクリプト。上の 2 つと `build-fonts.py` / `fetch-instagram.mjs` /
  `fix-jsonld-urls.mjs` (構造化データの URL を直す) /
  `cap-mobile-headings.mjs` (スマホでの見出しの上限) 以外は通常触らない。
- `site/sitemap.xml` — 検索エンジン向けのページ一覧。**手で編集しない。** 公開のたびに
  `scripts/build-sitemap.mjs` が各ページの canonical から作り直す (投稿者・カテゴリー・タグ・日付別の一覧ページは載せない)。
  `site/robots.txt` はサイトマップの場所を伝えるだけ。
- `.github/workflows/` — 複製 (mirror.yml) と公開 (deploy-pages.yml) のワークフロー。

## 編集ルール

1. **`site/` 内の HTML を直接編集する。** ビルド工程はない。保存した内容がそのまま公開される。
2. **リンクや画像のパスは相対パスのまま維持する。** `../wp-content/uploads/...` のような形式が正。
   `https://oimofes.jp/...` のような絶対 URL を新たに書かない。
   **ただし `<head>` の構造化データ (JSON-LD) と `<link rel="canonical">` は例外で、絶対 URL で書く。**
   検索エンジンはページの場所に関係なく同じ URL として読む必要があるため。
   複製時に JSON-LD の中まで相対パスにされてトップを指す `item` が空文字になり、
   Search Console にパンくずの重大な問題として報告された。直すには
   `node scripts/fix-jsonld-urls.mjs` (何度実行してもよい)。
3. **ヘッダー・フッター・ナビなど共通部分を変えるときは、全ページに同じ変更を適用する。**
   `PAGES.md` の一覧をもとに `site/**/*.html` を横断的に確認し、`Grep` で該当箇所を洗い出してから直す。
4. **CSS の変更は既存のテーマ CSS に追記するのではなく、`site/custom.css` を作り全ページから読み込む** 形を推奨する
   (元テーマ / ページビルダー Colibri の CSS は圧縮済みで巨大なため、直接編集すると差分が追えなくなる)。
   ページ固有のスタイルは各 HTML の `<head>` 内に `<style>` としてインラインで書かれているので、そちらは直接編集してよい。
5. **画像を追加するときは `site/wp-content/uploads/` 配下に置く。** 既存の構成に合わせる。
6. **`scripts/mirror.sh` を再実行すると `site/` が元サイトの内容で上書きされる。**
   手作業で編集を始めた後は、ユーザーの明確な指示なしに再実行しない。
   **独自ドメインを GitHub Pages に向けたあとは、複製元がこのサイト自身になるため実行してはいけない。**
   (自分の出力を取り込んで上書きすることになる)
7. **お問い合わせフォームは自前の実装に置き換え済み。**
   `site/contact-form.js` がイベント管理ポータルの `POST /api/public/hp-contact` へ送り、
   event@nonii.co.jp への通知と、ポータルの「HP お問い合わせ」に届く。`select` の value はポータルの
   `HP_CONTACT_CATEGORIES` と同じ文字にする。見た目は `custom.css` の「お問い合わせフォーム」。
   WordPress 由来の他の動的機能 (検索、コメント) は静的サイトでは動かない。
8. **`<!-- INSTAGRAM:START -->` 〜 `<!-- INSTAGRAM:END -->` の中は手で編集しない。**
   `scripts/fetch-instagram.mjs` が 6 時間おきに自動生成している (2 か所ある)。
   **欄ごとに別のアカウントを出す**: `INSTAGRAM` =「おいもフォト」欄 = @oimo.photo、
   `INSTAGRAM2` =「Instagram」欄 = @oimo.fes。Instagram API はトークンの持ち主の投稿しか
   返さないので、アカウントごとにトークンが要る (`INSTAGRAM_TOKEN_PHOTO` / `INSTAGRAM_TOKEN`)。
   片方が未設定・期限切れのときは、その欄だけ今の表示のまま残す (画像も消さない)。
   取り込む枚数はスクリプト冒頭の `SLOTS` の `count`、並べ方は `custom.css`。
   **欄ごとに違う**: 「Instagram」欄 = `.oimo-ig__grid` (パソコン 1 行 4 枚で 8 枚 /
   スマホ 1 行 2 枚・5 枚目からは非表示で 4 枚)、「おいもフォト」欄 = `.oimo-ig--photo`
   (パソコン・スマホとも 3 列 × 3 行 = 9 枚)。**`count` を増やすときは CSS の列数と、
   スマホの間引き (`nth-child(n + 5)`) の対象から外れているかも合わせて見る。**
   API から取る件数は `count` のいちばん大きいものに自動で合わせる。
   **bot の push は他のワークフローを起動しない** ので、投稿を取り込むワークフローは
   最後に `gh workflow run deploy-pages.yml` で公開を明示的に実行している
   (`permissions: actions: write` が要る)。これが無いと、取り込んでも公開サイトに出ない。
9. **画像を追加したら `python3 scripts/optimize-images.py` を実行する。**
   元サイトには表示サイズに対して極端に大きな画像が含まれていた
   (ヘッダーのロゴは 34035x13284px / 8.9MB)。長辺 2000px を上限に縮小する。
10. **各ページの `<head>` 先頭にある `id="oimo-boot"` のブロックは消さない。**
   スタイルシートが 20 個以上あり、読み込み途中の崩れた状態が見えてしまうため、
   準備ができるまで下地を黄色で覆ってからふわりと表示している。
   登場時の動きは `custom.css` の「ページ表示時のモーション」で定義している。
11. **HTML を大きく差し替えたら、`<div>` と `</div>` の数が合っているか必ず確認する。**
   Colibri の HTML は入れ子が深く、閉じタグを 1 つ落とすとページ全体のレイアウトが崩れる。

   ```bash
   python3 -c "import re;t=open('site/index.html',encoding='utf-8').read();b=t[t.find('<body'):];print(len(re.findall(r'<div\b',b))-len(re.findall(r'</div>',b)))"
   ```

   0 以外なら閉じタグが合っていない。
12. **ブランド書体「コーポレート・ロゴ ver3」は `site/fonts/*.woff2` (サブセット) で配信している。**
   元の OTF は `fonts-src/` に置く (gitignore 済み・再配布しない)。サイトに新しい文字を多く追加したら
   `python3 scripts/build-fonts.py` を再実行してサブセットを作り直す (足りない文字は代替フォントで表示される)。
   見出し・ナビ・ボタンが Corporate Logo、本文が Noto Sans JP。指定は `custom.css` の `--oimo-font-brand` /
   `--oimo-font-gothic` を使い、HTML に直接フォント名を書かない。Google Fonts は Noto Sans JP のみ読み込む。
13. **共通の UI の動きは `site/oimo-ui.js` (全ページで読み込み) と `custom.css` の「B:」の節にある。**
   ナビの固定表示 (`html.oimo-nav-stuck`)、スクロールに合わせた表示 (`.oimo-reveal` / `.is-in`)、
   現在地メニューの下線 (`li.oimo-active`)、ページ間の View Transitions を担う。
   **視差効果は `data-oimo-parallax="0.18"` を付けた要素に `--oimo-parallax` (px) を入れる形で作る。**
   プラスが「奥」(ページよりゆっくり動く)、マイナスが「手前」。動かすかどうかは CSS 側で
   `transform: translate3d(0, var(--oimo-parallax, 0px), 0)` を書いて決める (トップのヒーローが使っている)。
   ちらつき防止の登場アニメーションと `transform` を取り合わないよう、囲みの要素に付ける。
   このファイルは全体が 1 つの関数なので、**新しい機能を足すときは変数名を他とぶつけない**
   (同じ名前で `var` を書くと同じ変数になり、間引き用のフラグを共有して片方が動かなくなる)。
   ボタン・見出し・ナビの見た目は Colibri のインライン CSS より後に効かせるため `!important` で上書きしている。
   新しいブロックにも `.h-button` / `h2`〜`h6` / `.h-column` を使えば同じ見た目・動きになる。
   `data-aos` による表示アニメーションは無効化済みなので、新たに書かない。
   **表示期間を決めたいブロックには `data-oimo-from="YYYY-MM-DD"` / `data-oimo-to="YYYY-MM-DD"` を付ける。**
   その期間だけ表示される (開始日の 0:00 から終了日の終わりまで・**日本時間で判定**)。両方空なら常に表示。
   `data-oimo-force="off"` で強制非表示、`"on"` で強制表示。
   ヒーローのボランティア募集ボタン (`#volunteer`) がこれを使っている。
   ポータル側の slot_key は `entry.recruit` のまま (出店者募集ボタンから中身を差し替えた枠)。
   この値は `scripts/fetch-display-slots.mjs` がイベント管理ポータルから取り込むこともある
   (`.github/workflows/display-slots.yml`)。**ポータル連携中のブロックを手で編集しても、
   次回の取り込みで上書きされる。** 対応表はスクリプト冒頭の `SLOTS`。詳細は README。
   **`<!-- SLOT:START <slot_key> -->`〜`<!-- SLOT:END -->` の中は、期間だけでなく
   中身 (見出し・文章・ボタンの文言とリンク先) もポータルから生成する。** 同スクリプトの
   `render…` 関数が書き出すので、中を手で編集しない。ポータル側で枠を増やすときは
   `event-nonii-portal` の `src/lib/hp-display-slots.ts` の `DEFAULT_SLOTS` に 1 行足す
   (slot_key の末尾が `.button` ならボタン用、先頭が `notice.` ならお知らせ用の入力欄が出る)。
14. **ヘッダー・フッターは `partials/` が唯一の原本。** 各ページの `<!-- HEADER:START -->`〜`<!-- HEADER:END -->` と
   `<!-- FOOTER:START -->`〜`<!-- FOOTER:END -->` の中は `node scripts/sync-partials.mjs` が生成するので手で編集しない。
   メニューの項目やロゴを変えるときは `partials/header.html` を直してから同スクリプトを実行する
   (`{{ROOT}}` はページごとの相対パスに置き換わる)。
15. **店舗一覧は `data/shops.json` が原本。** `<!-- SHOPS:START <グループID> -->`〜`<!-- SHOPS:END -->` の中は
   `node scripts/build-shops.mjs` が生成する。店舗の追加・削除・並び替えは JSON を直して実行する。
   画像は `site/wp-content/uploads/` に置き、`python3 scripts/optimize-images.py` を先に実行すると
   縮小版が `srcset` に自動で入る。
   **写真は正方形に切りそろえて表示する** (`custom.css` の `.oimo-shop__link img`)。
   元の画像ファイルは加工せず、`object-fit: cover` で見た目だけ切り抜く。切り抜く位置は
   店舗ごとに `focus` (`"50% 20%"` / `"20%"`) で変えられ、`--oimo-focus` として入る。既定は `50% 8%`
   (上部に店名の帯がある写真が多いため)。この値はポータルの「HP掲載 出店者」→「HP での切り抜き位置」
   から `scripts/fetch-hp-exhibitors.mjs` が取り込むので、**ポータル連携中のエリアは JSON を手で
   直しても次回の取り込みで消える。**
   **列数はグループごとに `columns` で変えられる** (2 か 3。既定は 3。全国おいもエリアは 2)。
   スマホは常に 2 列 (`custom.css` の `.oimo-grid.oimo-shops`)。
   **表示だけを変えたいときは `data/shops.json` の `overrides` に書く。**
   取り込みのたびに当たるので、毎日の同期でも消えない。
   - `overrides.byName` … 店舗名をキーに `area` / `name` / `link` を上書き
   - `overrides.order` … 全国おいもエリアの並び順 (店舗名を並べる)。ポータルの並びは
     申込順なので HP で見せたい順とは別。**ここに無い店舗は末尾に回り、取り込みのログに出る**
     ので、出店が増えたら足す。今は「静岡開催なので遠方の店舗ほど珍しい」として
     富士市から遠い順にしている。
   **地域はポータルの `prefecture` = 出店者が登録した住所 (会社の所在地) で、チラシや地図に出す
   店舗の所在地とは別物。** ポータル側は請求などに使う正しい値なので書き換えず、ここで合わせる
   (例: 焼き芋専門店 芋やす = 登録は茨城県 / 店舗は浅草)。
16. **トップページ `site/index.html` は Colibri を使わない手書きの HTML。** jQuery / Swiper / Colibri の JS・CSS を
   読み込まず、`custom.css` の「C:」の節 (`.oimo-hero` / `.oimo-section` / `.oimo-card` / `.oimo-faq` など) と
   `oimo-ui.js` だけで動く。セクションを足すときは既存の `<section class="oimo-section">` の形に合わせる。
   `<body id="colibri">` の id は、下層ページ (Colibri 製) と同じ共通スタイルを当てるために残している。
   FAQ は `<details>` / `<summary>` で、JavaScript なしで開閉する。

17. **スマホでの見出しの大きさは 2 か所で抑えている。**
   Colibri は見出しの大きさを画面幅を見ずに決めるため、放っておくと幅 390px の画面に
   42px の見出しが出る。**パソコン表示は変えずに、狭い画面だけ上限を付ける** 形で直している。
   - テーマ既定 (`body h1` = 3.375em など) → `custom.css` の「スマホでの見出しの上限」。
     セレクタが `html body h1` (詳細度 0,0,3) なのは意図的で、テーマ既定には勝ち、
     ページごとの `#colibri .style-950 h1` (1,1,1) には負ける。**ここで `!important` を
     使うと、小さく指定してある見出し (店舗名など) まで大きくしてしまう。**
   - ページごとの指定 → `node scripts/cap-mobile-headings.mjs`。各ページのインライン CSS の
     **すぐ後ろに** `clamp()` 付きの指定を書き足す (目印 `/*oimo-cap*/`)。何度実行してもよい。
     まとめて末尾に足すと、後ろにあるルールにまで勝って逆に大きくなるので、必ず直後に置く。
   上限は同スクリプトの `CAP`。**上限より小さい指定は触らない (縮めるだけで拡げない)。**
   日本語は文字どうしのどこでも改行できるため、見出しには `word-break: keep-all` と
   `overflow-wrap: anywhere` を併せて当てている (`custom.css`)。
   変更したら、スマホ実測で「拡大 0 件」・パソコン実測で「変化 0 件」を確かめる。

18. **トップページは会場 (FUJICITY / SHIZUOKA) をタブで切り替える。**
   `<div data-oimo-edition="fujicity">` の入れ物に会場別の節をまとめ、その下に
   **共通の節 (お問い合わせ)** を置いている。
   **共通の節のうち Instagram / おいもでホッ (`<div data-oimo-shared>`) は、会場ごとに置く位置を変える。**
   ページには 1 つだけ置き (INSTAGRAM の目印を増やさない)、`oimo-ui.js` の `edPlaceShared` が
   いま出ている会場の `<div data-oimo-shared-slot>` の後ろへ動かす。
   FUJICITY は体験エリア (`#experience`) の直後、SHIZUOKA は出店者募集 (`#recruit-shizuoka`) の直後。
   置く位置を変えたいときは、その会場の中で `data-oimo-shared-slot` を動かすだけ。
   メニューの「おいもでホッ」はこの並びに合わせて「過去開催の様子」と「アクセス」の間。
   お知らせ・過去開催の様子は元から別ページ。
   切り替えの操作は **ヘッダーの会場セレクタ** (`partials/header.html` の
   `.oimo-header__venue`)。全ページのヘッダーに入っているが、**会場別の中身がある
   ページでだけ出る** (無ければ hidden のまま)。切替日もここが原本。
   - どちらを出すかは `oimo-ui.js` の「6. 会場の切り替え」が決める。
     **`?v=fujicity` / `?v=shizuoka`** が最優先、無ければ
     `data-oimo-switch="2026-10-26"` (日本時間) 以降かどうかで決まる。
   - **`data-oimo-edition-draft` が付いた会場は下書き。** タブに出ず、URL でも選べない。
     **中身が固まったらこの属性を外すだけで公開される** (タブも自動で出る)。
   - 出せる会場が 1 つだけのときは、セレクタごと隠れる。
   - **SHIZUOKA は 2026-10 に公開済み (下書き解除)。** 決まっている情報 (名称「おいもフェス SHIZUOKA 2027」・日程 2027-02-26〜28・
     グランシップ広場 (東静岡)) をヒーロー (`#hero-shizuoka`) に載せている。ロゴは FUJICITY と同じ組み方 (`.oimo-hero__title` の画像、元データは AI から書き出した透過 PNG `uploads/2026/10/おいもフェス_SHIZUOKA2027_ロゴ_trim.png`) で、日程・会場はロゴの下の `.oimo-hero__info`。
     2026-12 に開催時間 (各日 10:00〜17:00) と入場料 (前売り450円／当日500円・小学生以下無料) も載せた。
     **2026-12-28 にヒーローの下を拡充した。** `#info-shizuoka` (写真・紹介・数字) → `#about-shizuoka` (3 エリア) →
     `#gallery-shizuoka` (過去の写真) → `#oimo-shizuoka` (前回の出店店舗) → `#recruit-shizuoka` (出店者募集。1/19 まで) →
     共通の節 → `#access-shizuoka` → `#faq-shizuoka`。見た目は `custom.css` 末尾の「SHIZUOKA のトップページ (`sz-`)」、
     写真は `uploads/2026/12/shizuoka_*`。「16店・45ブース」は 2026 年の会場マップの区画数、
     アクセスと会場の FAQ は前回 (2026 年) の公式ページの記載がもと。
     **`#oimo-shizuoka` は前回の店舗。2027 年の出店者が決まったら差し替える** (店舗一覧の自動取り込みは今は FUJICITY だけ)。
     **確定していない情報 (料金・時間・駅からの所要時間など) は書かない。**
   - **会場別の節の id は会場ごとに分ける** (`#oimo` / `#oimo-shizuoka`)。
     同じ id を 2 つ置かないため。メニューの `#…` リンクは、今出ている会場に
     合わせて `edFixLinks` が付け替える (無ければ元のまま)。
   - 変数名は `ed…` で始める (編集ルール 13 の名前の衝突に注意)。
   **切替日はポータルのイベント日程から自動で決まる。** `scripts/fetch-display-slots.mjs` が
   公開 API の `eventDates.endsAt` (FUJICITY の終了日) を受け取り、**その翌日** を
   `partials/header.html` の `data-oimo-switch` に書いて `sync-partials.mjs` で全ページへ反映する
   (`display-slots.yml` は `site` と `partials` をコミットする)。日程を変えたいときは
   ポータルの「イベント編集」で終了日を直すだけ。ポータルが日程を返さないときは今の日付のまま。
   (ポータル側の対応: nonii-design/event-nonii-portal#1)

19. **アクセス解析は Google アナリティクス 4 (GA4)。** `site/oimo-analytics.js` を全ページのヘッダー
   (`partials/header.html`) から読み込む。**測定 ID はこのファイルの `GA_ID` の 1 か所だけ**
   (空のあいだは何も送らない。localhost でも送らない)。HTML に gtag のタグを直接書かない。
   独自のイベントは `ticket_click` / `layout_fullscreen` / `venue_switch` / `contact_submit`。
   増やすときは同ファイルのクリックの見分けに足す (`oimo-ui.js` には書かない)。
   お問い合わせの送信完了は `contact-form.js` が `oimo:contact-sent` で知らせる (内容は渡さない)。
   WordPress 時代の WP Statistics はコメントが残っているだけで動いていない。

## サイトの特徴 (複製時点)

- テーマ / ページビルダー: **Colibri Page Builder Pro**。各ページの HTML は Colibri が生成した構造で、
  `class="h-section ..."` などのクラスとインライン `<style>` でレイアウトされている。
- 画像は `site/wp-content/uploads/YYYY/MM/` 配下。日本語ファイル名が多い。
  同じ画像に `-300x245` のようなサイズ違いの派生ファイルがあり、`srcset` で参照されている。
- 動的機能: 出店エントリーやアンケートは Google フォーム (`forms.gle`) への外部リンクなので静的化後も動く。
  ページ内の `/wp-admin/admin-ajax.php` への参照 (Colibri / 統計プラグイン由来) は動作しないが表示には影響しない。
- Google マップは iframe 埋め込みでそのまま動く。

## 確認方法

```bash
python3 -m http.server 8000 --directory site
```

で http://localhost:8000/ を開いて確認する。Playwright / Chromium が使える環境ではスクリーンショットで崩れを確認する。

## 複製をまだ実行していない場合

`site/index.html` がプレースホルダー (「まだ複製が実行されていません」) のままなら、
README.md の「ステップ 1」の手順で複製を実行するようユーザーに案内する。
この実行環境から `oimofes.jp` に接続できない場合は、GitHub Actions (mirror.yml) での実行を勧める。

## スポンサー欄（ポータル連携）

- **`<!-- SPONSORS:START -->`〜`<!-- SPONSORS:END -->`（トップの「スポンサー企業」）の中は手で編集しない。** ポータルの「HPのスポンサー欄」で選んだロゴを `scripts/fetch-hp-sponsors.mjs`（`.github/workflows/hp-sponsors.yml`、毎日 0:20 と保存時）が書き出す。ポータルで載せるロゴが 0 社のあいだは、中身（手作業のロゴ）をそのまま残す。ロゴの枠の大きさは段ごとにポータルで決め、行の style（`--oimo-sponsor-w` / `--oimo-sponsor-h`）で渡る。スマホの縮み具合 0.62 倍はポータルの `src/lib/hp-sponsor-display.ts` とそろえてある。
