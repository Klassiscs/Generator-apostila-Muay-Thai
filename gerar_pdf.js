/**
 * Gerador da Apostila de Muay Thai — Equipe Thaifight
 *
 * Converte `apostila_muay_thai_completa.md` em PDF A4 (layout próximo da ABNT):
 *   1. Converte o Markdown em HTML (conversor próprio, com suporte a alertas [!NOTE] etc.).
 *   2. Gera o PDF com o Puppeteer (Chromium headless).
 *   3. Lê o PDF gerado, descobre em que página cada capítulo e subtítulo caiu e gera o PDF de novo
 *      com o sumário preenchido com as páginas reais.
 *   4. Numera as páginas com o pdf-lib (a capa fica sem número).
 *
 * Uso: npm install && npm run gerar
 */
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

const DIR = __dirname;
const MD_FILE = path.join(DIR, 'apostila_muay_thai_completa.md');
const HTML_FILE = path.join(DIR, 'apostila_muay_thai_completa.html');
const PDF_FILE = path.join(DIR, 'Apostila_MuayThai_Thaifight_FINAL.pdf');

// Títulos de nível 2 que não entram no sumário
const FORA_DO_SUMARIO = new Set(['SUMÁRIO', 'ENCERRAMENTO']);

// ---------------------------------------------------------------------------
// Utilitários
// ---------------------------------------------------------------------------

