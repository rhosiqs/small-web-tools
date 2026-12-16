export const MD_SAMPLE = `# Trip notes

Plan for **Saturday**, written in Markdown and previewed on this device.

## Checklist

- [x] Book the train
- [ ] Pack a ~~heavy~~ light jacket
- Bring \`USB-C\` cable

> [!TIP]
> Trains leave every 20 minutes.

| Time | Stop |
| --- | --- |
| 09:10 | Taipei Main |
| 10:25 | Hsinchu |

\`\`\`bash
npm install
npm run dev
\`\`\`
`;

export const README_SAMPLE = `<div align="center">

# Small Web Tools

Little helpers that run in your browser.

![build](https://img.shields.io/badge/build-passing-2DA44E)
![version](https://img.shields.io/badge/version-v1.0.0-0969DA)

</div>

<p style="color:red">Styled text</p>

## Features

- Make **QR codes** with your own colours
- Convert \`Base64\`, URL and Unicode
- Press <kbd>Ctrl</kbd> + <kbd>K</kbd> to search

<details>
<summary>Screenshots</summary>

Hidden content goes here.

</details>
`;

export const CODE_SAMPLE = `export function toBase64(text: string) {
  // UTF-8 first, so accents and emoji survive
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

toBase64('Héllo, world');  // "SMOpbGxvLCB3b3JsZA=="`;
