#!/bin/bash
# =============================================================================
# イベント管理ポータルと公式サイトの「共通の合言葉」を、まとめて新しくする
#
#   bash scripts/rotate-hp-token.sh --check   # 準備の確認だけ (何も書き換えない)
#   bash scripts/rotate-hp-token.sh           # 書き換える
#
# 合言葉は次の 4 か所で同じ値にする。1 か所だけ変えると、残りのサイトの取り込みが 401 で止まる。
#   - ポータル   Vercel  event-nonii-portal  HP_EXHIBITORS_PUBLIC_TOKEN
#   - 盆祭       Vercel  bon-bon-bon-jp      HP_EXHIBITORS_PUBLIC_TOKEN
#   - おいもフェス   GitHub  oimofes.jp        HP_EXHIBITORS_TOKEN
#   - クリスマス     GitHub  xmas-shizuoka.jp  HP_EXHIBITORS_TOKEN
# 新しいサイトを足すときは、下の一覧に足してからこの手順を動かす。
#
# 合言葉はこの中で作り、画面にもファイルにも出さない。途中で止まったら、もう一度動かせばよい
# (毎回新しい値で 4 か所とも入れ直す)。
# =============================================================================
set -euo pipefail
export NO_COLOR=1

SCOPE=nonii
GITHUB_REPOS=(nonii-design/oimofes.jp nonii-design/xmas-shizuoka.jp)
VERCEL_PROJECTS=(event-nonii-portal bon-bon-bon-jp)
SITES=(event-portal.nonii.co.jp bon-bon-bon.jp)
API=https://event-portal.nonii.co.jp/api/public/hp-exhibitors?event=oimo-fes-fujicity-2026

LOG=$(mktemp)
trap 'rm -f "$LOG"' EXIT
stop() { echo "!! $1"; [ -s "$LOG" ] && tail -5 "$LOG"; exit 1; }

echo "==> 準備を確かめています"
for repo in "${GITHUB_REPOS[@]}"; do
  gh secret list -R "$repo" >"$LOG" 2>&1 </dev/null || stop "GitHub の $repo を開けません。gh auth login でログインしてください"
  grep -q '^HP_EXHIBITORS_TOKEN' "$LOG" || stop "$repo に HP_EXHIBITORS_TOKEN がありません"
done
for project in "${VERCEL_PROJECTS[@]}"; do
  vercel env ls production --project "$project" --scope "$SCOPE" >"$LOG" 2>&1 </dev/null || stop "Vercel の $project を開けません。vercel login でログインしてください"
  grep -q 'HP_EXHIBITORS_PUBLIC_TOKEN' "$LOG" || stop "$project に HP_EXHIBITORS_PUBLIC_TOKEN がありません"
done
for site in "${SITES[@]}"; do
  vercel inspect "$site" --scope "$SCOPE" >"$LOG" 2>&1 </dev/null || stop "$site の公開中の版が見つかりません"
done
: >"$LOG"
echo "    4 か所とも書き換えられます"
if [ "${1:-}" = "--check" ]; then echo "==> 確認だけで終わりました (何も書き換えていません)"; exit 0; fi

read -r -p "4 か所の合言葉を新しくし、ポータルと盆祭のサイトを公開し直します。よければ y を押して Enter: " answer
[ "$answer" = y ] || { echo "やめました (何も書き換えていません)"; exit 0; }

TOKEN=$(openssl rand -hex 32)
for repo in "${GITHUB_REPOS[@]}"; do
  printf %s "$TOKEN" | gh secret set HP_EXHIBITORS_TOKEN -R "$repo" >"$LOG" 2>&1 || stop "$repo に登録できませんでした。もう一度動かしてください"
  echo "    登録: $repo"
done
for project in "${VERCEL_PROJECTS[@]}"; do
  printf %s "$TOKEN" | vercel env add HP_EXHIBITORS_PUBLIC_TOKEN --environment production --project "$project" --scope "$SCOPE" --force --sensitive --yes >"$LOG" 2>&1 || stop "$project に登録できませんでした。もう一度動かしてください"
  echo "    登録: $project"
done

echo "==> 公開し直しています (数分かかります)"
for site in "${SITES[@]}"; do
  vercel redeploy "$site" --scope "$SCOPE" >"$LOG" 2>&1 </dev/null || stop "$site を公開し直せませんでした。もう一度動かしてください"
  echo "    公開: $site"
done

echo "==> 新しい合言葉でポータルが答えるかを確かめています"
for _ in $(seq 1 12); do
  code=$(printf 'Authorization: Bearer %s\n' "$TOKEN" | curl -s -m 15 -o /dev/null -w '%{http_code}' -H @- "$API" || true)
  if [ "$code" = 200 ]; then echo "==> 終わりました。4 か所の合言葉がそろいました"; exit 0; fi
  sleep 5
done
: >"$LOG"
stop "ポータルがまだ新しい合言葉を受け付けません (HTTP $code)。Claude に伝えてください"
