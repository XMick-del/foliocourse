import { uint8ArrayToBase64 } from './pdfValidation';

function escapePdfText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
    .replace(/[^\x20-\x7e]/g, ' ');
}

/**
 * Generates a valid, standards-compliant PDF 1.4 binary in memory so users
 * can download or immediately test real PDF-to-Course conversion.
 */
export function buildSamplePdfBytes(
  title = 'Thermodynamic Cycles & Carnot Efficiency',
  paragraphs: string[] = [
    '1. First Law & Heat Engines: A heat engine operates between a hot reservoir at temperature Th and a cold reservoir at temperature Tc. During each cycle, it absorbs heat Qh, performs net mechanical work W = Qh - Qc, and rejects waste heat Qc.',
    '2. Carnot Efficiency Limit: No reversible engine operating between two thermal reservoirs can exceed the Carnot efficiency eta = 1 - (Tc / Th), where temperatures are measured in Kelvin. Raising Th or lowering Tc improves theoretical efficiency.',
    '3. Four Stages of the Carnot Cycle: (A) Isothermal Expansion at Th absorbs Qh; (B) Adiabatic Expansion cools the working gas from Th to Tc; (C) Isothermal Compression at Tc rejects Qc; (D) Adiabatic Compression restores temperature to Th.',
    '4. Entropy & Irreversibility: Real engines suffer friction, finite-rate heat transfer, and turbulence, generating positive entropy (dS > 0) and reducing actual thermal efficiency below the ideal Carnot bound.',
  ]
): Uint8Array {
  const lines: string[] = [title, ''];
  for (const p of paragraphs) {
    const words = p.split(/\s+/);
    let current = '';
    for (const w of words) {
      if ((current + ' ' + w).trim().length > 78) {
        lines.push(current.trim());
        current = w;
      } else {
        current = (current + ' ' + w).trim();
      }
    }
    if (current) lines.push(current);
    lines.push('');
  }

  const streamOps: string[] = ['BT', '/F1 12 Tf', '56 740 Td', '16 TL'];
  lines.forEach((line, idx) => {
    const safe = escapePdfText(line);
    if (idx === 0) {
      streamOps.push(`/F1 16 Tf (${safe}) Tj T* /F1 11 Tf`);
    } else {
      streamOps.push(`(${safe}) Tj T*`);
    }
  });
  streamOps.push('ET');
  const contentStream = streamOps.join('\n');

  const objects: string[] = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n',
    `4 0 obj\n<< /Length ${contentStream.length} >>\nstream\n${contentStream}\nendstream\nendobj\n`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(pdf.length);
    pdf += obj;
  }

  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i < offsets.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  const encoder = new TextEncoder();
  return encoder.encode(pdf);
}

export function buildSamplePdfBase64(): string {
  return uint8ArrayToBase64(buildSamplePdfBytes());
}
