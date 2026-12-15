export interface AiGeneratedDocument {
  id: string;
  type: 'FACTURE' | 'JOURNAL' | 'BALANCE' | 'BILAN' | 'RAPPORT_DETAILLE' | 'RAPPORT_CONCIS';
  title: string;
  subtitle: string;
  companyName: string;
  companyTaxId?: string;
  companyAddress?: string;
  generatedAt: string;
  bccRate: number;
  summaryPoints: string[];
  tableHeaders: string[];
  tableRows: string[][];
  footerNote: string;
}

const triggerBlobDownload = (blob: Blob, filename: string) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 1500);
};

// Normalise le texte pour l'encodage WinAnsi PDF (accents français supportés)
const sanitizePdfText = (str: string): string => {
  return str
    .replace(/\u202F|\u00A0/g, ' ')
    .replace(/’/g, "'")
    .replace(/—|–/g, '-')
    .replace(/≈/g, '~')
    .replace(/•/g, '-')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
};

const encodeWinAnsi = (str: string): Uint8Array => {
  const bytes: number[] = [];
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    bytes.push(code <= 255 ? code : 63);
  }
  return new Uint8Array(bytes);
};

/**
 * Génère et télécharge directement un véritable fichier .pdf (sans passer par la boîte d'impression).
 */
export const exportDocumentAsPdf = (doc: AiGeneratedDocument) => {
  const lines: { text: string; size: number; bold?: boolean }[] = [];

  lines.push({ text: doc.title, size: 15, bold: true });
  lines.push({ text: doc.subtitle, size: 10 });
  lines.push({
    text: `${doc.companyName}${doc.companyAddress ? ` - ${doc.companyAddress}` : ''}`,
    size: 9,
  });
  lines.push({
    text: `Genere le : ${doc.generatedAt} | Taux BCC : 1 USD = ${doc.bccRate.toLocaleString('fr-FR')} CDF`,
    size: 9,
  });
  lines.push({ text: '----------------------------------------------------------------------------------', size: 9 });
  lines.push({ text: 'SYNTHESE & POINTS CLES', size: 11, bold: true });

  doc.summaryPoints.forEach((pt) => {
    lines.push({ text: `- ${pt}`, size: 9 });
  });

  lines.push({ text: '----------------------------------------------------------------------------------', size: 9 });
  lines.push({ text: doc.tableHeaders.join('  |  '), size: 9, bold: true });
  lines.push({ text: '----------------------------------------------------------------------------------', size: 9 });

  doc.tableRows.forEach((row) => {
    lines.push({ text: row.join('  |  '), size: 8.5 });
  });

  lines.push({ text: '----------------------------------------------------------------------------------', size: 9 });
  lines.push({
    text: `${doc.footerNote} - Genere par Mon comptable (Mon X.Y - SYSCOHADA RDC).`,
    size: 8,
  });

  // Construction du flux graphique PDF (A4 : 595 x 842 pt)
  let y = 795;
  const streamOps: string[] = ['BT'];
  for (const line of lines) {
    if (y < 50) break;
    const font = line.bold ? '/F2' : '/F1';
    const safe = sanitizePdfText(line.text).slice(0, 105);
    streamOps.push(`${font} ${line.size} Tf`);
    streamOps.push(`1 0 0 1 42 ${y} Tm`);
    streamOps.push(`(${safe}) Tj`);
    y -= line.size + 6;
  }
  streamOps.push('ET');
  const contentStream = streamOps.join('\n');

  const objects: string[] = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n',
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n',
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n',
    `6 0 obj\n<< /Length ${contentStream.length} >>\nstream\n${contentStream}\nendstream\nendobj\n`,
  ];

  let pdfStr = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(pdfStr.length);
    pdfStr += obj;
  }

  const xrefOffset = pdfStr.length;
  pdfStr += `xref\n0 ${objects.length + 1}\n`;
  pdfStr += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i++) {
    pdfStr += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdfStr += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  const bytes = encodeWinAnsi(pdfStr);
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
  const safeName = doc.title.toLowerCase().replace(/[^a-z0-9]+/g, '_');
  triggerBlobDownload(blob, `${safeName}_${doc.id}.pdf`);
};

const buildDocumentHtml = (doc: AiGeneratedDocument): string => {
  const rowsHtml = doc.tableRows
    .map(
      (row) =>
        `<tr>${row
          .map(
            (cell) =>
              `<td style="border:1px solid #cbd5e1;padding:8px 10px;font-size:12px;color:#1e293b;">${cell}</td>`
          )
          .join('')}</tr>`
    )
    .join('');

  const headersHtml = doc.tableHeaders
    .map(
      (h) =>
        `<th style="border:1px solid #cbd5e1;padding:9px 10px;background:#0f172a;color:#ffffff;font-size:12px;text-align:left;">${h}</th>`
    )
    .join('');

  const summaryHtml = doc.summaryPoints
    .map((pt) => `<li style="margin-bottom:5px;font-size:13px;color:#334155;">${pt}</li>`)
    .join('');

  return `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8" />
  <title>${doc.title} — ${doc.companyName}</title>
</head>
<body style="font-family:Arial,sans-serif;color:#0f172a;margin:24px;">
  <h1 style="font-size:20px;margin:0;">${doc.title}</h1>
  <p style="font-size:12px;color:#64748b;margin-top:4px;">${doc.subtitle} • ${doc.companyName}</p>
  <p style="font-size:11px;color:#475569;">Généré le : ${doc.generatedAt} • Taux BCC : 1 USD = ${doc.bccRate.toLocaleString('fr-FR')} CDF</p>
  <ul style="padding-left:18px;">${summaryHtml}</ul>
  <table style="width:100%;border-collapse:collapse;margin-top:12px;">
    <thead><tr>${headersHtml}</tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <p style="font-size:11px;color:#64748b;margin-top:18px;">
    ${doc.footerNote} — Document généré par Mon comptable (Mon X.Y • SYSCOHADA RDC).
  </p>
</body>
</html>`;
};

export const exportDocumentAsWord = (doc: AiGeneratedDocument) => {
  const html = buildDocumentHtml(doc);
  const blob = new Blob(['\ufeff', html], { type: 'application/msword;charset=utf-8' });
  const safeName = doc.title.toLowerCase().replace(/[^a-z0-9]+/g, '_');
  triggerBlobDownload(blob, `${safeName}_${doc.id}.doc`);
};

/**
 * Téléchargement Excel fiable (.csv UTF-8 avec séparateur point-virgule natif pour Excel français).
 */
export const exportDocumentAsExcel = (doc: AiGeneratedDocument) => {
  const escapeCsv = (val: string) => `"${String(val).replace(/"/g, '""')}"`;
  const csvLines: string[] = [
    [doc.title, doc.companyName, `Taux BCC: 1 USD = ${doc.bccRate.toLocaleString('fr-FR')} CDF`]
      .map(escapeCsv)
      .join(';'),
    '',
    doc.tableHeaders.map(escapeCsv).join(';'),
    ...doc.tableRows.map((row) => row.map(escapeCsv).join(';')),
  ];

  const blob = new Blob(['\ufeff' + csvLines.join('\r\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  const safeName = doc.title.toLowerCase().replace(/[^a-z0-9]+/g, '_');
  triggerBlobDownload(blob, `${safeName}_${doc.id}.csv`);
};
