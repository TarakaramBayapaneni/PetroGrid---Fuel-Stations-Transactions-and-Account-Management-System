# PetroGrid

PetroGrid runs a fuel station's shift handover, stock postings and daily reconciliation. The base URL opens a blank Daily Record Sheet for calculation and printing. Select **Sign in** to open Home.

## Local demo

Use Node.js 22 or later.

```sh
npm install
npm run dev
```

Open http://127.0.0.1:5173/home for the shared sign-in screen. The four demo accounts use the password `PetroGrid123!`.

| Email | Destination |
| --- | --- |
| superadmin@petrogrid.test | Station Settings (owner/super user) |
| admin@petrogrid.test | Station Settings |
| manager@petrogrid.test | Fuel Station Daily Record Sheet |
| dsm@petrogrid.test | Duty bay |

In Duty bay, DSMs can save creditor fuel sales with amounts calculated from the configured fuel rates, and save individual card payment amounts. These entries stay in the DSM's draft until the handover is submitted.

The demo simulates authentication, stores data in this browser, and seeds one station. Sign out to switch roles while keeping that station's data. To build a portable demo, run `npm run build:demo` and `npm run preview`.

## Production setup

1. Create a Firebase project, register a web app, enable Email/Password Authentication, and create a Cloud Firestore database. Enable billing for Cloud Functions. Use Firebase CLI with an account authorized to deploy to the project.
2. Copy `.env.example` to `.env.local` and fill in the Firebase web app config. Run `npm install` at the root and `npm --prefix functions install`. Build with `npm run build`, which uses Firebase authentication.
3. In Firebase Authentication, create the initial owner's email/password account and verify the address. In Firestore create these documents with the following field types:

   | Document path | Example fields |
   | --- | --- |
   | `stations/central` | `name` string: PetroGrid Central, `rates` array of numbers: [106.2, 94.1] |
   | `profiles/OWNER_UID` | `email` string matching Auth, `employeeId` string: PG-101, `role` string: admin, `stationId` string: central |
   | `stations/central/staff/OWNER_UID` | Same fields as owner profile |
   | `stations/central/employeeIds/cGctMTAx` | `uid` string: OWNER_UID. Generate this document ID with Node's `Buffer.from(employeeId.trim().toLowerCase()).toString('base64url')`. |

4. Run `firebase deploy --project YOUR_PROJECT_ID --only firestore:rules,functions,hosting`. Use the deployed URL for production, or `npm run preview` with a production build for local review against Firebase.
5. Sign in as the owner. In Station Settings, configure prices, both fuel tanks, and the two complete pump duty bays. Create the staff email/password accounts in Firebase Authentication. Complete email verification before staff sign in. In Dispenser Roster, grant access to each email using a unique employee ID, then assign DSMs to their duty bays. Repeat the station and initial owner bootstrap for each station.

Each Shift Verification action takes effect across the shift, tanks and fleet balance in one Firestore transaction. Approval subtracts from stock and increases the selected fleet account's balance. Owner reversal restores stock and subtracts the corresponding fleet amount. Tanker intake adds to stock when saved. The daily sheet pulls approved shifts by India business date. Opening stock is reconstructed from current stock and posted movements, so a manual stock reset in Tank Setup can affect historical reconstruction. Actual dips are entered manually. The register uses one daily record per station and date.

## Validation

- `npm run test:demo` checks role routing, rejected credentials, calculations, station scoping, shift postings and daily finalization.
- Install Firebase CLI and a Java runtime supported by the Firestore emulator. Run `firebase emulators:exec --only firestore --project demo-petrogrid "npm run test:rules"` to check station isolation, DSM history access, unverified accounts and direct-write denials.
- Before production rollout, smoke-test a verified account for each role, an unassigned account, a second station, and a complete DSM → Manager approval → Owner reversal flow against the configured Firebase project.

See [Firebase's Firestore emulator documentation](https://firebase.google.com/docs/firestore/security/test-rules-emulator) for emulator setup and rules testing.


Run the production backend integration checks with the Functions dependencies installed:

```sh
firebase emulators:exec --only auth,firestore,functions --project demo-petrogrid "npm run test:firebase"
```
