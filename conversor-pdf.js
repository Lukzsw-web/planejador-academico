/* =========================================================
   FarmacIA — Conversor para PDF (100% local)
   Tudo acontece neste aparelho: nenhum arquivo é enviado a servidor, nada é gravado no histórico do chat
   e o PDF existe apenas na memória (Blob) até o usuário baixar ou fechar a página.

   Integração: evento "farma:enviar" (farmacia-barra.js), opção "pdf". O conversor marca det.tratado = true,
   o chat não responde como pergunta e a conversa recebe um cartão com a lista de arquivos (ordenar, remover,
   adicionar, converter e baixar).

   Formatos (cada um é um item de FORMATOS; para acrescentar outro basta registrar mais um):
     imagens  JPG, PNG, WEBP, BMP, GIF (só o 1º quadro) e HEIC/HEIF (somente se o navegador souber abri-lo)
     PDF      união de PDFs, sem rasterizar (as páginas são copiadas como estão)
     texto    TXT
     HTML     texto e estrutura (títulos, parágrafos, listas, tabelas viram linhas); scripts, estilos e imagens são descartados
     DOCX/ODT texto, títulos, listas, negrito/itálico, tabelas como linhas de texto e imagens JPG/PNG embutidas
   Motores (pdf-lib e JSZip) são locais e só carregam quando o conversor é usado.
   ========================================================= */
