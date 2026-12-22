# Tables: stock

The tables of stock and their foreign keys, written from the Drizzle
schema by `npm run diagrams` in `server/`. [The index](README.md) says
how to read the diagram.

```mermaid
erDiagram
  code_fact_fills {
    integer rule_version
    timestamptz started_at
    timestamptz filled_at
  }
  code_facts {
    uuid variant_id PK, FK
    boolean listed
    numeric(18,4) usable
    numeric(18,4) coming
    numeric(18,4) still_needed
    numeric(18,4) position
    text status
    date expires_on_hand
    boolean waits_for_cost
    date true_through
    integer rule_version
  }
  count_sheet_lines {
    uuid id PK
    uuid count_sheet_id FK
    uuid location_id FK
    uuid variant_id FK
    uuid lot_id FK
    text unit_of_measure
    numeric(18,4) book_quantity
    timestamptz book_read_at
    boolean to_count
    numeric(18,4) counted_quantity
    uuid counted_by FK
    timestamptz counted_at
    boolean counted_again
    numeric(18,4) first_counted_quantity
    text why
    text why_note
    uuid movement_id FK
  }
  count_sheets {
    uuid id PK
    text number
    uuid location_id FK
    text status
    uuid created_by FK
    timestamptz finished_at
    uuid finished_by FK
    timestamptz submitted_at
    uuid submitted_by FK
    timestamptz cancelled_at
    uuid cancelled_by FK
    timestamptz created_at
    timestamptz updated_at
  }
  lot_former_codes {
    uuid id PK
    uuid lot_id FK
    text code
    timestamptz changed_at
    uuid changed_by FK
    text reason
  }
  lots {
    uuid id PK
    uuid variant_id FK
    text code
    text supplier_lot
    date expires_at
    text expiry
    timestamptz received_at
    boolean is_assigned
    text note
    timestamptz created_at
    timestamptz updated_at
  }
  reorder_points {
    uuid id PK
    uuid variant_id FK
    text source
    numeric(18,4) reorder_point
    text rule
    numeric(18,4) fixed_quantity
    numeric(18,4) maximum_quantity
    timestamptz low_notified_at
    timestamptz created_at
    timestamptz updated_at
  }
  stock_levels {
    uuid id PK
    uuid variant_id FK
    uuid location_id FK
    uuid lot_id FK
    numeric(18,4) quantity
    timestamptz created_at
    timestamptz updated_at
  }
  stock_movements {
    uuid id PK
    uuid variant_id FK
    text sku
    uuid lot_id FK
    uuid to_lot_id FK
    uuid from_location_id FK
    uuid to_location_id FK
    numeric(18,4) quantity
    text reason
    text reason_detail
    text reference_type
    uuid reference_id
    text note
    uuid reverses_movement_id FK
    uuid actor_id FK
    timestamptz created_at
  }
  stock_valuations {
    uuid id PK
    uuid variant_id FK
    uuid lot_id FK
    text kind
    uuid movement_id FK
    numeric(18,4) quantity
    numeric(18,6) value
    numeric(18,4) unit_price
    char(3) currency
    numeric(18,8) exchange_rate
    boolean needs_cost
    text reference_type
    uuid reference_id
    text note
    uuid actor_id FK
    timestamptz created_at
  }
  valuation_pools {
    uuid id PK
    uuid variant_id FK
    uuid lot_id FK
    numeric(18,4) quantity
    numeric(18,6) value
    timestamptz created_at
    timestamptz updated_at
  }
  waiting_pools {
    uuid id PK
    uuid variant_id FK
    uuid lot_id FK
    integer waiting
    integer rule_version
  }
  code_facts }o--|| product_variants : "variant_id"
  count_sheet_lines }o--|| count_sheets : "count_sheet_id"
  count_sheet_lines }o--|| locations : "location_id"
  count_sheet_lines }o--|| product_variants : "variant_id"
  count_sheet_lines }o--o| lots : "lot_id"
  count_sheet_lines }o--o| users : "counted_by"
  count_sheet_lines }o--o| stock_movements : "movement_id"
  count_sheets }o--|| locations : "location_id"
  count_sheets }o--|| users : "created_by"
  count_sheets }o--o| users : "finished_by"
  count_sheets }o--o| users : "submitted_by"
  count_sheets }o--o| users : "cancelled_by"
  lot_former_codes }o--|| lots : "lot_id"
  lot_former_codes }o--|| users : "changed_by"
  lots }o--|| product_variants : "variant_id"
  reorder_points }o--|| product_variants : "variant_id"
  stock_levels }o--|| product_variants : "variant_id"
  stock_levels }o--|| locations : "location_id"
  stock_levels }o--o| lots : "lot_id"
  stock_movements }o--|| product_variants : "variant_id"
  stock_movements }o--o| lots : "lot_id"
  stock_movements }o--o| lots : "to_lot_id"
  stock_movements }o--o| locations : "from_location_id"
  stock_movements }o--o| locations : "to_location_id"
  stock_movements }o--o| stock_movements : "reverses_movement_id"
  stock_movements }o--|| users : "actor_id"
  stock_valuations }o--|| product_variants : "variant_id"
  stock_valuations }o--o| lots : "lot_id"
  stock_valuations }o--o| stock_movements : "movement_id"
  stock_valuations }o--o| users : "actor_id"
  valuation_pools }o--|| product_variants : "variant_id"
  valuation_pools }o--o| lots : "lot_id"
  waiting_pools }o--|| product_variants : "variant_id"
  waiting_pools }o--o| lots : "lot_id"
```

From other areas, drawn bare:

- [locations](locations.md): `locations`
- [products](products.md): `product_variants`
- [users](users.md): `users`
