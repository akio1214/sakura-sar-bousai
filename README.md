# 桜島防災ダッシュボード（Sakura-SAR 桜島防災）

桜島の噴火・火山灰・地面の動きを、スマホで見やすくまとめた試作サイトです（バージョン2）。
鹿児島県の ISHIN2026（鹿児島版AKATSUKIプロジェクト）で制作しています。気象庁や鹿児島県の公式サイトではありません。

- 前のバージョン： https://sakura-sar.pages.dev/

## 画面

| 画面 | 内容 | 主なファイル |
|---|---|---|
| きょうの桜島 | 天気、上空の風、1週間の噴火の回数、灰の地図と立体・AR | `js/today.js` `js/ash.js` |
| まなぶ | 衛星データのやさしい解説（11本） | `js/learn.js` `data/learn.json` |
| 桜島の鼓動 | 約30年間の山のふくらみ | `js/pulse.js` |
| 地面の動き | だいち2号の解析結果（13組）、カレンダー、AR | `js/ground.js` |
| 設定 | 文字の大きさ・種類、2つの色、黒い画面 | `js/settings.js` `js/boot.js` |

組み立ての作業（ビルド）はいりません。ファイルを置くだけで動きます。手元で見るときは、このフォルダーで `python -m http.server 8000` を実行し、http://localhost:8000/ を開きます。

## 公開（Cloudflare Pages）

Framework preset は「None」、Build command は空欄、Build output directory は `/` にします。`main` に push すると自動で公開されます。

## データの更新

- 天気・風・噴火警戒レベル・降灰予報は、開くたびに気象庁のデータを読みます。
- 噴火の回数は `.github/workflows/update-eruptions.yml` が1日2回、鹿児島地方気象台「桜島噴火観測表」から `data/eruptions.json` を作り直します。
- 解析結果を増やすときは、`data/analyses.json` に1件足し、画像を `data/images/`、AR模型を `ar/models/` と `ar/models.json` に足します。
- サイトのファイルを変えたら、`sw.js` の `V` の文字も変えます。

## 守っていること

- 噴火や降灰を、このサイト独自に予報しません（気象業務法）。「これから降る灰」は気象庁の降灰予報をそのまま、出典を付けて表示します。
- 「降ったかもしれない灰」は、過去の噴火の記録からの推定です。係数は `data/ash_model.json`。月ごとの合計で確かめた式なので、30日間の合計で使います。

## 出典・協力

くわしくは、サイトの「設定 → データの出典・このサイトについて」にあります。
原データ：ALOS-2/PALSAR-2（JAXA）、気象庁、国土地理院、鹿児島県、防災科学技術研究所 J-SHIS、OpenStreetMap contributors
AR表示機能・立体模型：大重拓海
使用部品：Leaflet（BSD-2-Clause）、model-viewer（Apache-2.0）
