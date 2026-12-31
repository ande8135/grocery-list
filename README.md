# Groceries

A simple, shared grocery list for the family. Mobile-first React site served as static files from S3 through CloudFront, with a small Lambda + DynamoDB API behind API Gateway. Sign-in with Google or an email + password (Apple and other OpenID Connect providers can be switched on later), via Amazon Cognito. Deployed with Terraform.

## Design mockups

Open these in a browser (standalone files, no build or backend):

- [`mockup/index.html`](mockup/index.html): the list screen, empty state, dark mode, dictation (interactive).
- [`mockup/accounts.html`](mockup/accounts.html): sign-in, creating a household, invite link, household sheet, list tabs.

They use the app's real stylesheet, so what you see is what ships.

## Accounts, households and lists

- **Sign in** with Google, or register with an email address and password (Cognito emails a verification code). Apple and any other OIDC provider can be added later in Terraform.
- A **household** is the unit of sharing. A person can **own at most one** household, and can be a **member of any number** of others (by invitation).
- A household can hold up to **10 lists** (Groceries, Costco, Hardware...). Lists belong to the household, so every member sees them.
- A list can hold up to **100 items**, checked ones included. Clearing checked items makes room.
- To rename or delete a list, tap its tab while it's selected. Deleting asks first only if something on it is unchecked.
- **Invites** are links the owner creates and sends however they like. A link works once and expires after 7 days.

| | Owner | Member |
|---|---|---|
| Use lists and items | yes | yes |
| Create / rename lists | yes | yes |
| Delete a list (a household keeps at least one) | yes | no |
| Create invite links, remove members | yes | no |
| Leave the household | no | yes |

Ownership can't be transferred, and a household is only deleted along with its owner's account, which is how "a user can only ever own one household" stays simple and true.

**Deleting an account** (in the household sheet, or on the welcome screen) removes the Cognito sign-in, the profile and every membership. If the person owns a household, it and all its lists are deleted for everyone. Database backups (point-in-time recovery) still hold the data for up to 35 days. Someone who signed up with both Google and email has two accounts and deletes each one.

## How it works

```
Phone ──► CloudFront ──┬─ /*      ──► S3 (private, via Origin Access Control)   static files + config.json
                       └─ /api/*  ──► API Gateway (HTTP API) ──► Lambda ──► DynamoDB
                          + secret header         │
                          + Authorization: Bearer │ Lambda authorizer: checks both
                                                  ▼
Sign-in: browser ◄──► Cognito hosted UI ◄──► Google (or email + password)
```

- **Frontend** (`frontend/`): Vite + React + TypeScript. Signs in with Cognito's hosted UI using the authorization-code flow with PKCE. Optimistic updates, and it polls every 5 s (lists and members every 15 s) so changes from other people show up on their own. Installable to the home screen. Voice dictation via the browser's speech recognition.
- **Backend** (`backend/`): TypeScript Lambda (Node 22). Rules live in `service.ts`, storage behind an interface (`store.ts`) with DynamoDB and in-memory implementations.
- **Infra** (`infra/`): Terraform for S3, CloudFront, API Gateway, Lambdas, DynamoDB and Cognito.

### API

All routes are under `/api` and need a signed-in user.

| | |
|---|---|
| `GET /me` | Current user and their households (creates the profile on first call) |
| `DELETE /me` | Delete the caller's account |
| `POST /households` | Create your household (409 if you already own one) |
| `GET /households/{hid}` | Members and lists |
| `POST /households/{hid}/invites` | Owner: new invite link token |
| `DELETE /households/{hid}/members/{uid}` | Owner removes someone, or a member leaves (their own id) |
| `GET /invites/{token}`, `POST /invites/{token}/accept` | Preview / accept an invite |
| `POST /households/{hid}/lists`, `PATCH`/`DELETE .../lists/{lid}` | Manage lists (max 10) |
| `GET`/`POST .../lists/{lid}/items`, `PATCH`/`DELETE .../items/{id}`, `POST .../items/clear-checked` | Items |

Someone who isn't in a household gets 404 for anything inside it, so ids never reveal whether a household exists.

### DynamoDB (single table, `pk` / `sk`)

| pk | sk | item |
|---|---|---|
| `USER#<uid>` | `PROFILE` | user; `ownedHouseholdId` once they own one |
| `USER#<uid>` | `HH#<hid>` | their membership (to list their households) |
| `HH#<hid>` | `META` | household, with `listCount` |
| `HH#<hid>` | `MEMBER#<uid>` | household-side membership |
| `HH#<hid>` | `LIST#<lid>` | list |
| `LIST#<lid>` | `ITEM#<id>` | grocery item |
| `LIST#<lid>` | `#GUARD` | counter that keeps simultaneous adds under the item limit |
| `INVITE#<token>` | `INVITE` | invite; `expiresAt` is the table's TTL attribute |

These rules are enforced with DynamoDB conditions inside transactions, so they hold even with simultaneous requests: one owned household per user (condition on the user profile), at most 10 lists (condition on `listCount`, changed together with the new list), invites usable once (the invite is deleted in the same transaction that adds the member), at most 100 items (each add requires that no other add happened since the items were counted).

### Who can call the API

Two checks, both in one Lambda authorizer on every route:

