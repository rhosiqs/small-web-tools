import type { Element } from 'hast';
import { createContext, useContext, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { CopyButton } from '@/components/ui/CopyButton';
import { highlight, resolveLanguage, type Token } from './highlight';
import { codeLanguage, codeText } from './pipeline';

export const SaveCodeImage = createContext<(code: string, fence: string) => void>(() => {});

/** Highlighted tokens for a snippet; plain lines until the highlighter has loaded. */
export function useTokens(code: string, language: ReturnType<typeof resolveLanguage>) {
  const [tokens, setTokens] = useState<Token[][]>(() => code.split('\n').map((line) => [{ content: line }]));
  useEffect(() => {
    let live = true;
    setTokens(code.split('\n').map((line) => [{ content: line }]));
    highlight(code, language).then(
      (result) => live && setTokens(result),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [code, language]);
  return tokens;
}

/** A fenced code block in the preview, with copy and save-as-image buttons. */
export function CodeBlock({ node }: { node?: Element }) {
  const { t } = useTranslation('markdown');
  const save = useContext(SaveCodeImage);
  const fence = node ? codeLanguage(node) : '';
  const code = node ? codeText(node) : '';
  const tokens = useTokens(code, resolveLanguage(fence));
  return (
    <div className="md-code">
      <div className="md-code-bar">
        <span>{fence || t('plainText')}</span>
        <Button variant="ghost" size="sm" icon="image" iconSize={14} onClick={() => save(code, fence)}>
          {t('saveImage')}
        </Button>
        <CopyButton value={code} label={t('copyCode')} iconOnly variant="ghost" />
      </div>
      <pre>
        <code>
          {tokens.map((line, index) => (
            <span key={index} className="md-line">
              {line.map((token, at) => (
                <span
                  key={at}
                  style={
                    token.light
                      ? ({ '--l': token.light, '--d': token.dark } as React.CSSProperties)
                      : undefined
                  }
                >
                  {token.content}
                </span>
              ))}
              {index < tokens.length - 1 && '\n'}
            </span>
          ))}
        </code>
      </pre>
    </div>
  );
}
