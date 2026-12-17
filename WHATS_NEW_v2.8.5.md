# STEARSafe v2.8.5: STEARSafe Insurance (quote requests)

- **New screen: "Insurance for owners and renters"** (rider home card and Settings). People choose what they need: vehicle owner (car sharing or fleet), car-sharing driver, rideshare driver in their own car, homeowner or renter. Then they send a quote request to the licensed agency, with clear consent.
- **Off until licensed:** it shows "Coming soon" until `INSURANCE_AGENCY_NAME`, `INSURANCE_AGENCY_LICENSE` and `INSURANCE_PRODUCER_NAME` are set. Michigan requires the business entity that sells or takes commissions to hold its own agency license, with a Designated Responsible Licensed Producer, and to be appointed by each insurer.
- **Collects only what is needed to call back:** name, phone or email, Michigan ZIP, best time, number of vehicles. No Social Security number, birth date, license number or bank details. Up to 3 requests per account a day. Requests are stored in `insuranceQuoteRequests` for the agency.
- **The screen shows:** the agency name, its license number and the licensed producer, plus a statement that a quote request is not a policy.
- **Hidden in hands-free mode and in driver mode.**
- **Code:** `shared/insurance/quote.ts` (rules), `server/insurance.ts` (routes), `src/v1/InsuranceScreen.tsx`. Tests: `tests/insurance.test.ts` (5 tests).