(function () {
  'use strict';

  var doc = document, win = window;

  var LIM = {
    arquivos: 20,                       // por conversão
    bytesArquivo: 30 * 1024 * 1024,     // por arquivo
    bytesTotal: 120 * 1024 * 1024,      // soma da lista
    ladoImagem: 2000,                   // maior lado da imagem dentro do PDF (~170 dpi em A4): equilíbrio entre nitidez e memória
    qualidadeJpeg: 0.88,
    paginasTexto: 400                   // trava de segurança contra documentos gigantes
  };
  var A4 = { w: 595.28, h: 841.89 };
  var MARGEM_IMG = 28;
  var MARGEM_TXT = { l: 56, r: 56, t: 62, b: 62 };

  /* ---------- carregamento sob demanda dos motores locais ---------- */
  var carregando = {};
  function carregarScript(src, global) {
    if (win[global]) return Promise.resolve(win[global]);
    if (carregando[src]) return carregando[src];
    carregando[src] = new Promise(function (resolve, reject) {
      var s = doc.createElement('script');
      s.src = src; s.async = true;
      s.onload = function () { win[global] ? resolve(win[global]) : reject(new Error('motor')); };
      s.onerror = function () { s.remove(); delete carregando[src]; reject(new Error('motor')); };
      doc.head.appendChild(s);
    });
    return carregando[src];
  }
  function motorPdf() { return carregarScript('pdf-lib.min.js', 'PDFLib'); }
  function motorZip() { return carregarScript('jszip.min.js', 'JSZip'); }
  var MSG_MOTOR = 'Não consegui carregar o motor de PDF. Abra o conversor uma vez com internet para que ele fique salvo para uso offline.';

  /* ---------- utilidades ---------- */
  function cede() { return new Promise(function (r) { win.setTimeout(r, 0); }); }   // devolve o controle à tela entre etapas
  function tamanho(n) {
    if (n < 1024) return n + ' B';
    if (n < 1048576) return Math.round(n / 1024) + ' KB';
    return (n / 1048576).toFixed(n < 10485760 ? 1 : 0).replace('.', ',') + ' MB';
  }
  function extensao(nome) { var m = /\.([a-z0-9]+)$/i.exec(nome || ''); return m ? m[1].toLowerCase() : ''; }
  function semExtensao(nome) { return String(nome || '').replace(/\.[^.]+$/, ''); }
  function lerBytes(arquivo) { return arquivo.arrayBuffer().then(function (b) { return new Uint8Array(b); }); }
  function ehErroMemoria(e) { return e && (e.name === 'RangeError' || /memory|allocation|buffer/i.test(String(e.message || ''))); }
  function erro(msg) { var e = new Error(msg); e.amigavel = true; return e; }
  function txt(bytes) { return new TextDecoder('utf-8').decode(bytes); }

  // Assinaturas (os primeiros bytes) dizem o que o arquivo realmente é, independentemente do nome.
  function assinatura(b) {
    function eq(i, s) { for (var k = 0; k < s.length; k++) if (b[i + k] !== s.charCodeAt(k)) return false; return true; }
    if (b.length >= 4 && b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF) return 'jpg';
    if (b.length >= 8 && b[0] === 0x89 && eq(1, 'PNG')) return 'png';
    if (eq(0, 'GIF87a') || eq(0, 'GIF89a')) return 'gif';
    if (b.length >= 12 && eq(0, 'RIFF') && eq(8, 'WEBP')) return 'webp';
    if (b.length >= 2 && eq(0, 'BM')) return 'bmp';
    if (eq(0, '%PDF-')) return 'pdf';
    if (b.length >= 4 && b[0] === 0x50 && b[1] === 0x4B && (b[2] === 3 || b[2] === 5)) return 'zip';
    if (b.length >= 12 && eq(4, 'ftyp') && /^(heic|heix|hevc|hevx|mif1|msf1|heim|heis)/.test(String.fromCharCode(b[8], b[9], b[10], b[11]))) return 'heic';
    return '';
  }
  function pareceTexto(b) {
    var n = Math.min(b.length, 4096);
    for (var i = 0; i < n; i++) if (b[i] === 0) return false;
    return true;
  }

  /* ---------- texto → páginas (fontes padrão do PDF, sem embutir fontes) ---------- */
  var SUBST = { '‘': '‘', '’': '’', '“': '“', '”': '”', '–': '–', '—': '—', '…': '…', '•': '•', '€': '€', ' ': ' ', ' ': ' ', '​': '', '−': '-', '→': '->', '←': '<-', '≤': '<=', '≥': '>=', '≠': '!=', '²': '²', '³': '³' };

  function Escritor(PDFLib, pdf, fontes) {
    var F = PDFLib.StandardFonts;
    var self = this;
    var cache = Object.create(null);   // caractere → codificável na fonte padrão?
    var pagina = null, y = 0, avisos = { trocados: false, imagensIgnoradas: false, paginas: 0 };
    var larg = A4.w - MARGEM_TXT.l - MARGEM_TXT.r;

    function aceita(ch) {
      if (ch in cache) return cache[ch];
      var ok = true;
      try { fontes.r.widthOfTextAtSize(ch, 10); } catch (_) { ok = false; }
      cache[ch] = ok; return ok;
    }
    function limpar(s) {
      var out = '';
      s = s.replace(/\r\n?/g, '\n').replace(/\t/g, '    ');
      for (var i = 0; i < s.length; i++) {
        var ch = s[i];
        if (ch === '\n') { out += ch; continue; }
        if (ch.charCodeAt(0) < 32 || ch.charCodeAt(0) === 127) continue;
        if (ch in SUBST) ch = SUBST[ch];
        if (ch.length > 1 || aceita(ch)) { out += ch; continue; }
        // acentos soltos: tenta a letra base; senão "?"
        var base = ch.normalize ? ch.normalize('NFD').replace(/[̀-ͯ]/g, '') : '';
        if (base && base.length === 1 && aceita(base)) out += base;
        else { out += '?'; avisos.trocados = true; }
      }
      return out;
    }
    function nova() {
      if (avisos.paginas >= LIM.paginasTexto) throw erro('O documento tem mais de ' + LIM.paginasTexto + ' páginas de texto; divida-o antes de converter.');
      pagina = pdf.addPage([A4.w, A4.h]); avisos.paginas++; y = A4.h - MARGEM_TXT.t;
    }
    function fonte(b, i, mono) {
      if (mono) return fontes.m;
      return b ? (i ? fontes.bi : fontes.b) : (i ? fontes.i : fontes.r);
    }

    // bloco: { runs:[{t,b,i}], tam, ent, marcador, antes, depois, mono, cor }
    this.paragrafo = function (bl) {
      var tam = bl.tam || 11, lh = tam * (bl.mono ? 1.25 : 1.38), ent = bl.ent || 0;
      var x0 = MARGEM_TXT.l + ent, largLinha = larg - ent;
      if (!pagina) nova();
      var runs = (bl.runs || []).map(function (r) { return { t: limpar(r.t || ''), b: !!(r.b || bl.negrito), i: !!r.i }; });
      // tokens: palavras e espaços, cada um com sua fonte
      var tokens = [];
      runs.forEach(function (r) {
        var f = fonte(r.b, r.i, bl.mono);
        r.t.split('\n').forEach(function (parte, k, arr) {
          if (bl.mono) { if (parte) tokens.push({ t: parte, f: f, w: f.widthOfTextAtSize(parte, tam), pre: true }); }
          else parte.split(/( +)/).forEach(function (p) { if (p) tokens.push({ t: p, f: f, w: f.widthOfTextAtSize(p, tam), esp: p[0] === ' ' }); });
          if (k < arr.length - 1) tokens.push({ quebra: true });
        });
      });
      if (!tokens.length) tokens.push({ quebra: false, vazio: true });

      y -= (bl.antes || 0);
      var linhas = [], atual = [], w = 0;
      function fecha() { linhas.push(atual); atual = []; w = 0; }
      tokens.forEach(function (tk) {
        if (tk.quebra) { fecha(); return; }
        if (tk.vazio) return;
        if (tk.pre) {   // monoespaçado: quebra por largura, caractere a caractere
          var restante = tk.t;
          while (restante.length) {
            var cw = tk.f.widthOfTextAtSize('M', tam), cabem = Math.max(1, Math.floor((largLinha - w) / cw));
            if (!cabem || (w > 0 && cabem < 1)) { fecha(); continue; }
            var parte = restante.slice(0, cabem); restante = restante.slice(cabem);
            atual.push({ t: parte, f: tk.f }); w += cw * parte.length;
            if (restante.length) fecha();
          }
          return;
        }
        if (tk.esp) { if (w > 0) { atual.push({ t: tk.t, f: tk.f, esp: true }); w += tk.w; } return; }
        if (w + tk.w > largLinha && w > 0) { while (atual.length && atual[atual.length - 1].esp) { w -= atual.pop().w || 0; } fecha(); }
        if (tk.w > largLinha) {   // palavra maior que a linha (URL, por exemplo): quebra no meio
          var s = tk.t;
          while (s.length) {
            var n = s.length; while (n > 1 && tk.f.widthOfTextAtSize(s.slice(0, n), tam) > largLinha - w) n--;
            atual.push({ t: s.slice(0, n), f: tk.f }); w += tk.f.widthOfTextAtSize(s.slice(0, n), tam); s = s.slice(n);
            if (s.length) fecha();
          }
          return;
        }
        atual.push({ t: tk.t, f: tk.f, w: tk.w }); w += tk.w;
      });
      if (atual.length || !linhas.length) fecha();

      var cor = bl.cor ? PDFLib.rgb(bl.cor[0], bl.cor[1], bl.cor[2]) : PDFLib.rgb(0.1, 0.1, 0.1);
      linhas.forEach(function (ln, idx) {
        if (y - lh < MARGEM_TXT.b) nova();
        y -= lh;
        var x = x0;
        if (idx === 0 && bl.marcador) {
          var fm = bl.marcador === '•' ? fontes.r : fontes.r;
          pagina.drawText(bl.marcador, { x: x0 - 14 - (bl.marcador.length > 2 ? (bl.marcador.length - 2) * 4 : 0), y: y, size: tam, font: fm, color: cor });
        }
        ln.forEach(function (p) {
          if (p.t) pagina.drawText(p.t, { x: x, y: y, size: tam, font: p.f, color: cor });
          x += p.f.widthOfTextAtSize(p.t, tam);
        });
      });
      y -= (bl.depois == null ? 6 : bl.depois);
    };

    this.imagem = function (img) {   // img = objeto PDFImage já embutido
      if (!pagina) nova();
      var maxW = larg, maxH = (A4.h - MARGEM_TXT.t - MARGEM_TXT.b) * 0.7;
      var esc = Math.min(1, maxW / img.width, maxH / img.height);
      var w = img.width * esc, h = img.height * esc;
      if (y - h < MARGEM_TXT.b) nova();
      pagina.drawImage(img, { x: MARGEM_TXT.l, y: y - h, width: w, height: h });
      y -= h + 8;
    };
    this.avisos = avisos;
    this.limpar = limpar;
  }

  async function criarEscritor(PDFLib, pdf) {
    var F = PDFLib.StandardFonts;
    var fontes = {
      r: await pdf.embedFont(F.Helvetica), b: await pdf.embedFont(F.HelveticaBold),
      i: await pdf.embedFont(F.HelveticaOblique), bi: await pdf.embedFont(F.HelveticaBoldOblique),
      m: await pdf.embedFont(F.Courier)
    };
    return new Escritor(PDFLib, pdf, fontes);
  }

  async function desenharBlocos(PDFLib, pdf, blocos, ctx) {
    var w = await criarEscritor(PDFLib, pdf);
    var n = 0;
    for (var i = 0; i < blocos.length; i++) {
      var b = blocos[i];
      if (b.img) {
        try {
          var im = b.img.tipo === 'png' ? await pdf.embedPng(b.img.bytes) : await pdf.embedJpg(b.img.bytes);
          w.imagem(im);
        } catch (_) { ctx.avisos.push('Uma imagem do documento não pôde ser incluída.'); }
      } else w.paragrafo(b);
      if (++n % 60 === 0) await cede();
    }
    if (!w.avisos.paginas) { w.paragrafo({ runs: [{ t: '(documento vazio)' }], cor: [0.5, 0.5, 0.5] }); }
    if (w.avisos.trocados) ctx.avisos.push('Alguns caracteres especiais não existem na fonte padrão do PDF e foram trocados por "?".');
    return w.avisos.paginas;
  }

  /* ---------- extração de blocos: TXT, HTML, DOCX, ODT ---------- */
  function blocosTxt(texto) {
    var blocos = [];
    texto.replace(/\r\n?/g, '\n').split('\n').forEach(function (linha) {
      var espacos = /^ */.exec(linha.replace(/\t/g, '    '))[0].length;
      blocos.push({ runs: [{ t: linha.trim() }], tam: 11, ent: Math.min(espacos, 24) * 3.4, depois: linha.trim() ? 3 : 7 });
    });
    return blocos;
  }

  var TAM_TITULO = { 1: 20, 2: 16.5, 3: 14, 4: 12.5, 5: 11.5, 6: 11 };
  var DESCARTAR = /^(script|style|noscript|iframe|object|embed|link|meta|template|head|title|svg|canvas|audio|video|img|picture|source|form|input|button|select|textarea)$/;
  var BLOCO_HTML = /^(p|div|section|article|header|footer|main|aside|nav|blockquote|figure|figcaption|address|details|summary|dl|dt|dd|tr|caption|hr)$/;

  function blocosHtml(html) {
    var d = new DOMParser().parseFromString(html, 'text/html');   // inerte: scripts não executam e nada é carregado
    var imagens = !!d.querySelector('img, picture, svg');
    var blocos = [], atual = null;
    function abrir(est) { if (!atual) atual = { runs: [], tam: est.tam || 11, ent: est.ent || 0, marcador: est.marcador, negrito: est.negrito, mono: est.mono, antes: est.antes || 0, depois: est.depois == null ? 6 : est.depois }; }
    function fechar() {
      if (atual) {
        var tem = atual.runs.some(function (r) { return /\S/.test(r.t); });
        if (tem || atual.mono) { atual.runs[0] && (atual.runs[0].t = atual.mono ? atual.runs[0].t : atual.runs[0].t.replace(/^\s+/, '')); blocos.push(atual); }
      }
      atual = null;
    }
    function visitar(no, est) {
      if (no.nodeType === 3) {
        var t = no.nodeValue; if (!est.pre) t = t.replace(/\s+/g, ' ');
        if (!est.pre && !/\S/.test(t) && !atual) return;
        abrir(est); atual.runs.push({ t: t, b: est.b, i: est.i }); return;
      }
      if (no.nodeType !== 1) return;
      var tag = no.tagName.toLowerCase();
      if (DESCARTAR.test(tag) || no.hasAttribute('hidden')) return;
      var h = /^h([1-6])$/.exec(tag);
      var e2 = Object.assign({}, est);
      if (h) { fechar(); e2 = Object.assign({}, est, { tam: TAM_TITULO[h[1]], negrito: true, antes: 8, depois: 5 }); abrir(e2); visitar2(no, e2); fechar(); return; }
      if (tag === 'br') { abrir(est); atual.runs.push({ t: '\n' }); return; }
      if (tag === 'ul' || tag === 'ol') { fechar(); e2.lista = (est.lista || []).concat([{ ord: tag === 'ol', n: 0 }]); visitar2(no, e2); fechar(); return; }
      if (tag === 'li') {
        fechar();
        var nivel = (est.lista || []).length || 1, topo = (est.lista || [])[nivel - 1];
        var marc = topo && topo.ord ? (++topo.n + '.') : '•';
        e2.marcador = marc; e2.ent = nivel * 18; abrir(e2); visitar2(no, Object.assign({}, e2, { marcador: undefined })); fechar(); return;
      }
      if (tag === 'pre') { fechar(); e2.pre = true; e2.mono = true; e2.tam = 9.5; abrir(e2); visitar2(no, e2); fechar(); return; }
      if (tag === 'b' || tag === 'strong') e2.b = true;
      if (tag === 'i' || tag === 'em' || tag === 'cite') e2.i = true;
      if (tag === 'td' || tag === 'th') { abrir(est); atual.runs.push({ t: '  |  ' }); visitar2(no, Object.assign({}, e2, { b: est.b || tag === 'th' })); return; }
      if (BLOCO_HTML.test(tag) || tag === 'table' || tag === 'tbody' || tag === 'thead' || tag === 'tfoot') {
        fechar(); visitar2(no, e2); fechar(); return;
      }
      visitar2(no, e2);
    }
    function visitar2(no, est) { for (var c = no.firstChild; c; c = c.nextSibling) visitar(c, est); }
    visitar2(d.body || d.documentElement, { tam: 11 });
    fechar();
    // linhas de tabela: remove o separador inicial
    blocos.forEach(function (b) { if (b.runs[0] && /^\s*\|\s*$/.test(b.runs[0].t)) b.runs.shift(); });
    blocos.imagensIgnoradas = imagens;
    return blocos;
  }

  function xml(texto) {
    var d = new DOMParser().parseFromString(texto, 'application/xml');
    if (d.getElementsByTagName('parsererror').length) throw erro('O arquivo está corrompido ou não é um documento válido.');
    return d;
  }
  function filhos(el, nomes) {
    var out = [];
    for (var c = el.firstElementChild; c; c = c.nextElementSibling) if (!nomes || nomes.indexOf(c.localName) >= 0) out.push(c);
    return out;
  }
  function attr(el, nome) {   // atributo sem depender do prefixo do namespace
    if (!el) return null;
    for (var i = 0; i < el.attributes.length; i++) { var a = el.attributes[i]; if (a.localName === nome) return a.value; }
    return null;
  }
  function ligado(el) { var v = attr(el, 'val'); return !(v === '0' || v === 'false' || v === 'none'); }

  async function arquivoZip(zip, nome, tipo) { var f = zip.file(nome); return f ? f.async(tipo || 'string') : null; }

  async function blocosDocx(bytes) {
    var JSZip = await motorZip(), zip;
    try { zip = await JSZip.loadAsync(bytes); } catch (_) { throw erro('O DOCX está corrompido (não foi possível abrir o pacote).'); }
    var corpo = await arquivoZip(zip, 'word/document.xml');
    if (!corpo) throw erro('Este arquivo não é um documento do Word (DOCX) válido.');
    var d = xml(corpo), blocos = [];
    var rels = {}, relsXml = await arquivoZip(zip, 'word/_rels/document.xml.rels');
    if (relsXml) Array.prototype.forEach.call(xml(relsXml).getElementsByTagName('Relationship'), function (r) { rels[r.getAttribute('Id')] = r.getAttribute('Target'); });
    var estilos = {}, stXml = await arquivoZip(zip, 'word/styles.xml');
    if (stXml) Array.prototype.forEach.call(xml(stXml).getElementsByTagName('*'), function (s) {
      if (s.localName === 'style') { var n = filhos(s, ['name'])[0]; estilos[attr(s, 'styleId')] = n ? (attr(n, 'val') || '') : ''; }
    });
    var numFmt = {}, nmXml = await arquivoZip(zip, 'word/numbering.xml');
    if (nmXml) {
      var nd = xml(nmXml), abs = {};
      Array.prototype.forEach.call(nd.getElementsByTagName('*'), function (e) {
        if (e.localName === 'abstractNum') { var m = {}; filhos(e, ['lvl']).forEach(function (l) { var f = filhos(l, ['numFmt'])[0]; m[attr(l, 'ilvl')] = f ? attr(f, 'val') : 'decimal'; }); abs[attr(e, 'abstractNumId')] = m; }
      });
      Array.prototype.forEach.call(nd.getElementsByTagName('*'), function (e) {
        if (e.localName === 'num') { var a = filhos(e, ['abstractNumId'])[0]; numFmt[attr(e, 'numId')] = a ? abs[attr(a, 'val')] || {} : {}; }
      });
    }
    var contadores = {}, avisos = [], midias = 0;

    async function imagemDe(el) {
      var blip = el.getElementsByTagName('*'), id = null;
      for (var i = 0; i < blip.length; i++) if (blip[i].localName === 'blip') { id = attr(blip[i], 'embed'); break; }
      if (!id || !rels[id]) return null;
      var alvo = rels[id].replace(/^\//, ''); var caminho = /^word\//.test(alvo) ? alvo : 'word/' + alvo;
      var b = await arquivoZip(zip, caminho, 'uint8array');
      if (!b) return null;
      var tipo = assinatura(b);
      if (tipo === 'png' || tipo === 'jpg') return { bytes: b, tipo: tipo };
      if (tipo === 'gif' || tipo === 'webp' || tipo === 'bmp') {
        var j = await rasterizar(new Blob([b]), 'imagem'); return { bytes: j.bytes, tipo: 'jpg' };
      }
      avisos.push('Uma imagem em formato não suportado (por exemplo EMF/WMF) foi ignorada.'); return null;
    }

    function runsDe(p, runs, est, extras) {
      filhos(p).forEach(function (n) {
        var ln = n.localName;
        if (ln === 'r') {
          var rp = filhos(n, ['rPr'])[0], b = est.b, i = est.i;
          if (rp) { var rb = filhos(rp, ['b'])[0], ri = filhos(rp, ['i'])[0]; if (rb) b = ligado(rb); if (ri) i = ligado(ri); }
          var t = '';
          filhos(n).forEach(function (c) {
            if (c.localName === 't') t += c.textContent;
            else if (c.localName === 'tab') t += '    ';
            else if (c.localName === 'br' || c.localName === 'cr') t += '\n';
            else if (c.localName === 'drawing') extras.push(c);
          });
          if (t) runs.push({ t: t, b: b, i: i });
        } else if (ln === 'hyperlink' || ln === 'smartTag' || ln === 'sdt' || ln === 'sdtContent' || ln === 'ins') runsDe(n, runs, est, extras);
      });
    }

    async function paragrafo(p, ent0) {
      var ppr = filhos(p, ['pPr'])[0], runs = [], extras = [], bl = { tam: 11, ent: ent0 || 0, depois: 6 };
      var est = { b: false, i: false };
      if (ppr) {
        var ps = filhos(ppr, ['pStyle'])[0];
        if (ps) {
          var nome = (estilos[attr(ps, 'val')] || attr(ps, 'val') || '').toLowerCase();
          var h = /^(?:heading|t[ií]tulo)\s*(\d)/.exec(nome) || (/^title$|^t[ií]tulo$/.test(nome) ? [0, 1] : null);
          if (h) { bl.tam = TAM_TITULO[Math.min(6, +h[1])] || 14; bl.negrito = true; bl.antes = 8; bl.depois = 5; }
        }
        var np = filhos(ppr, ['numPr'])[0];
        if (np) {
          var il = filhos(np, ['ilvl'])[0], ni = filhos(np, ['numId'])[0];
          var nivel = il ? +attr(il, 'val') : 0, id = ni ? attr(ni, 'val') : '0';
          if (id !== '0') {
            var fmt = (numFmt[id] && numFmt[id][nivel]) || 'bullet';
            bl.ent = (ent0 || 0) + 18 + nivel * 16;
            if (fmt === 'bullet' || fmt === 'none') bl.marcador = '•';
            else {
              var chave = id + ':' + nivel; contadores[chave] = (contadores[chave] || 0) + 1;
              Object.keys(contadores).forEach(function (k) { var kk = k.split(':'); if (kk[0] === id && +kk[1] > nivel) delete contadores[k]; });
              bl.marcador = contadores[chave] + '.';
            }
          }
        }
      }
      runsDe(p, runs, est, extras);
      bl.runs = runs;
      if (runs.some(function (r) { return /\S/.test(r.t); })) blocos.push(bl);
      else if (!extras.length) blocos.push({ runs: [{ t: '' }], tam: 6, depois: 4 });
      for (var k = 0; k < extras.length; k++) {
        var img = await imagemDe(extras[k]);
        if (img) { blocos.push({ img: img }); if (++midias % 4 === 0) await cede(); }
      }
    }

    async function percorrer(pai, ent) {
      var fs = filhos(pai);
      for (var i = 0; i < fs.length; i++) {
        var n = fs[i];
        if (n.localName === 'p') await paragrafo(n, ent);
        else if (n.localName === 'sdt') { var c = filhos(n, ['sdtContent'])[0]; if (c) await percorrer(c, ent); }
        else if (n.localName === 'tbl') {
          var linhas = filhos(n, ['tr']);
          for (var r = 0; r < linhas.length; r++) {
            var cel = filhos(linhas[r], ['tc']), runs = [];
            cel.forEach(function (tc, k) {
              filhos(tc, ['p']).forEach(function (pp) { var ex = []; runsDe(pp, runs, { b: false, i: false }, ex); runs.push({ t: ' ' }); });
              if (k < cel.length - 1) runs.push({ t: ' | ' });
            });
            if (runs.some(function (x) { return /\S/.test(x.t); })) blocos.push({ runs: runs, tam: 10.5, depois: 3, ent: ent || 0 });
          }
          blocos.push({ runs: [{ t: '' }], tam: 5, depois: 3 });
        }
      }
    }
    var body = filhos(d.documentElement, ['body'])[0];
    if (!body) throw erro('Este arquivo não é um documento do Word (DOCX) válido.');
    await percorrer(body, 0);
    blocos.avisos = avisos;
    return blocos;
  }

  async function blocosOdt(bytes) {
    var JSZip = await motorZip(), zip;
    try { zip = await JSZip.loadAsync(bytes); } catch (_) { throw erro('O ODT está corrompido (não foi possível abrir o pacote).'); }
    var corpo = await arquivoZip(zip, 'content.xml'), mime = await arquivoZip(zip, 'mimetype');
    if (!corpo || (mime && !/opendocument\.text/.test(mime))) throw erro('Este arquivo não é um documento de texto ODT válido.');
    var d = xml(corpo), blocos = [], avisos = [];
    var est = {};   // estilos automáticos: nome → { b, i }
    Array.prototype.forEach.call(d.getElementsByTagName('*'), function (e) {
      if (e.localName === 'style' && attr(e, 'family') !== 'paragraph' || e.localName === 'style') {
        var tp = filhos(e, ['text-properties'])[0];
        if (tp) est[attr(e, 'name')] = { b: attr(tp, 'font-weight') === 'bold', i: attr(tp, 'font-style') === 'italic' };
      }
    });
    function runsDe(no, runs, e0) {
      for (var c = no.firstChild; c; c = c.nextSibling) {
        if (c.nodeType === 3) { if (c.nodeValue) runs.push({ t: c.nodeValue.replace(/\s+/g, ' '), b: e0.b, i: e0.i }); continue; }
        if (c.nodeType !== 1) continue;
        var ln = c.localName;
        if (ln === 'span' || ln === 'a') { var s = est[attr(c, 'style-name')] || {}; runsDe(c, runs, { b: e0.b || s.b, i: e0.i || s.i }); }
        else if (ln === 's') runs.push({ t: ' '.repeat(Math.min(40, +attr(c, 'c') || 1)) });
        else if (ln === 'tab') runs.push({ t: '    ' });
        else if (ln === 'line-break') runs.push({ t: '\n' });
      }
    }
    async function imagemDe(no) {
      var imgs = no.getElementsByTagName('*');
      for (var i = 0; i < imgs.length; i++) if (imgs[i].localName === 'image') {
        var href = attr(imgs[i], 'href'); if (!href) continue;
        var b = await arquivoZip(zip, href.replace(/^\.\//, ''), 'uint8array'); if (!b) continue;
        var tipo = assinatura(b);
        if (tipo === 'png' || tipo === 'jpg') return { bytes: b, tipo: tipo };
        if (tipo === 'gif' || tipo === 'webp' || tipo === 'bmp') { var j = await rasterizar(new Blob([b]), 'imagem'); return { bytes: j.bytes, tipo: 'jpg' }; }
        avisos.push('Uma imagem em formato não suportado foi ignorada.');
      }
      return null;
    }
    async function percorrer(pai, ent, marc) {
      var fs = filhos(pai);
      for (var i = 0; i < fs.length; i++) {
        var n = fs[i], ln = n.localName;
        if (ln === 'h' || ln === 'p') {
          var runs = [], bl = { tam: 11, ent: ent, depois: 6 };
          runsDe(n, runs, {});
          if (ln === 'h') { bl.tam = TAM_TITULO[Math.min(6, +attr(n, 'outline-level') || 1)]; bl.negrito = true; bl.antes = 8; bl.depois = 5; }
          if (marc) { bl.marcador = marc.ord ? (++marc.n + '.') : '•'; marc = Object.assign({}, marc, { usado: true }); }
          bl.runs = runs;
          if (runs.some(function (r) { return /\S/.test(r.t); })) blocos.push(bl);
          var img = await imagemDe(n); if (img) blocos.push({ img: img });
        } else if (ln === 'list') { await percorrer(n, ent + 18, { ord: false, n: 0 }); }
        else if (ln === 'list-item' || ln === 'list-header') { await percorrer(n, ent, marc); marc = marc && null; }
        else if (ln === 'table') {
          var rows = n.getElementsByTagName('*');
          for (var r = 0; r < rows.length; r++) if (rows[r].localName === 'table-row') {
            var runsT = [];
            filhos(rows[r], ['table-cell', 'covered-table-cell']).forEach(function (tc, k, arr) { filhos(tc, ['p', 'h']).forEach(function (pp) { runsDe(pp, runsT, {}); runsT.push({ t: ' ' }); }); if (k < arr.length - 1) runsT.push({ t: ' | ' }); });
            if (runsT.some(function (x) { return /\S/.test(x.t); })) blocos.push({ runs: runsT, tam: 10.5, depois: 3, ent: ent });
          }
        } else if (ln === 'section' || ln === 'text' || ln === 'body') await percorrer(n, ent, null);
      }
    }
    var corpoOffice = d.getElementsByTagName('*'); var texto = null;
    for (var i = 0; i < corpoOffice.length; i++) if (corpoOffice[i].localName === 'text' && corpoOffice[i].parentNode.localName === 'body') { texto = corpoOffice[i]; break; }
    if (!texto) throw erro('Este arquivo não é um documento de texto ODT válido.');
    await percorrer(texto, 0, null);
    blocos.avisos = avisos;
    return blocos;
  }

  /* ---------- imagem → JPEG reduzido (canvas) ---------- */
  function abrirImagem(blob) {
    if (typeof win.createImageBitmap === 'function') {
      return win.createImageBitmap(blob, { imageOrientation: 'from-image' }).then(function (bmp) {
        return { img: bmp, w: bmp.width, h: bmp.height, fechar: function () { try { bmp.close(); } catch (_) {} } };
      }).catch(function () { return abrirImagemTag(blob); });
    }
    return abrirImagemTag(blob);
  }
  function abrirImagemTag(blob) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(blob), im = new Image();
      im.onload = function () { URL.revokeObjectURL(url); resolve({ img: im, w: im.naturalWidth, h: im.naturalHeight, fechar: function () { im.src = ''; } }); };
      im.onerror = function () { URL.revokeObjectURL(url); reject(new Error('decodificar')); };
      im.src = url;
    });
  }
  async function rasterizar(blob, rotulo) {
    var info;
    try { info = await abrirImagem(blob); } catch (_) { throw erro('Não foi possível abrir esta imagem; ela pode estar corrompida ou em um formato que este navegador não lê.'); }
    if (!info.w || !info.h) { info.fechar(); throw erro('A imagem está vazia ou corrompida.'); }
    var fator = Math.min(1, LIM.ladoImagem / Math.max(info.w, info.h));
    var w = Math.max(1, Math.round(info.w * fator)), h = Math.max(1, Math.round(info.h * fator));
    var canvas = doc.createElement('canvas'); canvas.width = w; canvas.height = h;
    try {
      var ctx = canvas.getContext('2d', { alpha: false });
      if (!ctx) throw erro('Não foi possível preparar a imagem neste aparelho.');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);   // fundo branco para PNG/WEBP/GIF com transparência
      ctx.drawImage(info.img, 0, 0, w, h);
      var out = await new Promise(function (resolve) { canvas.toBlob(resolve, 'image/jpeg', LIM.qualidadeJpeg); });
      if (!out) throw erro('Memória insuficiente para converter esta imagem. Tente uma imagem menor.');
      return { bytes: new Uint8Array(await out.arrayBuffer()), w: w, h: h, original: info.w + '×' + info.h };
    } finally { info.fechar(); canvas.width = 0; canvas.height = 0; }
  }

  /* ---------- formatos ---------- */
  // Cada formato: id, rotulo, exts, detectar(sig, bytes) → bool, adicionar(ctx) → páginas acrescentadas.
  var FORMATOS = [
    {
      id: 'imagem', rotulo: 'Imagem', exts: ['jpg', 'jpeg', 'png', 'webp', 'bmp', 'gif', 'heic', 'heif'], sigs: ['jpg', 'png', 'webp', 'bmp', 'gif', 'heic'],
      adicionar: async function (c) {
        var tipo = assinatura(c.bytes);
        if (tipo === 'heic') {
          try { await abrirImagem(new Blob([c.bytes], { type: 'image/heic' })).then(function (i) { i.fechar(); }); }
          catch (_) { throw erro('Este navegador não consegue abrir HEIC/HEIF. Abra a foto no app de fotos e exporte como JPG, ou use outro navegador.'); }
        }
        if (tipo === 'gif') c.avisos.push('GIF: só o primeiro quadro entra no PDF.');
        var r = await rasterizar(new Blob([c.bytes]), c.nome);
        var im = await c.pdf.embedJpg(r.bytes);
        var paisagem = r.w > r.h, folha = paisagem ? [A4.h, A4.w] : [A4.w, A4.h];
        var pg = c.pdf.addPage(folha);
        var esc = Math.min((folha[0] - MARGEM_IMG * 2) / r.w, (folha[1] - MARGEM_IMG * 2) / r.h), w = r.w * esc, h = r.h * esc;
        pg.drawImage(im, { x: (folha[0] - w) / 2, y: (folha[1] - h) / 2, width: w, height: h });
        return 1;
      }
    },
    {
      id: 'pdf', rotulo: 'PDF', exts: ['pdf'], sigs: ['pdf'],
      adicionar: async function (c) {
        var src;
        try { src = await c.PDFLib.PDFDocument.load(c.bytes, { updateMetadata: false }); }
        catch (e) {
          if (/encrypt/i.test(String(e && (e.name + e.message)))) throw erro('Este PDF está protegido por senha e não pode ser unido.');
          throw erro('O PDF está corrompido ou incompleto.');
        }
        var idx = src.getPageIndices();
        if (!idx.length) throw erro('Este PDF não tem páginas.');
        var pgs = await c.pdf.copyPages(src, idx);   // copia as páginas como estão: sem rasterizar, qualidade e orientação preservadas
        pgs.forEach(function (p) { c.pdf.addPage(p); });
        return pgs.length;
      }
    },
    {
      id: 'txt', rotulo: 'Texto', exts: ['txt', 'text', 'md', 'csv', 'log'], sigs: [], texto: true,
      adicionar: async function (c) { return desenharBlocos(c.PDFLib, c.pdf, blocosTxt(txt(c.bytes)), c); }
    },
    {
      id: 'html', rotulo: 'HTML', exts: ['html', 'htm'], sigs: [], texto: true,
      adicionar: async function (c) {
        var bl = blocosHtml(txt(c.bytes));
        if (bl.imagensIgnoradas) c.avisos.push('HTML: imagens, estilos e scripts não são incluídos; só o texto e a estrutura.');
        else c.avisos.push('HTML: estilos e scripts não são incluídos; só o texto e a estrutura.');
        return desenharBlocos(c.PDFLib, c.pdf, bl, c);
      }
    },
    {
      id: 'docx', rotulo: 'Word', exts: ['docx'], sigs: ['zip'],
      adicionar: async function (c) {
        var bl = await blocosDocx(c.bytes);
        (bl.avisos || []).forEach(function (a) { c.avisos.push(a); });
        c.avisos.push('DOCX: texto, títulos, listas, negrito/itálico e imagens; tabelas viram linhas de texto e o layout original não é reproduzido.');
        return desenharBlocos(c.PDFLib, c.pdf, bl, c);
      }
    },
    {
      id: 'odt', rotulo: 'ODT', exts: ['odt'], sigs: ['zip'],
      adicionar: async function (c) {
        var bl = await blocosOdt(c.bytes);
        (bl.avisos || []).forEach(function (a) { c.avisos.push(a); });
        c.avisos.push('ODT: texto, títulos, listas, negrito/itálico e imagens; tabelas viram linhas de texto e o layout original não é reproduzido.');
        return desenharBlocos(c.PDFLib, c.pdf, bl, c);
      }
    }
  ];
  var EXTS_CONHECIDAS = {};
  FORMATOS.forEach(function (f) { f.exts.forEach(function (e) { EXTS_CONHECIDAS[e] = f; }); });
  var ACEITAR = Object.keys(EXTS_CONHECIDAS).map(function (e) { return '.' + e; }).join(',');

  function formatoDe(arquivo) { return EXTS_CONHECIDAS[extensao(arquivo.name)] || null; }
  function checarAntes(arquivo) {   // só nome e tamanho: barato, feito na hora em que o arquivo entra na lista
    var f = formatoDe(arquivo);
    if (!f) {
      var ext = extensao(arquivo.name);
      if (/^(doc|xls|xlsx|ppt|pptx|rtf|odp|ods|pages|epub|mobi|zip|rar|7z|exe|apk|mp3|mp4|mov|avi|svg|tif|tiff|ico|psd)$/.test(ext))
        return 'Formato .' + ext + ' ainda não é suportado. Formatos aceitos: imagens (JPG, PNG, WEBP, BMP, GIF), PDF, TXT, HTML, DOCX e ODT.';
      return 'Formato não suportado' + (ext ? ' (.' + ext + ')' : '') + '. Formatos aceitos: imagens (JPG, PNG, WEBP, BMP, GIF), PDF, TXT, HTML, DOCX e ODT.';
    }
    if (arquivo.size === 0) return 'O arquivo está vazio.';
    if (arquivo.size > LIM.bytesArquivo) return 'O arquivo tem ' + tamanho(arquivo.size) + ' e passa do limite de ' + tamanho(LIM.bytesArquivo) + ' por arquivo.';
    return '';
  }

  /* ---------- conversão ---------- */
  // itens: [{ arquivo, nome }]; aoProgresso(i, n, nomeArquivo, etapa). Devolve { blob, paginas, ok:[], falhas:[{nome,msg}], avisos:[] }.
  async function converter(itens, aoProgresso) {
    var PDFLib;
    try { PDFLib = await motorPdf(); } catch (_) { throw erro(MSG_MOTOR); }
    var pdf = await PDFLib.PDFDocument.create();
    pdf.setProducer('Planejador Acadêmico — Conversor para PDF'); pdf.setCreator('Planejador Acadêmico');
    var res = { ok: [], falhas: [], avisos: [], paginas: 0 }, avisosVistos = {};
    for (var i = 0; i < itens.length; i++) {
      var it = itens[i], f = formatoDe(it.arquivo);
      if (aoProgresso) aoProgresso(i, itens.length, it.arquivo.name);
      await cede();
      try {
        var pre = checarAntes(it.arquivo); if (pre) throw erro(pre);
        var bytes = await lerBytes(it.arquivo);
        var sig = assinatura(bytes);
        if (f.sigs.length && f.sigs.indexOf(sig) < 0) {
          if (f.id === 'imagem' || f.id === 'pdf') throw erro(sig === '' ? 'O conteúdo do arquivo não corresponde a um(a) ' + f.rotulo.toLowerCase() + ': ele está corrompido ou foi renomeado.' : 'O conteúdo do arquivo não é um(a) ' + f.rotulo.toLowerCase() + ' (parece ser outro formato).');
          throw erro('O arquivo está corrompido ou não é um ' + f.rotulo + ' válido.');
        }
        if (f.texto && !pareceTexto(bytes)) throw erro('O arquivo não parece conter texto (conteúdo binário).');
        var ctx = { pdf: pdf, PDFLib: PDFLib, bytes: bytes, nome: it.arquivo.name, avisos: [] };
        var n = await f.adicionar(ctx);
        ctx.bytes = null; bytes = null;
        res.paginas += n; res.ok.push({ nome: it.arquivo.name, paginas: n });
        ctx.avisos.forEach(function (a) { if (!avisosVistos[a]) { avisosVistos[a] = 1; res.avisos.push(a); } });
      } catch (e) {
        var msg = e && e.amigavel ? e.message : ehErroMemoria(e) ? 'Memória insuficiente neste aparelho para este arquivo. Tente arquivos menores ou menos arquivos por vez.' : 'Não foi possível converter este arquivo.';
        if (!(e && e.amigavel)) { try { console.warn('Conversor PDF:', it.arquivo.name, e); } catch (_) {} }
        res.falhas.push({ nome: it.arquivo.name, msg: msg, indice: i });
      }
    }
    if (!res.ok.length) { var e0 = erro('Nenhum arquivo pôde ser convertido.'); e0.resultado = res; throw e0; }
    if (aoProgresso) aoProgresso(itens.length, itens.length, '', 'salvando');
    await cede();
    var saida;
    try { saida = await pdf.save(); }
    catch (e) { throw erro(ehErroMemoria(e) ? 'Memória insuficiente para montar o PDF final. Converta menos arquivos por vez.' : 'Não foi possível montar o PDF final.'); }
    res.blob = new Blob([saida], { type: 'application/pdf' });
    return res;
  }

  function nomeSaida(itens) {
    if (itens.length === 1) { var b = semExtensao(itens[0].arquivo.name).replace(/[^\wÀ-ſ-]+/g, '-').replace(/^-+|-+$/g, ''); return (b || 'arquivo') + '.pdf'; }
    return 'documento-unido.pdf';
  }

  /* ---------- interface: cartão dentro da conversa ---------- */
  var seq = 0;
  function el(tag, cls, texto) { var e = doc.createElement(tag); if (cls) e.className = cls; if (texto != null) e.textContent = texto; return e; }
  var SVG = {
    cima: '<path d="M6 14l6-6 6 6"></path>', baixo: '<path d="M6 10l6 6 6-6"></path>', x: '<path d="M7 7l10 10M17 7L7 17"></path>',
    mais: '<path d="M12 5v14M5 12h14"></path>', baixar: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"></path>',
    arq: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7z"></path><path d="M14 2v6h6"></path>'
  };
  function icone(nome) { var s = doc.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', '2.2'); s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = SVG[nome]; return s; }
  function botao(cls, rotulo, ic, aoClicar) {
    var b = el('button', cls); b.type = 'button'; b.setAttribute('aria-label', rotulo); b.title = rotulo;
    if (ic) b.appendChild(icone(ic));
    b.addEventListener('click', aoClicar); return b;
  }

  function Cartao(raiz, iniciais) {
    var itens = [], ocupado = false, urlPdf = '', miniaturas = [];
    var cab = el('div', 'pdfc-cab'), titulo = el('p', 'pdfc-tit', 'Conversor para PDF'), resumo = el('p', 'pdfc-res');
    cab.append(titulo, resumo);
    var lista = el('ul', 'pdfc-lista'); lista.setAttribute('aria-label', 'Arquivos para converter');
    var vazio = el('p', 'pdfc-vazio', 'Adicione imagens, PDFs, TXT, HTML, DOCX ou ODT. Eles serão reunidos em um único PDF, na ordem da lista.');
    var entrada = el('input'); entrada.type = 'file'; entrada.multiple = true; entrada.accept = ACEITAR + ',image/*,application/pdf'; entrada.hidden = true; entrada.tabIndex = -1;
    var area = el('div', 'pdfc-area');
    var bAdd = el('button', 'pdfc-add'); bAdd.type = 'button'; bAdd.appendChild(icone('mais')); bAdd.appendChild(el('span', null, 'Adicionar arquivos'));
    var dica = el('span', 'pdfc-dica', 'ou arraste para cá');
    area.append(bAdd, dica);
    var acao = el('div', 'pdfc-acao');
    var bConv = el('button', 'pdfc-converter', 'Criar PDF'); bConv.type = 'button';
    acao.appendChild(bConv);
    var prog = el('div', 'pdfc-prog'); prog.hidden = true;
    var barra = el('div', 'pdfc-barra'), enche = el('i'); barra.appendChild(enche);
    var progTxt = el('p', 'pdfc-prog-txt'); progTxt.setAttribute('role', 'status'); progTxt.setAttribute('aria-live', 'polite');
    prog.append(barra, progTxt);
    var saida = el('div', 'pdfc-saida'); saida.setAttribute('aria-live', 'polite');
    var rodape = el('p', 'pdfc-rodape', 'A conversão acontece neste aparelho. Nenhum arquivo é enviado a servidores nem salvo no histórico.');
    raiz.append(cab, lista, vazio, area, entrada, acao, prog, saida, rodape);

    function limparUrl() { if (urlPdf) { URL.revokeObjectURL(urlPdf); urlPdf = ''; } }
    function soltarMiniatura(it) { if (it.mini) { URL.revokeObjectURL(it.mini); it.mini = ''; } }

    function adicionar(arquivos) {
      var rejeitados = [], novos = 0;
      Array.prototype.forEach.call(arquivos, function (f) {
        if (itens.length >= LIM.arquivos) { rejeitados.push(f.name + ': limite de ' + LIM.arquivos + ' arquivos por conversão.'); return; }
        var it = { id: ++seq, arquivo: f, erro: checarAntes(f), mini: '' };
        itens.push(it); novos++;
        if (!it.erro && formatoDe(f).id === 'imagem' && typeof win.createImageBitmap === 'function') miniaturas.push(it);
      });
      limparUrl(); saida.textContent = '';
      if (rejeitados.length) mostrarAviso(rejeitados.join(' '));
      desenhar(); gerarMiniaturas();
    }
    function mostrarAviso(m) { saida.textContent = ''; var p = el('p', 'pdfc-msg is-erro', m); saida.appendChild(p); }

    var gerando = false;
    async function gerarMiniaturas() {   // uma por vez e já reduzida na decodificação (não carrega a foto inteira só para a miniatura)
      if (gerando) return; gerando = true;
      while (miniaturas.length) {
        var it = miniaturas.shift();
        if (itens.indexOf(it) < 0) continue;
        try {
          var bmp = await win.createImageBitmap(it.arquivo, { resizeWidth: 96, resizeQuality: 'low', imageOrientation: 'from-image' });
          var c = doc.createElement('canvas'); c.width = bmp.width; c.height = bmp.height; c.getContext('2d').drawImage(bmp, 0, 0); bmp.close();
          var blob = await new Promise(function (r) { c.toBlob(r, 'image/jpeg', 0.6); }); c.width = 0;
          if (blob && itens.indexOf(it) >= 0) { it.mini = URL.createObjectURL(blob); desenhar(); }
        } catch (_) { /* sem miniatura: fica o ícone */ }
        await cede();
      }
      gerando = false;
    }

    function mover(id, d) {
      var i = itens.findIndex(function (x) { return x.id === id; }), j = i + d;
      if (i < 0 || j < 0 || j >= itens.length) return;
      var t = itens[i]; itens[i] = itens[j]; itens[j] = t; limparUrl(); saida.textContent = ''; desenhar();
      var b = lista.querySelector('[data-id="' + id + '"] .pdfc-mv' + (d < 0 ? '-c' : '-b')); if (b && !b.disabled) b.focus({ preventScroll: true });
    }
    function remover(id) {
      var i = itens.findIndex(function (x) { return x.id === id; }); if (i < 0) return;
      soltarMiniatura(itens[i]); itens.splice(i, 1); limparUrl(); saida.textContent = ''; desenhar();
    }

    function desenhar() {
      lista.textContent = '';
      var total = 0, validos = 0;
      itens.forEach(function (it, i) {
        total += it.arquivo.size; if (!it.erro) validos++;
        var li = el('li', 'pdfc-item' + (it.erro ? ' is-erro' : '')); li.setAttribute('data-id', it.id);
        var ic = el('span', 'pdfc-ic');
        if (it.mini) { var im = el('img'); im.src = it.mini; im.alt = ''; ic.appendChild(im); }
        else { var f = formatoDe(it.arquivo); ic.appendChild(icone('arq')); ic.appendChild(el('b', null, f ? (extensao(it.arquivo.name) || f.rotulo).toUpperCase().slice(0, 4) : '?')); }
        var corpo = el('span', 'pdfc-corpo');
        corpo.appendChild(el('span', 'pdfc-nome', it.arquivo.name));
        corpo.appendChild(el('span', 'pdfc-meta', it.erro ? it.erro : (it.status || tamanho(it.arquivo.size))));
        var cmd = el('span', 'pdfc-cmd');
        var bc = botao('pdfc-ib pdfc-mv-c', 'Mover para cima: ' + it.arquivo.name, 'cima', function () { mover(it.id, -1); }); bc.disabled = ocupado || i === 0;
        var bb = botao('pdfc-ib pdfc-mv-b', 'Mover para baixo: ' + it.arquivo.name, 'baixo', function () { mover(it.id, 1); }); bb.disabled = ocupado || i === itens.length - 1;
        var bx = botao('pdfc-ib pdfc-rm', 'Remover: ' + it.arquivo.name, 'x', function () { remover(it.id); }); bx.disabled = ocupado;
        cmd.append(bc, bb, bx);
        li.append(ic, corpo, cmd); lista.appendChild(li);
      });
      vazio.hidden = itens.length > 0;
      resumo.textContent = itens.length ? itens.length + (itens.length === 1 ? ' arquivo' : ' arquivos') + ' · ' + tamanho(total) : '';
      bAdd.disabled = ocupado || itens.length >= LIM.arquivos;
      bConv.disabled = ocupado || !validos;
      acao.hidden = !itens.length;
    }

    async function executar() {
      if (ocupado) return;
      var validos = itens.filter(function (it) { return !it.erro; });
      var total = validos.reduce(function (n, it) { return n + it.arquivo.size; }, 0);
      if (!validos.length) return;
      if (total > LIM.bytesTotal) { mostrarAviso('Os arquivos somam ' + tamanho(total) + ', acima do limite de ' + tamanho(LIM.bytesTotal) + ' por conversão. Remova alguns ou converta em partes.'); return; }
      ocupado = true; limparUrl(); saida.textContent = ''; itens.forEach(function (it) { it.status = ''; });
      prog.hidden = false; enche.style.width = '0%'; progTxt.textContent = 'Preparando…'; desenhar();
      try {
        var res = await converter(validos, function (i, n, nome, etapa) {
          enche.style.width = Math.round((i / n) * 100) + '%';
          progTxt.textContent = etapa === 'salvando' ? 'Montando o PDF…' : 'Convertendo ' + (i + 1) + ' de ' + n + ': ' + nome;
        });
        urlPdf = URL.createObjectURL(res.blob);
        var nome = nomeSaida(validos);
        res.falhas.forEach(function (fl) { var it = validos[fl.indice]; if (it) it.erro = fl.msg; });
        saida.textContent = '';
        var ok = el('p', 'pdfc-msg is-ok');
        ok.textContent = 'PDF pronto: ' + res.paginas + (res.paginas === 1 ? ' página' : ' páginas') + ' · ' + tamanho(res.blob.size) + '.';
        saida.appendChild(ok);
        var a = el('a', 'pdfc-baixar'); a.href = urlPdf; a.download = nome; a.appendChild(icone('baixar')); a.appendChild(el('span', null, 'Baixar ' + nome)); saida.appendChild(a);
        if (res.falhas.length) saida.appendChild(el('p', 'pdfc-msg is-erro', res.falhas.length + (res.falhas.length === 1 ? ' arquivo ficou de fora' : ' arquivos ficaram de fora') + ' (veja o motivo na lista).'));
        res.avisos.forEach(function (av) { saida.appendChild(el('p', 'pdfc-nota', av)); });
        prog.hidden = true;
        try { a.focus({ preventScroll: true }); } catch (_) {}
      } catch (e) {
        prog.hidden = true;
        var r = e && e.resultado;
        if (r) r.falhas.forEach(function (fl) { var it = validos[fl.indice]; if (it) it.erro = fl.msg; });
        saida.textContent = '';
        saida.appendChild(el('p', 'pdfc-msg is-erro', e && e.amigavel ? e.message : 'Não consegui gerar o PDF. Confira os arquivos e tente de novo.'));
      } finally { ocupado = false; desenhar(); }
    }

    bAdd.addEventListener('click', function () { entrada.click(); });
    entrada.addEventListener('change', function () { var fs = Array.prototype.slice.call(entrada.files || []); entrada.value = ''; if (fs.length) adicionar(fs); });
    bConv.addEventListener('click', executar);
    ['dragenter', 'dragover'].forEach(function (ev) { raiz.addEventListener(ev, function (e) { if (e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') >= 0) { e.preventDefault(); raiz.classList.add('is-arrastando'); } }); });
    ['dragleave', 'drop'].forEach(function (ev) { raiz.addEventListener(ev, function () { raiz.classList.remove('is-arrastando'); }); });
    raiz.addEventListener('drop', function (e) { if (!e.dataTransfer || !e.dataTransfer.files.length) return; e.preventDefault(); if (!ocupado) adicionar(e.dataTransfer.files); });

    this.adicionar = adicionar;
    this.itens = function () { return itens; };
    this.destruir = function () { limparUrl(); itens.forEach(soltarMiniatura); itens = []; };
    desenhar();
    if (iniciais && iniciais.length) adicionar(iniciais);
  }

  var cartoes = [];
  function mostrarCartao(arquivos) {
    if (!win.FarmacIA || typeof win.FarmacIA.adicionarResposta !== 'function') return;
    var d = win.FarmacIA.adicionarResposta('<div class="pdfc" data-pdfc></div>');
    var raiz = d && d.querySelector('[data-pdfc]');
    if (!raiz) return;
    d.classList.add('is-pdfc');
    var c = new Cartao(raiz, arquivos);
    cartoes.push(c);
    while (cartoes.length > 6) cartoes.shift().destruir();   // cartões antigos soltam os arquivos e o PDF da memória
    try { raiz.scrollIntoView({ block: 'nearest' }); } catch (_) {}
  }

  doc.addEventListener('farma:enviar', function (e) {
    var det = e && e.detail;
    if (!det || det.opcao !== 'pdf') return;
    det.tratado = true;   // síncrono: impede a resposta genérica do chat
    var arquivos = Array.isArray(det.anexos) ? det.anexos.slice() : [];
    // O chat mostra a mensagem do usuário e some com o "digitando…" (~400 ms); o cartão entra logo depois.
    win.setTimeout(function () { mostrarCartao(arquivos); }, 450);
  });

  win.addEventListener('beforeunload', function () { cartoes.forEach(function (c) { c.destruir(); }); });

  win.ConversorPDF = { converter: converter, formatos: FORMATOS, limites: LIM, checarAntes: checarAntes, aceitar: ACEITAR, _assinatura: assinatura };
})();
