# Tables: loans

The tables of loans and their foreign keys, written from the Drizzle
schema by `npm run diagrams` in `server/`. [The index](README.md) says
how to read the diagram.

```mermaid
erDiagram
  lent_record_lines {
    uuid id PK
    uuid lent_record_id FK
    uuid variant_id FK
    text sku
    numeric(18,4) quantity
  }
  lent_records {
    uuid id PK
    text number
    uuid partner_id FK
    text who_and_where
    text purpose
    text contact
    date expected_back
    text their_reference
    text note
    text status
    uuid created_by FK
    timestamptz cancelled_at
    uuid cancelled_by FK
    timestamptz created_at
    timestamptz updated_at
  }
  lent_record_lines }o--|| lent_records : "lent_record_id"
  lent_record_lines }o--|| product_variants : "variant_id"
  lent_records }o--o| partners : "partner_id"
  lent_records }o--|| users : "created_by"
  lent_records }o--o| users : "cancelled_by"
```

From other areas, drawn bare:

- [partners](partners.md): `partners`
- [products](products.md): `product_variants`
- [users](users.md): `users`
