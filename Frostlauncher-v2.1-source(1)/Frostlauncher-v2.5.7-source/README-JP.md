# Frost Launcher v2.1 デスクトップビルド手順

## 方法1：自分のPCでビルド
1. ZIPを展開し、`build-exe.bat` をダブルクリック（Node.js LTSが必要）。
2. `release` フォルダに `Frost Launcher Setup 2.1.0.exe` とポータブル版が出力されます。

## 方法2：GitHub Actionsで自動ビルド（容量節約・推奨）
1. この中身をGitHubリポジトリにプッシュします。
2. Actions タブ → `Build Frost Launcher Windows EXE` → `Run workflow` を押すとクラウドでWindows `.exe`がビルドされます。
3. GitHub Releases で配布すれば、`サイトを利用できませんでした` エラーを防げます。

## 今回の修正点
- 別アカウント起動時の `Silent authentication was denied (XboxLive.signin offline_access)` を修正（プロファイル別セッション分離＋自動再認証フォールバック）
- CurseForge API サーバープロキシ（キー直書き防止・軽量キャッシュ）
- Web Audio SE エンジン刷新（コンプレッサー＆3種類のサウンドパック）
- HTTP Range レジューム対応ダウンローダー
