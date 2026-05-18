/* ============================================================
   ArenaCash — Protótipo Operação Bug Zero
   script.js · Navegação, validações e interações
   ============================================================ */

(function () {
  'use strict';

  /* ── Catálogo de produtos ──────────────────────────────────── */
  const PRODUCTS = [
    {
      id: 'cdb-inter',
      name: 'CDB Inter',
      bank: 'Banco Inter',
      sub: '120% CDI',
      rate: '14,8% a.a.',
      rateNum: 14.8,
      minCents: 100,       // R$ 1,00
      minFmt: 'R$ 1',
      liq: 'Diária',
      cat: 'renda-fixa',
      tag: 'Renda Fixa',
      tagCls: '',
    },
    {
      id: 'lci-brad',
      name: 'LCI Bradesco',
      bank: 'Bradesco',
      sub: '90% CDI',
      rate: '11,1% a.a.',
      rateNum: 11.1,
      minCents: 100000,    // R$ 1.000,00
      minFmt: 'R$ 1.000',
      liq: '17/08/2026',
      cat: 'renda-fixa',
      tag: 'Isento IR',
      tagCls: 'ir-free',
    },
    {
      id: 'ipca-2029',
      name: 'Tesouro IPCA+',
      bank: 'Tesouro Nacional',
      sub: 'Vence 2029',
      rate: 'IPCA + 6,12%',
      rateNum: 13.12,
      minCents: 3246,      // R$ 32,46
      minFmt: 'R$ 32,46',
      liq: '15/08/2029',
      cat: 'tesouro',
      tag: 'Tesouro',
      tagCls: '',
    },
    {
      id: 'cdb-nu',
      name: 'CDB Nubank',
      bank: 'Nu Financeira',
      sub: '115% CDI',
      rate: '14,2% a.a.',
      rateNum: 14.2,
      minCents: 100,       // R$ 1,00
      minFmt: 'R$ 1',
      liq: 'Diária',
      cat: 'renda-fixa',
      tag: 'Renda Fixa',
      tagCls: '',
    },
  ];

  /* ── Estado global ─────────────────────────────────────────── */
  const S = {
    screen: 1,
    hist: [1],
    cents: 0,          // valor depositado em centavos
    confirmed: false,  // depósito confirmado
    product: null,     // produto selecionado
    investCents: 0,    // valor aplicado em centavos
    qrShownAt: null,   // timestamp para calcular time_to_confirm_ms
  };

  /* ── Helpers ───────────────────────────────────────────────── */
  const $ = id => document.getElementById(id);

  function brl(cents) {
    const n = (cents / 100).toFixed(2).replace('.', ',');
    return 'R$ ' + n.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }

  function nowMeta() {
    const d = new Date();
    const pad = n => String(n).padStart(2, '0');
    return {
      time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
      date: `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`,
      op: `OP-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}${pad(d.getHours())}${pad(d.getMinutes())}${pad(Math.floor(Math.random() * 90) + 10)}`,
    };
  }

  /* ── Analytics ─────────────────────────────────────────────── */
  const SCREEN_NAMES = {
    1: 'deposit_pix',
    2: 'product_catalog',
    3: 'investment_confirmation',
  };

  function track(event_name, props = {}) {
    const payload = {
      event_name,
      user_id:     'proto-user-001',
      session_id:  'proto-session-001',
      platform:    'web',
      app_version: '0.9.0-proto',
      screen_name: SCREEN_NAMES[S.screen] || 'unknown',
      timestamp:   new Date().toISOString(),
      ...props,
    };
    console.log(`[Analytics] ${event_name}`, payload);
  }

  /* ── Toast ─────────────────────────────────────────────────── */
  function toast(msg, type = 'info') {
    const container = $('toast-container');
    const el = document.createElement('div');
    el.className = `toast toast-${type}`;
    el.textContent = msg;
    container.appendChild(el);
    requestAnimationFrame(() => el.classList.add('toast-show'));
    setTimeout(() => {
      el.classList.remove('toast-show');
      setTimeout(() => el.remove(), 320);
    }, 2800);
  }

  /* ── Navegação com slide ───────────────────────────────────── */
  let busy = false;

  function go(toId, dir = 'fwd') {
    if (busy || toId === S.screen) return;
    busy = true;

    const fromEl = $(`screen-${S.screen}`);
    const toEl   = $(`screen-${toId}`);

    const outAnim = dir === 'fwd' ? 'slideOutLeft'  : 'slideOutRight';
    const inAnim  = dir === 'fwd' ? 'slideInRight'  : 'slideInLeft';

    toEl.removeAttribute('hidden');
    // Duas rAFs para garantir que o browser pinte o estado inicial antes de animar
    requestAnimationFrame(() => requestAnimationFrame(() => {
      fromEl.style.animation = `${outAnim} 220ms cubic-bezier(.2,.6,.2,1) forwards`;
      toEl.style.animation   = `${inAnim}  220ms cubic-bezier(.2,.6,.2,1) forwards`;
    }));

    setTimeout(() => {
      fromEl.setAttribute('hidden', '');
      fromEl.style.animation = '';
      toEl.style.animation   = '';

      if (dir === 'fwd') S.hist.push(toId);
      else               S.hist.pop();

      S.screen = toId;
      busy = false;
      syncSteps();
      onScreenEnter(toId);
    }, 240);
  }

  function back() {
    if (S.hist.length <= 1) {
      toast('Você está na primeira tela', 'info');
      return;
    }
    go(S.hist[S.hist.length - 2], 'bck');
  }

  /* ── Evento de view por tela ────────────────────────────────── */
  function onScreenEnter(screenId) {
    if (screenId === 2) {
      const visibleCount = document.querySelectorAll('.invest-card:not([style*="display: none"])').length;
      track('catalog_screen_viewed', {
        screen_name: 'product_catalog',
        balance_cents: S.cents,
        products_shown: visibleCount,
      });
    }
    if (screenId === 3) {
      const t = nowMeta();
      const monthly = S.product
        ? Math.round(S.investCents * (S.product.rateNum / 100 / 12))
        : 0;
      track('investment_success_viewed', {
        screen_name: 'investment_confirmation',
        product_id: S.product?.id,
        amount_cents: S.investCents,
        rate_label: S.product?.rate,
        monthly_return_cents: monthly,
        operation_id: $('c3-opnum')?.textContent,
      });
    }
  }

  /* ── Indicador de passos (sidebar) ─────────────────────────── */
  function syncSteps() {
    [1, 2, 3].forEach(n => {
      const el = $(`step-${n}`);
      if (!el) return;
      el.classList.toggle('step-active', n === S.screen);
      el.classList.toggle('step-done',   n < S.screen);
    });
    const cur = $('sidebar-current');
    if (cur) {
      const names = ['Depositar via PIX', 'Catálogo de Produtos', 'Confirmação'];
      cur.textContent = `Tela ${S.screen} de 3 — ${names[S.screen - 1]}`;
    }
  }

  /* ── Relógio ao vivo ────────────────────────────────────────── */
  function tick() {
    const d = new Date();
    const t = `${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;
    document.querySelectorAll('.status-time').forEach(e => (e.textContent = t));
  }

  /* ── Tela 1 — Numpad ────────────────────────────────────────── */
  function renderAmt() {
    const disp = $('s1-amt');
    if (disp) disp.textContent = (S.cents / 100).toFixed(2).replace('.', ',');
  }

  function numpadPress(key) {
    const prevCents = S.cents;

    if (key === '⌫') {
      S.cents = Math.floor(S.cents / 10);
    } else if (key === 'C') {
      S.cents = 0;
    } else {
      if (S.cents < 9_999_999) S.cents = S.cents * 10 + parseInt(key, 10);
    }

    renderAmt();

    // #2 deposit_amount_typed
    track('deposit_amount_typed', {
      key_pressed: key === '⌫' ? 'backspace' : key,
      current_amount_cents: S.cents,
    });

    // #3 deposit_amount_cleared — só dispara no "C"
    if (key === 'C') {
      track('deposit_amount_cleared', {
        previous_amount_cents: prevCents,
      });
    }
  }

  /* ── Tela 1 — Gerar QR Code ─────────────────────────────────── */
  function generateQR() {
    // #4 deposit_qr_tapped — sempre que o botão é clicado
    track('deposit_qr_tapped', {
      amount_cents: S.cents,
      is_valid: S.cents > 0,
    });

    if (S.cents === 0) {
      // #5 deposit_qr_validation_failed
      track('deposit_qr_validation_failed', {
        error_reason: 'zero_amount',
      });
      toast('Digite um valor para continuar', 'error');
      const wrap = $('s1-amount-display');
      wrap.classList.add('shake');
      setTimeout(() => wrap.classList.remove('shake'), 500);
      return;
    }

    // Transição para fase do QR
    $('s1-phase-entry').setAttribute('hidden', '');
    $('s1-phase-qr').removeAttribute('hidden');
    S.qrShownAt = Date.now();

    // #6 deposit_qr_displayed
    track('deposit_qr_displayed', {
      amount_cents: S.cents,
    });

    // Simula processamento → confirmado em 3 s
    setTimeout(() => {
      // Atualiza pill para sucesso
      const pill = $('s1-status');
      pill.className = 'status-pill success';
      pill.innerHTML = `
        <div class="status-dot success"></div>
        <span class="status-pill-text">Depósito confirmado · ${brl(S.cents)} disponível</span>`;

      // Pulsa o saldo no hero
      const bal = $('s1-balance');
      bal.textContent = brl(S.cents);
      bal.classList.add('val-pop');
      setTimeout(() => bal.classList.remove('val-pop'), 700);

      // Propaga saldo para tela 2
      const s2bal = $('s2-balance-val');
      if (s2bal) s2bal.textContent = brl(S.cents);

      S.confirmed = true;
      $('s1-continue').removeAttribute('hidden');

      // #8 deposit_confirmed
      track('deposit_confirmed', {
        amount_cents: S.cents,
        time_to_confirm_ms: Date.now() - (S.qrShownAt || Date.now()),
        balance_updated: true,
      });
    }, 3000);
  }

  /* ── Tela 1 — Copiar chave PIX ──────────────────────────────── */
  function copyPix() {
    const key = '00020126580014BR.GOV.BCB.PIX0136arena-cash-pix-key@arenacash.com.br5204000053039865406500.005802BR5912ArenaCash SA6009Sao Paulo62070503***63041A2B';
    navigator.clipboard?.writeText(key).catch(() => {});
    toast('Chave PIX copiada!', 'success');

    // #7 deposit_pix_key_copied
    track('deposit_pix_key_copied', {
      amount_cents: S.cents,
    });
  }

  /* ── Tela 2 — Filtro de tabs ─────────────────────────────────── */
  function initTabs() {
    const tabs  = document.querySelectorAll('.filter-tab');
    const cards = document.querySelectorAll('.invest-card');

    tabs.forEach(tab => {
      tab.addEventListener('click', () => {
        tabs.forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        const f = tab.dataset.filter;
        cards.forEach(card => {
          card.style.display = (f === 'todos' || card.dataset.cat === f) ? '' : 'none';
        });

        // #12 catalog_filter_tapped
        const visibleCount = [...cards].filter(c => c.style.display !== 'none').length;
        track('catalog_filter_tapped', {
          screen_name: 'product_catalog',
          filter_selected: f,
          products_visible_count: visibleCount,
        });
      });
    });
  }

  /* ── Modal — Abrir ───────────────────────────────────────────── */
  function openModal(pid) {
    const p = PRODUCTS.find(x => x.id === pid);
    if (!p) return;

    if (S.cents < p.minCents) {
      toast(`Saldo insuficiente · mínimo ${p.minFmt} para ${p.name}`, 'error');

      // #14 invest_blocked_insufficient_balance
      track('invest_blocked_insufficient_balance', {
        screen_name: 'product_catalog',
        product_id: p.id,
        balance_cents: S.cents,
        min_amount_cents: p.minCents,
        shortfall_cents: p.minCents - S.cents,
      });
      return;
    }

    // #13 product_invest_tapped — clique com saldo suficiente
    track('product_invest_tapped', {
      screen_name: 'product_catalog',
      product_id: p.id,
      product_name: p.name,
      rate_percent: p.rateNum,
      min_amount_cents: p.minCents,
      balance_cents: S.cents,
    });

    S.product = p;

    // Pré-preenche com o saldo disponível (ou mínimo se saldo menor)
    const def = Math.min(S.cents, Math.max(p.minCents, S.cents));
    $('modal-product-name').textContent = p.name;
    $('modal-bank-sub').textContent     = `${p.bank} · ${p.sub}`;
    $('modal-rate-val').textContent     = p.rate;
    $('modal-min-val').textContent      = p.minFmt;
    $('modal-balance-val').textContent  = brl(S.cents);
    $('modal-amt-input').value          = (def / 100).toFixed(2);
    $('modal-error').setAttribute('hidden', '');

    const overlay = $('modal-invest');
    overlay.removeAttribute('hidden');
    requestAnimationFrame(() => requestAnimationFrame(() => overlay.classList.add('modal-open')));

    // #15 invest_modal_opened
    track('invest_modal_opened', {
      screen_name: 'invest_modal',
      product_id: p.id,
      default_amount_cents: def,
      balance_cents: S.cents,
    });
  }

  function closeModal(dismissReason = 'close_button') {
    const raw   = parseFloat($('modal-amt-input').value.replace(',', '.')) || 0;
    const cents = Math.round(raw * 100);

    // #16 invest_modal_dismissed
    track('invest_modal_dismissed', {
      screen_name: 'invest_modal',
      product_id: S.product?.id,
      amount_typed_cents: cents,
      dismiss_reason: dismissReason,
    });

    const overlay = $('modal-invest');
    overlay.classList.remove('modal-open');
    setTimeout(() => overlay.setAttribute('hidden', ''), 300);
  }

  /* ── Modal — Confirmar aplicação ─────────────────────────────── */
  function confirmInvest() {
    const p     = S.product;
    const raw   = parseFloat($('modal-amt-input').value.replace(',', '.')) || 0;
    const cents = Math.round(raw * 100);
    const errEl = $('modal-error');

    if (cents <= 0) {
      errEl.textContent = 'Digite um valor para continuar';
      errEl.removeAttribute('hidden');
      // #17 invest_amount_validation_failed
      track('invest_amount_validation_failed', {
        screen_name: 'invest_modal',
        product_id: p?.id,
        amount_cents: cents,
        error_reason: 'zero_amount',
      });
      return;
    }
    if (cents < p.minCents) {
      errEl.textContent = `Mínimo de ${p.minFmt} para este produto`;
      errEl.removeAttribute('hidden');
      // #17 invest_amount_validation_failed
      track('invest_amount_validation_failed', {
        screen_name: 'invest_modal',
        product_id: p.id,
        amount_cents: cents,
        error_reason: 'below_minimum',
      });
      return;
    }
    if (cents > S.cents) {
      errEl.textContent = `Saldo disponível: ${brl(S.cents)}`;
      errEl.removeAttribute('hidden');
      // #17 invest_amount_validation_failed
      track('invest_amount_validation_failed', {
        screen_name: 'invest_modal',
        product_id: p.id,
        amount_cents: cents,
        error_reason: 'exceeds_balance',
      });
      return;
    }

    const monthly = Math.round(cents * (p.rateNum / 100 / 12));

    // #18 invest_confirmed — EVENTO DE ATIVAÇÃO
    track('invest_confirmed', {
      screen_name: 'invest_modal',
      product_id: p.id,
      product_name: p.name,
      amount_cents: cents,
      rate_label: p.rate,
      monthly_return_cents: monthly,
      balance_remaining_cents: S.cents - cents,
    });

    S.investCents = cents;
    closeModal('confirmed');

    // Preenche tela 3
    const t = nowMeta();

    $('c3-product').textContent   = `${p.name} · ${p.sub}`;
    $('c3-valor').textContent     = brl(cents);
    $('c3-rate').textContent      = p.rate;
    $('c3-monthly').textContent   = `+ ${brl(monthly)}`;
    $('c3-date').textContent      = `${t.date} · ${t.time}`;
    $('c3-opnum').textContent     = t.op;
    $('c3-remaining').textContent =
      `Saldo restante: ${brl(S.cents - cents)} · aplicação processada`;

    // Vai para tela 3 após fechar modal (300 ms de delay da animação)
    setTimeout(() => go(3), 320);
  }

  /* ── Tela 3 — Voltar ao início ───────────────────────────────── */
  function resetApp() {
    S.screen    = 1;
    S.hist      = [1];
    S.cents     = 0;
    S.confirmed = false;
    S.product   = null;
    S.investCents = 0;
    S.qrShownAt   = null;

    // Reseta UI da tela 1
    $('s1-phase-entry').removeAttribute('hidden');
    $('s1-phase-qr').setAttribute('hidden', '');
    $('s1-continue').setAttribute('hidden', '');
    $('s1-amt').textContent = '0,00';
    $('s1-balance').textContent = 'R$ 0,00';

    const pill = $('s1-status');
    pill.className = 'status-pill processing';
    pill.innerHTML = `
      <div class="status-dot processing"></div>
      <span class="status-pill-text">Depósito em processamento · saldo atualiza em até 5 min</span>`;

    // Força exibição da tela 1
    document.querySelectorAll('.screen').forEach(s => s.setAttribute('hidden', ''));
    $('screen-1').removeAttribute('hidden');

    syncSteps();
    toast('Nova sessão iniciada', 'info');
  }

  /* ── Bootstrap ───────────────────────────────────────────────── */
  document.addEventListener('DOMContentLoaded', () => {
    tick();
    setInterval(tick, 30_000);
    syncSteps();
    initTabs();

    // #1 deposit_screen_viewed — tela 1 é a inicial
    track('deposit_screen_viewed', {
      screen_name: 'deposit_pix',
      balance_cents: 0,
      entry_phase: true,
    });

    /* Numpad */
    document.querySelectorAll('.nk').forEach(btn => {
      btn.addEventListener('click', () => {
        numpadPress(btn.dataset.k);
        btn.classList.add('nk-press');
        setTimeout(() => btn.classList.remove('nk-press'), 130);
      });
    });

    /* Botões de voltar
       Evento sugerido: back_tapped — não estava no tracking plan mas segue
       o padrão objeto_acao e registra de qual tela o usuário saiu. */
    $('back-s1')?.addEventListener('click', () => {
      track('back_tapped', { screen_name: 'deposit_pix', from_screen: 1 });
      back();
    });
    $('back-s2')?.addEventListener('click', () => {
      track('back_tapped', { screen_name: 'product_catalog', from_screen: 2 });
      back();
    });

    /* Tela 1 */
    $('btn-gen-qr').addEventListener('click', generateQR);
    $('btn-copy-pix').addEventListener('click', copyPix);
    $('btn-continue').addEventListener('click', () => {
      if (!S.confirmed) {
        // #10 deposit_continue_blocked
        track('deposit_continue_blocked', {
          screen_name: 'deposit_pix',
          error_reason: 'awaiting_confirmation',
        });
        toast('Aguarde a confirmação do depósito', 'info');
        return;
      }
      // #9 deposit_continue_tapped
      track('deposit_continue_tapped', {
        screen_name: 'deposit_pix',
        amount_cents: S.cents,
        deposit_confirmed: true,
      });
      go(2);
    });

    /* Tela 2 — botões Investir */
    PRODUCTS.forEach(p => {
      $(`ibtn-${p.id}`)?.addEventListener('click', () => openModal(p.id));
    });

    /* Modal */
    $('modal-backdrop').addEventListener('click', () => closeModal('backdrop_tap'));
    $('btn-modal-close').addEventListener('click', () => closeModal('close_button'));
    $('btn-confirm-invest').addEventListener('click', confirmInvest);
    $('modal-amt-input').addEventListener('input', () =>
      $('modal-error').setAttribute('hidden', ''));

    /* Tela 3 */
    $('btn-ver-carteira').addEventListener('click', () => {
      // #20 wallet_cta_tapped
      track('wallet_cta_tapped', {
        screen_name: 'investment_confirmation',
        product_id: S.product?.id,
        amount_cents: S.investCents,
        operation_id: $('c3-opnum')?.textContent,
      });
      resetApp();
    });

    $('btn-ver-extrato').addEventListener('click', () => {
      // #21 extract_cta_tapped
      track('extract_cta_tapped', {
        screen_name: 'investment_confirmation',
        product_id: S.product?.id,
        amount_cents: S.investCents,
        feature_available: false,
      });
      toast('Extrato completo disponível na próxima versão', 'info');
    });

    /* Bottom nav — todos os itens em todas as telas
       Evento sugerido: nav_tab_tapped — não estava no tracking plan;
       segue padrão objeto_acao com tab_name e screen de origem. */
    document.querySelectorAll('.bottom-nav').forEach(nav => {
      const items = nav.querySelectorAll('.nav-item');
      const tabNames = ['home', 'invest', 'wallet', 'crypto', 'profile'];
      items.forEach((item, i) => {
        item.addEventListener('click', () => {
          track('nav_tab_tapped', {
            tab_name: tabNames[i],
            from_screen: SCREEN_NAMES[S.screen],
          });
        });
      });
    });
  });
})();
