# Tables: loans

The tables of loans and their foreign keys, written from the Drizzle
schema by `npm run diagrams` in `server/`. [The index](README.md) says
how to read the diagram.

```mermaid
erDiagram
  borrowed_record_day_moves {
    uuid id PK
    uuid borrowed_record_id FK
    date from_day
    date to_day
    text reason
    uuid moved_by FK
    timestamptz created_at
  }
  borrowed_record_lines {
    uuid id PK
    uuid borrowed_record_id FK
    uuid variant_id FK
    text sku
    text description
    text lot_or_serial
    uuid location_id FK
    numeric(18,4) quantity
  }
  borrowed_record_settlement_lines {
    uuid id PK
    uuid settlement_id FK
    uuid borrowed_record_line_id FK
    numeric(18,4) quantity
  }
  borrowed_record_settlements {
    uuid id PK
    uuid borrowed_record_id FK
    text outcome
    text what_happened
    date owner_told_on
    uuid recorded_by FK
    timestamptz created_at
    timestamptz undone_at
    uuid undone_by FK
    text undo_reason
  }
  borrowed_records {
    uuid id PK
    text number
    uuid partner_id FK
    text purpose
    text contact
    date give_back_by
    text their_reference
    text condition_on_arrival
    text note
    text status
    uuid created_by FK
    timestamptz cancelled_at
    uuid cancelled_by FK
    text cancel_reason
    timestamptz late_notified_at
    timestamptz created_at
    timestamptz updated_at
  }
  lent_record_close_lots {
    uuid id PK
    uuid close_id FK
    uuid lent_record_line_id FK
    uuid lot_id FK
    text outcome
    text note
    uuid movement_id FK
    numeric(18,4) quantity
  }
  lent_record_closes {
    uuid id PK
    uuid lent_record_id FK
    uuid closed_by FK
    timestamptz created_at
    timestamptz undone_at
    uuid undone_by FK
    text undo_reason
  }
  lent_record_day_moves {
    uuid id PK
    uuid lent_record_id FK
    date from_day
    date to_day
    text reason
    uuid sale_id FK
    uuid moved_by FK
    timestamptz created_at
  }
  lent_record_lines {
    uuid id PK
    uuid lent_record_id FK
    uuid variant_id FK
    text sku
    numeric(18,4) quantity
    uuid asked_lot_id FK
  }
  lent_record_lots {
    uuid id PK
    uuid lent_record_line_id FK
    uuid lot_id FK
    uuid movement_id FK
    numeric(18,4) quantity
  }
  lent_record_sale_lots {
    uuid id PK
    uuid sale_id FK
    uuid lent_record_line_id FK
    uuid lot_id FK
    uuid movement_id FK
    numeric(18,4) quantity
  }
  lent_record_sales {
    uuid id PK
    uuid lent_record_id FK
    uuid order_id FK
    uuid shipment_id FK
    text report_number
    date sold_through
    uuid reported_by FK
    timestamptz created_at
  }
  lent_record_take_back_lots {
    uuid id PK
    uuid take_back_id FK
    uuid lent_record_line_id FK
    uuid lot_id FK
    text condition
    text note
    uuid movement_id FK
    numeric(18,4) quantity
  }
  lent_record_take_backs {
    uuid id PK
    uuid lent_record_id FK
    uuid taken_by FK
    timestamptz created_at
    timestamptz undone_at
    uuid undone_by FK
    text undo_reason
  }
  lent_record_undone_hand_overs {
    uuid id PK
    uuid lent_record_id FK
    timestamptz handed_over_at
    uuid handed_over_by FK
    text received_by
    timestamptz undone_at
    uuid undone_by FK
    text undo_reason
  }
  lent_records {
    uuid id PK
    text number
    text kind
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
    uuid from_location_id FK
    timestamptz handed_over_at
    uuid handed_over_by FK
    text received_by
    integer hand_over_min_days_left
    uuid asked_location_id FK
    timestamptz late_notified_at
    timestamptz created_at
    timestamptz updated_at
  }
  borrowed_record_day_moves }o--|| borrowed_records : "borrowed_record_id"
  borrowed_record_day_moves }o--|| users : "moved_by"
  borrowed_record_lines }o--|| borrowed_records : "borrowed_record_id"
  borrowed_record_lines }o--o| product_variants : "variant_id"
  borrowed_record_lines }o--|| locations : "location_id"
  borrowed_record_settlement_lines }o--|| borrowed_record_settlements : "settlement_id"
  borrowed_record_settlement_lines }o--|| borrowed_record_lines : "borrowed_record_line_id"
  borrowed_record_settlements }o--|| borrowed_records : "borrowed_record_id"
  borrowed_record_settlements }o--|| users : "recorded_by"
  borrowed_record_settlements }o--o| users : "undone_by"
  borrowed_records }o--|| partners : "partner_id"
  borrowed_records }o--|| users : "created_by"
  borrowed_records }o--o| users : "cancelled_by"
  lent_record_close_lots }o--|| lent_record_closes : "close_id"
  lent_record_close_lots }o--|| lent_record_lines : "lent_record_line_id"
  lent_record_close_lots }o--o| lots : "lot_id"
  lent_record_close_lots }o--|| stock_movements : "movement_id"
  lent_record_closes }o--|| lent_records : "lent_record_id"
  lent_record_closes }o--|| users : "closed_by"
  lent_record_closes }o--o| users : "undone_by"
  lent_record_day_moves }o--|| lent_records : "lent_record_id"
  lent_record_day_moves }o--o| lent_record_sales : "sale_id"
  lent_record_day_moves }o--|| users : "moved_by"
  lent_record_lines }o--|| lent_records : "lent_record_id"
  lent_record_lines }o--|| product_variants : "variant_id"
  lent_record_lines }o--o| lots : "asked_lot_id"
  lent_record_lots }o--|| lent_record_lines : "lent_record_line_id"
  lent_record_lots }o--o| lots : "lot_id"
  lent_record_lots }o--|| stock_movements : "movement_id"
  lent_record_sale_lots }o--|| lent_record_sales : "sale_id"
  lent_record_sale_lots }o--|| lent_record_lines : "lent_record_line_id"
  lent_record_sale_lots }o--o| lots : "lot_id"
  lent_record_sale_lots }o--|| stock_movements : "movement_id"
  lent_record_sales }o--|| lent_records : "lent_record_id"
  lent_record_sales }o--|| orders : "order_id"
  lent_record_sales }o--|| shipments : "shipment_id"
  lent_record_sales }o--|| users : "reported_by"
  lent_record_take_back_lots }o--|| lent_record_take_backs : "take_back_id"
  lent_record_take_back_lots }o--|| lent_record_lines : "lent_record_line_id"
  lent_record_take_back_lots }o--o| lots : "lot_id"
  lent_record_take_back_lots }o--|| stock_movements : "movement_id"
  lent_record_take_backs }o--|| lent_records : "lent_record_id"
  lent_record_take_backs }o--|| users : "taken_by"
  lent_record_take_backs }o--o| users : "undone_by"
  lent_record_undone_hand_overs }o--|| lent_records : "lent_record_id"
  lent_record_undone_hand_overs }o--|| users : "handed_over_by"
  lent_record_undone_hand_overs }o--|| users : "undone_by"
  lent_records }o--o| partners : "partner_id"
  lent_records }o--|| users : "created_by"
  lent_records }o--o| users : "cancelled_by"
  lent_records }o--o| locations : "from_location_id"
  lent_records }o--o| users : "handed_over_by"
  lent_records }o--o| locations : "asked_location_id"
```

From other areas, drawn bare:

- [locations](locations.md): `locations`
- [orders](orders.md): `orders`, `shipments`
- [partners](partners.md): `partners`
- [products](products.md): `product_variants`
- [stock](stock.md): `lots`, `stock_movements`
- [users](users.md): `users`
