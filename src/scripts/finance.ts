import { financeLabel } from '../lib/finance-i18n';
const root = document.querySelector<HTMLElement>('[data-finance]'),
  lang = document.documentElement.lang === 'en' ? 'en' : 'fr',
  text = (fr: string, en: string) => (lang === 'fr' ? fr : en);
const content = root?.querySelector<HTMLElement>('[data-finance-content]'),
  detail = root?.querySelector<HTMLElement>('[data-finance-detail]'),
  toolbar = root?.querySelector<HTMLElement>('[data-finance-toolbar]'),
  feedback = root?.querySelector<HTMLElement>('[data-finance-feedback]');
let editionId = root?.dataset.editionId || '',
  mode = root?.dataset.mode || 'account',
  context: any,
  busy = false;
const money = (n: number, currency = 'EUR') =>
  new Intl.NumberFormat(lang, { style: 'currency', currency }).format(n / 100);
const disabledStates = new WeakMap<
  HTMLInputElement | HTMLSelectElement | HTMLButtonElement | HTMLTextAreaElement,
  boolean
>();
function applyBusy() {
  for (const n of root?.querySelectorAll<
    HTMLInputElement | HTMLSelectElement | HTMLButtonElement | HTMLTextAreaElement
  >('input,select,button,textarea') || []) {
    if (busy) {
      if (!disabledStates.has(n)) disabledStates.set(n, n.disabled);
      n.disabled = true;
    } else if (disabledStates.has(n)) {
      n.disabled = disabledStates.get(n)!;
      disabledStates.delete(n);
    }
  }
}
function el<K extends keyof HTMLElementTagNameMap>(tag: K, value?: string) {
  const n = document.createElement(tag);
  if (
    busy &&
    (n instanceof HTMLInputElement ||
      n instanceof HTMLSelectElement ||
      n instanceof HTMLButtonElement ||
      n instanceof HTMLTextAreaElement)
  ) {
    disabledStates.set(n, false);
    n.disabled = true;
  }
  if (value !== undefined) n.textContent = value;
  return n;
}
function button(label: string, action: () => Promise<unknown> | unknown) {
  const b = el('button', label);
  b.className = 'button small outline';
  b.type = 'button';
  b.addEventListener('click', () => perform(action));
  return b;
}
async function perform(action: () => Promise<unknown> | unknown) {
  if (busy) return;
  busy = true;
  applyBusy();
  root?.setAttribute('aria-busy', 'true');
  try {
    await action();
  } catch (e) {
    if (feedback)
      feedback.textContent =
        e instanceof TypeError
          ? text(
              'Connexion indisponible. Réessayez lorsque le réseau sera rétabli.',
              'Connection unavailable. Retry when the network is restored.',
            )
          : e instanceof Error
            ? e.message
            : text('Action impossible.', 'Action unavailable.');
  } finally {
    busy = false;
    applyBusy();
    root?.removeAttribute('aria-busy');
  }
}
async function api(action: string, data?: unknown, query: Record<string, string> = {}) {
  const r = await fetch('/api/finance/' + action + '?' + new URLSearchParams(query), {
    method: data ? 'POST' : 'GET',
    headers: data ? { 'Content-Type': 'application/json' } : undefined,
    body: data ? JSON.stringify(data) : undefined,
  });
  const d = await r.json();
  if (!r.ok) throw Error(financeLabel(lang, d.code || 'INVALID_INPUT'));
  return d;
}
function field(label: string, type = 'text', value: unknown = '') {
  const input = el('input');
  input.type = type;
  if (type === 'checkbox') input.checked = !!value;
  else input.value = String(value ?? '');
  const wrap = el('label');
  wrap.append(el('span', label), input);
  return { input, wrap };
}
function choice(label: string, options: { value: string; label: string }[], value = '') {
  const input = el('select');
  for (const o of options) {
    const n = el('option', o.label);
    n.value = o.value;
    n.selected = value === o.value;
    input.append(n);
  }
  const wrap = el('label');
  wrap.append(el('span', label), input);
  return { input, wrap };
}
function form(
  title: string,
  fields: { input: HTMLInputElement | HTMLSelectElement; wrap: HTMLElement; key: string }[],
  submit: string,
  action: (data: any) => Promise<unknown>,
) {
  const f = el('form');
  f.className = 'admin-form info-card';
  f.append(el('h3', title));
  for (const i of fields) f.append(i.wrap);
  const b = el('button', submit);
  b.className = 'button small';
  f.append(b);
  const idempotencyKey = crypto.randomUUID();
  f.addEventListener('submit', (event) => {
    event.preventDefault();
    perform(async () => {
      b.disabled = true;
      try {
        const d: any = { idempotencyKey };
        for (const i of fields)
          d[i.key] =
            i.input instanceof HTMLInputElement && i.input.type === 'checkbox'
              ? i.input.checked
              : i.input instanceof HTMLInputElement && i.input.type === 'number'
                ? Number(i.input.value)
                : i.input.value;
        await action(d);
        if (feedback) feedback.textContent = text('Opération enregistrée.', 'Operation recorded.');
      } finally {
        b.disabled = false;
      }
    });
  });
  return f;
}
const F = (key: string, label: string, type = 'text', value: unknown = '') => ({
  ...field(label, type, value),
  key,
});
const C = (key: string, label: string, values: string[], value = '') => ({
  ...choice(
    label,
    values.map((v) => ({ value: v, label: financeLabel(lang, v) })),
    value,
  ),
  key,
});
function card(title: string) {
  const n = el('article');
  n.className = 'info-card finance-card';
  n.append(el('h2', title));
  return n;
}
const has = (permission: string) =>
  context?.rights.some(
    (r: any) =>
      r.permission === permission && (r.scope === 'platform' || r.editionId === editionId),
  );
