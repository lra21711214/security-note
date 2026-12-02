# セキュリティポリシー（SECURITY.md）

## 1. 第三者製品の未公開脆弱性（ゼロデイ）について

このリポジトリの GitHub Issues は**すべて公開**されます。  
第三者ソフトウェア・製品に関する**未公開の脆弱性（ゼロデイ）、攻撃コード（PoC / Exploit）、悪用手順、機密情報**は Issue に投稿しないでください。

未公開の脆弱性については、各製品ベンダーの PSIRT 窓口、または以下の非公開調整窓口へご連絡ください。

- **IPA / JVN 脆弱性関連情報届出窓口**: https://www.ipa.go.jp/security/vuln/report/

---

## 2. 公開済み記事の誤記・古い情報の報告

すでに公開されている CVE 記事の内容の誤り（対象バージョン・修正版・リンク切れ等）や、公開済み CVE の掲載リクエストは、専用 Issue テンプレートよりお知らせください。

- **誤記・情報訂正の報告**: Issues → 「誤り・続報を報告する（`error-report.yml`）」
- **掲載リクエスト**: Issues → 「未掲載 CVE の掲載を提案する（`cve-request.yml`）」

---

## 3. 本サイト自体のセキュリティ上の問題について

本サイト（HTML / JavaScript / GitHub Actions 設定等）に関するセキュリティ上の問題を発見された場合は、公開 Issue には記載せず、リポジトリの **Security → Advisories → Report a vulnerability**（Private Vulnerability Reporting）よりご連絡ください。
