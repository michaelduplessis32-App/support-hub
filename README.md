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
