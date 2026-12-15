/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/emitters/unavailableMessage.ts" enhancement="_blank"/>

import type { L1Unavailable } from '/_102021_/l2/helpers/l1Defs/l1DefsTypes.js';

export type FrameLanguage = 'en' | 'pt' | 'es';

/** The frame of the sentence a person reads when a route cannot answer (d1_477). The words of what is missing are the L4's, in the language of the module. */
const FRAMES: Readonly<Record<FrameLanguage, { missing: string; unfinished: string }>> = {
  en: { missing: 'This function is not available yet. A definition is missing in the module for', unfinished: 'This function is not available yet: it could not be generated.' },
  pt: { missing: 'Esta função ainda não está disponível. Falta uma definição no módulo para', unfinished: 'Esta função ainda não está disponível: não foi possível gerá-la.' },
  es: { missing: 'Esta función aún no está disponible. Falta una definición en el módulo para', unfinished: 'Esta función aún no está disponible: no se pudo generar.' },
};

/** `pt-BR` is `pt`; a language without a frame is `en`. */
export function frameLanguage(userLanguage: string | undefined): FrameLanguage {
  const head = (userLanguage ?? '').trim().toLowerCase().split(/[-_]/u)[0] ?? '';
  return head === 'pt' || head === 'es' ? head : 'en';
}

/**
 * The message of a route that cannot answer. The request carries no language of the person (measured in `contracts.ts` and `execBff.ts`), so the sentence is in the
 * language of the module: the frame is translated here, the words of what is missing are the L4's (`details.missing[].words`). The `code` and the `details` do not change.
 */
export function unavailableMessage(language: FrameLanguage, unavailable: Pick<L1Unavailable, 'code' | 'details'>): string {
  const frame = FRAMES[language];
  const words = unavailable.details.missing.map(item => (item.words ?? item.what).trim()).filter(Boolean);
  if (unavailable.code !== 'MODULE_DEFINITION_MISSING' || words.length === 0) return frame.unfinished;
  return `${frame.missing}: ${words.map(item => `"${item.replaceAll('"', "'")}"`).join('; ')}`;
}
