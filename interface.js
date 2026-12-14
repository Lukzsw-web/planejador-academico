/* interface.js — Interface: modais (confirmação, foco, abrir/fechar) e animações feitas por script.
 * Cada seção abaixo era um arquivo próprio; a ordem das seções importa (scripts clássicos compartilham globais). */

// =====================================================================
// Seção: modais
// =====================================================================
/* modais.js — Modais: confirmação, foco/teclado (acessibilidade) e abrir/fechar.
 * Cada seção abaixo era um arquivo próprio; a ordem das seções importa (scripts clássicos compartilham globais). */

// =====================================================================
// Modal de confirmação e aviso do sistema ("Tem certeza?").
// =====================================================================
let pendingConfirmationAction = null;

// Aviso do sistema (alertdialog próprio, independente dos painéis de informação).
let systemAlertReturnFocus = null;

function openConfirmationModal({ title, message, confirmText = T('Sim'), cancelText = T('Não'), onConfirm = null }) {
  const root = document.getElementById('system-alert');
  const titleEl = document.getElementById('confirm-title');
  const messageEl = document.getElementById('confirm-message');
  const okBtn = document.getElementById('confirm-ok-btn');
  const cancelBtn = document.getElementById('confirm-cancel-btn');
  if (!root || !titleEl || !messageEl || !okBtn || !cancelBtn) return;

  titleEl.textContent = title || T('Confirmar ação');
  messageEl.textContent = message || '';
  okBtn.textContent = confirmText;
  cancelBtn.textContent = cancelText;

  pendingConfirmationAction = typeof onConfirm === 'function' ? onConfirm : null;
  okBtn.onclick = () => {
    const action = pendingConfirmationAction;
    closeConfirmationModal();
    if (action) action();
  };

  systemAlertReturnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  root.hidden = false;
  requestAnimationFrame(() => root.classList.add('is-open'));
  cancelBtn.focus({ preventScroll: true });
}

function closeConfirmationModal() {
  pendingConfirmationAction = null;
  const root = document.getElementById('system-alert');
  if (!root || root.hidden) return;
  root.classList.remove('is-open');
  root.hidden = true;
  systemAlertReturnFocus?.focus?.({ preventScroll: true });
  systemAlertReturnFocus = null;
}

document.addEventListener('keydown', event => {
  const root = document.getElementById('system-alert');
  if (!root || root.hidden) return;
  if (event.key === 'Escape') { event.preventDefault(); closeConfirmationModal(); return; }
  if (event.key === 'Tab') {
    const buttons = [...root.querySelectorAll('button')];
    const i = buttons.indexOf(document.activeElement);
    event.preventDefault();
    buttons[(i + (event.shiftKey ? -1 : 1) + buttons.length) % buttons.length].focus();
  }
}, true);

// =====================================================================
// Modais: pilha de modais, foco e navegação por teclado (acessibilidade).
// =====================================================================
const modalFocusReturn = new Map();
const modalStack = [];
const FOCUSABLE_SELECTOR = [
  'a[href]', 'area[href]', 'button:not([disabled])', 'input:not([disabled])',
  'select:not([disabled])', 'textarea:not([disabled])', 'iframe', 'object',
  'embed', '[contenteditable="true"]', '[tabindex]:not([tabindex="-1"])'
].join(',');

function getModalDialogElement(modal) {
  return modal?.querySelector('.modal-content, .info-modal-content, .choice-info-modal') || modal?.firstElementChild || null;
}

function getModalFocusableElements(modal) {
  return Array.from(modal?.querySelectorAll(FOCUSABLE_SELECTOR) || []).filter(el => {
    const style = window.getComputedStyle(el);
    return !el.hidden && style.display !== 'none' && style.visibility !== 'hidden';
  });
}

