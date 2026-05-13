# 1500円以下バス通知アプリ

バス比較なびのトップページにある「最安値情報（高速バス片道）」を低頻度で確認し、東京発かつ1500円以下の新しい候補を見つけたらブラウザ通知とDiscord通知を送る個人用アプリです。

## 使い方

```bash
npm install
npm start
```

起動後に `http://localhost:3000` を開き、「通知を有効化」を押してください。

この環境では3000番ポートが使用中だったため、同梱の `.env` では `http://localhost:3001` で起動する設定にしています。

## 仕様

- 監視対象: `https://www.bushikaku.net/` の最安値情報テーブル
- 通知条件: 初期値は東京発・1500円以下
- 確認間隔: 初期値は15分、最低10分
- 初回動作: 既に掲載されている1500円以下候補は記録だけして通知しません
- 保存場所: `data/state.json`

## 設定

`.env.example` を `.env` として作ると設定を変更できます。

```bash
PORT=3000
THRESHOLD_YEN=1500
DEPARTURE_FILTER=東京
MONITOR_INTERVAL_MINUTES=15
SEED_EXISTING_ON_FIRST_RUN=true
PUBLIC_BASE_URL=http://localhost:3000
DATA_DIR=./data
DISCORD_WEBHOOK_URL=
DISCORD_MENTION=
```

外出先のスマホで通知を受けたい場合は、HTTPSで公開できる環境に置き、`PUBLIC_BASE_URL` を公開URLにしてください。

`DEPARTURE_FILTER` を空にすると全国対象に戻せます。別の出発地にしたい場合は `大阪` や `名古屋` のように変更してください。

## Discord通知

Discordのチャンネル設定からWebhook URLを作り、`.env` の `DISCORD_WEBHOOK_URL` に入れると、新着候補をDiscordへ送ります。通知は候補1件につき1投稿です。

1. Discordで通知したいチャンネルを開きます。
2. チャンネル設定から「連携サービス」または「Integrations」を開きます。
3. 「Webhook」を作成します。
4. Webhook URLをコピーします。
5. `.env` に貼り付けます。

```bash
DISCORD_WEBHOOK_URL=https://discord.com/api/webhooks/...
```

特定ユーザーやロールにメンションしたい場合は `DISCORD_MENTION` を設定します。

```bash
DISCORD_MENTION=<@ユーザーID>
DISCORD_MENTION=<@&ロールID>
```

変更後はアプリを再起動してください。

## Renderで公開する

GitHub Pagesではサーバー常駐処理とプッシュ通知送信が動かせないため、このアプリはRenderのWeb Serviceとして公開します。

### 1. GitHubに置く

このフォルダをGitHubリポジトリにpushします。`.env` と `data/state.json` は公開しません。

```bash
git init
git add .
git commit -m "Add cheap bus alert app"
git branch -M main
git remote add origin https://github.com/YOUR_NAME/YOUR_REPO.git
git push -u origin main
```

### 2. RenderでBlueprint作成

1. Renderにログインします。
2. Dashboardで「New」から「Blueprint」を選びます。
3. GitHubリポジトリを接続します。
4. `render.yaml` を使って作成します。

この設定では、Web Serviceに1GBの永続ディスクを付け、通知登録や既知候補を `/var/data/state.json` に保存します。

### 3. 公開URLを合わせる

初回デプロイ後、Renderの公開URLを確認します。

例:

```text
https://bushikaku-cheap-bus-alert.onrender.com
```

RenderのEnvironmentで `PUBLIC_BASE_URL` を実際のURLに変更してください。サービス名を変えた場合は、`render.yaml` 内の仮URLとは違うURLになります。

変更後にManual Deployを実行します。

### 4. 動作確認

公開URLを開きます。

1. 「通知を有効化」を押します。
2. ブラウザの通知許可を承認します。
3. 「現在の候補で通知テスト」を押します。
4. 通知が出たら公開運用の準備完了です。

Renderの無料枠やスリープするプランだと常時監視に向きません。15分間隔で確実に動かすなら、有料のWeb Serviceと永続ディスクを使ってください。

## 注意

このアプリは予約を自動化しません。見つかった候補は必ず公式ページと遷移先の予約サイトで内容を確認してください。サイト負荷を避けるため、確認間隔は10分未満にしない作りにしています。
