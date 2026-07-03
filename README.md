# Gerador de Apostila - Muay Thai

Este repositório contém o script em Node.js utilizado para converter o documento Markdown (postila_muay_thai_completa.md) em um arquivo PDF (Apostila_MuayThai_Thaifight_FINAL.pdf) formatado profissionalmente no padrão (ou próximo) da ABNT.

## Requisitos
- Node.js instalado
- Puppeteer (
pm install puppeteer)
- pdf-lib (
pm install pdf-lib)

## Como Usar
Basta executar o script Node.js na pasta raiz:
`ash
node gerar_pdf.js
`
O script lê o markdown, converte em um HTML robusto e aplica o Puppeteer para formatar o PDF com margens exatas e estilos pré-definidos. Em seguida, aplica uma máscara via pdf-lib para ocultar o número de página na capa.