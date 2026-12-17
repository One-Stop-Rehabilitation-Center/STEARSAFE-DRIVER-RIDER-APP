# STEARSafe v2.9.4: cancellation policy

More lenient than Uber and Lyft. When a fee applies it is $5–$10: $5 + 20¢ per mile of the ride + 50¢ per mile the driver already drove toward the pickup, rounded to 50¢ (no-shows at least $7). All fees go to the driver and are never more than the fare.

| | STEARSafe | Uber (UberX) | Lyft |
|---|---|---|---|
| Free to cancel after a driver accepts | 5 minutes | 2 minutes | 30 seconds |
| Driver late | free if not arrived after 20 min | free if 5+ min late | – |
| Safety cancels | always free (safety team notified) | – | – |
| Driver waits before no-show | 10 minutes | 7 minutes | about 5 minutes |
| Per-minute wait fees | none | after 2 minutes | after 2 minutes |
| Cancel fee | $5–$10 by trip length and distance driven | varies (~$5) | ~$5 |
| No-show fee | $7–$10, same formula | varies | ~$5–$10 |

- Riders pick a reason and see the exact fee (often "free") before confirming; the rest is refunded automatically.
- Drivers get a "Rider didn't show" button that unlocks after 10 minutes at the pickup.
- Fees are paid to the driver through Stripe (held until payout setup is done).
- Policy: shared/trip/cancellation.ts. Terms section 7 updated.
