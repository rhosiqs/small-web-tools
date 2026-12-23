# Small Web Tools

<p align="center">
  <a href="README.md">English</a>
  &nbsp;·&nbsp;
  <a href="README.zh-TW.md">繁體中文</a>
</p>

<p align="center">
  <a href="https://small-web-tools.rhosiqs.workers.dev/"><b>Open the site</b></a>
  &nbsp;·&nbsp;
  <a href="PRIVACY.md">Privacy</a>
  &nbsp;·&nbsp;
  <a href="TERMS.md">Terms</a>
  &nbsp;·&nbsp;
  <a href="ARCHITECTURE.md">Architecture</a>
  &nbsp;·&nbsp;
  <a href="CONTRIBUTING.md">Contributing</a>
</p>

<p align="center">
  <a href="https://github.com/rhosiqs/small-web-tools/tags"><img src="https://img.shields.io/github/v/tag/rhosiqs/small-web-tools?sort=semver&amp;label=version" alt="Latest version"></a>
  <a href="https://github.com/rhosiqs/small-web-tools/actions/workflows/ci.yml?query=branch%3Amain"><img src="https://img.shields.io/github/actions/workflow/status/rhosiqs/small-web-tools/ci.yml?branch=main&amp;label=CI" alt="CI status on main"></a>
  <a href="https://github.com/rhosiqs/small-web-tools/blob/main/LICENSE"><img src="https://img.shields.io/badge/license-MIT-16a34a" alt="MIT license"></a>
</p>

23 small tools that run in your browser, in English and Traditional Chinese. No account, no ads,
no tracking. Your files and text stay on your device.

<p align="center">
  <a href="https://small-web-tools.rhosiqs.workers.dev/"><picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/home-en-dark.webp">
    <img src="docs/screenshots/home-en-light.webp" width="880" alt="Home page with all 23 tools in one grid">
  </picture></a>
</p>

| Category    | Tools                                                                                                       |
| ----------- | ----------------------------------------------------------------------------------------------------------- |
| Make & Scan | QR & Barcode Generator, QR & Barcode Scanner, Password, Random Picker                                       |
| Text & Code | Markdown & HTML, Text Transform, Word Counter, Encode / Decode, Mermaid Converter                           |
| Convert     | Number Converter, Color Converter, Currency Converter, Date & Time Counter                                  |
| Files & Web | IP Lookup, Font Extractor, Image Metadata, Documents Metadata, Media File Tool, Folder Analyzer, SVG to PNG |
| Biology     | DNA/RNA Converter, Codon Table, Phred Scale Converter                                                       |

<table>
  <tr>
    <td width="50%" align="center">
      <a href="https://small-web-tools.rhosiqs.workers.dev/qr"><picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/qr-en-dark.webp">
        <img src="docs/screenshots/qr-en-light.webp" width="100%" alt="QR code generator with style options and a live preview">
      </picture></a>
      <br>QR &amp; Barcode Generator
    </td>
    <td width="50%" align="center">
      <a href="https://small-web-tools.rhosiqs.workers.dev/markdown"><picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/markdown-en-dark.webp">
        <img src="docs/screenshots/markdown-en-light.webp" width="100%" alt="Markdown source beside its preview">
      </picture></a>
      <br>Markdown &amp; HTML
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <a href="https://small-web-tools.rhosiqs.workers.dev/color"><picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/color-en-dark.webp">
        <img src="docs/screenshots/color-en-light.webp" width="100%" alt="One colour in seven formats, with a contrast checker">
      </picture></a>
      <br>Color Converter
    </td>
    <td width="50%" align="center">
      <a href="https://small-web-tools.rhosiqs.workers.dev/codon"><picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/codon-en-dark.webp">
        <img src="docs/screenshots/codon-en-light.webp" width="100%" alt="Codon table with arginine selected and its structure">
      </picture></a>
      <br>Codon Table
    </td>
  </tr>
</table>

## Privacy

Everything runs in the browser except a few steps that ask first: live currency rates, IP lookups
and their map, reading a website's fonts, and loading outside images in Markdown. Those contact the
site's own server, third parties, or both. The server keeps nothing. Details in
[PRIVACY.md](PRIVACY.md).

## Development

```sh
npm ci && npm run dev
```

See [CONTRIBUTING.md](CONTRIBUTING.md) and [ARCHITECTURE.md](ARCHITECTURE.md). MIT licensed.
