# AHT Support Hub on Azure: setup for IT

The Hub runs on **Azure Static Web Apps**. Everyone signs in with their **Microsoft 365 work account**, and 2-step verification (MFA) comes from the Altron tenant. The settings, users and automation rules the administrator sets are kept in **Azure Table Storage**, so they are the same for everyone.

Who can get in is checked twice:
1. **Microsoft Entra**: only people assigned to the app can sign in, always with MFA.
2. **The Hub**: the person must be on the Hub's user list (Settings › People & access) and ticked "Can sign in". The administrator manages this in the Hub; unticking someone blocks them at once.

Takes about 1 hour. Needs: an Azure subscription, Entra admin rights (Application Administrator is enough for steps 2–3), and admin access to the GitHub repository `michaelduplessis32-App/support-hub`.

---

## 1. Storage for the settings

1. Azure portal › **Storage accounts** › Create. Region: South Africa North. Redundancy: LRS is enough. Standard performance.
2. When it's made: **Security + networking › Access keys** › copy **Connection string** (key1). You need it in step 4.

The Hub creates its table (`supporthub`) itself on the first sign-in.

## 2. Register the app in Microsoft Entra

1. Entra admin centre › **App registrations** › New registration.
   - Name: `AHT Support Hub`
   - Supported account types: **Accounts in this organizational directory only** (single tenant)
   - Redirect URI: leave empty for now (you get the address in step 4).
2. **Overview**: copy the **Directory (tenant) ID** and **Application (client) ID**.
3. **Certificates & secrets** › New client secret (24 months). Copy the **Value** (not the ID). Put a reminder in the diary to renew it.
4. **Token configuration** › Add optional claim › ID token › `email` and `upn`. Tick to add the Microsoft Graph permission when asked.
5. **API permissions**: `User.Read` (Microsoft Graph, delegated) is there by default; grant admin consent. For the Hub's "Sign in to DevOps with Microsoft" also add **Azure DevOps › user_impersonation** (delegated) and grant consent.

## 3. Only assigned people, always with MFA

1. Entra › **Enterprise applications** › AHT Support Hub › **Properties** › **Assignment required? = Yes**. Save.
2. **Users and groups** › Add the support team, the development team and the administrator (easiest: a security group, e.g. `SG-AHT-SupportHub`).
3. MFA, one of:
   - **Conditional Access** (Entra ID P1): New policy › Users: the group above › Target resources: *AHT Support Hub* › Grant: **Require multifactor authentication** (or an authentication strength). Turn it **On**.
   - Or, if the tenant uses **Security defaults**, MFA is already required for everyone.

## 4. Create the Static Web App

1. Azure portal › **Static Web Apps** › Create.
   - Plan type: **Standard** (needed for a company sign-in; about US$9 a month).
   - Region for the API: West Europe (closest available) or as IT prefers.
   - Deployment source: **Other** (GitHub Actions in the repository already does the deploying).
2. When it's made, **Overview**: copy the URL, e.g. `https://lively-sand-0a1b2c3d4.azurestaticapps.net`.
3. **Manage deployment token**: copy the token.
4. **Environment variables** (Settings › Environment variables), add for Production:

| Name | Value |
|---|---|
| `AZURE_CLIENT_ID` | Application (client) ID from step 2 |
| `AZURE_CLIENT_SECRET` | the secret Value from step 2 |
| `STORAGE_CONNECTION` | connection string from step 1 |
| `ADMIN_EMAILS` | `michael.duplessis@altron.com` (the first administrator; more separated by commas) |
| `ALLOWED_DOMAINS` | `altron.com` (optional extra lock: other domains are refused) |

5. Back in the app registration (step 2) › **Authentication** › Add a platform:
   - **Web**, redirect URI: `https://<your-swa-address>/.auth/login/aad/callback`
   - **Single-page application**, redirect URI: `https://<your-swa-address>/` (for "Sign in to DevOps with Microsoft")
   - Front-channel logout URL: `https://<your-swa-address>/logout`
6. Optional: **Custom domains** › add e.g. `supporthub.altronhealthtech.co.za` (then add its two redirect URIs as well).

## 5. Connect GitHub

In the repository: **Settings › Secrets and variables › Actions**.
- **Secrets** › New: `AZURE_STATIC_WEB_APPS_API_TOKEN` = the deployment token from step 4.
- **Variables** › New: `AZURE_TENANT_ID` = the Directory (tenant) ID.

Then **Actions › Deploy to Azure Static Web Apps › Run workflow** (afterwards every change deploys by itself). It takes about 2 minutes.

Also fill `tenantId` and `clientId` in `auth-config.json` in the repository (neither is a secret) so "Sign in to DevOps with Microsoft" works.

## 6. First sign-in (the administrator)

The new address starts empty, because each web address has its own browser storage. The administrator brings the settings across once:

1. On the **old** address (GitHub Pages), unlocked as administrator: Settings › People & access › **Download all Hub settings**.
2. Open the **new** Static Web App address. Microsoft asks for the work account and 2-step verification. The Hub opens as administrator (from `ADMIN_EMAILS`).
3. A banner says the settings aren't on the server yet: click **Load that file** and choose the file from step 1. People, teams, client lists, KPI measurements, colours and automation rules are now on the server for everyone.
4. Check People & access: each person's email must be their Microsoft 365 address, with "Can sign in" ticked. Use **Access** to make someone else an administrator.
5. Each person signs in once and connects their own DevOps (Microsoft sign-in or token) and NetSuite link, which stay on their own computer.

## 7. Close the old address

When everyone uses the new address:
1. GitHub › Settings › **Pages** › Unpublish / set source to None.
2. GitHub › Settings › General › **Change visibility › Private**. (The deploy keeps working.)

---

## What is stored where

| Where | What |
|---|---|
| Azure Table Storage (shared) | users and their access, teams, leave, client types and lists, KPI measurements, targets, colours, automation rules, assignment settings; a change log of who saved what |
| The person's own browser | their DevOps sign-in or token, their NetSuite link, their own to-dos and view choices |
| Microsoft Entra | sign-in, MFA, which people may open the app |

Only the administrator(s) can change the shared settings; the server refuses saves from anyone else. If two administrators save at the same time, the second one is told to reload instead of overwriting.

## Costs (approximate)

- Static Web Apps Standard: about US$9 a month.
- Table Storage: cents a month.
- Entra: MFA with Security defaults is free; Conditional Access needs Entra ID P1 (included in Microsoft 365 E3/E5 and Business Premium).

## Step 2 (to be built): automations that run 24/7

Today the automations (assignment runs, Teams reminders, sync) run in the browser of whoever has the Hub open. To run them on the server, around the clock, step 2 adds an **Azure Function App** with a timer that reads the same settings from Table Storage and runs the rules. It needs service accounts for Azure DevOps (a PAT or managed identity), the NetSuite connector, and Teams (a Teams workflow webhook or Graph app permission). The settings and rules set up in step 1 carry over unchanged.

## If something goes wrong

- **"You don't have access to the Support Hub"**: the person isn't on the Hub's user list, or "Can sign in" is unticked, or their domain isn't in `ALLOWED_DOMAINS`. The page shows which account they signed in with.
- **Microsoft says the user isn't assigned to the app**: add them in step 3.2.
- **The administrator can't save**: check `STORAGE_CONNECTION`; the change log is under `/api/audit` (administrators only).
- **Locked out as administrator**: add your email to `ADMIN_EMAILS` in the Static Web App's environment variables.
