# Guided tour on preprod

The steps of [Try it on preprod](../README.md#try-it-on-preprod), with what you should see at each one.
The example values are the ones we used; choose any.

## Before you start

- `just build`, then `just test`.
- In Lace (preprod), two accounts, *Company* and *Employee*, each funded from the
  [faucet](https://docs.cardano.org/cardano-testnets/tools/faucet) (*20 ADA each*).
- `cp frontend/.env.example frontend/.env.local`: your Demeter key and the Company address (and a name;
  ours is *Demo Company*).
- `just frontend`, open http://localhost:5173.

## 1. Connect as Company

Connect Lace with the Company account. A new company has no grants yet, and nobody to record a
departure for.

![The company view of a new company: no grants yet, the New grant form, and nobody to record](images/tour/1-empty-company.png)

## 2. Fill in the grant

Paste the Employee account's address and the terms: *1,200 options at 1 ADA, vesting from 1 Jun 2026,
a step every 30 days, 12 steps*. The form checks the steps are equal and says what vests when. The
employee is new, so the grant takes two transactions.

![The New grant form filled in, showing 100 options vest every 30 days until 27 May 2027, and that this person needs two transactions](images/tour/2-grant-form.png)

## 3. Approve in Lace, twice

First the employment record, then the grant. Each time Lace opens a window to approve; until you
approve, Cancel sends nothing.

![Step 1 of 2, creating the employment record: approve in Lace, with a Cancel button](images/tour/3-sign-record.png)

![Step 2 of 2, the grant created, with its transaction ID and a link to Cardanoscan](images/tour/4-grant-created.png)

## 4. The grant in the table

The table shows the grant: 1,200 options, 600 vested by today (6 steps of 100), employed and vesting.

![The company table: one grant of 1,200 options, 600 vested, 0 bought, employed and vesting](images/tour/5-after-grant.png)

## 5. Record the departure

In "Record a departure", pick the employee and confirm. Vesting stops today, and the employee has 90
days (the company policy) to buy the 600 vested options.

![The company table after the departure: left, 90 days to buy](images/tour/6-after-departure.png)

## 6. Switch to Employee

Switch Lace to the Employee account and reload. The employee sees the time left, the options they can
buy, and the shares they own.

![The employee view: 90 days left to buy, 600 options at 1 ADA each, 0 shares, and the grant card with Buy from this grant](images/tour/7-employee-before.png)

## 7. Buy 10 options

"Buy from this grant", *10 options*, approve in Lace. The payment goes to the company and 10 SHARE
tokens arrive in the wallet, in one transaction.

![Purchase confirmed: 10 options for 10 ADA, the SHARE tokens delivered, with the transaction ID](images/tour/8-purchase-confirmed.png)

![The employee view after buying: 590 options left to buy, 10 shares owned, and you paid 10 ADA on the grant](images/tour/9-employee-after.png)

## 8. Back to Company

Switch back to the Company account: the table shows the 10 options bought.

![The company table: 1,200 options, 600 vested, 10 bought, left with 90 days to buy](images/tour/10-company-after.png)
