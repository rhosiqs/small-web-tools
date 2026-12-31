export default {
  title: 'Privacy',
  updated: 'Updated {{date}}',
  summary: {
    local: 'Your files and text stay in your browser',
    localNote:
      'Tools work on your device. Nothing you open or type is uploaded, except in the steps below that ask first.',
    none: 'No accounts, ads, analytics or cookies',
    noneNote: 'Visits are not tracked or counted, and nothing is sold or shared.',
    server: 'Three tools use our server and third parties',
    serverNote:
      'Only after you allow it, tool by tool. Our server passes requests on to the third parties below and keeps nothing it receives.',
  },
  flows: {
    title: 'When data leaves your browser',
    feature: 'Feature',
    sent: 'What is sent',
    to: 'Who receives it',
    without: 'Without it',
    label: '{{name}}: ',
    rows: {
      rates: {
        feature: 'Currency Converter: live rates',
        sent: 'A request for today’s rates. Your amount and currencies are not sent.',
        to: 'Our server, which fetches US dollar rates from ExchangeRate-API (open.er-api.com).',
        without: 'Type your own rate. The converter works offline.',
      },
      ip: {
        feature: 'IP Lookup: an address you type',
        sent: 'The IP address you entered.',
        to: 'Our server, which asks ip.sb about it (ipwho.is if ip.sb is unavailable).',
        without: 'Only the address format is checked.',
      },
      ipOwn: {
        feature: 'IP Lookup: your own address',
        sent: 'Nothing beyond the request itself.',
        to: 'Our server, which reads the approximate location Cloudflare attaches to every request. No other provider is asked.',
        without: 'Nothing is looked up.',
      },
      map: {
        feature: 'IP Lookup: map',
        sent: 'The coordinates shown, and your IP address as with any web request.',
        to: 'OpenStreetMap, only after you press Show map here.',
        without: 'Coordinates stay as text.',
      },
      fonts: {
        feature: 'Font Extractor',
        sent: 'The web address you entered.',
        to: 'Our server, which fetches the public HTML and CSS from that third-party site. The site sees our server, not you. The scan never downloads font files.',
        without: 'Nothing is read.',
      },
      fontPreview: {
        feature: 'Font Extractor: previews and downloads',
        sent: 'Requests for the fonts found, with your IP address.',
        to: 'The hosts that serve those fonts. Your browser loads them directly, to draw the previews and when you download a file.',
        without: 'No previews or downloads; the font list and CSS still work.',
      },
      fontFile: {
        feature: 'Font Extractor: refused previews',
        sent: 'The address of a font file whose host refused your browser.',
        to: 'Our server, which fetches that one file from its host and passes it back. The host sees our server, not you.',
        without: 'That font is shown without a preview.',
      },
      images: {
        feature: 'Markdown & HTML, Mermaid: outside images',
        sent: 'Requests for each image, with your IP address.',
        to: 'The hosts of those images, only after you tick Load outside images in that tool.',
        without: 'Markdown shows placeholders. Mermaid leaves the images out or does not draw the diagram.',
      },
      hosting: {
        feature: 'Every visit',
        sent: 'Standard request data: IP address, browser and the page address.',
        to: 'Cloudflare, which hosts the site and briefly counts requests per IP address to limit server tool use. We turn on no logs or analytics.',
        without: '—',
      },
    },
  },
  links: {
    title: 'Links you choose to open',
    body: 'Some results link to other sites: OpenStreetMap for photo and IP locations, Google Fonts for similar fonts, DuckDuckGo to search scanned text, GitHub for the source code and past versions, and the maintainer’s website from the footer. Those sites only learn of you if you open the link.',
  },
  storage: {
    title: 'Saved in this browser',
    body: 'Some choices are kept in this browser’s local storage so they are there next time. They never leave your device and are never put in a cookie.',
    items: {
      prefs: 'Language and theme',
      tools: 'Favourite tools',
      permissions: 'Server permissions you asked to remember',
      work: 'Tool settings and some last inputs, such as Markdown and Mermaid text, the last colour, the currency amount and rate, recent IP lookups and Folder Analyzer skip rules',
    },
    never:
      'Never saved: your files, passwords you generate or check, Wi-Fi passwords, or metadata read from files.',
    count_one: 'This browser holds {{count, number}} saved item.',
    count_other: 'This browser holds {{count, number}} saved items.',
    clear: 'Clear everything saved',
    cleared: 'Everything this site saved here is gone.',
  },
  permissions: {
    title: 'Server permissions',
    allowed: 'Allowed',
    asks: 'Asks first',
    turnOff: 'Turn off',
  },
  contact: {
    title: 'Contact',
    body: 'Questions or a privacy concern: write to <mail>{{email}}</mail> or open an issue on <github>GitHub</github>. The date above shows the latest change; earlier versions are in the project’s history on GitHub.',
  },
};
