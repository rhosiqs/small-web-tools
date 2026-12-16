import type { ReactNode } from 'react';
import { BACKGROUNDS, type CodeImageSettings, WINDOW_COLOURS } from './codeImage';
import type { Token } from './highlight';

interface CodeWindowProps {
  tokens: Token[][];
  settings: CodeImageSettings;
  /** An editor laid exactly over the drawn code (Code to image mode). */
  editor?: ReactNode;
  ref?: React.Ref<HTMLDivElement>;
}

const FONT_STYLE_ITALIC = 1;

/** The framed code picture that gets exported. Inline styles only, so the capture matches the screen. */
export function CodeWindow({ tokens, settings, editor, ref }: CodeWindowProps) {
  const colours = WINDOW_COLOURS[settings.theme];
  const lineCount = Math.max(1, tokens.length);
  return (
    <div
      ref={ref}
      style={{
        padding: settings.padding,
        background: BACKGROUNDS[settings.background],
        borderRadius: settings.background === 'none' ? 0 : 14,
        width: 'max-content',
        maxWidth: 'none',
      }}
    >
      <div
        style={{
          background: colours.background,
          color: colours.text,
          borderRadius: 12,
          boxShadow: settings.background === 'none' ? 'none' : '0 18px 40px rgba(0,0,0,.28)',
          overflow: 'hidden',
          minWidth: 360,
          border:
            settings.theme === 'light' ? '1px solid rgba(0,0,0,.08)' : '1px solid rgba(255,255,255,.08)',
        }}
      >
        {(settings.windowButtons || settings.title) && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '12px 14px', minHeight: 20 }}>
            {settings.windowButtons && (
              <span style={{ display: 'flex', gap: 8, width: 52, flexShrink: 0 }} aria-hidden="true">
                {['#FF5F57', '#FEBC2E', '#28C840'].map((colour) => (
                  <span key={colour} style={{ width: 12, height: 12, borderRadius: 6, background: colour }} />
                ))}
              </span>
            )}
            <span
              style={{
                flex: 1,
                textAlign: 'center',
                font: '500 13px Inter Variable, Inter, sans-serif',
                opacity: 0.7,
                marginRight: settings.windowButtons ? 52 : 0,
                whiteSpace: 'nowrap',
              }}
            >
              {settings.title}
            </span>
          </div>
        )}
        <div
          style={{
            display: 'flex',
            padding: `${settings.windowButtons || settings.title ? 4 : 18}px 22px 20px ${settings.lineNumbers ? 8 : 22}px`,
            fontFamily: '"JetBrains Mono Variable", "JetBrains Mono", ui-monospace, monospace',
            fontSize: settings.fontSize,
            lineHeight: 1.6,
            tabSize: 2,
            fontVariantLigatures: 'none',
          }}
        >
          {settings.lineNumbers && (
            <div
              aria-hidden="true"
              style={{
                textAlign: 'right',
                padding: '0 16px 0 6px',
                opacity: 0.4,
                userSelect: 'none',
                whiteSpace: 'pre',
              }}
            >
              {Array.from({ length: lineCount }, (_, index) => index + 1).join('\n')}
            </div>
          )}
          <div style={{ display: 'grid', flex: 1 }}>
            <pre
              aria-hidden={editor ? true : undefined}
              style={{ gridArea: '1 / 1', margin: 0, font: 'inherit', whiteSpace: 'pre', minWidth: 200 }}
            >
              {tokens.map((line, index) => (
                <div key={index}>
                  {line.map((token, at) => (
                    <span
                      key={at}
                      style={{
                        color: (settings.theme === 'dark' ? token.dark : token.light) ?? colours.text,
                        fontStyle:
                          token.fontStyle && token.fontStyle & FONT_STYLE_ITALIC ? 'italic' : undefined,
                      }}
                    >
                      {token.content}
                    </span>
                  ))}
                  {'​'}
                </div>
              ))}
            </pre>
            {editor}
          </div>
        </div>
      </div>
    </div>
  );
}
