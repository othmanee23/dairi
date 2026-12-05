alter table public.products
  add column sort_order integer not null default 0;

with ranked_products as (
  select
    id,
    row_number() over (
      partition by collection_id, subcollection_id
      order by created_at desc, id
    ) - 1 as position
  from public.products
)
update public.products as product
set sort_order = ranked_products.position
from ranked_products
where ranked_products.id = product.id;

create index products_collection_subcollection_order
  on public.products (collection_id, subcollection_id, sort_order);
