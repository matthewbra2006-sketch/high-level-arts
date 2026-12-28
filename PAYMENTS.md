# Card payment inside the site

A buyer picks a painting, presses **Buy this piece**, and Stripe's payment form
opens inside the same page. Nothing sends them to a Stripe-hosted page, and the
site never touches a card number.

## How it works

- `js/checkout.js` opens the panel and asks the server for a checkout session.
- `api/checkout.js` reads the painting's price from the gallery record (never
  from the browser), creates a Stripe **Embedded Checkout** session, and returns
  only its client secret.
- `api/_lib/stripe.js` holds the calls to Stripe. The secret key lives in the
  Vercel environment and is never sent to a browser.
- `checkout/complete.html` is where Stripe returns the buyer. It asks
  `api/checkout-status.js` what Stripe says about the payment, so it never claims
  a payment it cannot see.
- If the keys are missing the site hides every Buy button: a priced painting
  shows "Ask about this piece" instead. Nothing breaks, nobody reaches a dead end.

## What the Stripe account needs (Bola's account, not Matthew's)

The money lands in the account holder's bank, so the account has to belong to the
business that sells the paintings: **High Level Arts Inc.**

Stripe requires, for a US business:

1. A US-registered business: legal name, entity type, EIN.
2. A real business address (no PO box) - the Torrance, California address.
3. A representative: legal name, date of birth, SSN or ITIN, home address.
4. A US bank account for payouts (routing and account number).
5. A support email, phone and the business website (https://high-level-arts.vercel.app).
6. Photo ID for the representative when Stripe asks for it.

Sign up at https://dashboard.stripe.com/register, then finish **Activate your
account** before any real card can be charged.

## What gets pasted in, and where

In the Stripe dashboard, **Developers → API keys**:

| Stripe shows | Copy it into Vercel as |
| --- | --- |
| Publishable key `pk_live_...` | `STRIPE_PUBLISHABLE_KEY` |
| Secret key `sk_live_...` (click Reveal) | `STRIPE_SECRET_KEY` |

In Vercel: the `high-level-arts` project → **Settings → Environment Variables** →
add both names for **Production** (add them for **Preview** too if the preview
should take payments), then **Redeploy**.

Never commit either key to the repository, and never paste the secret key into a
chat, an email or the admin panel.

Until the keys are in, `/admin` says "Card payment is not connected yet" and the
site shows no Buy buttons.

## Testing before going live

Use the **test** keys first (`pk_test_...`, `sk_test_...` from the same page, with
the dashboard in **Test mode**):

- Test card that succeeds: `4242 4242 4242 4242`, any future expiry, any CVC.
- Test card that is declined: `4000 0000 0000 0002`.
- With test keys `/admin` shows "Card payment is in test mode"; no real money moves.

## Prices

Prices are set per painting in `/admin`, in US dollars. The price in the gallery
record is the amount charged; the browser cannot change it. Stripe takes its fee
(2.9% + 30¢ per card charge in the US) out of each payment before payout.

## Shipping

The checkout collects a shipping address and a phone number, limited to the
United States and Canada. To widen it, edit `SHIP_TO` in `api/checkout.js`.

## Still to do once the account exists

1. Add the keys in Vercel and redeploy; make one real test-mode purchase.
2. Turn on a notification so an order cannot be missed: Stripe dashboard →
   **Settings → Notifications** (payment emails), or a webhook later that emails
   the order to Bola with the painting, the amount and the shipping address.
3. Decide the refund and shipping-cost wording for the site.
