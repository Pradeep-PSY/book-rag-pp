import { chunkOverlapChars, chunkSizeChars } from '../utils/config.js';

function normalizeText(text) {
  return text
    .replace(/(\p{L})-\s*\n\s*(\p{Ll})/gu, '$1$2')
    .replace(/[ \t]+/g, ' ')
    .replace(/\s*\n\s*/g, '\n')
    .trim();
}

/**
 * Remove repeated lines confined to page headers and footers, then normalize page text.
 * @param {Array<{page_number: number, content: string}>} pages Extracted pages.
 * @returns {Array<{page_number: number, content: string, char_count: number}>}
 */
export function preprocessPages(pages) {
  const candidateCounts = new Map();
  const pageLines = pages.map(page => page.content.split(/\r?\n/).map(line => line.trim()).filter(Boolean));

  for (const lines of pageLines) {
    const boundaryLines = new Set([...lines.slice(0, 2), ...lines.slice(-2)]);
    for (const line of boundaryLines) {
      if (line.length > 100) continue;
      candidateCounts.set(line, (candidateCounts.get(line) || 0) + 1);
    }
  }

  const repetitionThreshold = Math.max(2, Math.ceil(pages.length * 0.5));
  const repeatedBoundaryLines = new Set(
    [...candidateCounts].filter(([, count]) => count >= repetitionThreshold).map(([line]) => line),
  );

  return pages.map((page, index) => {
    const lines = pageLines[index].filter((line, lineIndex) => {
      const isBoundary = lineIndex < 2 || lineIndex >= pageLines[index].length - 2;
      return !(isBoundary && repeatedBoundaryLines.has(line));
    });
    const content = normalizeText(lines.join('\n'));
    return { page_number: page.page_number, content, char_count: content.length };
  });
}

/**
 * Split cleaned pages into overlapping character-sized chunks while preserving page ranges.
 * @param {Array<{page_number: number, content: string}>} pages Cleaned pages.
 * @returns {Array<{chunk_index: number, content: string, page_start: number, page_end: number}>}
 */
export function chunkPages(pages) {
  const words = pages.flatMap(page =>
    page.content.split(/\s+/).filter(Boolean).map(text => ({ text, page: page.page_number })),
  );
  const chunks = [];
  let start = 0;

  while (start < words.length) {
    let end = start;
    let length = 0;
    while (end < words.length) {
      const nextLength = length + words[end].text.length + (end === start ? 0 : 1);
      if (nextLength > chunkSizeChars && end > start) break;
      length = nextLength;
      end += 1;
    }

    const selected = words.slice(start, end);
    chunks.push({
      chunk_index: chunks.length,
      content: selected.map(word => word.text).join(' '),
      page_start: selected[0].page,
      page_end: selected[selected.length - 1].page,
    });

    if (end === words.length) break;
    let overlap = 0;
    let nextStart = end;
    while (nextStart > start && overlap < chunkOverlapChars) {
      nextStart -= 1;
      overlap += words[nextStart].text.length + 1;
    }
    start = Math.max(start + 1, nextStart);
  }

  return chunks;
}