function download(name: string, data: string, type = 'text/plain;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([data], { type })),
    a = el('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function printButton() {
  return button(text('Imprimer / enregistrer en PDF', 'Print / save as PDF'), () => window.print());
}
async function account() {
  content!.replaceChildren();
  const rows = await api('mine');
  if (!rows.length)
    content!.append(
      el(
        'p',
        text(
          'Aucune inscription au GAME. Aucun paiement ni billet à afficher.',
          'No GAME registration. No payments or tickets to display.',
        ),
      ),
    );
  for (const row of rows) {
    const c = card(row.name);
    if (!row.order)
      c.append(
        el(
          'p',
          text(
            'Aucune obligation financière établie. Les activations ou tarifs peuvent être en attente.',
            'No financial obligation established. Activation or pricing may still be pending.',
          ),
        ),
      );
    else {
      const o = row.order;
      summary(o, c);
      c.append(
        button(text('Voir mes paiements', 'View my payments'), async () => showOrder(o.order.id)),
      );
    }
    c.append(
      button(text('Obtenir mon billet', 'Get my ticket'), async () => {
        await api('issue', { editionId: row.editionId });
        await account();
      }),
    );
    if (row.ticket) {
      const t = row.ticket;
      c.append(
        el('h3', text('Mon billet individuel', 'My individual ticket')),
        el('p', t.reference),
        el('p', financeLabel(lang, t.state)),
        el('p', financeLabel(lang, t.eligibility.code)),
      );
      if (t.qr) {
        const img = el('img');
        img.src = t.qr;
        img.alt = text('QR de mon billet individuel', 'QR for my individual ticket');
        img.width = 256;
        img.height = 256;
        c.append(
          img,
          button(text('Télécharger le QR du billet', 'Download ticket QR'), () => {
            const a = el('a');
            a.href = t.qr;
            a.download = 'GAME-ticket.png';
            a.click();
          }),
          printButton(),
        );
      }
    }
    content!.append(c);
  }
}
function summary(o: any, c: HTMLElement) {
  c.append(
    el('p', financeLabel(lang, o.state)),
    el('p', text('Montant dû : ', 'Amount due: ') + money(o.dueCents, o.order.currency)),
    el(
      'p',
      text('Paiements affectés : ', 'Allocated payments: ') + money(o.paidCents, o.order.currency),
    ),
    el('p', text('Remboursé : ', 'Refunded: ') + money(o.refundedCents, o.order.currency)),
    el('p', text('Solde : ', 'Outstanding: ') + money(o.balanceCents, o.order.currency)),
    el('p', text('Trop-perçu : ', 'Overpaid: ') + money(o.overpaidCents, o.order.currency)),
  );
}
async function showOrder(id: string) {
  const o = await api('order', undefined, { id }),
    c = card(o.order.reference);
  summary(o, c);
  if (o.order.deadline)
    c.append(
      el('p', text('Échéance : ', 'Due: ') + new Date(o.order.deadline).toLocaleString(lang)),
    );
  if (o.refundConditions?.fr || o.refundConditions?.en) {
    c.append(
      el('h3', text('Conditions de remboursement', 'Refund conditions')),
      el('p', o.refundConditions[lang] || o.refundConditions.fr),
    );
    if (lang === 'en' && !o.refundConditions.en)
      c.append(el('p', 'English translation missing; French text shown.'));
  }
  c.append(
    el(
      'p',
      o.admissionIncluded
        ? text('Entrée au GAME incluse', 'GAME admission included')
        : text(
            'Entrée générale selon les lignes ci-dessous',
            'General admission as itemized below',
          ),
    ),
  );
  for (const i of o.items)
    c.append(
      el(
        'p',
        (i.sourceKey === 'general'
          ? text('Entrée générale', 'General admission')
          : i.snapshot.name) +
          ' · ' +
          money(i.amountCents, o.order.currency),
      ),
    );
  for (const a of o.adjustments)
    c.append(
      el('p', text('Ajustement : ', 'Adjustment: ') + money(a.amountCents, o.order.currency)),
    );
  for (const a of o.allocations)
    c.append(
      el(
        'p',
        text('Reçu de paiement : ', 'Payment receipt: ') +
          money(a.amountCents, o.order.currency) +
          ' · ' +
          new Date(a.createdAt).toLocaleString(lang),
      ),
    );
  for (const r of o.refunds)
    c.append(
      el(
        'p',
        text('Remboursement : ', 'Refund: ') +
          money(r.amountCents, o.order.currency) +
          ' · ' +
          financeLabel(lang, r.state),
      ),
    );
  if (o.instructions) {
    const d = o.instructions;
    c.append(el('h3', text('Instructions de virement', 'Bank transfer instructions')));
    for (const [label, value] of [
      [text('Bénéficiaire', 'Beneficiary'), d.beneficiary],
      ['IBAN', d.iban],
      ['BIC', d.bic],
      [text('Communication', 'Reference'), d.reference],
      [text('Montant', 'Amount'), money(o.balanceCents, o.order.currency)],
    ]) {
      if (!value) continue;
      const line = el('p', label + ' : ' + value);
      line.append(
        button(text('Copier ', 'Copy ') + label, () => navigator.clipboard.writeText(value)),
      );
      c.append(line);
    }
    if (d.deadline)
      c.append(el('p', text('Échéance : ', 'Due: ') + new Date(d.deadline).toLocaleString(lang)));
    c.append(el('p', d.instructions[lang] || d.instructions.fr));
    if (d.qr) {
      const image = el('img');
      image.src = d.qr;
      image.alt = text(
        'QR EPC de préparation du virement, sans confirmation de paiement',
        'EPC QR to prepare a bank transfer, not proof of payment',
      );
      image.width = 256;
      image.height = 256;
      c.append(image);
    }
    c.append(
      button(text('Télécharger les instructions', 'Download instructions'), () =>
        download(
          'GAME-payment.txt',
          [
            d.beneficiary,
            d.iban,
            d.bic,
            money(o.balanceCents, o.order.currency),
            d.reference,
            d.instructions[lang] || d.instructions.fr,
            text('Ceci ne confirme pas un paiement.', 'This does not confirm payment.'),
          ].join('\n'),
        ),
      ),
    );
  }
  c.append(
    button(text('Télécharger mes reçus', 'Download my receipts'), () =>
      download(
        'GAME-receipts.txt',
        [
          text(
            'Relevé de paiements — pas une facture fiscale',
            'Payment statement — not a tax invoice',
          ),
          o.order.reference,
          ...o.allocations.map(
            (a: any) =>
              new Date(a.createdAt).toISOString() + ' ' + money(a.amountCents, o.order.currency),
          ),
        ].join('\n'),
      ),
    ),
    printButton(),
  );
  const rf = form(
    text('Demander un remboursement', 'Request a refund'),
    [
      F('amountCents', text('Montant en centimes', 'Amount in cents'), 'number'),
      F('reason', text('Motif (10 caractères minimum)', 'Reason (10 characters minimum)')),
    ],
    text('Demander — aucun virement automatique', 'Request — no automatic bank transfer'),
    async (d) => {
      await api('refund-request', { ...d, editionId: o.order.editionId, orderId: id });
      await showOrder(id);
    },
  );
  c.append(rf);
  detail!.replaceChildren(c);
  if (mode === 'finance') adminOrder(o, c);
}
function adminOrder(o: any, c: HTMLElement) {
  if (has('finance.adjust'))
    c.append(
      form(
        text('Litige ou exception', 'Dispute or exception'),
        [
          C('state', text('État', 'State'), ['none', 'review', 'dispute'], o.order.exceptionState),
          F('reason', text('Justification', 'Reason')),
        ],
        text('Enregistrer', 'Record'),
        async (d) => {
          await api('exception', { editionId, id: o.order.id, state: d.state, reason: d.reason });
          await showOrder(o.order.id);
        },
      ),
    );
  if (has('finance.manage')) {
    c.append(
      form(
        text('Affecter un encaissement', 'Allocate a received payment'),
        [
          F('transactionId', text('UUID de transaction', 'Transaction UUID')),
          F('amountCents', text('Montant en centimes', 'Amount in cents'), 'number'),
        ],
        text('Affecter', 'Allocate'),
        async (d) => {
          await api('allocate', { ...d, editionId, orderId: o.order.id });
          await showOrder(o.order.id);
        },
      ),
      button(text('Rappeler l’échéance', 'Remind payment deadline'), () =>
        api('remind', { editionId, id: o.order.id }),
      ),
    );
  }
  if (has('finance.adjust'))
    c.append(
      form(
        text('Ajustement compensatoire', 'Compensating adjustment'),
        [
          C('kind', text('Type', 'Type'), ['discount', 'waiver', 'correction']),
          F(
            'amountCents',
            text(
              'Variation en centimes (réduction négative)',
              'Change in cents (negative for reduction)',
            ),
            'number',
          ),
          F('reason', text('Justification', 'Reason')),
        ],
        text('Enregistrer', 'Record'),
        async (d) => {
          await api('adjust', { ...d, editionId, orderId: o.order.id });
          await showOrder(o.order.id);
        },
      ),
    );
  if (has('ticket.manage'))
    c.append(
      form(
        text('Billet individuel', 'Individual ticket'),
        [F('reason', text('Motif de remplacement', 'Replacement reason'))],
        text('Émettre / remplacer le billet', 'Issue / replace ticket'),
        async (d) => {
          await api('issue', {
            editionId,
            userId: o.order.userId,
            replace: true,
            reason: d.reason,
          });
        },
      ),
      form(
        text('Révoquer un billet', 'Revoke a ticket'),
        [
          F('id', text('UUID du billet', 'Ticket UUID')),
          F('reason', text('Justification', 'Reason')),
        ],
        text('Révoquer', 'Revoke'),
        (d) => api('revoke', { editionId, id: d.id, reason: d.reason }),
      ),
    );
}
async function configEditor() {
  const settings = await api('configuration', undefined, { editionId }),
    data = settings.data,
    c = card(text('Configuration financière de l’édition', 'Edition financial settings'));
  const fields: any[] = [];
  for (const [key, fr, en] of [
    ['beneficiary', 'Bénéficiaire', 'Beneficiary'],
    ['iban', 'IBAN', 'IBAN'],
    ['bic', 'BIC', 'BIC'],
  ])
    fields.push(F(key, text(fr, en), 'text', data[key]));
  for (const [key, fr, en] of [
    [
      'paymentsEnabled',
      'Activer les paiements (verrou opérateur également requis)',
      'Enable payments (operator gate also required)',
    ],
    ['ticketsEnabled', 'Activer la billetterie', 'Enable ticketing'],
    ['checkInEnabled', 'Activer le check-in', 'Enable check-in'],
    ['partialPayments', 'Autoriser les paiements partiels', 'Allow partial payments'],
    ['collectivePayments', 'Autoriser les paiements collectifs', 'Allow collective payments'],
    ['allowWaivers', 'Autoriser les gratuités', 'Allow waivers'],
    ['allowReturns', 'Autoriser les sorties et retours', 'Allow exits and returns'],
    [
      'accessConditionsConfirmed',
      'Conditions d’accès validées par le comité',
      'Access conditions approved by committee',
    ],
  ])
    fields.push(F(key, text(fr, en), 'checkbox', data[key]));
  fields.push(
    F(
      'bank',
      text('Virement autorisé', 'Bank transfers allowed'),
      'checkbox',
      data.methods.includes('bank'),
    ),
    F(
      'cash',
      text('Espèces autorisées', 'Cash allowed'),
      'checkbox',
      data.methods.includes('cash'),
    ),
    F(
      'paymentDays',
      text('Délai en jours (0 : sans échéance)', 'Days to pay (0: no deadline)'),
      'number',
      data.paymentDays || 0,
    ),
    F(
      'discountLimitCents',
      text('Réduction maximale autorisée en centimes', 'Maximum discount in cents'),
      'number',
      data.discountLimitCents,
    ),
    C(
      'ticketPolicy',
      text('Émission du billet', 'Ticket issuance'),
      ['paid', 'on_site'],
      data.ticketPolicy,
    ),
    C('latePolicy', text('Paiement tardif', 'Late payment'), ['review', 'block'], data.latePolicy),
    C(
      'cancellationPolicy',
      text(
        'Annulation : conserver ou libérer les frais de tournoi',
        'Cancellation: retain or release tournament charges',
      ),
      ['', 'retain', 'release'],
      data.cancellationPolicy || '',
    ),
  );
  for (const key of ['instructions', 'refundConditions'])
    for (const language of ['fr', 'en'])
      fields.push(
        F(
          key + '_' + language,
          (key === 'instructions'
            ? text('Instructions de paiement', 'Payment instructions')
            : text('Conditions de remboursement', 'Refund conditions')) +
            ' ' +
            language.toUpperCase(),
          'text',
          data[key][language],
        ),
      );
  fields.push(
    F(
      'confirmBankChange',
      text(
        'Je confirme explicitement les coordonnées bancaires et leur changement',
        'I explicitly confirm the bank details and their change',
      ),
      'checkbox',
      false,
    ),
  );
  c.append(
    form(
      text(
        'Coordonnées et modalités — changements audités',
        'Bank details and terms — changes audited',
      ),
      fields,
      text('Enregistrer la configuration', 'Save configuration'),
      async (values) => {
        const {
          idempotencyKey,
          confirmBankChange,
          bank,
          cash,
          instructions_fr,
          instructions_en,
          refundConditions_fr,
          refundConditions_en,
          ...d
        } = values;
        await api('configure', {
          editionId,
          revision: settings.revision,
          confirmBankChange,
          data: {
            ...d,
            paymentDays: d.paymentDays || null,
            cancellationPolicy: d.cancellationPolicy || null,
            methods: [...(bank ? ['bank'] : []), ...(cash ? ['cash'] : [])],
            instructions: { fr: instructions_fr, en: instructions_en },
            refundConditions: { fr: refundConditions_fr, en: refundConditions_en },
          },
        });
        await configEditor();
      },
    ),
  );
  c.prepend(
    el(
      'p',
      text(
        'Tout changement d’IBAN exige une réauthentification récente. Vérifiez ces coordonnées avec le comité avant tout envoi.',
        'Every IBAN change requires recent reauthentication. Confirm these details with the committee before sending.',
      ),
    ),
  );
  detail!.replaceChildren(c);
}
async function finance() {
  content!.replaceChildren();
  const q = F('q', text('Participant ou référence', 'Participant or reference')),
    state = C('state', text('État financier', 'Financial state'), [
      '',
      'unpriced',
      'pending',
      'partially_paid',
      'paid',
      'overpaid',
      'not_required',
      'partially_refunded',
      'refunded',
    ]),
    method = C('method', text('Moyen de paiement', 'Payment method'), [
      '',
      'bank',
      'cash',
      'correction',
    ]),
    tid = C('tournamentId', text('Tournoi (UUID)', 'Tournament (UUID)'), [
      '',
      ...(context.tournaments || [])
        .filter((t: any) => t.editionId === editionId)
        .map((t: any) => t.id),
    ]);
  toolbar!.replaceChildren(
    q.wrap,
    state.wrap,
    method.wrap,
    tid.wrap,
    button(text('Rechercher', 'Search'), () => load(1)),
  );
  if (has('finance.configure'))
    toolbar!.append(
      button(text('Configuration financière', 'Financial configuration'), configEditor),
    );
  if (has('finance.manage'))
    toolbar!.append(
      button(text('Actualiser les obligations', 'Refresh obligations'), async () => {
        await api('refresh', { editionId });
        await load(1);
      }),
    );
  let current: any;
  async function load(page: number) {
    const filters = {
      q: q.input.value,
      state: state.input.value,
      method: method.input.value || undefined,
      tournamentId: tid.input.value || undefined,
    };
    current = await api('list', { editionId, ...filters, page });
    content!.replaceChildren();
    const stats = card(text('Attendu et encaissé', 'Expected and received'));
    for (const [k, fr, en] of [
      ['dueCents', 'Dû', 'Due'],
      ['receivedCents', 'Encaissé', 'Received'],
      ['refundedCents', 'Remboursé exécuté', 'Executed refunds'],
      ['netReceivedCents', 'Recettes nettes', 'Net receipts'],
      ['balanceCents', 'Restant dû', 'Outstanding'],
      ['overpaidCents', 'Trop-perçus', 'Overpaid'],
      ['unallocatedCents', 'Non rapproché', 'Unallocated'],
    ])
      stats.append(el('p', text(fr, en) + ' : ' + money(current.stats[k])));
    for (const [method, amount] of Object.entries(current.stats.byMethod))
      stats.append(el('p', method + ' : ' + money(Number(amount))));
    for (const [day, amount] of Object.entries(current.stats.timeline))
      stats.append(el('p', day + ' : ' + money(Number(amount))));
    for (const [k, fr, en] of [
      ['paid', 'Participants payés', 'Paid participants'],
      ['partial', 'Participants partiellement payés', 'Partially paid participants'],
      ['waivers', 'Gratuités accordées', 'Waivers granted'],
    ])
      stats.append(el('p', text(fr, en) + ' : ' + current.stats[k]));
    stats.append(
      el(
        'p',
        text(
          'Entrées seules (avant ajustements manuels)',
          'General admission (before manual adjustments)',
        ) +
          ' : ' +
          money(current.stats.breakdown.general),
      ),
      el(
        'p',
        text('Tournois (avant ajustements manuels)', 'Tournaments (before manual adjustments)') +
          ' : ' +
          money(current.stats.breakdown.tournaments),
      ),
    );
    content!.append(stats);
    for (const r of current.rows) {
      const c = card(r.firstName + ' ' + r.lastName);
      c.append(
        el('p', r.order.reference),
        el('p', financeLabel(lang, r.state)),
        el('p', money(r.balanceCents, r.order.currency)),
        button(text('Voir le dossier financier', 'View financial details'), () =>
          showOrder(r.order.id),
        ),
      );
      content!.append(c);
    }
    if (!current.rows.length)
      content!.append(
        el('p', text('Aucun dossier dans ce périmètre.', 'No financial records in this scope.')),
      );
    const pagination = el('div');
    if (page > 1) pagination.append(button(text('Précédent', 'Previous'), () => load(page - 1)));
    if (page * 25 < current.total)
      pagination.append(button(text('Suivant', 'Next'), () => load(page + 1)));
    content!.append(pagination);
    if (has('finance.manage')) {
      const received = form(
        text('Enregistrer un encaissement effectif', 'Record funds actually received'),
        [
          F('amountCents', text('Montant en centimes', 'Amount in cents'), 'number'),
          C('method', text('Moyen', 'Method'), ['bank', 'cash']),
          F(
            'reference',
            text(
              'Référence unique de l’encaissement / ligne bancaire',
              'Unique receipt / bank statement reference',
            ),
          ),
          F('reason', text('Justification', 'Reason')),
        ],
        text('Confirmer l’encaissement', 'Confirm receipt'),
        async (d) => {
          const t = await api('receive', { ...d, editionId, receivedAt: new Date().toISOString() });
          if (feedback)
            feedback.textContent = text('Transaction créée : ', 'Transaction created: ') + t.id;
          await load(page);
        },
      );
      content!.append(received);
      for (const t of current.unmatched)
        content!.append(
          el(
            'p',
            text('Non rapproché : ', 'Unallocated: ') +
              t.id +
              ' · ' +
              t.reference +
              ' · ' +
              money(t.unallocatedCents, t.currency),
          ),
        );
      content!.append(
        form(
          text(
            'Corriger un encaissement par compensation',
            'Reverse a receipt with a compensating transaction',
          ),
          [
            F('id', text('UUID de transaction', 'Transaction UUID')),
            F('reason', text('Justification', 'Reason')),
          ],
          text('Enregistrer la compensation', 'Record reversal'),
          async (d) => {
            await api('reverse', { ...d, editionId });
            await load(page);
          },
        ),
      );
    }
    if (has('finance.read')) {
      const history = card(text('Historique des encaissements', 'Receipt history'));
      for (const t of current.transactions)
        history.append(
          el(
            'p',
            t.id +
              ' · ' +
              t.reference +
              ' · ' +
              money(t.amountCents, t.currency) +
              ' · ' +
              financeLabel(lang, t.method) +
              ' · ' +
              new Date(t.receivedAt).toLocaleString(lang),
          ),
          el('p', t.reason),
        );
      content!.append(history);
    }
    if (has('finance.refund'))
      for (const r of current.refunds) {
        const c = card(text('Remboursement', 'Refund') + ' · ' + r.id);
        c.append(
          el('p', financeLabel(lang, r.state) + ' · ' + money(r.amountCents)),
          form(
            text('Décision sans virement automatique', 'Decision without automatic bank transfer'),
            [
              C('action', text('Action', 'Action'), ['approve', 'reject', 'execute']),
              F(
                'reason',
                text('Justification / référence d’exécution', 'Reason / execution reference'),
              ),
            ],
            text('Confirmer', 'Confirm'),
            async (d) => {
              await api('refund-decision', { ...d, editionId, id: r.id });
              await load(page);
            },
          ),
        );
        content!.append(c);
      }
    if (has('finance.export')) {
      const columns = [
        'reference',
        'firstName',
        'lastName',
        'state',
        'dueCents',
        'paidCents',
        'refundedCents',
        'balanceCents',
        'overpaidCents',
      ].map((c) =>
        F(c, financeLabel(lang, c), 'checkbox', ['reference', 'state', 'balanceCents'].includes(c)),
      );
      const f = form(
        text('Export CSV : choisir les colonnes', 'CSV export: choose columns'),
        columns,
        text('Télécharger le CSV', 'Download CSV'),
        async (d) => {
          const r = await fetch('/api/finance/export', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              editionId,
              ...filters,
              language: lang,
              columns: columns.filter((c) => d[c.key]).map((c) => c.key),
            }),
          });
          if (!r.ok) throw Error(financeLabel(lang, (await r.json()).code));
          download('GAME-finance.csv', await r.text(), 'text/csv;charset=utf-8');
        },
      );
      content!.append(f);
    }
  }
  await load(1);
}
let controls: { stop: () => void } | undefined;
async function checkin() {
  content!.replaceChildren();
  const c = card(text('Scanner ou rechercher', 'Scan or search')),
    video = el('video');
  video.setAttribute('playsinline', '');
  video.muted = true;
  video.hidden = true;
  video.width = 320;
  video.style.maxWidth = '100%';
  const token = F(
    'ticket',
    text('Référence du billet ou jeton QR', 'Ticket reference or QR token'),
  );
  const inspect = async () => {
    controls?.stop();
    video.hidden = true;
    const result = await api('inspect', { editionId, ticket: token.input.value });
    renderInspection(result, token.input.value);
  };
  c.append(
    token.wrap,
    button(
      text('Vérifier sans enregistrer de présence', 'Check without recording arrival'),
      inspect,
    ),
    button(text('Démarrer la caméra', 'Start camera'), async () => {
      try {
        controls?.stop();
        video.hidden = false;
        const { BrowserQRCodeReader } = await import('@zxing/browser');
        const reader = new BrowserQRCodeReader();
        controls = await reader.decodeFromVideoDevice(undefined, video, (result) => {
          if (result) {
            token.input.value = result.getText();
            controls?.stop();
            void perform(inspect);
          }
        });
      } catch {
        video.hidden = true;
        throw Error(
          text(
            'Caméra indisponible. Autorisez l’accès ou utilisez une référence manuelle.',
            'Camera unavailable. Allow access or use a manual reference.',
          ),
        );
      }
    }),
    button(text('Arrêter la caméra', 'Stop camera'), () => {
      controls?.stop();
      video.hidden = true;
    }),
    video,
  );
  const search = F('q', text('Rechercher par nom ou pseudo', 'Search by name or nickname'));
  c.append(
    search.wrap,
    button(text('Rechercher', 'Search'), async () => {
      const data = await api('search', { editionId, q: search.input.value });
      detail!.replaceChildren();
      for (const r of data.rows) {
        const item = card(r.firstName + ' ' + r.lastName + ' · ' + (r.nickname || ''));
        item.append(el('p', financeLabel(lang, r.eligibility.code)));
        if (r.ticket)
          item.append(
            button(text('Vérifier le billet', 'Check ticket'), async () => {
              token.input.value = r.ticket;
              await inspect();
            }),
          );
        detail!.append(item);
      }
    }),
  );
  content!.append(c);
}
function renderInspection(r: any, token: string) {
  const c = card(r.person.firstName + ' ' + r.person.lastName + ' · ' + (r.person.nickname || ''));
  c.append(
    el('p', r.reference),
    el('p', financeLabel(lang, r.eligibility.code)),
    el(
      'p',
      r.arrived
        ? text('Participant déjà enregistré', 'Participant already checked in')
        : text('Aucune présence enregistrée', 'No arrival recorded'),
    ),
  );
  if (r.last) c.append(el('p', new Date(r.last.createdAt).toLocaleString(lang)));
  if (r.eligibility.allowed && !r.arrived)
    c.append(
      button(text('Enregistrer explicitement l’arrivée', 'Explicitly record arrival'), async () => {
        await api('check-in', {
          editionId,
          ticket: token,
          action: 'arrive',
          method: token.startsWith('T-') ? 'reference' : 'qr',
          reason: '',
          idempotencyKey: crypto.randomUUID(),
        });
        renderInspection(await api('inspect', { editionId, ticket: token }), token);
      }),
    );
  if (has('checkin.manage') && r.arrived)
    c.append(
      form(
        text('Correction motivée / sortie autorisée', 'Justified correction / permitted exit'),
        [
          C('action', text('Action', 'Action'), ['undo', 'exit']),
          F('reason', text('Justification', 'Reason')),
        ],
        text('Enregistrer', 'Record'),
        async (d) => {
          await api('check-in', { ...d, editionId, ticket: token, method: 'correction' });
          renderInspection(await api('inspect', { editionId, ticket: token }), token);
        },
      ),
    );
  detail!.replaceChildren(c);
}
async function statistics() {
  const choices = (context.tournaments || []).filter((t: any) => t.editionId === editionId),
    select = choice(text('Tournoi', 'Tournament'), [
      { value: '', label: text('Édition complète (si autorisé)', 'Whole edition (if authorized)') },
      ...choices.map((t: any) => ({ value: t.id, label: t.name })),
    ]);
  toolbar!.replaceChildren(select.wrap, button(text('Actualiser', 'Refresh'), load));
  async function load() {
    const r = await api('statistics', {
      editionId,
      ...(select.input.value ? { tournamentId: select.input.value } : {}),
    });
    const c = card(text('Personnes uniques et présences', 'Unique participants and attendance'));
    for (const [k, fr, en] of [
      ['uniqueParticipants', 'Personnes uniques', 'Unique participants'],
      ['accepted', 'Inscriptions acceptées', 'Accepted registrations'],
      ['financiallyEligible', 'Financièrement en règle', 'Financially eligible'],
      ['tickets', 'Billets valides', 'Valid tickets'],
      ['arrived', 'Arrivés', 'Arrived'],
      ['expectedAbsent', 'Attendus absents', 'Expected but absent'],
      ['teamEntries', 'Équipes acceptées', 'Accepted teams'],
      ['completeTeamEntries', 'Équipes complètes', 'Complete teams'],
      ['tournamentEntries', 'Inscriptions tournois', 'Tournament entries'],
    ])
      if (r[k] !== undefined) c.append(el('p', text(fr, en) + ' : ' + r[k]));
    for (const [day, count] of Object.entries(r.arrivalsByDay || {}))
      c.append(el('p', text('Premières arrivées', 'First arrivals') + ' · ' + day + ' : ' + count));
    for (const p of r.people)
      c.append(
        el(
          'p',
          p.firstName +
            ' ' +
            p.lastName +
            ' · ' +
            (p.nickname || '') +
            ' · ' +
            (p.arrived ? text('Arrivé', 'Arrived') : text('Absent', 'Absent')) +
            ' · ' +
            (p.financiallyEligible
              ? text('En règle', 'Eligible')
              : text('À vérifier', 'Review needed')),
        ),
      );
    const columns = [
      'firstName',
      'lastName',
      'nickname',
      'accepted',
      'financiallyEligible',
      'arrived',
    ].map((key) =>
      F(key, financeLabel(lang, key), 'checkbox', ['nickname', 'arrived'].includes(key)),
    );
    c.append(
      form(
        text('Export minimal des présences', 'Minimal attendance export'),
        columns,
        text('Télécharger le CSV', 'Download CSV'),
        async (data) => {
          const response = await fetch('/api/finance/operations-export', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              editionId,
              tournamentId: select.input.value || undefined,
              language: lang,
              columns: columns.filter((c) => data[c.key]).map((c) => c.key),
            }),
          });
          if (!response.ok) throw Error(financeLabel(lang, (await response.json()).code));
          download('GAME-attendance.csv', await response.text(), 'text/csv;charset=utf-8');
        },
      ),
    );
    content!.replaceChildren(c);
  }
  if (choices.length && !has('checkin.read') && !has('finance.read') && !has('edition.manage'))
    select.input.value = choices[0].id;
  await load();
}
async function init() {
  if (!root) return;
  const gates = await api('status');
  if (feedback && !gates.payments && !gates.tickets && !gates.checkin)
    feedback.textContent = text(
      'Paiements, émission de billets et check-in désactivés par l’exploitant.',
      'Payments, ticket issuance and check-in disabled by the operator.',
    );
  if (mode !== 'account') {
    const r = await fetch('/api/cms/workspace');
    context = await r.json();
    if (!r.ok) throw Error(financeLabel(lang, 'FORBIDDEN'));
    if (mode === 'finance') await finance();
    else if (mode === 'checkin') await checkin();
    else await statistics();
  } else await account();
}
window.addEventListener('pagehide', () => controls?.stop());
void init().catch((e) => {
  if (feedback) feedback.textContent = e.message;
});
