import type { AminoCode } from './geneticCode';

export type Amino = Exclude<AminoCode, 'Stop'>;
export type GroupId = 'hyd' | 'pol' | 'bas' | 'aci' | 'stop';

export const AMINOS: readonly Amino[] = [
  'Gly',
  'Ala',
  'Val',
  'Leu',
  'Ile',
  'Met',
  'Phe',
  'Trp',
  'Pro',
  'Ser',
  'Thr',
  'Cys',
  'Tyr',
  'Asn',
  'Gln',
  'Lys',
  'Arg',
  'His',
  'Asp',
  'Glu',
];

/** Side-chain chemistry at pH 7. Grouping follows the usual textbook split by R-group polarity and charge. */
export function groupOf(amino: AminoCode): GroupId {
  if (amino === 'Stop') return 'stop';
  if (['Gly', 'Ala', 'Val', 'Leu', 'Ile', 'Met', 'Phe', 'Trp', 'Pro'].includes(amino)) return 'hyd';
  if (['Ser', 'Thr', 'Cys', 'Tyr', 'Asn', 'Gln'].includes(amino)) return 'pol';
  if (['Lys', 'Arg', 'His'].includes(amino)) return 'bas';
  return 'aci';
}

export interface CustomGroup {
  id: string;
  name: string;
  color: CustomColor;
  aminos: Amino[];
}

export const CUSTOM_COLORS = ['violet', 'teal', 'rose', 'lime', 'sky'] as const;
export type CustomColor = (typeof CUSTOM_COLORS)[number];

export function isCustomGroupList(value: unknown): value is CustomGroup[] {
  return (
    Array.isArray(value) &&
    value.every(
      (item) =>
        typeof item === 'object' &&
        item !== null &&
        typeof item.id === 'string' &&
        typeof item.name === 'string' &&
        (CUSTOM_COLORS as readonly string[]).includes(item.color) &&
        Array.isArray(item.aminos) &&
        item.aminos.every((amino: unknown) => (AMINOS as readonly unknown[]).includes(amino)),
    )
  );
}
