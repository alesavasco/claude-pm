# Tracking Plan — Operação Bug Zero
**Squad:** Onboarding & Ativação · **Fluxo:** Depósito PIX → Catálogo → Confirmação da Aplicação  
**Versão:** 1.0 · **Data:** 17/05/2026 · **Protótipo:** `07-prototipo/index.html`

---

## TL;DR

18 eventos mapeados em 3 telas + 1 modal. Convenção de nomenclatura: `objeto_acao` em snake_case. Propriedades comuns em todas as chamadas: `user_id`, `session_id`, `screen_name`, `timestamp`.

---

## Convenções adotadas

| Regra | Padrão |
|---|---|
| **Nomenclatura** | `objeto_acao` · ex: `deposit_started`, `product_selected` |
| **Case** | `snake_case` |
| **Propriedades globais** | `user_id`, `session_id`, `platform` (ios/android/web), `screen_name`, `timestamp` |
| **Valores monetários** | Sempre em centavos (integer), ex: `amount_cents: 50000` |
| **IDs de produto** | `product_id`: slug canônico (`cdb-inter`, `lci-brad`, `ipca-2029`, `cdb-nu`) |
| **Erros** | Campo `error_reason` com slug legível, ex: `zero_amount`, `insufficient_balance` |

---

## Tela 1 — Depositar via PIX

**`screen_name`:** `deposit_pix`  
**Contexto:** Resolve Bug 1 (Android 14 — QR não renderizava) + Bug 3 (saldo sem reflexo após depósito)

### Fase A — Entrada de valor

| # | Nome do evento | Gatilho | Propriedades específicas |
|---|---|---|---|
| 1 | `deposit_screen_viewed` | Tela carrega | `balance_cents: 0`, `entry_phase: true` |
| 2 | `deposit_amount_typed` | Clique em qualquer tecla do numpad | `key_pressed` (`0–9`, `C`, `backspace`), `current_amount_cents` |
| 3 | `deposit_amount_cleared` | Clique em "C" | `previous_amount_cents` |
| 4 | `deposit_qr_tapped` | Clique em "Gerar QR Code" | `amount_cents`, `is_valid: bool` |
| 5 | `deposit_qr_validation_failed` | Clique em "Gerar QR Code" com valor 0 | `error_reason: zero_amount` |

### Fase B — QR gerado

| # | Nome do evento | Gatilho | Propriedades específicas |
|---|---|---|---|
| 6 | `deposit_qr_displayed` | QR é exibido na tela | `amount_cents` |
| 7 | `deposit_pix_key_copied` | Clique em "Copiar chave PIX" | `amount_cents` |
| 8 | `deposit_confirmed` | Sistema detecta confirmação (após 3 s no protótipo) | `amount_cents`, `time_to_confirm_ms` |
| 9 | `deposit_continue_tapped` | Clique em "Continuar para investir" | `amount_cents`, `deposit_confirmed: true` |
| 10 | `deposit_continue_blocked` | Clique em "Continuar" antes da confirmação | `error_reason: awaiting_confirmation` |

> **Atenção (Bug 3):** `deposit_confirmed` deve ter propriedade `balance_updated: bool` para validar se o saldo refletiu corretamente no hero e na Tela 2. Esse é o principal indicador de correção do bug.

---

## Tela 2 — Catálogo de Produtos

**`screen_name`:** `product_catalog`  
**Contexto:** Resolve Bug 2 (erro genérico ao clicar em "Investir")

| # | Nome do evento | Gatilho | Propriedades específicas |
|---|---|---|---|
| 11 | `catalog_screen_viewed` | Tela carrega | `balance_cents`, `products_shown: 4` |
| 12 | `catalog_filter_tapped` | Clique em tab de filtro | `filter_selected` (`todos`, `renda-fixa`, `tesouro`, `acoes`), `products_visible_count` |
| 13 | `product_invest_tapped` | Clique em "Investir →" em qualquer card | `product_id`, `product_name`, `rate_percent`, `min_amount_cents`, `balance_cents` |
| 14 | `invest_blocked_insufficient_balance` | Clique em "Investir →" com saldo < mínimo do produto | `product_id`, `balance_cents`, `min_amount_cents`, `shortfall_cents` |

> **Atenção (Bug 2):** o evento `invest_blocked_insufficient_balance` estava silencioso antes da correção — o app mostrava erro genérico. Com o fix, esse evento documenta a mensagem específica exibida ao usuário.

---

## Modal — Confirmar aplicação

**`screen_name`:** `invest_modal` (sobrepõe Tela 2)

| # | Nome do evento | Gatilho | Propriedades específicas |
|---|---|---|---|
| 15 | `invest_modal_opened` | Modal abre | `product_id`, `default_amount_cents`, `balance_cents` |
| 16 | `invest_modal_dismissed` | Clique no "×" ou no backdrop | `product_id`, `amount_typed_cents`, `dismiss_reason` (`close_button`, `backdrop_tap`) |
| 17 | `invest_amount_validation_failed` | Clique em "Confirmar aplicação" com erro | `product_id`, `amount_cents`, `error_reason` (`zero_amount`, `below_minimum`, `exceeds_balance`) |
| 18 | `invest_confirmed` | Clique em "Confirmar aplicação" com sucesso | `product_id`, `product_name`, `amount_cents`, `rate_label`, `monthly_return_cents`, `balance_remaining_cents` |

---

## Tela 3 — Confirmação da Aplicação

**`screen_name`:** `investment_confirmation`  
**Contexto:** US-06 do PRD · sucesso pós-primeira aplicação

| # | Nome do evento | Gatilho | Propriedades específicas |
|---|---|---|---|
| 19 | `investment_success_viewed` | Tela de confirmação carrega | `product_id`, `amount_cents`, `rate_label`, `monthly_return_cents`, `operation_id` |
| 20 | `wallet_cta_tapped` | Clique em "Ver minha carteira" | `product_id`, `amount_cents`, `operation_id` |
| 21 | `extract_cta_tapped` | Clique em "Ver extrato completo" | `product_id`, `amount_cents`, `feature_available: false` |

> **Nota:** `extract_cta_tapped` com `feature_available: false` documenta que o extrato ainda não está implementado (toast informativo). Útil para medir demanda real antes de priorizar o desenvolvimento.

---

## Funil de ativação — eventos-chave

Estes são os eventos que compõem o funil principal do squad (OKR: ativação Free ≥ 30%):

```
deposit_screen_viewed
  └─ deposit_qr_displayed        (taxa: QR gerado / tela vista)
       └─ deposit_confirmed       (taxa: depósito confirmado / QR gerado)
            └─ catalog_screen_viewed
                 └─ invest_modal_opened   (taxa: produto clicado / catálogo visto)
                      └─ invest_confirmed  ← EVENTO DE ATIVAÇÃO
```

**Evento de ativação oficial:** `invest_confirmed`  
**Conversão esperada pós-fix:** ≥ 30% dos usuários Free que chegam em `deposit_screen_viewed`

---

## Propriedades globais (todas as chamadas)

```json
{
  "user_id": "string (uuid)",
  "session_id": "string (uuid)",
  "platform": "android | ios | web",
  "app_version": "string (semver)",
  "screen_name": "string",
  "timestamp": "ISO 8601"
}
```

---

*Documento gerado automaticamente a partir do protótipo `07-prototipo/index.html` + `script.js` · Squad Onboarding & Ativação · ArenaCash*
