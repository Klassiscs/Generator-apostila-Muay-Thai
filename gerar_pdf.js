const fs = require('fs');
const path = require('path');

const DIR = __dirname;
const MD_FILE = path.join(DIR, 'apostila_muay_thai_completa.md');
const HTML_FILE = path.join(DIR, 'apostila_muay_thai_completa.html');
const PDF_FILE = path.join(DIR, 'Apostila_MuayThai_Thaifight_FINAL.pdf');

let md = fs.readFileSync(MD_FILE, 'utf8');
if (md.charCodeAt(0) === 0xFEFF) md = md.slice(1);

function slugify(text) {
  return text.toLowerCase()
    .replace(/[àáâãäå]/g, "a").replace(/[èéêë]/g, "e").replace(/[ìíîï]/g, "i")
    .replace(/[òóôõö]/g, "o").replace(/[ùúûü]/g, "u").replace(/[ç]/g, "c")
    .replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

md = md.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (match, alt, src) => {
  if (!src.startsWith('http') && !src.startsWith('file:///')) {
    const decoded = decodeURIComponent(src);
    const abs = path.resolve(DIR, decoded).replace(/\\/g, '/');
    return `![${alt}](file:///${abs})`;
  }
  return match;
});

function processInline(line) {
  line = line.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  line = line.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  line = line.replace(/`([^`]+)`/g, '<code>$1</code>');
  line = line.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, '<img src="$2" alt="$1">');
  line = line.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');
  return line;
}

const pageMap = {
  "1-introducao-o-que-e-muay-thai": 4,
  "2-os-mandamentos-do-muay-thai": 5,
  "3-a-historia-do-muay-thai": 6,
  "4-8-regras-de-ouro-para-iniciantes": 10,
  "5-equipamentos-e-roupas-para-muay-thai": 12,
  "6-treino": 15,
  "7-lutas-de-muay-thai": 17,
  "8-graduacao-no-muay-thai": 21,
  "9-termos-em-tailandes-utilizados-no-muay-thai": 25,
  "10-tecnicas-de-muay-thai": 27,
  "11-golpes-do-muay-thai": 29
};

function mdToHtml(text) {
  let html = '';
  const lines = text.split('\n');
  let inTable = false;
  let inList = false;
  let listType = '';
  let inBlockquote = false;
  let blockquoteContent = '';
  let isFirstH2 = true;
  let isSumario = false;

  function flushBlockquote() {
    if (inBlockquote && blockquoteContent) {
      let content = blockquoteContent.trim();
      let alertType = '';
      const alertMatch = content.match(/^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*/);
      if (alertMatch) {
        alertType = alertMatch[1].toLowerCase();
        content = content.replace(/^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*/, '');
      }
      if (alertType) {
        const labels = { note: '\u{1F4D8} Nota', tip: '\u{1F4A1} Dica', important: '\u26A0\uFE0F Importante', warning: '\u26A0\uFE0F Aten\u00E7\u00E3o', caution: '\u{1F534} Cuidado' };
        html += '<div class="alert alert-' + alertType + '"><p class="alert-title">' + labels[alertType] + '</p>' + content.split('\n').map(l => '<p>' + processInline(l) + '</p>').join('') + '</div>\n';
      } else {
        html += '<blockquote>' + content.split('\n').map(l => '<p>' + processInline(l) + '</p>').join('') + '</blockquote>\n';
      }
    }
    inBlockquote = false;
    blockquoteContent = '';
  }

  function flushList() {
    if (inList) {
      html += listType === 'ol' ? '</ol>\n' : '</ul>\n';
      inList = false;
      listType = '';
    }
  }

  function closeTable() {
    if (inTable) {
      html += '</tbody></table>\n';
      inTable = false;
    }
  }

  for (let i = 0; i < lines.length; i++) {
    let line = lines[i].replace(/\r$/, '');

    if (inBlockquote) {
      if (line.startsWith('> ') || line === '>') {
        blockquoteContent += '\n' + line.replace(/^>\s?/, '');
        continue;
      } else {
        flushBlockquote();
      }
    }

    if (line.startsWith('> ')) {
      flushList(); closeTable();
      inBlockquote = true;
      blockquoteContent = line.replace(/^>\s?/, '');
      continue;
    }

    if (line === '---') {
      flushList(); closeTable();
      continue;
    }

    // Capture and replace Sumario
    if (line.startsWith('| Nº | Capítulo |')) {
      isSumario = true;
      continue;
    }
    if (isSumario && line.startsWith('|')) {
      continue;
    }
    if (isSumario && !line.startsWith('|')) {
      isSumario = false;
      html += '<div class="toc-container">\n';
      const tocEntries = [
        { id: "1-introducao-o-que-e-muay-thai", title: "1. INTRODUÇÃO: O QUE É MUAY THAI?" },
        { id: "2-os-mandamentos-do-muay-thai", title: "2. OS MANDAMENTOS DO MUAY THAI" },
        { id: "3-a-historia-do-muay-thai", title: "3. A HISTÓRIA DO MUAY THAI" },
        { id: "4-8-regras-de-ouro-para-iniciantes", title: "4. 8 REGRAS DE OURO PARA INICIANTES" },
        { id: "5-equipamentos-e-roupas-para-muay-thai", title: "5. EQUIPAMENTOS E ROUPAS PARA MUAY THAI" },
        { id: "6-treino", title: "6. TREINO" },
        { id: "7-lutas-de-muay-thai", title: "7. LUTAS DE MUAY THAI" },
        { id: "8-graduacao-no-muay-thai", title: "8. GRADUAÇÃO NO MUAY THAI" },
        { id: "9-termos-em-tailandes-utilizados-no-muay-thai", title: "9. TERMOS EM TAILANDÊS UTILIZADOS NO MUAY THAI" },
        { id: "10-tecnicas-de-muay-thai", title: "10. TÉCNICAS DE MUAY THAI" },
        { id: "11-golpes-do-muay-thai", title: "11. GOLPES DO MUAY THAI" }
      ];
      tocEntries.forEach(entry => {
        html += `
        <div class="toc-item">
          <a href="#${entry.id}" class="toc-link">${entry.title}</a>
          <span class="toc-dots"></span>
          <span class="toc-page">${pageMap[entry.id]}</span>
        </div>\n`;
      });
      html += '</div>\n';
    }

    const imgMatch = line.match(/^!\[([^\]]*)\]\(([^)]+)\)/);
    if (imgMatch) {
      flushList(); closeTable();
      html += '<div class="img-container"><img src="' + imgMatch[2] + '" alt="' + imgMatch[1] + '"></div>\n';
      continue;
    }

    if (line.startsWith('<div') || line.startsWith('</div')) {
      flushList(); closeTable();
      let htmlLine = line.replace(/src="([^"]+)"/g, (m, src) => {
        if (!src.startsWith('http') && !src.startsWith('file:///')) {
          const decoded = decodeURIComponent(src);
          const abs = path.resolve(DIR, decoded).replace(/\\/g, '/');
          return 'src="file:///' + abs + '"';
        }
        return m;
      });
      html += htmlLine + '\n';
      continue;
    }

    const h1Match = line.match(/^# (.+)/);
    if (h1Match) { flushList(); closeTable(); html += '<h1>' + processInline(h1Match[1]) + '</h1>\n'; continue; }

    const h2Match = line.match(/^## (.+)/);
    if (h2Match) {
      flushList(); closeTable();
      const txt = h2Match[1].trim();
      const id = slugify(txt);
      if (isFirstH2) {
        html += '<h2 class="subtitle">' + processInline(txt) + '</h2>\n';
        isFirstH2 = false;
      } else if (txt === 'SUMÁRIO' || txt === 'SUM\u00C1RIO') {
        html += '<h2 class="sumario-title" id="' + id + '">' + processInline(txt) + '</h2>\n';
      } else if (txt === 'ENCERRAMENTO') {
        html += '<h2 class="encerramento" id="' + id + '">' + processInline(txt) + '</h2>\n';
      } else {
        html += '<h2 id="' + id + '">' + processInline(txt) + '</h2>\n';
      }
      continue;
    }

    const h3Match = line.match(/^### (.+)/);
    if (h3Match) { flushList(); closeTable(); html += '<h3 id="' + slugify(h3Match[1]) + '">' + processInline(h3Match[1]) + '</h3>\n'; continue; }

    const h4Match = line.match(/^#### (.+)/);
    if (h4Match) { flushList(); closeTable(); html += '<h4 id="' + slugify(h4Match[1]) + '">' + processInline(h4Match[1]) + '</h4>\n'; continue; }

    if (line.startsWith('|')) {
      flushList();
      if (!inTable) {
        html += '<table>\n';
        inTable = true;
        const cells = line.split('|').filter(c => c.trim() !== '');
        html += '<thead><tr>';
        cells.forEach(c => html += '<th>' + processInline(c.trim()) + '</th>');
        html += '</tr></thead>\n<tbody>\n';
        if (i + 1 < lines.length && lines[i + 1].match(/^\|[\s\-:|]+\|/)) i++;
        continue;
      } else {
        const cells = line.split('|').filter(c => c.trim() !== '');
        html += '<tr>';
        cells.forEach(c => html += '<td>' + processInline(c.trim()) + '</td>');
        html += '</tr>\n';
        continue;
      }
    } else {
      closeTable();
    }

    const olMatch = line.match(/^(\d+)\.\s+(.+)/);
    if (olMatch) {
      if (!inList || listType !== 'ol') { flushList(); html += '<ol>\n'; inList = true; listType = 'ol'; }
      html += '<li>' + processInline(olMatch[2]) + '</li>\n';
      continue;
    }

    const ulMatch = line.match(/^\*\s+(.+)/);
    if (ulMatch) {
      if (!inList || listType !== 'ul') { flushList(); html += '<ul>\n'; inList = true; listType = 'ul'; }
      html += '<li>' + processInline(ulMatch[1]) + '</li>\n';
      continue;
    }

    const subUlMatch = line.match(/^\s+\*\s+(.+)/);
    if (subUlMatch && inList) {
      html += '<li class="sub-item">' + processInline(subUlMatch[1]) + '</li>\n';
      continue;
    }

    if (line.match(/^\*[^*]+\*$/) && !line.match(/^\*\*/)) {
      html += '<p class="caption">' + processInline(line) + '</p>\n';
      continue;
    }

    if (line.trim() === '') { flushList(); continue; }

    flushList();
    html += '<p>' + processInline(line) + '</p>\n';
  }

  flushBlockquote(); flushList(); closeTable();
  return html;
}

const bodyHtml = mdToHtml(md);

const fullHtml = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<style>
  @page { size: A4; margin: 30mm 20mm 20mm 30mm; }
  @page:first { margin: 0; background: #111; }
  * { box-sizing: border-box; }

  body { font-family: 'Times New Roman', Georgia, serif; font-size: 12pt; line-height: 1.5; color: #1a1a1a; text-align: justify; hyphens: auto; -webkit-hyphens: auto; word-wrap: break-word; overflow-wrap: break-word; margin: 0; padding: 0; }

  /* ===== COVER PAGE V2 ===== */
  h1 { font-size: 22pt; font-weight: bold; text-align: center; text-transform: uppercase; color: #ffffff; margin: 0; padding: 30pt 30pt 6pt 30pt; page-break-after: avoid; background: #111; }
  h2.subtitle { page-break-before: avoid; color: #e67e22; border-bottom: none; font-size: 14pt; text-align: center; margin: 0; padding: 0 30pt 20pt 30pt; background: #111; font-style: italic; }
  div[align="center"] { text-align: center; background: #111; padding: 40pt 0 30pt 0; margin: 0; }
  div[align="center"] img { max-width: 420pt; width: 90%; height: auto; border-radius: 0; box-shadow: none; }
  div[align="center"] + blockquote, h2.subtitle + blockquote { background: #111; border-left: 3pt solid #e67e22; color: #ccc; margin: 0; padding: 16pt 40pt 60pt 40pt; text-align: center; page-break-after: always; }
  h2.subtitle + blockquote p, div[align="center"] + blockquote p { text-indent: 0; color: #ccc; }

  /* Extra cover-page background filler to reach the bottom safely */
  .cover-filler { background: #111; min-height: 50vh; }

  /* ===== SUMARIO ABNT ===== */
  h2.sumario-title { page-break-before: always; page-break-after: avoid; font-size: 18pt; font-weight: bold; color: #c35000; border-bottom: 2.5pt solid #c35000; padding-bottom: 6pt; margin-top: 0pt; margin-bottom: 14pt; text-align: center; letter-spacing: 2pt; }
  .toc-container { width: 90%; margin: 0 auto 30pt auto; }
  .toc-item { display: flex; align-items: baseline; margin-bottom: 8pt; }
  .toc-link { color: #1a1a1a; text-decoration: none; font-weight: bold; font-size: 12pt; }
  .toc-link:hover { color: #c35000; text-decoration: underline; }
  .toc-dots { flex-grow: 1; border-bottom: 1.5pt dotted #999; margin: 0 10px; position: relative; top: -3pt; }
  .toc-page { color: #1a1a1a; font-weight: bold; font-size: 12pt; }

  /* ===== CHAPTER HEADINGS V2 ===== */
  h2 { font-size: 16pt; font-weight: bold; color: #c35000; border-bottom: 2.5pt solid #c35000; padding-bottom: 4pt; margin-top: 18pt; margin-bottom: 10pt; page-break-after: avoid; page-break-before: always; }
  h2.encerramento { page-break-before: always; }
  h3 { font-size: 13pt; font-weight: bold; color: #2a2a2a; margin-top: 14pt; margin-bottom: 6pt; page-break-after: avoid; }
  h4 { font-size: 12pt; font-weight: bold; color: #444; margin-top: 10pt; margin-bottom: 4pt; page-break-after: avoid; }
  p { margin: 0 0 8pt 0; text-indent: 1.25cm; orphans: 3; widows: 3; }

  /* ===== IMAGES V2 ===== */
  .img-container { text-align: center; margin: 14pt 0; page-break-inside: avoid; }
  .img-container img { max-width: 85%; max-height: 280pt; height: auto; border-radius: 4pt; box-shadow: 0 1pt 4pt rgba(0,0,0,0.15); }
  .caption { text-align: center; font-size: 10pt; color: #555; font-style: italic; margin-top: -8pt; margin-bottom: 12pt; text-indent: 0; }

  /* ===== TABLES V2 ===== */
  table { width: 100%; border-collapse: collapse; margin: 10pt 0 14pt 0; font-size: 10.5pt; page-break-inside: avoid; }
  thead { background-color: #c35000; color: white; }
  th { padding: 6pt 8pt; text-align: left; font-weight: bold; border: 1pt solid #a04000; }
  td { padding: 5pt 8pt; border: 1pt solid #ddd; vertical-align: top; }
  tbody tr:nth-child(even) { background-color: #faf5f0; }
  tbody tr:hover { background-color: #fff0e0; }

  /* ===== LISTS V2 ===== */
  ol, ul { margin: 6pt 0 10pt 0; padding-left: 2cm; }
  li { margin-bottom: 4pt; text-align: justify; }
  li.sub-item { margin-left: 1cm; list-style-type: circle; }

  /* ===== BLOCKQUOTES V2 ===== */
  blockquote { margin: 10pt 0 10pt 1cm; padding: 8pt 12pt; border-left: 3.5pt solid #c35000; background-color: #fdf8f4; font-style: italic; color: #333; page-break-inside: avoid; }
  blockquote p { text-indent: 0; margin: 4pt 0; }

  /* ===== ALERTS V2 ===== */
  .alert { margin: 12pt 0; padding: 10pt 14pt; border-radius: 4pt; border-left: 4pt solid; page-break-inside: avoid; }
  .alert p { text-indent: 0; margin: 3pt 0; }
  .alert-title { font-weight: bold; font-size: 11pt; margin-bottom: 4pt !important; text-indent: 0 !important; }
  .alert-note { border-color: #0969da; background-color: #f0f6ff; }
  .alert-note .alert-title { color: #0969da; }
  .alert-tip { border-color: #1a7f37; background-color: #f0fff4; }
  .alert-tip .alert-title { color: #1a7f37; }
  .alert-important { border-color: #8250df; background-color: #f8f0ff; }
  .alert-important .alert-title { color: #8250df; }
  .alert-warning { border-color: #d4a017; background-color: #fffdf0; }
  .alert-warning .alert-title { color: #9a6700; }
  .alert-caution { border-color: #cf222e; background-color: #fff0f0; }
  .alert-caution .alert-title { color: #cf222e; }

  a { color: #c35000; text-decoration: none; }
  code { background-color: #f4f0ec; padding: 1pt 4pt; border-radius: 3pt; font-size: 10.5pt; font-family: 'Consolas', 'Courier New', monospace; }

  @media print {
    h2 { page-break-before: always; }
    h1 + h2 { page-break-before: avoid; }
    .img-container { page-break-inside: avoid; }
    table { page-break-inside: avoid; }
    .alert { page-break-inside: avoid; }
    blockquote { page-break-inside: avoid; }
    h2, h3, h4 { page-break-after: avoid; }
  }
</style>
</head>
<body>
${bodyHtml.replace(/(<div align="center"]\s*\+\s*blockquote[\s\S]*?<\/blockquote>)/, '$1\n<div class="cover-filler"></div>')}
</body>
</html>`;

