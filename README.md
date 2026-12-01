# Support Hub – Workload Dashboard

A browser dashboard that helps the support team keep track of their Azure DevOps work and to-dos while they work in Oracle NetSuite.

## What it does

- **My work** – each consultant's open DevOps work items (DevOps nr, CRM nr, priority, state, due date, when it was assigned, when it was last updated) plus a personal to-do list that can link to Teams messages.
- **Team** – for managers: every consultant's open items, workload against capacity, overdue and stale items, reassignment, and reminders.
- **Admin** – staff list, where the CRM case number comes from, projects watched for unassigned work, and settings backup.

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
