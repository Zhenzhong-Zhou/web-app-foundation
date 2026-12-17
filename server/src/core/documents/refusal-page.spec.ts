import type { ErrorBody } from '../../common/filters/all-exceptions.filter';
import { type Refusal, refusalPage } from './refusal-page';

const APP = 'https://app.example.com';
const ORDER = '3f2c1d7e-0000-4000-8000-000000000001';
const ITEM = '3f2c1d7e-0000-4000-8000-000000000002';

function page(body: Partial<ErrorBody>, refusal: Partial<Refusal> = {}) {
  return refusalPage({
    body: {
      statusCode: 409,
      error: 'CONFLICT',
      message: 'Refused.',
      path: `/v1/orders/${ORDER}/pdf`,
      timestamp: '2026-11-10T19:00:00.000Z',
      requestId: 'req-1',
      ...body,
    },
    locale: 'en',
    page: '/orders/:id',
    back: `/orders/${ORDER}`,
    app: APP,
    ...refusal,
  });
}

/** The page's links, as `label -> address`, in the order they stand. */
function links(html: string): string[] {
  return [...html.matchAll(/<a[^>]* href="([^"]*)">([^<]*)<\/a>/g)].map(
    ([, href, label]) => `${label} -> ${href}`,
  );
}

describe('the refused document’s page (ADR-071, amended)', () => {
  // A code or a name is typed text, and the message quotes it.
  it('escapes the message, which can hold typed text', () => {
    const html = page({
      message:
        'Scoop (<b>SC</b>&"1\'<script>alert(1)</script>) has no 简体中文 name.',
    });

    expect(html).toContain(
      '<p class="message">Scoop (&lt;b&gt;SC&lt;/b&gt;&amp;&quot;1&#39;&lt;script&gt;alert(1)&lt;/script&gt;) has no 简体中文 name.</p>',
    );
    expect(html).not.toContain('<b>');
    expect(html).not.toMatch(/<script/i);
  });

  it('escapes a link’s address', () => {
    const html = page({}, { back: '/orders/"><b>x</b>' });

    expect(html).toContain('href="https://app.example.com/orders/&quot;&gt;');
    expect(html).not.toContain('<b>');
  });

  it('links the item first where the name is missing, then back to the order', () => {
    const html = page({
      code: 'item_name_missing',
      details: { productId: ITEM },
    });

    expect(links(html)).toEqual([
      `Open the item -> ${APP}/items/${ITEM}`,
      `Back to the order -> ${APP}/orders/${ORDER}`,
    ]);
    expect(html).toContain(`<a class="main" href="${APP}/items/${ITEM}">`);
  });

  it('offers the way back alone for any other refusal', () => {
    expect(links(page({}))).toEqual([
      `Back to the order -> ${APP}/orders/${ORDER}`,
    ]);
  });

  it('reads Sign in after a 401, to the same page', () => {
    const html = page({ statusCode: 401, message: 'Authentication required' });

    expect(html).toContain('<h1>You’re signed out</h1>');
    expect(links(html)).toEqual([`Sign in -> ${APP}/orders/${ORDER}`]);
  });

  it('names the document a 404 is about, in the app’s words', () => {
    const html = page(
      { statusCode: 404 },
      { page: '/credit-notes/:id', back: `/credit-notes/${ORDER}` },
    );

    expect(html).toContain('<h1>This credit note doesn’t exist</h1>');
    expect(links(html)).toEqual([
      `Back to the credit note -> ${APP}/credit-notes/${ORDER}`,
    ]);
  });

  // Two kinds of return, each by its own name (ADR-098), and a lent and a
  // borrowed record (ADR-099, review 15, K13), in each language.
  it('names a return authorization and a supplier return apart, and a lent and a borrowed record', () => {
    const titleOf = (
      page:
        | '/return-authorizations/:id'
        | '/supplier-returns/:id'
        | '/lent-records/:id'
        | '/borrowed-records/:id',
      locale: 'en' | 'fr-CA' | 'zh-Hans',
    ) =>
      /<h1>([^<]*)<\/h1>/.exec(
        refusalPage({
          body: {
            statusCode: 404,
            error: 'NOT_FOUND',
            message: 'Not found',
            path: '/v1/x',
            timestamp: '2026-12-04T19:00:00.000Z',
            requestId: 'req-1',
          },
          locale,
          page,
          back: `/x/${ORDER}`,
          app: APP,
        }),
      )?.[1];

    expect(titleOf('/return-authorizations/:id', 'en')).toBe(
      'This return authorization doesn’t exist',
    );
    expect(titleOf('/supplier-returns/:id', 'en')).toBe(
      'This supplier return doesn’t exist',
    );
    expect(titleOf('/return-authorizations/:id', 'fr-CA')).toBe(
      'Cette autorisation de retour n’existe pas',
    );
    expect(titleOf('/supplier-returns/:id', 'fr-CA')).toBe(
      'Ce retour au fournisseur n’existe pas',
    );
    expect(titleOf('/return-authorizations/:id', 'zh-Hans')).toBe(
      '此退货授权不存在',
    );
    expect(titleOf('/supplier-returns/:id', 'zh-Hans')).toBe(
      '此供应商退货不存在',
    );
    // A lent record of either kind: nobody knows which (CS47a; Ⓗ).
    expect(titleOf('/lent-records/:id', 'en')).toBe(
      'This record doesn’t exist',
    );
    expect(titleOf('/borrowed-records/:id', 'en')).toBe(
      'This borrowed record doesn’t exist',
    );
    expect(titleOf('/lent-records/:id', 'fr-CA')).toBe('Ce bon n’existe pas');
    expect(titleOf('/borrowed-records/:id', 'fr-CA')).toBe(
      'Ce bon d’emprunt n’existe pas',
    );
    expect(titleOf('/lent-records/:id', 'zh-Hans')).toBe('该单据不存在');
    expect(titleOf('/borrowed-records/:id', 'zh-Hans')).toBe('此借入单不存在');
  });

  // CS47a: a lent record's way back says its kind once the route has
  // read the record, and the record's own word where nobody knows it.
  it('words a lent record’s way back by its kind where the route read it, and as a record where not (CS47a)', () => {
    const back = (
      documentKind: string | undefined,
      locale: Refusal['locale'],
    ) =>
      links(
        page(
          { statusCode: 500 },
          {
            page: '/lent-records/:id',
            back: '/lent-records/r-1',
            documentKind,
            locale,
          },
        ),
      );

    expect(back('consignment', 'en')).toEqual([
      'Back to the consignment record -> https://app.example.com/lent-records/r-1',
    ]);
    expect(back('loan', 'en')).toEqual([
      'Back to the lent record -> https://app.example.com/lent-records/r-1',
    ]);
    expect(back(undefined, 'en')).toEqual([
      'Back to the record -> https://app.example.com/lent-records/r-1',
    ]);
    expect(back('consignment', 'zh-Hans')[0]).toMatch(/^返回寄售单 /);
    expect(back(undefined, 'zh-Hans')[0]).toMatch(/^返回单据 /);
    expect(back('consignment', 'fr-CA')[0]).toMatch(
      /^Retour au bon de consignation /,
    );
  });

  it('shows a failure’s reference, and says what to do rather than its message', () => {
    const html = page({
      statusCode: 500,
      message: 'An issued invoice is missing its address',
    });

    expect(html).toContain('<h1>Something went wrong</h1>');
    expect(html).not.toContain('missing its address');
    expect(html).toContain(
      '<p class="reference">Reference: <code>req-1</code></p>',
    );
  });

  it('shows no reference for a refusal', () => {
    expect(page({})).not.toContain('Reference');
  });

  it('is in the language asked for, its lang attribute too', () => {
    const html = page(
      { code: 'item_name_missing', details: { productId: ITEM } },
      { locale: 'zh-Hans' },
    );

    expect(html).toContain('<html lang="zh-Hans">');
    expect(html).toContain('<h1>无法生成此 PDF</h1>');
    expect(links(html)).toEqual([
      `打开物品 -> ${APP}/items/${ITEM}`,
      `返回订单 -> ${APP}/orders/${ORDER}`,
    ]);
  });

  it('holds no script, and one heading', () => {
    const html = page({ statusCode: 500 });

    expect(html).not.toMatch(/<script/i);
    expect(html.match(/<h1>/g)).toHaveLength(1);
  });
});
