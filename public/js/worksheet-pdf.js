(function () {
  'use strict';

  const A4 = { width: 595.28, height: 841.89 };
  const MARGIN = 38;
  const BOTTOM = A4.height - 64;
  const SCALE = 3;
  const FONT = '"PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif';

  function canvasPage() {
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(A4.width * SCALE);
    canvas.height = Math.round(A4.height * SCALE);
    const ctx = canvas.getContext('2d', { alpha: false });
    ctx.scale(SCALE, SCALE);
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, A4.width, A4.height);
    ctx.fillStyle = '#182237';
    ctx.textBaseline = 'top';
    return { canvas, ctx };
  }

  function wrap(ctx, text, width) {
    const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('zh-CN') : null;
    const rows = [];
    for (const paragraph of text.split('\n')) {
      let line = '';
      const tokens = segmenter
        ? Array.from(segmenter.segment(paragraph), (part) => part.segment)
        : Array.from(paragraph);
      for (const token of tokens) {
        if (line && ctx.measureText(line + token).width > width) {
          rows.push(line.trimEnd());
          line = '';
        }
        if (ctx.measureText(token).width <= width) {
          line += line || token.trim() ? token : '';
          continue;
        }
        for (const character of token) {
          if (ctx.measureText(line + character).width > width) {
            rows.push(line);
            line = '';
          }
          line += character;
        }
      }
      rows.push(line.trimEnd());
    }
    return rows;
  }

  function jpeg(canvas) {
    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('无法生成预览页面')), 'image/jpeg', 0.94);
    });
  }

  function assemble(pages) {
    const encoder = new TextEncoder();
    const output = [];
    const offsets = [0];
    let length = 0;
    function append(part) {
      const bytes = typeof part === 'string' ? encoder.encode(part) : part;
      output.push(bytes);
      length += bytes.size ?? bytes.length;
    }
    function obj(id, parts) {
      offsets[id] = length;
      append(id + ' 0 obj\n');
      parts.forEach(append);
      append('\nendobj\n');
    }
    function stream(dictionary, bytes) {
      return [`<< ${dictionary} /Length ${bytes.size ?? bytes.length} >>\nstream\n`, bytes, '\nendstream'];
    }
    append('%PDF-1.4\n%âãÏÓ\n');
    obj(1, ['<< /Type /Catalog /Pages 2 0 R >>']);
    obj(2, [`<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, index) => (3 + index * 3) + ' 0 R').join(' ')}] >>`]);
    pages.forEach((page, index) => {
      const id = 3 + index * 3;
      obj(id, [`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4.width} ${A4.height}] /Resources << /XObject << /Photo ${id + 2} 0 R >> >> /Contents ${id + 1} 0 R >>`]);
      obj(id + 1, stream('', encoder.encode(`q ${A4.width} 0 0 ${A4.height} 0 0 cm /Photo Do Q`)));
      obj(id + 2, stream(`/Type /XObject /Subtype /Image /Width ${page.width} /Height ${page.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode`, page.blob));
    });
    const xref = length;
    append(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
    for (const offset of offsets.slice(1)) append(String(offset).padStart(10, '0') + ' 00000 n \n');
    append(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    return new Blob(output, { type: 'application/pdf' });
  }

  async function build(title, questions, loadImage) {
    if (!questions.length) throw new Error('请先选择题目');
    if (document.fonts) await document.fonts.ready;
    const pages = [];
    let page = canvasPage();
    let y = MARGIN;
    const width = A4.width - MARGIN * 2;
    async function finishPage() {
      const { ctx, canvas } = page;
      ctx.save();
      ctx.translate(A4.width / 2, A4.height / 2);
      ctx.rotate(-Math.PI / 6);
      ctx.font = '14px ' + FONT;
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(80, 90, 110, 0.045)';
      ctx.fillText('学桥 AI 备课 · 本地版', 0, 0);
      ctx.restore();
      ctx.strokeStyle = '#d7deea';
      ctx.beginPath();
      ctx.moveTo(MARGIN, A4.height - 44);
      ctx.lineTo(A4.width - MARGIN, A4.height - 44);
      ctx.stroke();
      ctx.font = '9px ' + FONT;
      ctx.fillStyle = '#536077';
      ctx.textAlign = 'center';
      ctx.fillText(String(pages.length + 1), A4.width / 2, A4.height - 34);
      pages.push({ width: canvas.width, height: canvas.height, blob: await jpeg(canvas) });
      canvas.width = 1;
      canvas.height = 1;
    }
    async function nextPage() {
      await finishPage();
      page = canvasPage();
      y = MARGIN;
    }

    page.ctx.font = '700 18px ' + FONT;
    for (const line of wrap(page.ctx, title, width)) {
      page.ctx.textAlign = 'center';
      page.ctx.fillText(line, A4.width / 2, y);
      y += 25;
    }
    page.ctx.textAlign = 'left';
    y += 10;
    const lineHeight = 15;
    for (const [index, question] of questions.entries()) {
      const image = question.diagram && window.XQDiagram ? await XQDiagram.load(question.diagram) : question.hasImage ? await loadImage(question.id) : null;
      const indent = question.unnumbered ? MARGIN : MARGIN + 20;
      const contentWidth = question.unnumbered ? width : width - 20;
      const font = '10.5px ' + FONT;
      page.ctx.font = font;
      const printableText = (question.text || '') + (question.reviewNote ? '\n【待核对】' + question.reviewNote : '');
      const lines = printableText ? wrap(page.ctx, printableText, contentWidth) : [];
      const ratio = image ? Math.min((question.diagram ? contentWidth * 0.48 : contentWidth * 0.60) / image.naturalWidth, (question.diagram ? 112 : 145) / image.naturalHeight) : 0;
      const imageHeight = image ? image.naturalHeight * ratio : 0;
      const imageWidth = image ? image.naturalWidth * ratio : 0;
      const questionHeight = lines.length * lineHeight + imageHeight + (image && lines.length ? 8 : 0);
      const firstPart = lines.length ? lineHeight : imageHeight;
      // Text flows across pages. A section title only reserves the start of the next item.
      const headingRoom = question.keepWithNext ? lineHeight * (lines.length + 3) : firstPart;
      if (y + headingRoom > BOTTOM) {
        await nextPage();
      }
      page.ctx.font = '10.5px ' + FONT;
      if (!question.unnumbered) { const number=questions.slice(0,index+1).filter(q=>!q.unnumbered).length; page.ctx.fillText(number + '.', MARGIN, y); }
      for (const line of lines) {
        if (y + lineHeight > BOTTOM) await nextPage();
        page.ctx.font = font;
        page.ctx.fillText(line, indent, y);
        y += lineHeight;
      }
      if (image) {
        if (lines.length) y += 8;
        if (y + imageHeight > BOTTOM) await nextPage();
        page.ctx.drawImage(image, indent, y, imageWidth, imageHeight);
        y += imageHeight;
      }
      // Writing space must not create an otherwise empty next page.
      y += Math.min(Math.max(0, BOTTOM - y), (question.answerSpace || 0) * 14);
      y += 8;
    }
    await finishPage();
    return { previews: pages.map((page) => page.blob), pdf: assemble(pages) };
  }

  window.XQWorksheetPDF = { build };
})();
