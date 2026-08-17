export interface NormalizedText {
  cleanText: string;
  wordCount: number;
  extractedUrls: string[];
  extractedTags: string[];
}

export class TextNormalizer {
  /**
   * Cleans raw text, strips transcript timestamps, standardizes linebreaks,
   * normalizes unicode characters, and extracts structural artifacts.
   */
  static normalize(raw: string): NormalizedText {
    if (!raw || typeof raw !== 'string') {
      return { cleanText: '', wordCount: 0, extractedUrls: [], extractedTags: [] };
    }

    let text = raw;

    // 1. Standardize linebreaks and unicode
    text = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    text = text.normalize('NFKC');

    // 2. Extract URLs and Hashtags before strip
    const urlMatches = text.match(/https?:\/\/[^\s]+/gi) || [];
    const tagMatches = text.match(/#[a-zA-Z0-9_]+/g) || [];
    const extractedUrls = Array.from(new Set(urlMatches));
    const extractedTags = Array.from(new Set(tagMatches.map(t => t.slice(1).toLowerCase())));

    // 3. Remove common transcript timestamp noise: [00:12], (01:23), 00:04 -, 0:12:34
    text = text.replace(/\[\d{1,2}:\d{2}(?::\d{2})?\]/g, ' ');
    text = text.replace(/\(\d{1,2}:\d{2}(?::\d{2})?\)/g, ' ');
    text = text.replace(/(?:^|\n)\s*\d{1,2}:\d{2}(?::\d{2})?\s*[-–:]?\s*/gm, '\n');

    // 4. Remove robotic subtitle formatting (e.g., "Speaker 1:", "Narrator:")
    text = text.replace(/^(Speaker\s*\d*|Narrator|Host|Person\s*[A-Z]):\s*/gim, '');

    // 5. Clean excessive spaces and consecutive blank lines
    text = text.replace(/[ \t]+/g, ' ');
    text = text.replace(/\n{3,}/g, '\n\n');
    text = text.trim();

    const words = text.length > 0 ? text.split(/\s+/).filter(Boolean) : [];

    return {
      cleanText: text,
      wordCount: words.length,
      extractedUrls,
      extractedTags
    };
  }
}
