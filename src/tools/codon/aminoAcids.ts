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

/**
 * One drawing step below the alpha carbon. Text is a condensed group; `benzene` draws a ring;
 * `ring` labels a heteroaromatic ring by name to keep the figure small.
 */
export type SideStep = { text: string } | { benzene: true } | { ring: 'imidazole' | 'indole' };

/** Side chains drawn top to bottom, as charged at pH 7. Proline closes its ring back to the nitrogen. */
export const SIDE_CHAINS: Readonly<Record<Amino, readonly SideStep[]>> = {
  Gly: [{ text: 'H' }],
  Ala: [{ text: 'CH₃' }],
  Val: [{ text: 'CH(CH₃)₂' }],
  Leu: [{ text: 'CH₂' }, { text: 'CH(CH₃)₂' }],
  Ile: [{ text: 'CH–CH₃' }, { text: 'CH₂' }, { text: 'CH₃' }],
  Met: [{ text: 'CH₂' }, { text: 'CH₂' }, { text: 'S' }, { text: 'CH₃' }],
  Phe: [{ text: 'CH₂' }, { benzene: true }],
  Trp: [{ text: 'CH₂' }, { ring: 'indole' }],
  Pro: [{ text: 'CH₂' }, { text: 'CH₂' }, { text: 'CH₂' }],
  Ser: [{ text: 'CH₂' }, { text: 'OH' }],
  Thr: [{ text: 'CH–OH' }, { text: 'CH₃' }],
  Cys: [{ text: 'CH₂' }, { text: 'SH' }],
  Tyr: [{ text: 'CH₂' }, { benzene: true }, { text: 'OH' }],
  Asn: [{ text: 'CH₂' }, { text: 'C(=O)NH₂' }],
  Gln: [{ text: 'CH₂' }, { text: 'CH₂' }, { text: 'C(=O)NH₂' }],
  Lys: [{ text: 'CH₂' }, { text: 'CH₂' }, { text: 'CH₂' }, { text: 'CH₂' }, { text: 'NH₃⁺' }],
  Arg: [{ text: 'CH₂' }, { text: 'CH₂' }, { text: 'CH₂' }, { text: 'NH' }, { text: 'C(NH₂)₂⁺' }],
  His: [{ text: 'CH₂' }, { ring: 'imidazole' }],
  Asp: [{ text: 'CH₂' }, { text: 'COO⁻' }],
  Glu: [{ text: 'CH₂' }, { text: 'CH₂' }, { text: 'COO⁻' }],
};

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
