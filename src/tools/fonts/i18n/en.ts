const en = {
  address: 'Website address',
  placeholder: 'Website address, e.g. stripe.com',
  scan: 'Scan fonts',
  scanning: 'Scanning…',
  invalid: 'Enter a public website address, like example.com.',
  limits:
    'Our server reads the page’s public HTML and CSS (up to 2 MB, 20 stylesheets). Font files are never downloaded by our server.',
  try: 'Try:',
  consentText:
    'The address you type goes to our server, which reads that page’s public HTML and CSS. Nothing else is sent, and nothing is stored.',
  allow: 'Allow and scan',
  summary: '{{families}}, {{files}} on {{host}}',
  familyCount_one: '{{count}} family',
  familyCount_other: '{{count}} families',
  fileCount_one: '{{count}} font file',
  fileCount_other: '{{count}} font files',
  previewText: 'Preview text',
  defaultSample: 'Small tools, big help 123',
  copyCss: 'Copy CSS',
  roles: { headings: 'Headings', body: 'Body text', code: 'Code' },
  variable: 'variable',
  selfHosted: 'self-hosted',
  inline: 'embedded in the CSS',
  formatLine: '{{format}} · {{files}}',
  variableRange: 'variable weight {{range}}',
  similar: 'Similar free fonts',
  previewBlocked: 'Preview blocked by the font’s host',
  none: 'No web fonts found. The page may use system fonts, or load fonts with scripts after it opens.',
  truncated: 'Stopped at the size limit, so some fonts may be missing.',
  footnote:
    'Found in the site’s CSS. A declared font isn’t proof it’s used on every page, and fonts loaded by scripts after the page opens can be missed. Previews load the font from the site’s own host in your browser.',
  errors: {
    blocked: 'That address isn’t allowed (private networks and unusual ports are blocked).',
    'not-found': 'The page could not be read.',
    'too-large': 'The page is larger than 1 MB.',
    'bad-request': 'Enter a public website address, like example.com.',
  },
};

export default en;