function prepareModalA11y(modal) {
  if (!modal) return;

  // As abas inferiores usam a mesma marcação histórica dos modais, mas não são
  // diálogos. Preservamos a semântica de tabpanel e não aplicamos aria-modal.
  if (typeof bottomTabIds !== 'undefined' && bottomTabIds.includes(modal.id)) {
    modal.setAttribute('role', 'tabpanel');
    modal.removeAttribute('aria-modal');
    modal.setAttribute('aria-hidden', modal.classList.contains('bottom-tab-current') ? 'false' : 'true');
    return;
  }

  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-hidden', modal.classList.contains('active') ? 'false' : 'true');
  const dialog = getModalDialogElement(modal);
  if (dialog) {
    dialog.setAttribute('tabindex', '-1');
    const heading = dialog.querySelector('h1, h2, h3, h4');
    if (heading && !heading.id) heading.id = `${modal.id}-title`;
    if (heading) modal.setAttribute('aria-labelledby', heading.id);
  }
}

function focusModalContents(modal) {
  if (!modal) return;
  const focusables = getModalFocusableElements(modal);
  const dialog = getModalDialogElement(modal);
  (focusables[0] || dialog)?.focus?.({ preventScroll: true });
}

function getTopActiveModal() {
  for (let i = modalStack.length - 1; i >= 0; i -= 1) {
    const modal = document.getElementById(modalStack[i]);
    if (modal?.classList.contains('active')) return modal;
  }
  return null;
}

// =====================================================================
// Modais: abrir e fechar (openModal / closeModal), fundo e tecla Esc.
// =====================================================================
function openModal(id) {
  if (bottomTabIds.includes(id)) {
    activateBottomTab(id);
    return;
  }
  const modal = document.getElementById(id);
  if (!modal) return;
  prepareModalA11y(modal);

  if (!modal.classList.contains('active')) {
    modalFocusReturn.set(id, document.activeElement instanceof HTMLElement ? document.activeElement : null);
    modal.classList.add('active');
    modal.setAttribute('aria-hidden', 'false');
    modalStack.push(id);
    activeModalCount++;
  }
  document.body.style.overflow = 'hidden';
  requestAnimationFrame(() => focusModalContents(modal));
}

function closeModal(id) {
  if (bottomTabIds.includes(id)) {
    if (activeBottomTabId === id) activateBottomTab('home-page');
    return;
  }
  const modal = document.getElementById(id);
  if (!modal) return;

  if (modal.classList.contains('active')) {
    modal.classList.remove('active');
    modal.setAttribute('aria-hidden', 'true');
    activeModalCount = Math.max(0, activeModalCount - 1);
    const stackIndex = modalStack.lastIndexOf(id);
    if (stackIndex >= 0) modalStack.splice(stackIndex, 1);
  }

  if (activeModalCount === 0) {
    document.body.style.overflow = '';
    const previous = modalFocusReturn.get(id);
    modalFocusReturn.delete(id);
    if (previous && document.contains(previous)) previous.focus?.({ preventScroll: true });
  } else {
    const top = getTopActiveModal();
    if (top) requestAnimationFrame(() => focusModalContents(top));
  }
}

document.querySelectorAll('.modal-overlay').forEach(o => {
  prepareModalA11y(o);
  o.addEventListener('click', e => {
    if (e.target === o) closeModal(o.id);
  });
});

document.addEventListener('keydown', e => {
  const modal = getTopActiveModal();
  if (!modal) return;

  if (e.key === 'Escape' && !e.defaultPrevented) {
    e.preventDefault();
    closeModal(modal.id);
    return;
  }

  if (e.key !== 'Tab') return;
  const focusables = getModalFocusableElements(modal);
  if (!focusables.length) {
    e.preventDefault();
    getModalDialogElement(modal)?.focus?.({ preventScroll: true });
    return;
  }

  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first.focus();
  }
});

// =====================================================================
// Seção: animacoes
// =====================================================================
/* animacoes.js — Todas as animações feitas por script (os @keyframes ficam em fundamentos.css).
 * Cada seção abaixo era um arquivo próprio; a ordem das seções importa (scripts clássicos compartilham globais). */

