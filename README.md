# Small Web Tools

<p align="center">
  <a href="README.md">English</a>
  &nbsp;·&nbsp;
  <a href="README.zh-TW.md">繁體中文</a>
</p>

<p align="center">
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

| Category    | Tools                                                                                                       |
| ----------- | ----------------------------------------------------------------------------------------------------------- |
| Make & Scan | QR & Barcode Generator, QR & Barcode Scanner, Password, Random Picker                                       |
| Text & Code | Markdown & HTML, Text Transform, Word Counter, Encode / Decode, Mermaid Converter                           |
| Convert     | Number Converter, Color Converter, Currency Converter, Date & Time Counter                                  |
| Files & Web | Image Metadata, Documents Metadata, Media File Tool, Folder Analyzer, SVG to PNG, IP Lookup, Font Extractor |
| Biology     | DNA/RNA Converter, Codon Table, Phred Scale Converter                                                       |

## Privacy

Everything runs in the browser except three steps that ask first: live currency rates, IP
lookups and reading a website's fonts. They go through the site's own server, which keeps
nothing. Details in [PRIVACY.md](PRIVACY.md).

## Development

```sh
npm ci && npm run dev
```

See [CONTRIBUTING.md](CONTRIBUTING.md) and [ARCHITECTURE.md](ARCHITECTURE.md). MIT licensed.