fs.writeFileSync(HTML_FILE, fullHtml, 'utf8');
console.log('HTML gerado:', HTML_FILE);

async function generatePDF() {
  const puppeteer = require('puppeteer');
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--allow-file-access-from-files']
  });
  const page = await browser.newPage();
  const fileUrl = 'file:///' + HTML_FILE.replace(/\\/g, '/');
  console.log('Abrindo:', fileUrl);

  await page.goto(fileUrl, { waitUntil: 'networkidle0', timeout: 30000 });

  // Do NOT pass explicit margin object, so Puppeteer uses CSS @page margins!
  // This allows @page:first { margin: 0 } to work properly, pushing the black background to the edges!
  await page.pdf({
    path: PDF_FILE,
    format: 'A4',
    printBackground: true,
    preferCSSPageSize: true, // Crucial for @page margins!
    displayHeaderFooter: true,
    headerTemplate: '<div></div>',
    footerTemplate: '<div style="width:100%;text-align:center;font-size:9pt;color:#888;font-family:Times New Roman,serif;margin-bottom:10mm;"><span class="pageNumber"></span></div>',
  });

  console.log('PDF gerado com sucesso. Aplicando mascara na capa para ocultar rodapé...');
  await browser.close();

  const { PDFDocument, rgb } = require('pdf-lib');
  const pdfBytes = fs.readFileSync(PDF_FILE);
  const pdfDoc = await PDFDocument.load(pdfBytes);
  const pages = pdfDoc.getPages();
  const firstPage = pages[0];
  
  // Draw BLACK rectangle to hide the page number on the cover, since the background is #111
  // rgb expects 0 to 1 values. #111 is 17/255 = 0.066
  const bgCol = 17 / 255;
  firstPage.drawRectangle({
    x: 0,
    y: 0,
    width: firstPage.getWidth(),
    height: 50,
    color: rgb(bgCol, bgCol, bgCol),
  });
  
  fs.writeFileSync(PDF_FILE, await pdfDoc.save());
  console.log('Mascara preta (#111) aplicada com sucesso!');
}

generatePDF().catch(err => { console.error('Erro ao gerar PDF:', err.message); process.exit(1); });