// =====================================================================
// Animação: onda de desbloqueio nos cards que acabaram de ficar disponíveis.
// =====================================================================
function animateUnlockedCards(unlockedCodes = []) {
  if (!unlockedCodes.length || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

  unlockedCodes.forEach(({ codigo, distance }, index) => {
    const card = document.querySelector(`.subject-card[data-codigo="${CSS.escape(codigo)}"]`);
    if (!card) return;

    card.classList.remove('subject-unlocked-wave');
    card.style.setProperty('--unlock-delay', `${Math.min(index * 70 + (distance - 1) * 45, 520)}ms`);

    // Force a clean animation restart when the same card is unlocked again later.
    void card.offsetWidth;
    card.classList.add('subject-unlocked-wave');

    window.setTimeout(() => {
      card.classList.remove('subject-unlocked-wave');
      card.style.removeProperty('--unlock-delay');
    }, 900);
  });
}

// =====================================================================
// Animação: cadeado que vira V ao marcar uma disciplina como cursada.
// =====================================================================
function canAnimateIcons() {
  return document.documentElement.classList.contains('app-ready')
    && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

// Marcar como cursada (cadeado aberto → V), no estilo "traço que se desenha":
//   1) a argola é "desenhada ao contrário": encolhe até virar uma bolinha, que entra no cadeado;
//   2) o corpo do cadeado também se desfaz até virar uma bolinha no canto;
//   3) essa bolinha desenha o V.
// Desmarcar faz o caminho inverso: o V se desfaz numa bolinha, que desenha o corpo; depois se desenha a argola
// fechada, que gira e abre (a animação "lock-swing-open" que já existia) até virar o cadeado aberto de sempre.
// Tudo com requestAnimationFrame sobre atributos/estilos SVG (traços com pathLength=1), sem depender de bibliotecas.
const MORPH_MS = 1100;
const MORPH_BACK_MS = 1000;
const morphClamp = v => Math.max(0, Math.min(1, v));
const morphEase = v => v < .5 ? 2 * v * v : 1 - Math.pow(-2 * v + 2, 2) / 2;
const morphLerp = (a, b, p) => a + (b - a) * p;
const LOCK_BODY_PATH = 'M6 11h12a2 2 0 012 2v6a2 2 0 01-2 2H6a2 2 0 01-2-2v-6a2 2 0 012-2z';   // o mesmo retângulo do cadeado, começando no canto (6,11)
const LOCK_SHACKLE_D = 'M8 11V8a4 4 0 018 0v3';
const LOCK_CHECK_D = 'M5 13l4 4L19 7';

function createLockMorph(svg, shackleOpen) {
  svg.innerHTML = `<path class="morph-body" d="${LOCK_BODY_PATH}" pathLength="1"></path>`
    + `<path class="morph-shackle" d="${LOCK_SHACKLE_D}" pathLength="1"></path>`
    + `<path class="morph-check" d="${LOCK_CHECK_D}" pathLength="1"></path>`
    + '<circle class="morph-dot" r="1.2" fill="currentColor" stroke="none" opacity="0"></circle>'
    + '<circle class="morph-dot2" r="1.2" fill="currentColor" stroke="none" opacity="0"></circle>';
  const body = svg.querySelector('.morph-body'), shackle = svg.querySelector('.morph-shackle'), check = svg.querySelector('.morph-check');
  const dot = svg.querySelector('.morph-dot'), dot2 = svg.querySelector('.morph-dot2');
  shackle.style.animation = 'none'; shackle.style.transition = 'none';
  shackle.style.transform = shackleOpen ? 'translate(-8px, 0px)' : 'none';
  // mostra só o trecho [de, até] (0..1) do traço; trecho curtinho vira "bolinha" (o círculo), então some o traço
  const trecho = (el, de, ate) => {
    const len = Math.max(0, ate - de);
    el.style.strokeDasharray = len + ' 2'; el.style.strokeDashoffset = String(-de);
    el.style.opacity = len > .035 ? '1' : '0';
    return len > .035;
  };
  const ponto = (c, x, y, r, on) => { c.setAttribute('cx', x); c.setAttribute('cy', y); c.setAttribute('r', r); c.setAttribute('opacity', on ? '1' : '0'); };
  const forward = function (t) {
    // 1) argola encolhe até a ponta (8,11); a bolinha desce para dentro do cadeado e some
    const p1 = morphEase(morphClamp(t / .26));
    const ring = trecho(shackle, p1, 1);
    const slide = morphEase(morphClamp((t - .26) / .1)), gone = morphEase(morphClamp((t - .34) / .16));
    ponto(dot, morphLerp(8, 12, slide), morphLerp(11, 15.5, slide), 1.2 * (1 - gone), !ring && gone < 1 && t > .05);
    // 2) o corpo se desfaz até o canto (6,11)
    const p2 = morphEase(morphClamp((t - .32) / .3));
    const corpo = trecho(body, 0, 1 - p2);
    // 3) a bolinha do canto vai ao início do V (5,13) e desenha o V
    const mv = morphEase(morphClamp((t - .62) / .07)), p4 = morphEase(morphClamp((t - .66) / .34));
    const v = trecho(check, 0, p4);
    ponto(dot2, morphLerp(6, 5, mv), morphLerp(11, 13, mv), 1.2, !corpo && p2 > .5 && !v);
  };
  const backward = function (t) {
    // 1) o V se desfaz até o início (5,13); a bolinha vai para o canto (6,11)
    const p1 = morphEase(morphClamp(t / .3));
    const v = trecho(check, 0, 1 - p1);
    const mv = morphEase(morphClamp((t - .3) / .08));
    // 2) a bolinha desenha o corpo do cadeado
    const p2 = morphEase(morphClamp((t - .36) / .28));
    const corpo = trecho(body, 0, p2);
    ponto(dot2, morphLerp(5, 6, mv), morphLerp(13, 11, mv), 1.2, !v && !corpo);
    // 3) desenha-se a argola fechada
    const p3 = morphEase(morphClamp((t - .62) / .3));
    trecho(shackle, 0, p3);
    dot.setAttribute('opacity', '0');
  };
  return { forward, backward };
}

function playMorph(icon, svg, dir, shackleOpen, done) {
  const token = icon._morphToken;
  const m = createLockMorph(svg, shackleOpen), set = m[dir];
  const dur = dir === 'forward' ? MORPH_MS : MORPH_BACK_MS, t0 = performance.now();
  icon.dataset.morphing = '1';
  set(0);
  const frame = now => {
    if (icon._morphToken !== token || !svg.isConnected) return;   // outra troca de estado assumiu o ícone
    const t = morphClamp((now - t0) / dur);
    set(t);
    if (t < 1) requestAnimationFrame(frame);
    else { delete icon.dataset.morphing; done(); }
  };
  requestAnimationFrame(frame);
}
function playLockToCheck(icon, svg) { playMorph(icon, svg, 'forward', true, () => { svg.innerHTML = LOCK_CHECK; }); }
// destino: 'eligible' (cadeado aberto, com a argola girando para abrir) ou 'blocked' (cadeado fechado)
function playCheckToLock(icon, svg, status) {
  playMorph(icon, svg, 'backward', false, () => {
    svg.innerHTML = `${LOCK_BODY}${LOCK_SHACKLE}`;
    if (status === 'eligible') { icon.classList.add('lock-just-unlocked'); setTimeout(() => icon.classList.remove('lock-just-unlocked'), 900); }
  });
}

// =====================================================================
// Animação: fechar as sanfonas com a mesma suavidade da abertura.
// =====================================================================
// Fecha as sanfonas com a mesma animação suave da abertura (o <details> nativo some na hora).
function initAccordionAnimation() {
  const container = document.getElementById('accordions-container');
  if (!container || container.dataset.accordionBound) return;
  container.dataset.accordionBound = '1';

  container.addEventListener('click', event => {
    const summary = event.target.closest?.('summary');
    if (!summary || event.target.closest('button, a, input')) return;
    const details = summary.parentElement;
    if (!details || details.tagName !== 'DETAILS' || !details.open) return;
    if (prefersReducedMotion() || details.classList.contains('is-closing')) return;

    event.preventDefault();
    details.classList.add('is-closing');
    window.setTimeout(() => {
      details.open = false;
      details.classList.remove('is-closing');
    }, 200);
  });
}
