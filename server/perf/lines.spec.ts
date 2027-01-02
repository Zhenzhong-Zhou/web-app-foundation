import { lineForVariant } from './lines';

describe('lineForVariant', () => {
  const sent = [
    { variantId: 'v-small', quantity: 18 },
    { variantId: 'v-large', quantity: 40 },
  ];

  it('gives each receipt its own line when the answer lists them in reverse', () => {
    const answered = [
      { id: 'line-large', variantId: 'v-large' },
      { id: 'line-small', variantId: 'v-small' },
    ];

    expect(
      sent.map(({ variantId }) => lineForVariant(answered, variantId).id),
    ).toEqual(['line-small', 'line-large']);
  });

  it('says so when the order has no line for the variant', () => {
    expect(() => lineForVariant([], 'v-missing')).toThrow(/v-missing/);
  });
});
