import { createRequire } from 'module';
import path from 'path';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const require = createRequire(import.meta.url);
const pdfjsDirectory = path.dirname(require.resolve('pdfjs-dist/package.json'));
const standardFontDataUrl = `${path.join(pdfjsDirectory, 'standard_fonts')}${path.sep}`;
const cMapUrl = `${path.join(pdfjsDirectory, 'cmaps')}${path.sep}`;

/**
 * Extract text in reading order from every PDF page.
 * @param {Uint8Array} pdfBuffer PDF bytes.
 * @returns {Promise<Array<{page_number: number, content: string}>>}
 */
export async function extractPdfPages(pdfBuffer) {
  const { pages } = await extractPdfDocument(pdfBuffer);
  return pages;
}

/**
 * Extract per-page text and resolve PDF outline entries to page numbers.
 * @param {Uint8Array} pdfBuffer PDF bytes.
 * @returns {Promise<{pages:Array<{page_number:number,content:string}>, chapters:Array<{title:string,page_number:number}>}>}
 */
export async function extractPdfDocument(pdfBuffer) {
  let document;
  try {
    document = await getDocument({
      data: new Uint8Array(pdfBuffer),
      standardFontDataUrl,
      cMapUrl,
      cMapPacked: true,
    }).promise;
    const pages = [];

    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      const page = await document.getPage(pageNumber);
      const textContent = await page.getTextContent();
      const lines = new Map();

      for (const item of textContent.items) {
        if (!('str' in item) || !item.str.trim()) continue;
        const y = Math.round(item.transform[5] / 2) * 2;
        const line = lines.get(y) || [];
        line.push({ x: item.transform[4], text: item.str });
        lines.set(y, line);
      }

      const content = [...lines.entries()]
        .sort(([a], [b]) => b - a)
        .map(([, line]) => line.sort((a, b) => a.x - b.x).map(item => item.text).join(' '))
        .join('\n')
        .trim();

      pages.push({ page_number: pageNumber, content });
      page.cleanup();
    }

    const chapters = [];
    async function collectOutline(items) {
      for (const item of items || []) {
        let destination = item.dest;
        if (typeof destination === 'string') {
          destination = await document.getDestination(destination);
        }
        if (Array.isArray(destination) && destination[0]) {
          const pageIndex = await document.getPageIndex(destination[0]);
          chapters.push({ title: item.title, page_number: pageIndex + 1 });
        }
        await collectOutline(item.items);
      }
    }
    await collectOutline(await document.getOutline());

    return {
      pages,
      chapters: chapters
        .filter(chapter => chapter.page_number >= 1 && chapter.page_number <= pages.length)
        .sort((a, b) => a.page_number - b.page_number),
    };
  } catch (error) {
    throw new Error(`INVALID_PDF: Could not read PDF text: ${error.message}`, { cause: error });
  } finally {
    await document?.destroy();
  }
}
