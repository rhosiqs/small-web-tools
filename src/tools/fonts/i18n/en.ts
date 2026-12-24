const en = {
  address: 'Website address',
  placeholder: 'Website address, e.g. stripe.com',
  scan: 'Scan fonts',
  scanning: 'Scanning…',
  needAddress: 'Type a website address first, like example.com.',
  invalid: 'Enter a public website address, like example.com.',
  limits:
    'Our server fetches the public HTML and CSS of the site you enter, a third party (up to 4 MB, 30 stylesheets). Previews load the fonts from their hosts in your browser, or through our server when a host refuses.',
  try: 'Try:',
  consentText:
    'The address you type goes to our server, which fetches that third-party site’s public HTML and CSS; the site sees our server, not you. Previews then load each font straight from its host, which sees your IP address; if a host refuses, our server fetches that font file instead and the host sees our server. Nothing is stored.',
  allow: 'Allow and scan',
  summary: '{{families}} on {{host}}',
  familyCount_one: '{{count}} family',
  familyCount_other: '{{count}} families',
  fileCount_one: '{{count}} font file',
  fileCount_other: '{{count}} font files',
  splitCount_one: '{{count}} file, split by character',
  splitCount_other: '{{count}} files, split by character',
  previewText: 'Preview text',
  copyCss: 'Copy CSS',
  roles: { headings: 'Headings', body: 'Body text', code: 'Code' },
  variable: 'variable',
  selfHosted: 'self-hosted',
  inline: 'embedded in the CSS',
  variableRange: 'variable weight {{range}}',
  similar: 'Similar free fonts',
  previewBlocked: 'This font couldn’t be loaded for a preview',
  previewMissing: 'This font doesn’t include some of these characters, so a system font shows them',
  none: 'No web fonts found. The page may use system fonts, or load fonts with scripts after it opens.',
  truncated: 'Stopped at the size limit, so some fonts may be missing.',
  footnote:
    'Found in the site’s CSS. A declared font isn’t proof it’s used on every page, and fonts loaded by scripts after the page opens can be missed. Previews load the font from its host in your browser, or through our server when the host refuses.',
  errors: {
    blocked: 'That address isn’t allowed (private networks and unusual ports are blocked).',
    'not-found': 'The page could not be read.',
    'too-large': 'The page is larger than 1 MB.',
    'bad-request': 'Enter a public website address, like example.com.',
  },
};

export default en;
