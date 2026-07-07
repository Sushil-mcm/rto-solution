// Canonical plan catalog — single source of truth for the portal and any
// external marketing site that wants to render live pricing. Mirrors
// src/surfaces/signup/PlanPage.jsx so external integrations stay in sync when
// the prices change. Any update here lands on:
//   1. The portal's signup flow (when PlanPage.jsx is updated alongside)
//   2. GET /api/plans (used by marketing sites / iframes / docs)
export const YEARLY_DISCOUNT = 0.20;
export const yearlyPriceInr = (monthly) =>
  Math.round(monthly * 12 * (1 - YEARLY_DISCOUNT));

export const PLANS = [
  {
    id: 'scale',
    label: 'Scale',
    amount: 29999,
    yearlyAmount: 287999,    // explicit override — keeps the ₹…99 ending
    min: 3000,
    rate: 10,
    overage: 10,
    dids: 15,
    concurrent: 40,
    agents: 999,            // sentinel for "Unlimited"
    voiceStack: 'Realtime + premium voices',
    support: 'Dedicated + SLA',
    tag: null,
    sub: 'High-volume call centers.',
    perks: [
      'Unlimited AI voice agents',
      '3,000 included minutes',
      '₹10/min effective rate',
      'Inbound calling',
      'Per-second billing (no minute-rounding)',
      'Realtime + premium voices',
      'Call recording',
      'Real-time transcription',
      'Dedicated success manager + SLA',
    ],
  },
  {
    id: 'growth',
    label: 'Growth',
    amount: 8799,
    yearlyAmount: 84479,
    min: 800,
    rate: 11,
    overage: 11,
    dids: 3,
    concurrent: 12,
    agents: 10,
    voiceStack: 'Standard + premium voices',
    support: 'Priority',
    tag: 'MOST POPULAR',
    sub: 'Most teams start here.',
    perks: [
      '10 AI voice agents',
      '800 included minutes',
      '₹11/min effective rate',
      'Inbound calling',
      'Per-second billing (no minute-rounding)',
      'Standard + premium voices',
      'Call recording',
      'Real-time transcription',
      'Priority support',
    ],
  },
  {
    id: 'starter',
    label: 'Starter',
    amount: 2999,
    yearlyAmount: 28799,
    min: 250,
    rate: 12,
    overage: 12,
    dids: 1,
    concurrent: 3,
    agents: 2,
    voiceStack: 'Standard',
    support: 'Email',
    tag: null,
    sub: 'Pilot a single agent.',
    perks: [
      '2 AI voice agents',
      '250 included minutes',
      '₹12/min effective rate',
      'Inbound calling',
      'Per-second billing (no minute-rounding)',
      'Standard voice stack',
      'Call recording',
      'Real-time transcription',
      'Email support',
    ],
  },
];

// Decorate plans with yearly price so consumers don't have to compute it.
// If a plan defines an explicit `yearlyAmount` (e.g. for price-ladder reasons
// like keeping the ₹…99 ending) honor it; otherwise auto-derive.
export const withYearly = (plans) => plans.map((p) => {
  const yearly = typeof p.yearlyAmount === 'number'
    ? p.yearlyAmount
    : yearlyPriceInr(p.amount);
  return {
    ...p,
    yearlyAmount: yearly,
    yearlySavingsInr: p.amount * 12 - yearly,
  };
});
