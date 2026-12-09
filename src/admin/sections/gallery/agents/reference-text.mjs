import { decodeString } from 'micromark-util-decode-string';

/** Gallery recognizes only literal markers in CommonMark text nodes. */
export function referenceText(source, node) {
  const raw = source.slice(node.position?.start.offset, node.position?.end.offset);
  const matches = [...raw.matchAll(/(?<!\\)(?:\\\\)*(\{\{work:([^{}\r\n]+)\}\})/g)];
  if (!matches.length) return [{ text: node.value ?? '' }];
  const pieces = [];
  let end = 0;
  for (const match of matches) {
    const start = match.index + match[0].length - match[1].length;
    if (start > end) pieces.push({ text: decodeString(raw.slice(end, start)) });
    pieces.push({ id: match[2] });
    end = start + match[1].length;
  }
  if (end < raw.length) pieces.push({ text: decodeString(raw.slice(end)) });
  return pieces;
}
