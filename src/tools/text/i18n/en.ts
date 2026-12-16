const en = {
  groups: { case: 'Case', code: 'Code', slashes: 'Slashes' },
  ops: {
    upper: 'UPPERCASE',
    lower: 'lowercase',
    title: 'Title Case',
    sentence: 'Sentence case',
    invert: 'iNVERT',
    camel: 'camelCase',
    pascal: 'PascalCase',
    snake: 'snake_case',
    kebab: 'kebab-case',
    constant: 'CONSTANT',
    toForward: '\\ → /',
    toBack: '/ → \\',
    doubleBack: '\\ → \\\\',
    fileUrl: 'path → file://',
  },
  opNames: {
    toForward: 'Backslashes to slashes',
    toBack: 'Slashes to backslashes',
    doubleBack: 'Escape backslashes',
    fileUrl: 'Path to file URL',
  },
  input: 'Text',
  placeholder: 'Type or paste text',
  result: 'Result · {{op}}',
  count: '{{words}} words · {{chars}} characters',
  keep: 'Keep as typed:',
  keepPlaceholder: 'e.g. GitHub, API',
};

export default en;
