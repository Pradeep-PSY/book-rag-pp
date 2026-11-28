function uniqueSorted(values) {
  return [...new Set(values)].sort((left, right) => left - right);
}

export function getCitationPages(answer, citations) {
  if (Array.isArray(citations)) {
    const structuredPages = uniqueSorted(
      citations.filter((page) => Number.isInteger(page) && page > 0),
    );
    if (structuredPages.length > 0) return structuredPages;
  }

  const pages = [];
  const citationPattern = /\[(?:Pages?)\s+(\d+)(?:\s*[-–]\s*(\d+))?\]/gi;
  for (const match of answer.matchAll(citationPattern)) {
    const start = Number(match[1]);
    const end = Number(match[2] || start);
    if (start < 1 || end < start || end - start > 500) continue;
    for (let page = start; page <= end; page += 1) pages.push(page);
  }
  return uniqueSorted(pages);
}

export function formatFilename(filename) {
  return filename
    .replace(/\.[^/.]+$/, "")
    .replace(/[_-]/g, " ")
    .replace(/\b\w/g, char => char.toUpperCase());
}