import { describe, expect, it } from "vitest";
import {
  validatePdfSelection,
  getUploadErrorMessage,
  MAX_PDF_SIZE,
} from "./uploadValidation.js";

function pdfFile(name = "book.pdf", options = {}) {
  return new File([options.content ?? "%PDF-1.7"], name, {
    type: options.type ?? "application/pdf",
  });
}

describe("PDF upload validation", () => {
  it("accepts a single non-empty PDF up to and including 50 MiB", () => {
    expect(validatePdfSelection([pdfFile()])).toBeNull();
    expect(
      validatePdfSelection([
        pdfFile("large.pdf", {
          content: new Uint8Array(MAX_PDF_SIZE),
        }),
      ]),
    ).toBeNull();
  });

  it("reports multiple files, empty files, extension, MIME, and size errors", () => {
    expect(validatePdfSelection([pdfFile(), pdfFile("second.pdf")])).toMatch(
      /one PDF/i,
    );
    expect(
      validatePdfSelection([pdfFile("empty.pdf", { content: "" })]),
    ).toMatch(/empty/i);
    expect(validatePdfSelection([pdfFile("book.txt")])).toMatch(
      /\.pdf extension/i,
    );
    expect(
      validatePdfSelection([pdfFile("book.pdf", { type: "text/plain" })]),
    ).toMatch(/MIME type/i);
    expect(
      validatePdfSelection([
        pdfFile("large.pdf", {
          content: new Uint8Array(MAX_PDF_SIZE + 1),
        }),
      ]),
    ).toMatch(/50 MiB/i);
    expect(validatePdfSelection([])).toBeNull();
  });

  it("maps common upload failures to readable messages", () => {
    expect(getUploadErrorMessage({ status: 413 })).toMatch(/50 MiB/i);
    expect(getUploadErrorMessage({ status: 415 })).toMatch(/valid PDF/i);
    expect(
      getUploadErrorMessage({ status: 400, message: "No file supplied" }),
    ).toBe("No file supplied");
    expect(
      getUploadErrorMessage({ message: "Unable to connect to API" }),
    ).toMatch(/connection/i);
  });
});
