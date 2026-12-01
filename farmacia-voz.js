/* farmacia-voz.js — Captura de voz e transcrição local com Whisper Small.
 * Fluxo: microfone -> MediaRecorder -> WebAudio (16 kHz mono) -> Worker Whisper -> campo da FarmácIA.
 * A fala reconhecida é enviada ao mesmo roteador de comandos/perguntas da digitação.
 */
(function () {
  'use strict';
  var win = window, doc = document;
  var worker = null, media = null, recorder = null, chunks = [];
  var gravando = false, processando = false, pronto = false, timeout = null;
  var botao, status, input, form, bar, audioContext = null;
  var MAX_MS = 90000;

  function $(id) { return doc.getElementById(id); }
  function textoStatus(msg) {
    if (status) { status.textContent = msg || ''; status.hidden = !msg; }
    if (botao) {
      botao.setAttribute('aria-label', msg || (gravando ? 'Parar gravação' : 'Falar com a FarmácIA'));
      botao.title = msg || (gravando ? 'Parar gravação' : 'Falar com a FarmácIA');
    }
  }
  function desenhar() {
    if (!botao) return;
    botao.classList.toggle('is-recording', gravando);
    botao.classList.toggle('is-processing', processando);
    botao.disabled = processando;
    botao.setAttribute('aria-pressed', gravando ? 'true' : 'false');
    botao.innerHTML = gravando
      ? '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"></rect></svg>'
      : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3Z"></path><path d="M5 11a7 7 0 0 0 14 0M12 18v3m-4 0h8"></path></svg>';
  }
  function garantirWorker() {
    if (worker) return worker;
    worker = new Worker('./farmacia-voz-worker.js', { type: 'module', name: 'farmacia-whisper-small' });
    worker.addEventListener('message', function (event) {
      var d = event.data || {};
      if (d.type === 'progress') {
        var p = d.progress || {};
        var pct = Number.isFinite(p.progress) ? Math.round(p.progress) : null;
        textoStatus(pct != null ? 'Preparando Whisper Small: ' + pct + '%' : 'Baixando e preparando o Whisper Small…');
      } else if (d.type === 'ready') {
        pronto = true;
        try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {}); } catch (_) {}
      } else if (d.type === 'result') {
        processando = false;
        var transcricao = String(d.text || '').trim();
        desenhar();
        if (!transcricao) { textoStatus('Não consegui reconhecer a fala. Tente falar mais perto do microfone.'); return; }
        textoStatus('Entendi: ' + transcricao);
        input.value = transcricao;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        win.setTimeout(function () {
          if (form && typeof form.requestSubmit === 'function') form.requestSubmit();
          else if (form) form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
          win.setTimeout(function () { textoStatus(''); }, 1800);
        }, 250);
      } else if (d.type === 'error') {
        processando = false; desenhar();
        textoStatus('Falha na transcrição. Confira a conexão na primeira instalação e tente novamente.');
        console.error('Whisper Small:', d.message);
      }
    });
    worker.addEventListener('error', function (e) {
      processando = false; desenhar();
      textoStatus('Não foi possível carregar o Whisper Small neste navegador.');
      console.error('FarmácIA Voice Worker:', e.message);
    });
    return worker;
  }
  function pararCaptura() {
    if (timeout) { win.clearTimeout(timeout); timeout = null; }
    if (recorder && recorder.state !== 'inactive') recorder.stop();
    gravando = false;
    if (media) { media.getTracks().forEach(function (track) { track.stop(); }); media = null; }
    desenhar();
  }
  function converterPara16k(blob) {
    var Ctx = win.AudioContext || win.webkitAudioContext;
    if (!Ctx) return Promise.reject(new Error('Web Audio não disponível'));
    audioContext = new Ctx();
    return blob.arrayBuffer().then(function (buffer) {
      return audioContext.decodeAudioData(buffer);
    }).then(function (decoded) {
      var canais = [];
      for (var c = 0; c < decoded.numberOfChannels; c++) canais.push(decoded.getChannelData(c));
      var mono = new Float32Array(decoded.length);
      for (var i = 0; i < mono.length; i++) {
        var soma = 0;
        for (var ch = 0; ch < canais.length; ch++) soma += canais[ch][i] || 0;
        mono[i] = soma / Math.max(1, canais.length);
      }
      var tamanho = Math.max(1, Math.floor(mono.length * 16000 / decoded.sampleRate));
      var destino = new Float32Array(tamanho);
      var escala = decoded.sampleRate / 16000;
      for (var j = 0; j < tamanho; j++) {
        var pos = j * escala, a = Math.floor(pos), b = Math.min(a + 1, mono.length - 1), f = pos - a;
        destino[j] = mono[a] * (1 - f) + mono[b] * f;
      }
      return destino;
    }).finally(function () {
      if (audioContext) { audioContext.close().catch(function () {}); audioContext = null; }
    });
  }
  function transcrever(blob) {
    processando = true; desenhar(); textoStatus('Preparando áudio para transcrição…');
    converterPara16k(blob).then(function (audio) {
      textoStatus(pronto ? 'Transcrevendo no aparelho…' : 'Baixando Whisper Small pela primeira vez…');
      garantirWorker().postMessage({ type: 'transcribe', audio: audio }, [audio.buffer]);
    }).catch(function (error) {
      processando = false; desenhar();
      textoStatus('Não consegui processar o áudio. Tente novamente.');
      console.error(error);
    });
  }
  function mimePreferido() {
    if (!win.MediaRecorder || !MediaRecorder.isTypeSupported) return '';
    var opcoes = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg;codecs=opus'];
    return opcoes.find(function (m) { return MediaRecorder.isTypeSupported(m); }) || '';
  }
  function iniciar() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !win.MediaRecorder) {
      textoStatus('Este navegador não oferece gravação de áudio compatível.'); return;
    }
    textoStatus('Solicitando acesso ao microfone…');
    navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } })
      .then(function (stream) {
        media = stream; chunks = [];
        try { garantirWorker().postMessage({ type: 'load' }); } catch (_) {}
        var mime = mimePreferido();
        recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
        recorder.addEventListener('dataavailable', function (e) { if (e.data && e.data.size) chunks.push(e.data); });
        recorder.addEventListener('stop', function () {
          var blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
          chunks = [];
          if (blob.size) transcrever(blob);
          else { textoStatus('Nenhum áudio foi capturado.'); }
        }, { once: true });
        recorder.start(250);
        gravando = true; desenhar(); textoStatus('Ouvindo… toque novamente para enviar o comando.');
        timeout = win.setTimeout(function () { if (gravando) pararCaptura(); }, MAX_MS);
      }).catch(function (error) {
        textoStatus(error && error.name === 'NotAllowedError'
          ? 'Permita o uso do microfone nas configurações do navegador.'
          : 'Não consegui acessar o microfone. Verifique as permissões.');
        console.warn('Microfone FarmácIA:', error);
      });
  }
  function alternar() {
    if (processando) return;
    if (gravando) { pararCaptura(); return; }
    iniciar();
  }
  function init() {
    input = $('farma-input'); form = $('farma-form'); bar = $('farma-bar');
    if (!input || !form || !bar || $('farma-voice-btn')) return;
    botao = doc.createElement('button');
    botao.id = 'farma-voice-btn'; botao.type = 'button'; botao.className = 'farma-voice-btn';
    botao.setAttribute('aria-label', 'Falar com a FarmácIA'); botao.title = 'Falar com a FarmácIA';
    botao.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3Z"></path><path d="M5 11a7 7 0 0 0 14 0M12 18v3m-4 0h8"></path></svg>';
    status = doc.createElement('p'); status.id = 'farma-voice-status'; status.className = 'farma-voice-status';
    status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite'); status.hidden = true;
    var linha = doc.querySelector('#farma-box .farma-composer-line');
    if (linha) linha.appendChild(botao); else bar.insertBefore(botao, $('farma-send'));
    $('farma-box').appendChild(status);
    botao.addEventListener('click', alternar);
    doc.addEventListener('visibilitychange', function () { if (doc.hidden && gravando) pararCaptura(); });
    win.addEventListener('pagehide', function () { if (gravando) pararCaptura(); if (worker) worker.terminate(); });
    desenhar();
  }
  win.FarmaVoz = {
    iniciar: iniciar, parar: pararCaptura, ativo: function () { return gravando || processando; },
    status: textoStatus, carregar: garantirWorker
  };
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else init();
})();