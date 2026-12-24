/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/emitters/sampleText.ts" enhancement="_blank"/>

/**
 * d1_554 s3. The text a generated test writes: it carries the name of the field, so two fields never get the same
 * value, and it fits `maxLength` and `pattern` of the L4. No model.
 */

export interface TextLimits {
  maxLength?: number;
  pattern?: string;
}

/** `undefined`: no value can be built for these limits, so the caller does not measure the field. Never a guess. */
export function textSample(name: string, seed: number, limits: TextLimits = {}): string | undefined {
  const short = name.replace(/^details\./u, '');
  const { maxLength, pattern } = limits;
  if (pattern !== undefined) {
    const built = fromPattern(pattern, (nameNumber(short) % 1000) + seed);
    const fits = built !== undefined && (maxLength === undefined || built.length <= maxLength) && new RegExp(pattern).test(built);
    return fits ? built : undefined;
  }
  const full = `${short}-${seed}`;
  if (maxLength === undefined || full.length <= maxLength) return full;
  // A long name is cut; the number made from the whole name keeps two names with one start apart.
  const tail = `-${(nameNumber(short) % 46656).toString(36)}-${seed}`;
  if (maxLength > tail.length) return `${short.slice(0, maxLength - tail.length)}${tail}`;
  return ((nameNumber(short) + seed) % 36 ** maxLength).toString(36).padStart(maxLength, '0');
}

/** A uuid whose last group is the name of the field and the seed. */
export function uuidSample(name: string, seed: number): string {
  const short = name.replace(/^details\./u, '');
  return `00000000-0000-4000-8000-${(nameNumber(short) % 0x1000000).toString(16).padStart(6, '0')}${seed.toString(16).padStart(6, '0')}`;
}

/** FNV-1a. */
function nameNumber(name: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < name.length; index += 1) hash = Math.imul(hash ^ name.charCodeAt(index), 0x01000193) >>> 0;
  return hash;
}

/**
 * A text for a pattern made of literals, `\d` and classes of ranges, each with an optional quantifier. `counter`
 * fills the positions from the right, so two counters give two texts. Any other syntax: `undefined`.
 */
function fromPattern(pattern: string, counter: number): string | undefined {
  const source = pattern.replace(/^\^/u, '').replace(/\$$/u, '');
  const token = /(\\d|\[(?:[A-Za-z0-9]-[A-Za-z0-9]|[A-Za-z0-9_ ])+\]|\\[-./+()]|[A-Za-z0-9_ :/@#-])(\{(\d+)(?:,\d*)?\}|[?*+])?/uy;
  const positions: string[] = [];
  while (token.lastIndex < source.length) {
    const found = token.exec(source);
    if (!found) return undefined;
    const [, atom = '', quantifier = '', exact] = found;
    const times = exact !== undefined ? Number(exact) : quantifier === '?' || quantifier === '*' ? 0 : 1;
    for (let index = 0; index < times; index += 1) positions.push(alphabetOf(atom));
  }
  let rest = counter;
  let text = '';
  for (let index = positions.length - 1; index >= 0; index -= 1) {
    const alphabet = positions[index] ?? '';
    text = `${alphabet.charAt(rest % alphabet.length)}${text}`;
    rest = Math.floor(rest / alphabet.length);
  }
  return text;
}

/** The characters one atom of the pattern accepts. */
function alphabetOf(atom: string): string {
  if (atom === '\\d') return '0123456789';
  if (atom.startsWith('\\')) return atom.slice(1);
  if (!atom.startsWith('[')) return atom;
  return atom.slice(1, -1).replace(/(.)-(.)/gu, (_range, from: string, to: string) => {
    let all = '';
    for (let code = from.charCodeAt(0); code <= to.charCodeAt(0); code += 1) all += String.fromCharCode(code);
    return all;
  });
}
