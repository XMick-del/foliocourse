import type { CourseDepth } from '../types/course.ts';

export const MAX_PDF_BYTES = 20 * 1024 * 1024; // 20 MB

export interface PdfValidationResult {
  valid: boolean;
  error?: string;
}

export function validatePdfMetadata(
  filename: string,
  mimeType: string,
  sizeBytes: number
): PdfValidationResult {
  if (!filename.trim()) {
    return { valid: false, error: 'Please select a PDF file to convert.' };
  }
  const hasPdfExt = filename.toLowerCase().endsWith('.pdf');
  const hasPdfMime =
    mimeType === 'application/pdf' || mimeType === 'application/x-pdf' || mimeType === '';
  if (!hasPdfExt && mimeType !== 'application/pdf') {
    return {
      valid: false,
      error: 'Unsupported file format. Please upload a valid .pdf document.',
    };
  }
  if (!hasPdfMime && !hasPdfExt) {
    return {
      valid: false,
      error: 'Unsupported file format. Please upload a valid .pdf document.',
    };
  }
  if (sizeBytes <= 0) {
    return { valid: false, error: 'The selected PDF file appears to be empty.' };
  }
  if (sizeBytes > MAX_PDF_BYTES) {
    return {
      valid: false,
      error: 'PDF exceeds the 20 MB upload limit. Please select a smaller file.',
    };
  }
  return { valid: true };
}

export function hasPdfMagicHeader(bytes: Uint8Array): boolean {
  if (bytes.length < 5) return false;
  // %PDF-
  return (
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  );
}

export function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  if (typeof btoa === 'function') {
    return btoa(binary);
  }
  return Buffer.from(bytes).toString('base64');
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function getDepthDescription(depth: CourseDepth): {
  label: string;
  modulesHint: string;
  detail: string;
} {
  switch (depth) {
    case 'quick':
      return {
        label: 'Quick Brief',
        modulesHint: '2 modules · 10 min',
        detail: 'Executive synthesis, key takeaways, and rapid checks.',
      };
    case 'deep':
      return {
        label: 'Deep Mastery',
        modulesHint: '4 modules · 35 min',
        detail: 'Thorough derivations, edge-case labs, and full drill decks.',
      };
    case 'standard':
    default:
      return {
        label: 'Standard Course',
        modulesHint: '3 modules · 20 min',
        detail: 'Balanced walkthroughs, interactive simulations, and quizzes.',
      };
  }
}
