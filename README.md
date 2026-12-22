# ことば一撰〜言の葉を選る庵

AIのべりすとの `.novel` ファイル変換（プレーンテキスト／OPML）、自作分割アプリ「ことば一撰」の分割・選り抜き、AI Exporter形式のAI会話ログ抽出をひとつにまとめた、完全端末内処理のアプリです。GitHub PagesのWeb版（PWA）とCapacitorのAndroid版が、ルートの `index.html` という単一ソースから作られます。

- アプリID: `jp.lucia.kotoba`
- アプリ名: ことば一撰
- 処理はすべて端末内。原稿やログがサーバーへ送信されることはありません（例外は、分割エリアの外部連携ボタンを押したときだけ、その文章がURLで連携先アプリへ渡ります）。

## 構成

```
.
├── index.html            … アプリ本体（単一HTML。変換・分割・抽出の全ロジック。Web版/Android版共通の単一ソース）
├── native-shim.js        … Androidアプリ環境でのみ有効な橋渡し（ブラウザでは何もしない）
├── manifest.json / sw.js … PWA用（Web版のみ。Android版には sw.js は含まれない）
├── kotoba_icon-192.png / kotoba_icon-512.png … アイコン
├── capacitor.config.ts   … Capacitor設定（appId / appName / webDir）
├── scripts/
│   └── generate-android-icons.py … Android用アイコン/スプラッシュPNGの生成スクリプト
├── android/              … Androidプロジェクト（Capacitor生成＋署名設定・intent-filter追加）
└── .github/workflows/
    └── build-apk.yml     … 手動実行で署名済みAPKを作るワークフロー
```

`www/` はリポジトリに置きません。APKビルド時にワークフローがルートの `index.html` 等を `www/` へコピーして組み立てます（`.gitignore` 対象）。

リポジトリはテキストファイルのみで管理します（ルートのアイコンPNG2枚を除く）。Android用アイコンとスプラッシュ画像は、ビルド時に `scripts/generate-android-icons.py` が `kotoba_icon-512.png` から生成し、Gradle本体も `gradle-wrapper.jar` を置かず、ワークフローが `gradle-wrapper.properties` のバージョンを取得して使います。どちらも `.gitignore` 対象の生成物です。

`native-shim.js` は通常のブラウザでは何もしません。Androidアプリ内では次の橋渡しをします。

- 保存ボタン（txt／OPML／ZIP）→ ドキュメントフォルダへ書き込み、トーストで知らせ、共有シートで渡せるようにする
- 外部連携ボタン（PSA／うつりに／エディタ／執筆ノ間）→ システムブラウザで開く
- 共有・コピー → ネイティブの共有シート／クリップボードへ
- ファイルマネージャー等で `.novel` / `.txt` / `.md` を「このアプリで開く」と、.novelは変換エリア、AI会話ログ形式なら抽出エリアへ自動で読み込む

## ローカルでの開き方

ブラウザでそのまま試す場合（Node.js 24以上が必要）:

```bash
npm install
mkdir -p www && cp index.html native-shim.js manifest.json kotoba_icon-192.png kotoba_icon-512.png www/
npx cap sync android   # www の内容を android へ反映
pip install pillow && python3 scripts/generate-android-icons.py   # アイコン/スプラッシュ生成
```

ルートの `index.html` をブラウザで直接開いても動きます（ネイティブ用シムは無効になり、従来のダウンロード動作になります）。

Android Studioで開く場合:

```bash
npx cap open android
```

## APKビルド手順（GitHub Actions）

1. このプロジェクトは公開リポジトリ `luciamcode/kotoba_issen` に置きます（GitHub PagesのWeb版と同一リポジトリ）。ソースと完成APKは公開されますが、下記の署名鍵はSecretsの中なので公開されません。
2. 下記のSecretsを登録する（初回のみ）。
3. GitHubのリポジトリ画面で **Actions →「APKを作る」→ Run workflow** を押す（手動実行のみ。pushでは動きません）。
4. 完了したら、その実行ページの **Artifacts** 欄から `KotobaIssen-APK` をダウンロードする（保持期間7日）。
5. APKをスマホへ移してインストールする。初回は「不明なアプリのインストール」許可やPlayプロテクトの警告が出ることがあります。

## Secrets登録手順（本人作業）

署名鍵は Lucia Writer と同じ `lucia.p12`（alias: `lucia`）を流用します。**新しい鍵は生成しません。**

GitHubのリポジトリ画面で **Settings → Secrets and variables → Actions → New repository secret** から、以下2つを登録してください。

| Secret名 | 中身 |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | `lucia.p12` をBase64化した文字列（Lucia Writer用に登録したものと同じ値） |
| `ANDROID_KEYSTORE_PASSWORD` | 署名鍵のパスワード |

- このリポジトリは公開ですが、Secretsは暗号化保管され、ソースやビルドログから中身が見えることはありません（ログでは自動で伏せ字になります）。ワークフローの実行・変更ができるのは書き込み権限のある本人だけです。
- 鍵ファイルやパスワードをチャットやリポジトリに貼らないでください。登録は必ずGitHubのSecrets画面から行います。
- `.gitignore` で `*.p12` 等を除外済みですが、鍵ファイル自体をリポジトリに入れないでください。

## 上書き更新の約束

- **appId（`jp.lucia.kotoba`）と署名鍵（`lucia.p12`）は変えないこと。** どちらか一方でも変わると、既存アプリへの上書きインストールができなくなります（アンインストール→新規インストールになり、アプリ内データも消えます）。
- versionCodeはワークフロー実行番号で自動的に増えます。手で触る必要はありません。
- 本体（ルートの `index.html`）を更新したら、コミットすればWeb版（Pages）に反映され、ワークフローを手動実行すれば新しいAPKを上書きインストールできます。

## 既知の制約

- 保存先はドキュメントフォルダ固定です。保存のたびにトーストが出て、「共有」ボタンから他アプリへ渡せます。保存先フォルダの選択ダイアログは出ません。
- 「このアプリで開く」受け口は `.novel` / `.txt` / `.md` に対応していますが、ファイルマネージャーやクラウドアプリによっては拡張子・MIMEの渡し方が違い、一覧にこのアプリが出ない場合があります。その場合はアプリ内の「ファイルを選ぶ」から開いてください。
- 他アプリの「共有」メニューから文章を受け取る（ACTION_SEND）受け口は未実装です。必要になったら追加を検討します。
- ドラッグ＆ドロップはスマホでは使えません（ファイル選択を使ってください）。
- 外部連携はURLに文章を載せる方式のため、長文（目安8000字超）は途中で切れることがあります。Partに分けて送ってください。
- Capacitor 9系のため、ビルドには Node.js 24以上と JDK 21 が必要です（ワークフローでは設定済み）。
