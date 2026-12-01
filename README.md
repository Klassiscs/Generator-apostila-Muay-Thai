# Gerador de Apostila — Muay Thai (Equipe Thaifight)

Gera a apostila de Muay Thai em PDF (A4, layout próximo da ABNT) a partir do arquivo
Markdown `apostila_muay_thai_completa.md`.

## Requisitos

- [Node.js](https://nodejs.org/) 18 ou mais recente

## Instalação

Na pasta do projeto:

```bash
npm install
```

Isso instala o Puppeteer (que baixa o Chromium usado para gerar o PDF), o `pdf-lib` e o `pdfjs-dist`.

## Como gerar o PDF

```bash
npm run gerar
```

O arquivo final é salvo como **`Apostila_MuayThai_Thaifight_FINAL.pdf`** na pasta do projeto.
O HTML intermediário (`apostila_muay_thai_completa.html`) também fica salvo, para conferência.
Os dois são arquivos gerados e não vão para o Git.

## Como funciona

1. O script converte o Markdown em HTML com o estilo da apostila (capa escura, títulos em laranja,
   tabelas, boxes de destaque `> [!NOTE]`, `> [!TIP]`, `> [!IMPORTANT]`, `> [!WARNING]`, `> [!CAUTION]`).
2. Gera um PDF provisório com o Puppeteer e lê em que página cada capítulo começou.
3. Gera o PDF de novo com o **sumário preenchido automaticamente** com essas páginas.
4. Numera as páginas no rodapé com o `pdf-lib` (a capa fica sem número).

## Editando o conteúdo

- **Texto:** edite `apostila_muay_thai_completa.md` e rode `npm run gerar` de novo.
- **Capítulos:** cada título `## ...` (nível 2) começa em página nova e entra no sumário
  automaticamente, exceto `SUMÁRIO` e `ENCERRAMENTO`. A tabela escrita logo abaixo de
  `## SUMÁRIO` no Markdown é substituída pelo sumário gerado.
- **Imagens:** ficam na pasta `imagens/` e são usadas no Markdown assim:
  `![Descrição](imagens/nome_da_imagem.png)`. Uma linha inteira em itálico logo abaixo
  (`*texto*`) vira a legenda.
- **Listas:** com `*` ou `-` (subitens com recuo), ou numeradas (`1.`).

## Estrutura

```
apostila_muay_thai_completa.md   conteúdo da apostila
gerar_pdf.js                     gerador (Markdown → HTML → PDF)
imagens/                         imagens usadas na apostila
package.json                     dependências e o comando `npm run gerar`
```

## Observações

- A fonte usada é Times New Roman. Em sistemas sem ela (ex.: Linux), o navegador usa uma
  fonte parecida e a paginação pode mudar um pouco; o sumário acompanha automaticamente.
- Para usar um Chrome/Chromium já instalado em vez do baixado pelo Puppeteer, defina a variável
  `PUPPETEER_EXECUTABLE_PATH` com o caminho do executável.
