import type { Level } from './generate';

export interface StrengthResult {
  level: Level;
  onlineSeconds: number;
  offlineSeconds: number;
  warning: string | null;
  suggestions: string[];
}

type Checker = (password: string) => StrengthResult;
let checker: Promise<Checker> | undefined;

/** zxcvbn-ts and its dictionaries are large, so they load only when the checker is first used. */
export function loadChecker(): Promise<Checker> {
  checker ??= (async () => {
    const [{ ZxcvbnFactory }, common, english] = await Promise.all([
      import('@zxcvbn-ts/core'),
      import('@zxcvbn-ts/language-common'),
      import('@zxcvbn-ts/language-en'),
    ]);
    // Feedback comes back as translation keys; the page translates them itself.
    const keys = (record: Record<string, string>) =>
      Object.fromEntries(Object.keys(record).map((key) => [key, key])) as Record<string, string>;
    const translations = {
      warnings: keys(english.translations.warnings),
      suggestions: keys(english.translations.suggestions),
      timeEstimation: english.translations.timeEstimation,
    } as typeof english.translations;
    const zxcvbn = new ZxcvbnFactory({
      translations,
      graphs: common.adjacencyGraphs,
      dictionary: { ...common.dictionary, ...english.dictionary },
    });
    return (password: string): StrengthResult => {
      const result = zxcvbn.check(password.slice(0, 256));
      const level = Math.max(0, result.score - 1) as Level;
      return {
        level,
        onlineSeconds: result.crackTimes.onlineNoThrottlingXPerSecond.seconds,
        offlineSeconds: result.crackTimes.offlineFastHashingXPerSecond.seconds,
        warning: result.feedback.warning || null,
        suggestions: result.feedback.suggestions,
      };
    };
  })();
  return checker;
}
