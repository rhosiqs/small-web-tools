const en = {
  tabs: { base64: 'Base64', url: 'URL', unicode: 'Unicode', hex: 'Hex / ASCII' },
  direction: 'Direction',
  encode: 'Encode',
  decode: 'Decode',
  plainText: 'Plain text',
  input: '{{name}} input',
  result: '{{name}} result',
  placeholder: 'Type or paste here',
  count: '{{chars}} characters · {{bytes}} bytes',
  swap: 'Swap input and result',
  format: 'Format',
  options: {
    urlSafe: 'URL-safe alphabet (- and _)',
    keepReserved: 'Keep / ? & = as they are',
    escapeAll: 'Escape every character, not only non-ASCII',
    spaced: 'Separate bytes with spaces',
  },
  styles: { escape: '\\u escapes', codepoint: 'U+ code points', hex: 'Hex', decimal: 'Decimal' },
  cross: {
    link: 'Changing a number’s base, like 255 → FF?',
    open: 'Number Converter',
    numberHint:
      'Encoding treats “{{input}}” as text, one byte per digit. To get its value in hex, use Number Converter.',
    hexNumberHint: 'This looks like one hex number, not bytes of text.',
    numberAction: 'Convert it as a number',
  },
  invalidTitle: 'This isn’t valid {{name}}.',
  errors: {
    'bad-chars': 'It contains characters that do not belong.',
    'bad-length': 'It looks cut off: a character is missing at the end.',
    'not-utf8': 'The bytes are not UTF-8 text.',
    'bad-percent': 'A % is not followed by a valid byte.',
    'bad-codepoint': 'A code point is out of range.',
    'odd-length': 'Hex needs two digits per byte.',
    'bad-byte': 'Each byte must be between 0 and 255.',
    generic: 'Check for missing characters, or switch to Encode.',
  },
};

export default en;