1. **Through CloudFront only.** CloudFront adds a secret header (`x-origin-verify`) to every `/api/*` request and overwrites any value a viewer sends. Direct calls to API Gateway lack it.
2. **Signed in.** The request must carry a valid Cognito ID token for this app's user pool (from Google or an email + password account). The verified user id, email and name are passed to the API Lambda; the API never trusts anything the browser says about who it is.

API Gateway rejects requests missing either header (401) before any Lambda runs. The secret is generated by Terraform and stored in state, so keep state private. Rotate with `terraform -chdir=infra apply -replace=random_password.origin_verify`. (HTTP APIs don't support WAF or resource policies, hence the authorizer.)

## Local development

```bash
npm install
# Vite on :5173 + local API on :3001 (in-memory data, no AWS needed)
npm run dev
# unit tests
npm test
npm run typecheck
```

Locally there's no Cognito: the sign-in screen offers "Continue as Alice / Bob / Carol". Use two browser profiles to try invites between them. Data resets when the API restarts.

To also run the backend tests against real DynamoDB semantics (transactions, conditions), point them at DynamoDB Local:

```bash
docker run --rm -p 8000:8000 amazon/dynamodb-local
DYNAMODB_ENDPOINT=http://localhost:8000 npm test -w backend
```

## Deploy

Runs in `us-east-1` at `https://grocery-list.andersolutions.net`. Needs Node 22.12+, Terraform 1.6+, the AWS CLI with credentials for the account that holds the `andersolutions.net` hosted zone, and a Google OAuth web client.

1. **Configure.** `cp infra/terraform.tfvars.example infra/terraform.tfvars` and set `google_client_id`. Give `google_client_secret` there, in an `infra/*.auto.tfvars` file (these override `terraform.tfvars`), or with `export TF_VAR_google_client_secret='...'`. Both `*.tfvars` and state are git-ignored.
2. **Google.** On the OAuth web client, add this Authorized redirect URI:
   `https://andersolutions-grocery-list.auth.us-east-1.amazoncognito.com/oauth2/idpresponse`
3. **Review**: `./deploy.sh --plan`. It installs, tests, builds and shows the plan, and lists anything that would be destroyed or replaced.
4. **Deploy**: `./deploy.sh`. It shows the plan again, asks, applies, uploads the site and invalidates CloudFront. The first deploy with a custom domain takes 5-20 minutes.

The Route 53 zone is only read. Terraform creates the certificate, its validation record, and `A`/`AAAA` records for the subdomain; nothing at the apex. To use another domain, change `custom_domain` and `cognito_domain_prefix` (or leave `custom_domain` unset for the `cloudfront.net` address).

**State** is local, in `infra/terraform.tfstate`. Deploy from the same checkout each time and back that file up: a fresh clone without it tries to create everything again and fails on existing names. It contains secrets.

**Data protection.** The DynamoDB table (point-in-time recovery on) and the Cognito user pool have deletion protection and `prevent_destroy`, so Terraform refuses any plan that would delete or replace them. To tear the app down on purpose, remove those `lifecycle` blocks, turn deletion protection off, apply, then destroy.

Email + password sign-up is on by default (`allow_email_password`); set it to `false` to allow Google only. `config.json` (Cognito domain, client id, enabled providers) is written by Terraform next to the site. To add Apple or another OIDC provider later, fill in its variables (see `terraform.tfvars.example`), register the same redirect URI with it, and deploy again.

Check the lock-down after deploying:

```bash
# 401: direct access blocked
curl -i "$(terraform -chdir=infra output -raw api_direct_url)/api/me"
# 401: via CloudFront but not signed in
curl -i "$(terraform -chdir=infra output -raw site_url)/api/me"
```

Settings are in `infra/variables.tf`.

### Notes and limits

- The same person signing in with Google and with an email + password gets **two separate accounts**, even with the same address. Linking them needs a Cognito pre-sign-up trigger.
- Password accounts have no display name, so the app shows the part of their email before the `@`. (Google accounts use their Google name.)
- Cognito's built-in email sender allows about 50 emails a day (verification codes, password resets), plenty for a family. For more, switch the pool to Amazon SES.
- `username_attributes` can't change on an existing user pool. If you deployed an earlier version of this branch, applying this change **replaces the pool and its users**.
- Tokens are kept in the browser's `localStorage`. They can only read and edit grocery lists, and expire after an hour (refreshed automatically for 30 days).
- Sign-in buttons are plain text. Before sharing the app publicly, check Google's branding guidelines for their official button style.
- On phones, "Add to Home Screen" installs the app in one tap on Android; on iPhone and iPad it shows the steps, since Safari has no install API.
- Not included yet: transferring ownership, emailing invites, offline mode, editing an item's name from the UI (the API supports it).

## Voice dictation

When the input is empty, the right-hand button is a mic. Tap it, say "milk, eggs and a loaf of bread", tap again, and three items are added. It uses the browser's built-in Web Speech API, so there is no backend, cost or extra infrastructure; the mic button simply doesn't appear in browsers without support (e.g. Firefox). `frontend/src/parseItems.ts` splits the transcript into items (commas, "and", "then"...; strips "add", "we need", "a", "some"...). Known limit: "mac and cheese" becomes two items.

Upgrade path if the rules prove too crude: add `POST /api/items/parse` that sends the transcript text (not audio) to an LLM (e.g. Bedrock) and returns item names.
