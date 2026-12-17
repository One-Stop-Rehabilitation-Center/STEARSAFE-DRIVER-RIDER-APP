# STEARSafe v2.13.0 — Business or personal trips + Food Safety Hub server

## Business or personal (restored from Jeanell's original build)
The booking screen asks "Is this trip business or personal?" and suggests an answer from the destination
(office/HQ → business; school, college/library, daycare/childcare, medical → those). The rider confirms or
changes it; company-group rides default to business; an optional business-purpose note. The purpose prints on the
receipt, and riders can download their business trips for the year as a CSV for taxes.

## STEARSafe Food Safety Hub (server side; the app is its own project: stearsafe-food-safety-hub)
- `/api/foodhub/*`: vendor listing, compliance numbers/expiry (no images), staff confirmation, menu + stock,
  open/location, annual renewal (Stripe), public placard page, prepaid orders, order status.
- New driver job type **food_delivery**: delivered orders become STEARSafe jobs (already paid); picking up and
  completing them updates the order and pays the vendor. Riders can't book it directly.
- Cleanup: unpaid food orders deleted after 24 h; customer name/address wiped 24 h after the order ends.

Tests: 106 unit tests; all 19 end-to-end groups pass (5 new Food Hub checks).
