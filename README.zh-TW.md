# Small Web Tools

<p align="center">
  <a href="README.md">English</a>
  &nbsp;·&nbsp;
  <a href="README.zh-TW.md">繁體中文</a>
</p>

<p align="center">
  <a href="PRIVACY.zh-TW.md">隱私權</a>
  &nbsp;·&nbsp;
  <a href="TERMS.zh-TW.md">使用條款</a>
  &nbsp;·&nbsp;
  <a href="ARCHITECTURE.md">架構（英文）</a>
  &nbsp;·&nbsp;
  <a href="CONTRIBUTING.md">參與開發（英文）</a>
</p>

<p align="center">
  <a href="https://github.com/rhosiqs/small-web-tools/tags"><img src="https://img.shields.io/github/v/tag/rhosiqs/small-web-tools?sort=semver&amp;label=version" alt="最新版本"></a>
  <a href="https://github.com/rhosiqs/small-web-tools/actions/workflows/ci.yml?query=branch%3Amain"><img src="https://img.shields.io/github/actions/workflow/status/rhosiqs/small-web-tools/ci.yml?branch=main&amp;label=CI" alt="main 分支的 CI 狀態"></a>
  <a href="https://github.com/rhosiqs/small-web-tools/blob/main/LICENSE"><img src="https://img.shields.io/badge/license-MIT-16a34a" alt="MIT 授權"></a>
</p>

23 個在瀏覽器中執行的小工具，提供英文和繁體中文介面。不需帳號、沒有廣告、不追蹤。你的檔案和文字都留在你的裝置上。

| 類別       | 工具                                                                              |
| ---------- | --------------------------------------------------------------------------------- |
| 產生與掃描 | QR 碼與條碼產生器、QR 碼與條碼掃描器、密碼工具、隨機抽選                          |
| 文字與程式 | Markdown 與 HTML、文字轉換、字數統計、編碼／解碼、Mermaid 轉換器                  |
| 換算       | 數字轉換、色彩轉換、匯率換算、日期與時間計算                                      |
| 檔案與網路 | 圖片中繼資料、文件中繼資料、影音檔工具、資料夾分析、SVG 轉 PNG、IP 查詢、字型擷取 |
| 生物       | DNA／RNA 轉換、密碼子表、Phred 品質分數換算                                       |

## 隱私

所有處理都在瀏覽器中完成，只有三個步驟會先詢問你：即時匯率、IP 查詢，以及讀取網站使用的字型。這些步驟會經過本站自己的伺服器，伺服器不保留任何內容。詳見 [PRIVACY.zh-TW.md](PRIVACY.zh-TW.md)。

## 開發

```sh
npm ci && npm run dev
```

請參考 [CONTRIBUTING.md](CONTRIBUTING.md) 和 [ARCHITECTURE.md](ARCHITECTURE.md)（英文）。以 MIT 授權釋出。