function slugify(text) {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

function escapeHtml(text) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function escapeAttr(text) {
  return escapeHtml(text).replace(/"/g, '&quot;');
}

/** Converte um caminho relativo (do .md) em URL file:// absoluta. */
function resolveSrc(src) {
  if (/^(https?:|file:|data:)/.test(src)) return src;
  return pathToFileURL(path.resolve(DIR, decodeURIComponent(src))).href;
}

function processInline(line) {
  line = escapeHtml(line);
  line = line.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (m, alt, src) => `<img src="${resolveSrc(src)}" alt="${alt}">`);
  line = line.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');
  line = line.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  line = line.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  line = line.replace(/`([^`]+)`/g, '<code>$1</code>');
  return line;
}

/** Divide uma linha de tabela Markdown em células, mantendo as células vazias. */
function splitRow(line) {
  return line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => c.trim());
}

// ---------------------------------------------------------------------------
// Markdown -> HTML
// ---------------------------------------------------------------------------

const ALERT_LABELS = {
  note: '\u{1F4D8} Nota',
  tip: '\u{1F4A1} Dica',
  important: '⚠️ Importante',
  warning: '⚠️ Atenção',
  caution: '\u{1F534} Cuidado',
};

/**
 * @param {string} text Markdown
 * @param {Object<string, number>} pageMap id do capítulo -> página (vazio na 1ª passada)
 * @returns {{html: string, chapters: Chapter[]}}
 *
 * @typedef {{id: string, title: string, heading: string|null}} TocSub
 *   Subitem do sumário. `heading` é o título ### correspondente (ou null: usa a página do capítulo).
 * @typedef {{id: string, title: string, subs: TocSub[]}} Chapter
 */
/** Chave de comparação de títulos: só letras sem acento e números, em maiúsculas. */
function headingKey(text) {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/** Chave do subitem no mapa de páginas (dois subitens podem apontar para o mesmo título). */
const subKey = (chapter, sub) => `${chapter.id}::${sub.title}`;

function mdToHtml(text, pageMap) {
  let html = '';
  const lines = text.split('\n');
  const chapters = [];
  let inTable = false;
  let listType = '';          // '', 'ol' ou 'ul'
  let blockquote = null;      // conteúdo acumulado do blockquote, ou null
  let isFirstH2 = true;
  let skippingSumarioTable = false;
  const tableSubs = {};       // nº do capítulo -> subitens listados na tabela de sumário do .md
  let tableChapter = 0;
  const subheadings = [];     // títulos ### com o capítulo a que pertencem

  function flushBlockquote() {
    if (blockquote === null) return;
    let content = blockquote.trim();
    const alertMatch = content.match(/^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*/);
    const paragraphs = c => c.split('\n').map(l => '<p>' + processInline(l) + '</p>').join('');
    if (alertMatch) {
      const type = alertMatch[1].toLowerCase();
      content = content.slice(alertMatch[0].length);
      html += `<div class="alert alert-${type}"><p class="alert-title">${ALERT_LABELS[type]}</p>${paragraphs(content)}</div>\n`;
    } else {
      html += `<blockquote>${paragraphs(content)}</blockquote>\n`;
    }
    blockquote = null;
  }

  function flushList() {
    if (listType) { html += `</${listType}>\n`; listType = ''; }
  }

  function closeTable() {
    if (inTable) { html += '</tbody></table>\n'; inTable = false; }
  }

  function closeAll() { flushList(); closeTable(); }

  function openList(type) {
    if (listType !== type) { flushList(); html += `<${type}>\n`; listType = type; }
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].replace(/\r$/, '');

    // Blockquotes / alertas
    if (blockquote !== null) {
      if (line.startsWith('>')) { blockquote += '\n' + line.replace(/^>\s?/, ''); continue; }
      flushBlockquote();
    }
    if (line.startsWith('> ')) {
      closeAll();
      blockquote = line.replace(/^>\s?/, '');
      continue;
    }

    // A tabela de sumário do .md não é impressa como tabela: dela vêm só os subitens
    // ("— ...") de cada capítulo. Os capítulos e as páginas são gerados automaticamente.
    if (skippingSumarioTable) {
      if (line.startsWith('|')) {
        const [num, text = ''] = splitRow(line);
        if (/^\d+$/.test(num)) tableChapter = Number(num);
        else if (tableChapter && /^[—–-]\s*/.test(text)) {
          (tableSubs[tableChapter] ??= []).push(text.replace(/^[—–-]\s*/, ''));
        }
        continue;
      }
      if (line.trim() === '') continue;
      skippingSumarioTable = false;
    }

    if (line === '---') { closeAll(); continue; }

    const imgMatch = line.match(/^!\[([^\]]*)\]\(([^)]+)\)\s*$/);
    if (imgMatch) {
      closeAll();
      html += `<div class="img-container"><img src="${resolveSrc(imgMatch[2])}" alt="${escapeAttr(imgMatch[1])}"></div>\n`;
      continue;
    }

    // HTML bruto (usado na capa)
    if (line.startsWith('<div') || line.startsWith('</div')) {
      closeAll();
      html += line.replace(/src="([^"]+)"/g, (m, src) => `src="${resolveSrc(src)}"`) + '\n';
      continue;
    }

    const heading = line.match(/^(#{1,4}) (.+)/);
    if (heading) {
      closeAll();
      const level = heading[1].length;
      const txt = heading[2].trim();
      const id = slugify(txt);
      if (level === 2 && isFirstH2) {
        html += `<h2 class="subtitle">${processInline(txt)}</h2>\n`;
        isFirstH2 = false;
      } else if (level === 2 && txt === 'SUMÁRIO') {
        html += `<h2 class="sumario-title" id="${id}">${processInline(txt)}</h2>\n<!--SUMARIO-->\n`;
        skippingSumarioTable = true;
      } else if (level === 2) {
        if (!FORA_DO_SUMARIO.has(txt)) chapters.push({ id, title: txt, subs: [] });
        const cls = txt === 'ENCERRAMENTO' ? ' class="encerramento"' : '';
        html += `<h2${cls} id="${id}">${processInline(txt)}</h2>\n`;
      } else if (level === 1) {
        html += `<h1>${processInline(txt)}</h1>\n`;
      } else {
        if (level === 3 && chapters.length) subheadings.push({ chapter: chapters.length - 1, id, title: txt });
        html += `<h${level} id="${id}">${processInline(txt)}</h${level}>\n`;
      }
      continue;
    }

    // Tabelas
    if (line.startsWith('|')) {
      flushList();
      const cells = splitRow(line);
      if (!inTable) {
        html += '<table>\n<thead><tr>' + cells.map(c => `<th>${processInline(c)}</th>`).join('') + '</tr></thead>\n<tbody>\n';
        inTable = true;
        if (i + 1 < lines.length && /^\|[\s\-:|]+\|\s*$/.test(lines[i + 1])) i++; // pula a linha |---|
      } else {
        html += '<tr>' + cells.map(c => `<td>${processInline(c)}</td>`).join('') + '</tr>\n';
      }
      continue;
    }
    closeTable();

    // Listas (aceita "*" e "-")
    const olMatch = line.match(/^(\d+)\.\s+(.+)/);
    if (olMatch) { openList('ol'); html += `<li>${processInline(olMatch[2])}</li>\n`; continue; }

    const ulMatch = line.match(/^[*-]\s+(.+)/);
    if (ulMatch) { openList('ul'); html += `<li>${processInline(ulMatch[1])}</li>\n`; continue; }

    const subMatch = line.match(/^\s+[*-]\s+(.+)/);
    if (subMatch && listType) { html += `<li class="sub-item">${processInline(subMatch[1])}</li>\n`; continue; }

    // Legenda de imagem: linha inteira em itálico
    if (/^\*[^*]+\*$/.test(line)) {
      flushList();
      html += `<p class="caption">${processInline(line)}</p>\n`;
      continue;
    }

    if (line.trim() === '') { flushList(); continue; }

    flushList();
    html += `<p>${processInline(line)}</p>\n`;
  }
  flushBlockquote(); closeAll();

  // Liga cada subitem da tabela de sumário ao título ### do mesmo capítulo que começa com o mesmo texto
  chapters.forEach((c, k) => {
    for (const title of tableSubs[k + 1] ?? []) {
      const h = subheadings.find(sh => sh.chapter === k && headingKey(sh.title).startsWith(headingKey(title)));
      c.subs.push(h ? { id: h.id, title, heading: h.title } : { id: c.id, title, heading: null });
    }
  });

  const tocRow = (cls, id, title, key) => `
  <div class="toc-item${cls}">
    <a href="#${id}" class="toc-link">${processInline(title)}</a>
    <span class="toc-dots"></span>
    <span class="toc-page">${pageMap[key] ?? '00'}</span>
  </div>`;
  const toc = '<div class="toc-container">' + chapters.map(c =>
    tocRow('', c.id, c.title, c.id) + c.subs.map(sub => tocRow(' toc-sub', sub.id, '— ' + sub.title, subKey(c, sub))).join('')
  ).join('\n') + '\n</div>\n';

  return { html: html.replace('<!--SUMARIO-->', toc), chapters };
}

// ---------------------------------------------------------------------------
// Página HTML completa
// ---------------------------------------------------------------------------

const CSS = `
  @page { size: A4; margin: 30mm 20mm 20mm 30mm; }
  @page:first { margin: 0; background: #111; }
  * { box-sizing: border-box; }

  body { font-family: 'Times New Roman', Georgia, serif; font-size: 12pt; line-height: 1.5; color: #1a1a1a; text-align: justify; hyphens: auto; -webkit-hyphens: auto; overflow-wrap: break-word; margin: 0; padding: 0; }
  h1, h2, h3, h4, .toc-link { hyphens: manual; -webkit-hyphens: manual; }

  /* ===== CAPA ===== */
  h1 { font-size: 22pt; font-weight: bold; text-align: center; text-transform: uppercase; color: #ffffff; margin: 0; padding: 30pt 30pt 6pt 30pt; break-after: avoid; background: #111; }
  h2.subtitle { break-before: avoid; color: #e67e22; border-bottom: none; font-size: 14pt; text-align: center; margin: 0; padding: 0 30pt 20pt 30pt; background: #111; font-style: italic; }
  div[align="center"] { text-align: center; background: #111; padding: 40pt 0 30pt 0; margin: 0; }
  div[align="center"] img { max-width: 420pt; width: 90%; height: auto; }
  div[align="center"] + blockquote { background: #111; border-left: 3pt solid #e67e22; color: #ccc; margin: 0; padding: 16pt 40pt 60pt 40pt; text-align: center; break-after: page; }
  div[align="center"] + blockquote p { text-indent: 0; color: #ccc; }

  /* ===== SUMÁRIO ===== */
  h2.sumario-title { font-size: 18pt; text-align: center; letter-spacing: 2pt; margin-top: 0; margin-bottom: 14pt; padding-bottom: 6pt; }
  .toc-container { width: 90%; margin: 0 auto 30pt auto; }
  .toc-item { display: flex; align-items: baseline; margin-bottom: 8pt; }
  .toc-link { color: #1a1a1a; text-decoration: none; font-weight: bold; font-size: 12pt; }
  .toc-dots { flex-grow: 1; border-bottom: 1.5pt dotted #999; margin: 0 10px; position: relative; top: -3pt; }
  .toc-page { color: #1a1a1a; font-weight: bold; font-size: 12pt; }
  .toc-sub { margin: 0 0 3pt 14pt; }
  .toc-sub .toc-link, .toc-sub .toc-page { font-weight: normal; font-size: 10.5pt; }
  .toc-sub .toc-dots { border-bottom-width: 1pt; }

  /* ===== TÍTULOS ===== */
  h2 { font-size: 16pt; font-weight: bold; color: #c35000; border-bottom: 2.5pt solid #c35000; padding-bottom: 4pt; margin-top: 18pt; margin-bottom: 10pt; break-before: page; break-after: avoid; }
  h3 { font-size: 13pt; font-weight: bold; color: #2a2a2a; margin-top: 14pt; margin-bottom: 6pt; break-after: avoid; }
  h4 { font-size: 12pt; font-weight: bold; color: #444; margin-top: 10pt; margin-bottom: 4pt; break-after: avoid; }
  p { margin: 0 0 8pt 0; text-indent: 1.25cm; orphans: 3; widows: 3; }

  /* ===== IMAGENS ===== */
  .img-container { text-align: center; margin: 14pt 0; break-inside: avoid; }
  .img-container img { max-width: 85%; max-height: 280pt; height: auto; border-radius: 4pt; box-shadow: 0 1pt 4pt rgba(0,0,0,0.15); }
  .caption { text-align: center; font-size: 10pt; color: #555; font-style: italic; margin-top: -8pt; margin-bottom: 12pt; text-indent: 0; }

  /* ===== TABELAS ===== */
  table { width: 100%; border-collapse: collapse; margin: 10pt 0 14pt 0; font-size: 10.5pt; break-inside: avoid; }
  thead { background-color: #c35000; color: white; }
  th { padding: 6pt 8pt; text-align: left; font-weight: bold; border: 1pt solid #a04000; }
  td { padding: 5pt 8pt; border: 1pt solid #ddd; vertical-align: top; text-align: left; hyphens: manual; -webkit-hyphens: manual; }
  tbody tr:nth-child(even) { background-color: #faf5f0; }

  /* ===== LISTAS ===== */
  ol, ul { margin: 6pt 0 10pt 0; padding-left: 2cm; }
  li { margin-bottom: 4pt; text-align: justify; orphans: 3; widows: 3; }
  li.sub-item { margin-left: 1cm; list-style-type: circle; }

  /* ===== CITAÇÕES ===== */
  blockquote { margin: 10pt 0 10pt 1cm; padding: 8pt 12pt; border-left: 3.5pt solid #c35000; background-color: #fdf8f4; font-style: italic; color: #333; break-inside: avoid; }
  blockquote p { text-indent: 0; margin: 4pt 0; }

  /* ===== BOXES (alertas) ===== */
  .alert { margin: 12pt 0; padding: 10pt 14pt; border-radius: 4pt; border-left: 4pt solid; break-inside: avoid; }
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
`;

function buildHtml(md, pageMap) {
  const { html, chapters } = mdToHtml(md, pageMap);
  const full = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<style>${CSS}</style>
</head>
<body>
${html}
</body>
</html>`;
  return { html: full, chapters };
}

// ---------------------------------------------------------------------------
// PDF
// ---------------------------------------------------------------------------

async function renderPdf(browser, html) {
  fs.writeFileSync(HTML_FILE, html, 'utf8');
  const page = await browser.newPage();
  await page.goto(pathToFileURL(HTML_FILE).href, { waitUntil: 'networkidle0', timeout: 60000 });
  // Sem margem explícita: o Puppeteer usa as margens do @page (inclusive @page:first sem margem na capa).
  const pdf = await page.pdf({ format: 'A4', printBackground: true, preferCSSPageSize: true });
  await page.close();
  return Buffer.from(pdf);
}

/**
 * Descobre a página (1 = capa) de cada capítulo e de cada subitem do sumário.
 * Considera só o texto dos títulos (fonte >= 13pt), para não confundir com o corpo do texto.
 * @param {Chapter[]} chapters
 * @returns {Promise<Object<string, number>>} chave (id do capítulo ou subKey) -> página
 */
async function findPages(pdfBytes, chapters) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const task = pdfjs.getDocument({ data: new Uint8Array(pdfBytes), verbosity: 0 });
  const doc = await task.promise;
  const headings = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const content = await (await doc.getPage(n)).getTextContent();
    const big = content.items.filter(it => Math.hypot(it.transform[2], it.transform[3]) >= 12.9);
    headings.push(headingKey(big.map(it => it.str).join('')));
  }
  await task.destroy();

  // O título do sumário (18pt) também é grande: procura só depois da página dele.
  const pageMap = {};
  let from = headings.findIndex(t => t.includes(headingKey('SUMÁRIO'))) + 1;
  for (const c of chapters) {
    const idx = headings.findIndex((t, k) => k >= from && t.includes(headingKey(c.title)));
    if (idx === -1) throw new Error(`Capítulo não encontrado no PDF: "${c.title}"`);
    pageMap[c.id] = idx + 1;
    from = idx;
    let subFrom = idx;
    for (const sub of c.subs) {
      if (!sub.heading) { pageMap[subKey(c, sub)] = idx + 1; continue; }
      const sIdx = headings.findIndex((t, k) => k >= subFrom && t.includes(headingKey(sub.heading)));
      if (sIdx === -1) throw new Error(`Subtítulo não encontrado no PDF: "${sub.heading}"`);
      pageMap[subKey(c, sub)] = sIdx + 1;
      subFrom = sIdx;
    }
  }
  return pageMap;
}

/** Numera as páginas no rodapé, exceto a capa. */
async function addPageNumbers(pdfBytes) {
  const { PDFDocument, StandardFonts, rgb } = require('pdf-lib');
  const doc = await PDFDocument.load(pdfBytes);
  const font = await doc.embedFont(StandardFonts.TimesRoman);
  const size = 9;
  doc.getPages().forEach((page, i) => {
    if (i === 0) return;
    const label = String(i + 1);
    page.drawText(label, {
      x: (page.getWidth() - font.widthOfTextAtSize(label, size)) / 2,
      y: 30,
      size,
      font,
      color: rgb(0.53, 0.53, 0.53),
    });
  });
  return Buffer.from(await doc.save());
}

async function main() {
  let md = fs.readFileSync(MD_FILE, 'utf8');
  if (md.charCodeAt(0) === 0xFEFF) md = md.slice(1);

  const puppeteer = require('puppeteer');
  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--allow-file-access-from-files'],
  });

  try {
    console.log('1/3 Gerando PDF provisório para medir as páginas...');
    const first = buildHtml(md, {});
    const draft = await renderPdf(browser, first.html);
    const pageMap = await findPages(draft, first.chapters);
    for (const c of first.chapters) {
      console.log(`    p. ${String(pageMap[c.id]).padStart(2)}  ${c.title}`);
      for (const sub of c.subs) {
        const aviso = sub.heading ? '' : '  (sem subtítulo ### correspondente: usa a página do capítulo)';
        console.log(`    p. ${String(pageMap[subKey(c, sub)]).padStart(2)}     — ${sub.title}${aviso}`);
      }
    }

    console.log('2/3 Gerando PDF final com o sumário preenchido...');
    const final = await renderPdf(browser, buildHtml(md, pageMap).html);

    // Confere se o sumário não mudou a paginação
    const check = await findPages(final, first.chapters);
    const diff = Object.keys(pageMap).filter(k => check[k] !== pageMap[k]);
    if (diff.length) console.warn('    AVISO: a paginação mudou depois de preencher o sumário:', diff.join(', '));

    console.log('3/3 Numerando as páginas...');
    fs.writeFileSync(PDF_FILE, await addPageNumbers(final));
    console.log('PDF gerado:', PDF_FILE);
  } finally {
    await browser.close();
  }
}

main().catch(err => { console.error('Erro ao gerar PDF:', err); process.exit(1); });
