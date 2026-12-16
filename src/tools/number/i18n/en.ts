const en = {
  number: 'Number',
  inputBase: 'Input base',
  short: { bin: 'BIN', oct: 'OCT', dec: 'DEC', hex: 'HEX', b60: 'Base 60', roman: 'Roman' },
  names: {
    bin: 'Binary',
    oct: 'Octal',
    dec: 'Decimal',
    hex: 'Hexadecimal',
    b60: 'Base 60 (sexagesimal)',
    roman: 'Roman numeral',
  },
  reading: 'Reading this as {{name}}. Spaces, commas and underscores are ignored.',
  invalid: '“{{input}}” isn’t a valid {{name}} number.',
  invalidRoman: 'Use I, V, X, L, C, D and M in standard order (1 to 3,999).',
  romanRange: '1 to 3,999 only',
  copyValue: 'Copy {{name}}',
  results: 'Converted values',
  glance: '0–15 at a glance',
  tapToUse: 'Tap to use',
  cross: {
    link: 'Turning text into hex bytes, like “Hi” → 48 69?',
    open: 'Encode / Decode',
    textHint: 'This looks like text, not a number.',
    textAction: 'Turn the text into hex bytes',
    bytesHint: 'Pairs like these are usually the bytes of some text.',
    bytesAction: 'Decode them as text',
  },
  use: 'Use {{value}}',
};

export default en;
