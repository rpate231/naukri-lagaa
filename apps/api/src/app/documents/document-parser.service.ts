import { Injectable } from '@nestjs/common';
import * as path from 'path';
import { PDFParse } from 'pdf-parse';
import * as mammoth from 'mammoth';

export class UnsupportedFileTypeError extends Error {
  constructor(filename: string) {
    super(
      `Unsupported file type for '${filename}' — only PDF, DOCX, TXT, and MD are supported (no OCR).`,
    );
  }
}

// Heuristic for scanned-image PDFs / OCR-only content: pdf-parse returns
// almost nothing because there's no text layer to extract.
const MIN_EXTRACTED_CHARS = 20;

@Injectable()
export class DocumentParserService {
  async parse(filename: string, buffer: Buffer): Promise<string> {
    const ext = path.extname(filename).toLowerCase();

    switch (ext) {
      case '.pdf':
        return this.parsePdf(buffer, filename);
      case '.docx':
        return this.parseDocx(buffer);
      case '.txt':
      case '.md':
        return buffer.toString('utf-8');
      default:
        throw new UnsupportedFileTypeError(filename);
    }
  }

  private async parsePdf(buffer: Buffer, filename: string): Promise<string> {
    const parser = new PDFParse({ data: buffer });
    try {
      const result = await parser.getText();
      const text = result.text.trim();
      if (text.length < MIN_EXTRACTED_CHARS) {
        throw new ScannedDocumentError(filename);
      }
      return text;
    } finally {
      await parser.destroy();
    }
  }

  private async parseDocx(buffer: Buffer): Promise<string> {
    const result = await mammoth.extractRawText({ buffer });
    return result.value.trim();
  }
}

export class ScannedDocumentError extends Error {
  constructor(filename: string) {
    super(
      `Couldn't extract text from '${filename}' — it looks like a scanned image. ` +
        `OCR isn't supported in v1; paste the content as text instead.`,
    );
  }
}
