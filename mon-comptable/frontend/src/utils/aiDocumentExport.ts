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
  <style>
    body { font-family: 'Segoe UI', Arial, sans-serif; color: #0f172a; margin: 32px; line-height: 1.5; }
    .header { border-bottom: 2px solid #0f172a; padding-bottom: 14px; margin-bottom: 20px; display: flex; justify-content: space-between; align-items: flex-start; }
    .title { font-size: 20px; font-weight: 800; margin: 0; color: #0f172a; }
    .subtitle { font-size: 12px; color: #64748b; margin-top: 4px; }
    .meta { text-align: right; font-size: 11px; color: #475569; }
    .box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 14px 18px; margin-bottom: 20px; }
    table { width: 100%; border-collapse: collapse; margin-top: 10px; margin-bottom: 20px; }
    .footer { border-top: 1px solid #e2e8f0; padding-top: 12px; font-size: 11px; color: #64748b; margin-top: 24px; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <h1 class="title">${doc.title}</h1>
      <div class="subtitle">${doc.subtitle}</div>
    </div>
    <div class="meta">
      <strong>${doc.companyName}</strong><br/>
      ${doc.companyAddress ? `${doc.companyAddress}<br/>` : ''}
      ${doc.companyTaxId ? `${doc.companyTaxId}<br/>` : ''}
      Généré le : ${doc.generatedAt}<br/>
      Taux BCC : 1 USD = ${doc.bccRate.toLocaleString('fr-FR')} FC
    </div>
  </div>

  <div class="box">
    <strong style="font-size:13px;display:block;margin-bottom:8px;">Synthèse & Points Clés</strong>
    <ul style="margin:0;padding-left:18px;">${summaryHtml}</ul>
  </div>

  <table>
    <thead><tr>${headersHtml}</tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>

  <div class="footer">
    ${doc.footerNote} — Document généré par l'Assistant IA Mon X.Y mon comptable (Normes SYSCOHADA RDC).
  </div>
</body>
</html>`;
};

const triggerBlobDownload = (blob: Blob, filename: string) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export const exportDocumentAsWord = (doc: AiGeneratedDocument) => {
  const html = buildDocumentHtml(doc);
  const blob = new Blob(['\ufeff', html], { type: 'application/msword;charset=utf-8' });
  const safeName = doc.title.toLowerCase().replace(/[^a-z0-9]+/g, '_');
  triggerBlobDownload(blob, `${safeName}_${doc.id}.doc`);
};

export const exportDocumentAsExcel = (doc: AiGeneratedDocument) => {
  const headersHtml = doc.tableHeaders
    .map((h) => `<th style="background:#0f172a;color:#fff;font-weight:bold;">${h}</th>`)
    .join('');
  const rowsHtml = doc.tableRows
    .map((row) => `<tr>${row.map((cell) => `<td>${cell}</td>`).join('')}</tr>`)
    .join('');

  const excelHtml = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="UTF-8" /></head>
<body>
  <table border="1">
    <tr><th colspan="${doc.tableHeaders.length}" style="font-size:14px;background:#f1f5f9;">${doc.title} — ${doc.companyName} (Taux BCC: 1 $ = ${doc.bccRate} FC)</th></tr>
    <tr>${headersHtml}</tr>
    ${rowsHtml}
  </table>
</body>
</html>`;

  const blob = new Blob(['\ufeff', excelHtml], {
    type: 'application/vnd.ms-excel;charset=utf-8',
  });
  const safeName = doc.title.toLowerCase().replace(/[^a-z0-9]+/g, '_');
  triggerBlobDownload(blob, `${safeName}_${doc.id}.xls`);
};

export const exportDocumentAsPdf = (doc: AiGeneratedDocument) => {
  const html = buildDocumentHtml(doc);
  const printWindow = window.open('', '_blank', 'width=960,height=720');
  if (!printWindow) {
    // Fallback téléchargement HTML imprimable si popup bloquée
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const safeName = doc.title.toLowerCase().replace(/[^a-z0-9]+/g, '_');
    triggerBlobDownload(blob, `${safeName}_${doc.id}_PDF.html`);
    return;
  }
  printWindow.document.open();
  printWindow.document.write(html);
  printWindow.document.close();
  printWindow.focus();
  setTimeout(() => {
    printWindow.print();
  }, 350);
};
