/// <mls fileReference="_102021_/l2/agentMaterializeL1/steps/seedRows25/patternSample.ts" enhancement="_blank"/>

/**
 * Smallest string this sampler can build for an L4 field pattern.
 * Null when the pattern uses a form the sampler does not cover, or when `RegExp` rejects the result.
 * Anchors, literals, escapes, classes, `\d` `\w` `\S`, quantifiers (the minimum, or 1 for `+`) and the first branch of a group.
 */

interface Piece {
  s: string;
  i: number;
}

function classEscape(esc: string): string[] | null {
  if (esc === 'd') return ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
  if (esc === 's') return [' ', '\t', '\n', '\r', '\f', '\v'];
  if (esc === 'w') return ['a'];
  if (esc === 'S') return ['a'];
  if (esc === '.' || esc === '-' || esc === '/' || esc === '@') return [esc];
  if (!/[A-Za-z]/.test(esc)) return [esc];
  return null;
}

function oneOfClass(src: string, start: number): Piece | null {
  let i = start + 1;
  const negated = src[i] === '^';
  if (negated) i += 1;
  const chars: string[] = [];
  const blocked = new Set<string>();
  const add = (ch: string) => {
    if (negated) blocked.add(ch);
    else chars.push(ch);
  };
  while (i < src.length && src[i] !== ']') {
    if (src[i] === '\\') {
      const expanded = classEscape(src[i + 1] ?? '');
      if (!expanded) return null;
      for (const ch of expanded) add(ch);
      i += 2;
      continue;
    }
    const next = src[i + 1];
    const end = src[i + 2];
    if (next === '-' && end && end !== ']') {
      const from = src[i].charCodeAt(0);
      const to = end.charCodeAt(0);
      if (to < from) return null;
      for (let code = from; code <= to; code += 1) add(String.fromCharCode(code));
      i += 3;
      continue;
    }
    add(src[i]);
    i += 1;
  }
  if (src[i] !== ']') return null;
  i += 1;
  if (!negated) return chars.length ? { s: chars[0], i } : null;
  const pick = ['a', 'A', '0', 'x', 'Z', '9'].find(ch => !blocked.has(ch));
  return pick ? { s: pick, i } : null;
}

function skipToGroupEnd(src: string, i: number): number | null {
  let depth = 1;
  while (i < src.length) {
    const c = src[i];
    if (c === '\\') {
      i += 2;
      continue;
    }
    if (c === '[') {
      i += 1;
      if (src[i] === '^') i += 1;
      if (src[i] === ']') i += 1;
      while (i < src.length && src[i] !== ']') {
        if (src[i] === '\\') i += 2;
        else i += 1;
      }
      if (src[i] !== ']') return null;
      i += 1;
      continue;
    }
    if (c === '(') {
      depth += 1;
      i += 1;
      continue;
    }
    if (c === ')') {
      depth -= 1;
      if (depth === 0) return i;
      i += 1;
      continue;
    }
    i += 1;
  }
  return null;
}

function parseEscape(src: string, i: number): Piece | null {
  const esc = src[i + 1];
  if (!esc) return null;
  if (esc === 'd') return { s: '0', i: i + 2 };
  if (esc === 'w' || esc === 'S') return { s: 'a', i: i + 2 };
  if (esc === 's') return { s: ' ', i: i + 2 };
  if (esc === '.' || esc === '-' || esc === '/') return { s: esc, i: i + 2 };
  if (/[A-Za-z]/.test(esc)) return null;
  return { s: esc, i: i + 2 };
}

function parseSequence(src: string, i: number, stop: ReadonlySet<string>): Piece | null {
  let s = '';
  while (i < src.length && !stop.has(src[i])) {
    const atom = parseAtom(src, i);
    if (!atom) return null;
    const quant = readQuantifier(src, atom.i);
    if (quant === 'bad') return null;
    s += atom.s.repeat(quant ? quant.min : 1);
    i = quant ? quant.i : atom.i;
  }
  return { s, i };
}

function parseGroup(src: string, i: number): Piece | null {
  const first = parseSequence(src, i + 1, new Set(['|', ')']));
  if (!first) return null;
  let end = first.i;
  if (src[end] === '|') {
    const close = skipToGroupEnd(src, end);
    if (close === null) return null;
    end = close;
  }
  if (src[end] !== ')') return null;
  return { s: first.s, i: end + 1 };
}

function parseAtom(src: string, i: number): Piece | null {
  const c = src[i];
  if (c === '^' || c === '$') return { s: '', i: i + 1 };
  if (c === '.') return { s: 'a', i: i + 1 };
  if (c === '\\') return parseEscape(src, i);
  if (c === '[') return oneOfClass(src, i);
  if (c === '(') return parseGroup(src, i);
  if (c === '?' || c === '+' || c === '*' || c === '{' || c === ')' || c === '|') return null;
  return { s: c, i: i + 1 };
}

function readQuantifier(src: string, i: number): { min: number; i: number } | null | 'bad' {
  const c = src[i];
  if (c === '?') return { min: 0, i: i + 1 };
  if (c === '*') return { min: 0, i: i + 1 };
  if (c === '+') return { min: 1, i: i + 1 };
  if (c !== '{') return null;
  const match = /^\{(\d+)(?:,(\d*))?\}/u.exec(src.slice(i));
  if (!match) return 'bad';
  const min = Number(match[1]);
  if (match[2] && Number(match[2]) < min) return 'bad';
  return { min, i: i + match[0].length };
}

export function sampleOfPattern(pattern: string): string | null {
  try {
    const parsed = parseSequence(pattern, 0, new Set(['|']));
    if (!parsed) return null;
    if (parsed.i < pattern.length && pattern[parsed.i] !== '|') return null;
    if (!new RegExp(pattern).test(parsed.s)) return null;
    if (!new RegExp(pattern, 'u').test(parsed.s)) return null;
    return parsed.s;
  } catch {
    return null;
  }
}
