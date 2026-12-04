# Tables: supplier-returns

The tables of supplier-returns and their foreign keys, written from the Drizzle
schema by `npm run diagrams` in `server/`. [The index](README.md) says
how to read the diagram.

```mermaid
erDiagram
  supplier_return_credits {
    uuid id PK
    uuid supplier_return_id FK
    char(3) currency
    text kind
    text reference
    date credit_date
    numeric(18,4) amount
    text note
    timestamptz created_at
  }
  supplier_return_lines {
    uuid id PK
    uuid supplier_return_id FK
    uuid order_line_id FK
    uuid variant_id FK
    text sku
    numeric(18,4) quantity
    text reason
    text answer_wanted
    text answer
    numeric(18,4) unit_price
    char(3) currency
  }
  supplier_return_lots {
    uuid id PK
    uuid supplier_return_line_id FK
    uuid lot_id FK
    numeric(18,4) quantity
  }
  supplier_returns {
    uuid id PK
    text number
    uuid partner_id FK
    uuid order_id FK
    text supplier_return_number
    text status
    text note
    uuid created_by FK
    timestamptz closed_at
    uuid closed_by FK
    timestamptz cancelled_at
    uuid cancelled_by FK
    text carrier
    text tracking_number
    text collected_by
    timestamptz shipped_at
    uuid shipped_by FK
    timestamptz undone_at
    uuid undone_by FK
    text undo_reason
    timestamptz created_at
    timestamptz updated_at
  }
  supplier_return_credits }o--|| supplier_returns : "supplier_return_id"
  supplier_return_lines }o--|| supplier_returns : "supplier_return_id"
  supplier_return_lines }o--o| order_lines : "order_line_id"
  supplier_return_lines }o--|| product_variants : "variant_id"
  supplier_return_lots }o--|| supplier_return_lines : "supplier_return_line_id"
  supplier_return_lots }o--|| lots : "lot_id"
  supplier_returns }o--|| partners : "partner_id"
  supplier_returns }o--o| orders : "order_id"
  supplier_returns }o--|| users : "created_by"
  supplier_returns }o--o| users : "closed_by"
  supplier_returns }o--o| users : "cancelled_by"
  supplier_returns }o--o| users : "shipped_by"
  supplier_returns }o--o| users : "undone_by"
```

From other areas, drawn bare:

- [orders](orders.md): `order_lines`, `orders`
- [partners](partners.md): `partners`
- [products](products.md): `product_variants`
- [stock](stock.md): `lots`
- [users](users.md): `users`
