# Support Hub – Workload Dashboard

A browser dashboard that helps the support team keep track of their Azure DevOps work and to-dos while they work in Oracle NetSuite.

## What it does

- **My work** – each consultant's open DevOps work items (DevOps nr, CRM nr, priority, state, due date, when it was assigned, when it was last updated) plus a personal to-do list that can link to Teams messages.
- **Team** – for managers: every consultant's open items, workload against capacity, overdue and stale items, reassignment, and reminders.
- **Admin** – staff list, where the CRM case number comes from, projects watched for unassigned work, and settings backup.

## Reminders

- **Teams (one click):** opens a Teams chat with the consultant and a ready-made message; you press Send.
- **Automatic DevOps reminders:** on chosen weekdays at a chosen time, a comment is posted on each DevOps item from your own DevOps account, @mentioning the consultant (DevOps emails them). It repeats until the consultant updates the item, until an end date, or until you stop it. It also stops if the item is closed or reassigned.
- Automatic reminders run **while the dashboard is open in your browser**. If it was closed at the scheduled time, the reminder is sent once when you next open it. Tick **Remember the token** in Settings so reminders keep working after a browser restart.

## How it connects

- Each person connects with their **own Azure DevOps personal access token**. Everything they change is recorded under their own name.
- The token, staff list and to-dos are stored **only in that person's browser**. Nothing sensitive is stored in this repository.
- No server, database or admin setup is needed.

## Using it

- **While in development:** download `index.html` and open it in Edge or Chrome.
- **After rollout:** open the GitHub Pages link (to be switched on when ready).

### Creating a DevOps token

In Azure DevOps click the **user settings** icon (top right) > **Personal access tokens** > **New Token**. Name it "Support Hub", set an expiry date, and tick **Work Items: Read & write**. Managers also tick **Project and Team: Read**. Copy the token and paste it into the dashboard's Settings.

## Files

| File | Purpose |
| --- | --- |
| `index.html` | The whole dashboard (one self-contained page) |
| `README.md` | This guide |

## AHT Support Hub portal (December 2026)

**Sections** (left menu): My day · Team (admin) · Cases · Enhancements · Automation (admin) · Settings (admin).

- **Sign-in and access.** People sign in with their DevOps token. The Hub reads the access list from a shared settings file (`hub-config.json`) in a DevOps Git repository named `aht-support-hub-config`. Only listed, active people get in; **Admin** sees everything, **Staff** see My day, Cases and Enhancements. DevOps repository permissions decide who can change the settings. Until that repository exists, the Hub works as before (single user, settings on this computer).
- **My day.** Cases and DevOps items in one list, most urgent first, each with a reason and one action. My scorecard and to-dos (own, reminders, automatic).
- **Insights.** Click any case or DevOps number: linked items, a summary written from the facts, the next step, and a history (DevOps changes and comments; NetSuite emails and status changes through the connector's live window).
- **Links.** Cases › Link check compares the case number on DevOps items with the DevOps number on NetSuite cases and offers fixes.
- **KPIs.** Team › Performance (admin): each consultant against the targets set in Settings. Everyone sees their own scorecard on My day.
- **Auto-allocation.** Team › Assign cases: suggestions by product skills, client type, strategic clients, continuity, workload, leave and a daily spread. Weights are in Automation.
- **Automation.** Rules with when/why and Off / Suggest / Automatic. They run each time the Hub refreshes while it is open. Rules that need to write to NetSuite act as Suggest until that is available.

**Developer notes.** The portal code lives in `src/` and is built into `index.html` with `python3 build.py`. Core logic (`src/engine.js`) has unit tests. Run every test with `bash tests/run_all.sh`.
