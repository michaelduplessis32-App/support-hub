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

## Secure hosting (Azure, Microsoft 365 sign-in)

The Hub can run on **Azure Static Web Apps** with Microsoft 365 sign-in (2-step verification from the company tenant) and its shared settings in **Azure Table Storage**. Setup steps for IT: [SETUP-AZURE.md](SETUP-AZURE.md).

- `staticwebapp.config.json`: everything needs a signed-in company account; `/login`, `/logout`.
- `api/`: the server part (`/api/me`, `/api/config`, `/api/audit`). It checks the Hub's user list and lets only administrators save.
- `.github/workflows/azure-static-web-apps.yml`: deploys on every push to main once IT has added the token and tenant ID.
- On GitHub Pages or opened as a file, the Hub works as before (settings in the browser).

## Files

| File | Purpose |
| --- | --- |
| `index.html` | The whole dashboard (one self-contained page) |
| `README.md` | This guide |

## AHT Support Hub portal (December 2026)

**Sections** (left menu): My day · Schedule · Not assigned (locked) · Team (locked) · Automation (locked) · Settings (locked).

- **Sign-in and access.** People sign in with their DevOps token and their own email address, and add their NetSuite connector link. There's no shared access list: the administrator sections are locked with a password (see below). Settings (People & access, automations, reminders, AI assist…) are kept in the browser of the computer they're saved on.
- **My day.** Cases and DevOps items in one list, most urgent first, each with a reason and one action. My scorecard and to-dos (own, reminders, automatic).
- **Insights.** Click any case or DevOps number: linked items, a summary written from the facts, the next step, and a history (DevOps changes and comments; NetSuite emails and status changes through the connector's live window).
- **Links.** Cases › Link check compares the case number on DevOps items with the DevOps number on NetSuite cases and offers fixes.
- **KPIs.** Team › Performance (admin): each consultant against the targets set in Settings. Everyone sees their own scorecard on My day.
- **Auto-assign.** Team › Assign cases: Off, Suggest or Automatic. See *Auto-assign: who gets a new case* below.
- **Automatic Teams reminders.** Automation › *Remind staff in Teams*. The administrator connects their own Teams account once. On the chosen days and time, the Hub sends each staff member **one Teams chat message from the administrator**, listing what needs their attention: items to close, overdue, due soon, or with no recent update. Nobody presses Send. Each DevOps item is checked again just before sending. People on leave are skipped, and the same item isn't repeated more often than the chosen number of working days. **Preview** shows exactly who gets what, and **Send now** sends straight away. Every message is kept under **Team › Teams reminders**, showing whether it was delivered, any reply in Teams, and which items the person acted on. You can **Send again** a message that failed, or **Pause 1 week** an item. The Remind box also gets **Send in Teams now**.
- **Automation.** Rules with when/why and Off / Suggest / Automatic. They run each time the Hub refreshes while it is open. Rules that need to write to NetSuite act as Suggest until that is available.

**CRM and DevOps numbers everywhere.** Every ticket listed in the Hub shows both its CRM case number and its DevOps number(s), and under each number who it's assigned to. For the case that's NetSuite's Assigned To, and for DevOps the work item's Assigned To. "Unassigned" is shown in amber. That covers My day, the Cases table, Team views, reminders, Teams reminders, Assign, Enhancements and planning, the Schedule, and the Remind box. The link is taken from either system, so it shows even if only one side has it filled in. "—" means there's no link yet. In the Cases and Enhancements tables these two columns can't be hidden. Clicking a number opens the case workspace.

### Case workspace: working on a case without opening NetSuite or DevOps

Click a case or DevOps number anywhere in the Hub, or **Work on it** on a My day row, to open the case workspace. It has these tabs:

- **Overview:** a summary and the next step. From here you can change the status, fill in the DevOps number, or use the one-click buttons: Email the client, Add a task, Log time, Add to the DevOps discussion, and Close the case (when DevOps is done).
- **Emails:** every email on the case, in full, with its attachments. **Email the client** or **Reply** sends from your own NetSuite account. The email is saved on the case, can carry attachments of up to 5 MB, and can optionally change the status.
- **Tasks & time:** the case's tasks (add one, or mark one done) and the time logged on the case. **Log time** understands 1:30, 1.5h or 45m, and has quick buttons.
- **DevOps:** each linked item's state, sprint and dates in plain words ("In the current sprint (Sprint 24), which ends Fri 12 Dec"), target date, effort, description and the full discussion. **Add to the discussion**, change the state, download or attach files. **Link** another item, or **Create a new DevOps item** pre-filled from the case. The link is written in both systems.
- **Files:** every attachment from the case, its emails and DevOps, ready to download.
- **History:** the timeline.

**Open in NetSuite** and **Open DevOps** stay on every case and row.

NetSuite changes go through the NetSuite connector under the consultant's **own NetSuite login and role**, so NetSuite's permissions apply and every change is recorded under their name. DevOps changes use the consultant's own DevOps token. With **Try with sample data**, everything can be tried without touching NetSuite or DevOps.

**NetSuite changes still to be done** are collected in [`netsuite/ADMIN_CHANGES.md`](netsuite/ADMIN_CHANGES.md) and sent to the CRM administrator in batches.

### Updating the NetSuite connector (version 7: Case workspace, auto-assign, quiet updates)

A NetSuite administrator does this once:

1. In NetSuite open **Documents › Files › File Cabinet › SuiteScripts**, then find `aht_support_hub_connector_sl.js` (the connector's script file).
2. Click **Edit** next to the file, choose the new `netsuite/aht_support_hub_connector_sl.js` from this repository, and click **Save**. The connector starts using it straight away. No new deployment is needed.
3. On the script deployment, check that **Execute As Role** is **Current Role**. This makes every change run with the consultant's own permissions.
4. Optional parameters (Script record › **Parameters** tab, then fill in on the deployment):
   - `custscript_aht_shc_do_field` (Free-Form Text): the case field that holds the DevOps number, for example `custevent_devops_number`. If it's left empty, the field whose label contains "DevOps" is used.
   - `custscript_aht_shc_reply_to` (Email Address): your case-capture address, so the client's reply lands back on the case.
   - `custscript_aht_shc_time_item` (Free-Form Text): the internal ID of the service item for time entries, if your account requires one.
5. Check that the consultants' NetSuite role can edit **Cases**, create **Tasks**, **Track Time**, send email from records, and view **Documents and Files** (for attachments). What they can do in NetSuite today is exactly what they can do in the Hub.
6. For auto-assign, the role of the administrator who assigns cases also needs to **view Employees** (to find the consultant by email). Each consultant's NetSuite employee record must have the same email address as in the Hub.

**The NetSuite window.** NetSuite won't let another website show it inside a hidden frame, so the Hub keeps NetSuite connected through one small window:
- The window opens in the bottom-right corner, and the Hub takes the focus straight back.
- It stays out of the way. You can minimise it or leave it behind the Hub, but don't close it.
- From version 5 it never reloads. Every 2 minutes, and when you click **Refresh**, it fetches the cases as data in the background and passes them to the Hub, so it doesn't flash or come to the front.
- If NetSuite signs you out, the Hub says so. Your next click brings the window up so you can sign in again.

Browsers don't allow a website to open a window *behind* itself, so the window appears for a moment when it first opens (once per session).

Until the connector is updated, the Hub keeps working as before. The case workspace shows what's needed, and **Open in NetSuite** works as usual.

How it stays safe:
- The connector only accepts requests from the Hub's own address, through the live NetSuite window.
- Each write is a POST with a header that other websites can't send.
- Retries never make a change twice.
- Nothing is ever deleted.
- The NetSuite log records who changed which case, never the content.
- Email text and DevOps descriptions are shown as safe text: scripts and unsafe links are removed.

### Who sees what: the administrator password
Everyone on the access list sees every section. **Not assigned, Team, Automation and Settings** are locked (🔒), and open only with the administrator password.
- Click a locked section and type the password.
- *Show My day for* on My day is only for Michael du Plessis (recognised by his own DevOps sign-in), locked or not. Nobody else sees it.
- **Not assigned** (below Schedule) lists open CRM cases with nobody, Corporate Support or Dealer Support as the owner, oldest first, to assign or close.
- It stays unlocked in that browser until the browser is closed, **🔒 Lock** (bottom left) is clicked, or the Hub isn't used for 15 minutes.
- After 5 wrong tries, the Hub waits 30 seconds before letting anyone try again.
- **Changing the password:** unlock, then go to Settings › People & access › Administrator password. The new password applies on that computer only; other computers keep the built-in password.
- **Only a scrambled check value (PBKDF2-SHA256) is kept, never the password itself.** Because the Hub is a web page, someone with the know-how could still get past the lock. What each person can see and change in DevOps and NetSuite is still decided by their own token and NetSuite login.

### Activities and time on a case
In a case, the **Work** tab has one form, **Log an activity**: what you did, the time spent (h:mm, optional) and notes.
- It's saved as a **task on the case** in NetSuite (the case's Activities subtab), assigned to you, with the time inside it.
- It's saved as **Completed**, unless *Still to do: keep it open* is ticked. Ticking it also lets you set a due date and priority.
- Time can't be logged on its own, only as part of an activity. To add time to an activity that's still open, choose *More time on: …* under *This is*.
- On My day, **Log activity** does the same in one line.

### Words that stop reminders
Under **Automation › Teams reminders › Leave out cases whose subject contains**, the administrator lists words or short phrases, for example *Training* or *Data fix*.
- Type one and press Enter, a comma or Tab, the same as adding an email address. Backspace in the empty box removes the last one, and ✕ removes any one.
- A case whose subject contains one of them (any capitals, whole words: *test* doesn't match *attestation*) gets no reminders, and neither do its DevOps items.
- It applies to the automatic Teams reminders and to the Reminders list under Team.
- Click **Save rules** to keep the changes.

### Pictures in emails
- **Reading:** emails show with their formatting. A screenshot the client put in the body appears where they put it, and other pictures attached to the email show as pictures. Click one to see it full size or to download it. Pictures from the internet aren't loaded automatically; there's a link to open them.
- **Writing:** paste a screenshot into the message (Ctrl+V), drop a picture on it, or click **Add a picture to the message**. «Picture 1» marks where it goes. If the CRM administrator has set the picture folder (`netsuite/ADMIN_CHANGES.md` item 4), the client sees it inside the message; otherwise it's attached.
- **Maximise:** makes the case workspace fill the screen, for long emails. The Hub remembers the choice.

### New DevOps Support request: groups, tags and screenshots
- **Defaults:** type **Support request**, priority **3**.
- **Fields:** all fields under the type's **Information**, **Client Information**, **Tariff Information** and **Conversion Information** groups on the DevOps form, in those groups. Any other required field shows under *Also required*. The Hub fills in what the case has: case number, client name and code, practice number, contact person, email and phone, product and category.
- **Tags:** start with *Support Hub*. Add others from the project's existing tags or type new ones.
- **Screenshots:** paste one into the description, add one, or add the client's pictures from the case with one click. They're uploaded to DevOps, shown in the description where «Picture N» is, and attached to the item.

### Schedule for each person
Each person's schedule is their own, also when several people use the same computer: it's kept under their name. When someone uses more than one computer, the Hub merges the changes (newest wins; deleted stays deleted) instead of one computer overwriting the other. It checks every 5 minutes and when you come back to the Hub, so **Today** (on Schedule and on My day) is the same everywhere.

### Sign in with Microsoft
Staff sign in with their **Altron work account** (the same as Outlook and Teams) instead of a DevOps token.
- The Hub signs in the standard way for web pages (authorisation code with PKCE). It never sees a password, and it uses Azure DevOps on the person's behalf, so every change is still recorded under their own name.
- **Who gets in, and their access level,** are set in Settings › People & access, as before. Untick *Can sign in to the Hub* to block someone straight away. Passwords, two-step verification and leavers are handled by Altron's Microsoft accounts.
- **Setting it up:** register the Hub once in Microsoft Entra, then put the two IDs in `auth-config.json`. Neither ID is a secret.
  1. Go to **entra.microsoft.com**, or **portal.azure.com › Microsoft Entra ID**. Open **App registrations › New registration**:
     - Name: *AHT Support Hub*
     - Supported account types: *Accounts in this organizational directory only*
     - Redirect URI: platform **Single-page application (SPA)**, address `https://michaelduplessis32-app.github.io/support-hub/`
  2. On the app's **API permissions** page, click **Add a permission › Azure DevOps › Delegated › user_impersonation › Add permissions**. For the Teams connection, also add **Microsoft Graph** delegated *User.Read, Chat.Create, ChatMessage.Send, Chat.Read*.
  3. Copy the **Application (client) ID** and **Directory (tenant) ID** from **Overview** into `auth-config.json`.
- **If Altron requires approval:** when people see "Need admin approval", someone in IT clicks **Grant admin consent for Altron** on the app's API permissions page once.
- `"allowTokens": false` in `auth-config.json` removes the token sign-in, so everyone has to use Microsoft.

### Where things are kept
There's no shared storage in DevOps (no repositories, no storage work items).
- **Settings** (People & access, targets, key clients, automations, Teams reminder settings, AI assist, the administrator password) are kept in the browser of the computer they're saved on. Once People & access is saved, it's the team list on that computer.
- **Schedules** are kept in this browser and, once NetSuite connector version 8 is uploaded, in NetSuite as events in each consultant's NetSuite calendar. That's how they come back on a person's other computers and how the administrator sees everyone's schedule (see *Schedule* below).
- **Automation exclusions and activity** are kept on the computer whose Hub runs the automations.

### Build number
The bottom left of the Hub shows the build it's running, for example **Build 39 · 08 Dec 15:58 SAST**.

All dates and times in the Hub are shown in South African time (SAST, UTC+2) on a 24-hour clock, whatever time zone the computer is set to. Build times in `CHANGELOG.md` are SAST too.
- Click it to see what changed in the latest builds.
- After the browser loads a new build, a short notice says so.
- While the Hub is open, it checks every 5 minutes (and when you come back to the tab) whether a newer build has been published. If one has, **Build N is ready · Reload** appears.

Every change gets the next number in `CHANGELOG.md`. `build.py` puts the newest number into the page.

### DevOps items of any type
Cases link to DevOps items of every type: Support Request, User Story, Bug, Feature and so on. For example, DevOps 119432 (a User Story) ↔ CRM 141770.

To find these links, the Hub:
- finds every field named like a case number, whatever each work item type calls it (Case Number, CRM Number, CRM Case, Support Case, NetSuite Case…);
- reads the DevOps items a case points to, even when they belong to someone outside the support team;
- for open cases nothing points to yet, looks for the case number in DevOps titles and tags.

When it writes the case number into an item, it uses the field that item's type has, and remembers the field for next time. If a type uses a field with an unusual name, add its reference name under **Settings › Connections & data**. You can separate several names with commas, and the administrator's list is shared.

### Time on the Support Hub (Team › Performance)
For each person, the administrator sees:
- the time active today (and when they started);
- this week and the last 30 days;
- the average per day;
- when they were last active;
- a bar for each of the last 14 days.

A minute counts when the Hub is the window being looked at and the person clicked, typed or scrolled in the last 5 minutes. Only time is recorded, never what was done. Each computer saves its totals about every 15 minutes to `/activity/<email>.json` in the shared data repository (the same one as the schedules). It keeps 120 days, and a person's computers are added together.

### My day for consultants

- **Up next:** the most important item, with **Open** and **Email client**.
- **My work:** a list grouped by what each item needs:
  - Do first
  - Keep it moving
  - Waiting on DevOps
  - On track

  Each card shows the CRM and DevOps numbers and who has each, the client, why it's in that group, and these buttons:
  - **Open** (or **Close the case**, **Update DevOps**)
  - **Email client**
  - **Log time:** a small box right on the card with 15m, 30m, 1h buttons and a note. It saves the time entry on the case in NetSuite without opening it.
  - **Start timer:** the timer shows at the top of every screen. Click it to stop: the case opens on *Tasks & time* with the time filled in, ready for a note.

    The timer never starts by itself; it only runs after you click **Start timer**. If the Hub is closed or reloaded while a timer runs, it doesn't carry on timing by itself. When you come back, the Hub asks whether to **Log the time**, **Carry on timing** or **Discard** it.
- **Table** switches back to the sortable table.
- **Not assigned yet** (administrator only, on your own My day) lists every case with no consultant (or a queue name as owner), oldest first, with the auto-assign suggestion and why:
  - Oldest case first. Each case shows when the CRM case was created and how old it is: green under 2 days, amber from 2 days, red from 7 days. Cases without a created date go last. The Assign cases screen uses the same order and labels.
  - **Escalated to:** shown from NetSuite's *Escalated To* on the case, or *Not escalated*. The case list's saved search needs an **Escalated To** column for this. The administrator adds it under Results in the saved search the connector uses. Without that column the Hub can only tell from a status of *Escalated*.
  - When a linked DevOps item exists, the card shows who created it, and that person is suggested first, unless they're on leave, full or can't finish in time. In that case the list says why and suggests someone else. You can switch this off in Assign cases › Set up (*Whoever created the linked DevOps item gets the case*).
  - **Assign** gives the case to the consultant picked in the list, in NetSuite.
  - **Close case** opens the case with the status set to Closed. Check it, email the client if needed, and click **Save status**.
  - **Open Assign cases** opens the full assignment screen, and **Minimise** folds the list away.
- The schedule, to-do list and scorecard sit on the right.

### AI assist

The administrator switches it on under **Settings › Connections & data › AI assist**. Choose the service, paste an API key, then click **Test it** and **Save**:
- **Claude (Anthropic)**, **Azure OpenAI** or **OpenAI**
- The key is stored in the settings of the browser it's saved on, so use a key made for the Hub with a spending limit.

Consultants then get:
- **In a case (Overview):** Summarise the case, What should I do next?, Draft a reply to the client, Client update on the DevOps progress, and Note for the developers.
  Each result is an editable draft with **Put it in an email** or **Put it in the DevOps discussion**.
- **In the email box:** Draft a reply, Improve my text, Make it shorter, More formal and Friendlier, with **Undo**.
- **Log time:** **Write it for me** suggests the note.
- **DevOps discussion:** **Draft with AI**.
- **My day:** **Plan my day** suggests the order to tackle open work in.

The AI only sees the case you're working on, and only when you click. It never sends anything itself. Sample mode shows example drafts without an AI service.

### Remind a consultant (Team › Teams reminders)

1. In the **Reminders** list, pick someone under **Consultant**. The list then shows only their reminders.
2. A **Remind** box appears with all their outstanding work. Each item shows what's needed and when they were last reminded (with *Acted on time*, *Ignored* and so on).
3. Tick the items to remind them about. You can also use **Select all**, **Select none** or **Only "Do first"**, and add a note if you like.
4. Click **Remind about the selected items**, or **Remind about all outstanding**.

**Show reminders for** at the top of the Reminders list filters it by consultant.

To save space, *Actioned reminders*, *By consultant* and *Reminders* show 5 rows with **Show all**, and each has a **Minimise** button. The Hub remembers which ones you minimised.

They get one Teams message from your account with the list. Each item is tracked in the Reminders list like any other reminder.

### Emailing a client: who it goes to, and who it's from

- **To:** whoever sent the last email on the case.
- **Cc:** everyone else who was on that email. The team's own addresses and NetSuite's case-capture addresses are always left out.
- **Changing the list:** recipients show as chips you can remove with ✕. **+ Add from the case…** lists everyone in the email trail and the client's contacts in NetSuite. You can also type any address and press Enter.
- **Greeting:** the message opens with "Hi" and the first name of the person who sent the last email. That comes from the name on that email, their contact record, or their address (like philip.middleton@). Generic mailboxes like office@ get no name. AI drafts greet the same person.
- **Sender:** with the shared support sender set in NetSuite (connector version 7, `custscript_aht_shc_from_emp`), the client sees the email as coming from *AHT Support*, signed with the consultant's name only. The consultant's own address is never shown. Until it's set, the Hub warns that the consultant's own address is visible.

### Replying to a client with AI

**Time goes inside a task (connector version 7).** Log time saves the time entry inside a task (activity) on the case, never on the case itself:
- In the case, **Log it in** picks one of the case's tasks, or *A new task on this case* (the default). A new task gets a title (your note, unless you type one) and is created as completed, unless you tick *Keep the new task open*.
- **Log time** on My day always creates a new task with your note as its title.
- The Time list in the case shows which task each entry sits in.
- With connector version 6 or older, NetSuite still puts the time on the case itself, and the Hub warns about this.

**Time spent is h:mm.** The box shows time as h:mm (0:00), for example 0:03 or 1:15. Pick one of 3min, 6min, 9min, 12min, 15min, 18min, 21min, 24min, 27min, 30min, 45min, 1h, 1h15min, 1h30min or 2h, or type the time. What you type (1:15, 75, 1h15min) is tidied to h:mm when you leave the box, and the time list and totals use h:mm too.

In the case's email box, **Write the message for me** drafts the reply to the client's latest email. You can type key points first, for example *fix is in testing, we'll confirm by Friday*, to steer it.

The AI is told to:
- use only facts from the case, the emails and the development team's progress (unknowns become [blanks] to fill in)
- answer the client's question first, then give the status and the next step
- stay professional, courteous and calm
- never blame or expose the support or development team, never mention DevOps numbers, sprints or internal comments, and never admit fault or offer credits
- keep it short and sign off with your name

Blanks still to fill in are listed under the box, and **Send email** asks before sending a message that still has one. *Improve my text*, *Make it shorter*, *More formal* and *Friendlier* polish what you wrote, with Undo.

### Reassigning while you work

- **CRM case:** on the case's Overview, under Details, choose a consultant in **Reassign the case to** and click **Reassign**.
  - The Hub changes Assigned To in NetSuite under your own login, so it needs connector version 4 or later.
- **DevOps item:** in the DevOps tab, under the state, type or pick a name or email in **Reassign to** and click **Reassign**.
  - The list holds the Hub's team and everyone seen in DevOps, developers included.
  - **Unassign** clears the assignee.
- **Let them know in Teams** (ticked by default when you're signed in to Teams) sends the new owner a short message.

### Tagging people in the DevOps discussion

Type **@** and part of a name in *Add to the discussion*, then pick the person from the list (arrow keys and Enter work too). The list comes from people the Hub has seen on DevOps items, plus the DevOps directory.

When you post, each picked name becomes a real DevOps mention, so that person gets DevOps's notification. A name typed without picking, like @Bruwer, is looked up and tagged if exactly one person matches. If nobody matches, the Hub asks before posting it untagged. The message under the box shows who will be tagged.

### More automation options (build 47)

- **Then** can also assign the CRM case (to a person, or to whoever auto-assign suggests), assign the DevOps item, add a DevOps tag, change the DevOps priority, put a follow-up in someone's Schedule, or log a completed activity on the case.
- **Send a Teams message** goes to the case owner, the DevOps owner, both, **specific people** (any email in the organisation) or **a Teams group chat** the connected Teams account is in. Group chats are read with the Chat.Read permission the Teams connection already has; no new permission is needed. Teams *channels* are not offered: they need extra Microsoft permissions (ChannelMessage.Send, Team.ReadBasic.All).
- **Only if** has more criteria: CRM priority, category, escalated to, not assigned yet, key client, owner on leave, hours idle or open, number of linked DevOps items, a linked DevOps item overdue, DevOps due date set, number of comments, created by and remaining work.
- **When › Every few hours** runs every 1 to 9 hours between 08:00 and 17:00 (SAST) on the chosen days. **How often › At most every N hours** never acts outside 08:00 to 17:00.
- A follow-up for someone else is saved in their NetSuite calendar (connector version 8); their Hub shows it within 5 minutes.

### Schedule: who can see whose
- Each consultant's arrangements are saved in this browser straight away and, with connector version 8, as **events in their NetSuite calendar** (public, with the Hub's details at the end of the event's message). They come back on their other computers within 5 minutes. A change made to the event in NetSuite comes back to the Hub, and an arrangement deleted in the Hub is set to *Cancelled* in NetSuite (nothing is deleted).
- **Show schedule for** (Schedule page, and *Today's schedule* on My day), for the administrator (unlocked): **Me**, **Everyone**, **Choose people…** (tick the people you want), or one person. Several people show together, with each person's name on their arrangements. The choice is shared by both pages and remembered.
- Other people's schedules are read from NetSuite with your own NetSuite login, so NetSuite must be connected in your Hub.

### My day for Everyone
Michael can choose **Show My day for › Everyone**: the whole team's open work in one list, with each person's name on their tickets, and everyone's schedule today. Read-only; scorecards and to-dos are per person. The **Total issues** bubble counts each client problem once: a case with its linked DevOps items is one issue.

### My day: status lights and who we're waiting for
Each ticket shows a **CRM** line and a **DevOps** line (up to two DevOps items):
- **Robot** for the last update: green within a day, orange due for an update, red past the update target (Targets › Update within), grey when the date isn't known.
- **Waiting on**, CRM (from the case status): *Client* (Waiting for Customer, Pending Info, Awaiting feedback…), *Developers (DevOps)* (escalated to DevOps / development), *Escalation: team* (Escalated To), *Third party* (vendor, supplier), or *Us: consultant*.
- **Waiting on**, DevOps: *Developers: who has it*, or *Us* when it's back with support (a state listed under Assign cases › Limits, or assigned to someone in People & access), or *Us: close the case* when the DevOps item is done but the case is open.

### Where things are set
- **Settings › People & access:** the users of the Hub: who they are, can they sign in, their working days, and KPI targets (team and their own).
- **Team › Assign cases › Set up:** everything about how cases are given out: who gets cases (skills, seniority, pace, hours, limits, client types, strategic clients, leave and half days), limits, priority and client rules, client types, subject rules, what matters most, case size and working time.

### Leave and half days
- Leave from/to (with a note), and **half days off** (morning 08:00–13:00 or afternoon 13:00–17:00), per person under Team › Assign cases › Set up › Who gets cases.
- Someone on leave (also during their half day) gets no new cases, and their finish dates are planned around leave and half days.
- **Away today**, under Team › Assign cases, lists the active support cases of people on leave today, with a suggested colleague and a Reassign button.

### Auto-assign (Team › Assign cases)
- **Who gets a case:** only people ticked under *Who gets cases*, who are not on leave and have room. Among them the best fit wins (product, category, seniority, the client's recent consultant, workload, finish date, fair share).
- **Limits (never flood people):** max active support cases (team default, or per person), max new cases a day, and max days of work already waiting. At a limit: nothing new. Everyone full: the case waits, says why, and goes out as soon as someone has room.
- **Active support work:** a person's open cases, except cases whose linked DevOps items are all still with the developers. It counts again once a DevOps item is closed, assigned to the consultant, or in one of the listed states (default: Resolved, Done, Closed, Ready for Testing, Waiting for Support, Info Required, More Info Required, Feedback).
- **Clients & their consultants:** a client is matched by name (or part of it), an exact email address, or an @domain. The email comes from the case's *Email* column in the NetSuite saved search. The people are ranked; the first with room gets the case. *Only these people* or *Prefer these people*. **Priority** clients jump the queue, are assigned without the automatic wait, and may go over a limit for their own consultants (can be switched off under Limits).
- **Subject rules:** whole words or phrases in the case subject send it to chosen people, in order (*only* or *preferably*).
- All lists (words, clients, emails, people, DevOps states, "not assigned yet" names) are typed like email addresses: Enter, comma or Tab adds one, ✕ removes it, ◀ moves a person up.

### Teams messages from automations

A Teams message sent by an automation is listed under **Team › Teams reminders** (marked *Automation: name*). It's tracked like the other reminders:
- *Acted on time* when the case is updated, or when the person changes the DevOps item.
- *Ignored* when nothing happens by the deadline.

The automation's activity list shows the same outcome next to the message.

### Auto-assign: who gets a new case

**Team › Assign cases.** A case counts as unassigned when NetSuite's Assigned To is empty, *Corporate Support* or *Dealer Support* (you can add more names under Set up › Working time).

**Modes**
- **Off.** Nothing happens.
- **Suggest.** Each new case shows who should take it, the reasons, and when they'd be done. Click **Assign**, or **Assign all as suggested**.
- **Automatic.** The Hub assigns new cases in NetSuite by itself:
  - It runs in the Hub of the administrator who switched it on, while that Hub is open and NetSuite is connected, and is recorded under their name.
  - It waits a set number of minutes first (default 15), so someone can take a case by hand.
  - It skips cases marked **No automation**, and it never assigns the same case twice.
  - If you tick it, it sends the consultant a Teams message saying why they got the case.

**How the Hub decides**
1. **How big the case is.** Difficulty rules (for example *Subject contains "migration" → Hard*, or *Priority is High → Hard*) make each case Easy, Medium or Hard. Each level has hours of work and a target in working days.
2. **When each consultant could really finish it.** The Hub works this out day by day:
   - The work they already have, in hours. Each open case is estimated by its size and age. A case waiting on DevOps counts a quarter. A case that's ready to close counts half an hour. Their own DevOps items count their Remaining Work, or 2 hours.
   - Their pace. It's measured from how quickly they closed cases over the last six months, or set to Fast, Normal or Slow.
   - Their case hours per day, minus appointments in the schedule (callbacks, follow-ups and meetings).
   - No work at weekends or on leave days.
3. **A score out of 100** from the sliders. Each slider says how much a factor counts:
   - the consultant helped this customer recently (this only counts fully if they can finish within the target)
   - they know the product, or the category
   - their seniority fits the difficulty
   - they're trusted with strategic clients
   - they have the least work
   - they can finish within the target (this counts more as the case gets older)
   - they work fast
   - they've had less than their fair share of new work over the last two weeks (and today)
4. **Rules that always apply.** The Hub never assigns a case to someone who:
   - is on leave today
   - already has their maximum of open cases, or of new cases today (unless everyone does)
   - would take more than twice the target while someone else can do it in time

   You can also switch on these rules:
   - hard cases never go to juniors
   - easy cases go to juniors first
   - cases only go to people who know the product
   - strategic clients only go to trusted staff

**Setup.** Click **Set up** to change everything on one page. Then click **Save setup**.
- **Presets:** Balanced, Keep clients with the same consultant, Spread work evenly, Fastest resolution, Develop juniors. Start with one, then adjust the sliders.
- The team table holds each person's seniority, pace, case hours per day, maximum open cases, products, categories, strategic flag and leave.
- **Why? Compare everyone** on a case shows every consultant's score per factor, start and finish dates, and why anyone was left out.
- **Workload and speed** tracks each consultant:
  - open cases and open work in hours, and when they could start something new
  - **new work against their fair share** over the last 14 days (in hours, allowing for leave and part-time hours; 100% = exactly their share)
  - cases received and closed in the last 30 days
  - median time to close over the last 3 months, with a trend against the 3 months before
  - pace, appointments and leave

  A line at the top says who got more or less than their share.

**Fair distribution.** The *Fair share of new work* slider favours whoever is under their share. **Keep it fair** (on by default) skips anyone who is well over their share (more than 150% and at least two medium cases' worth) when someone else who knows the product can finish in time. When several cases are assigned at once, each assignment is counted before the next case is placed.

### Settings › People & access
Each person is a card. Click a card to open it. The settings are grouped as follows:
- **Who they are:** name, DevOps sign-in email, NetSuite email if different, job title and phone.
- **How they work:**
  - seniority, pace and hours a day on cases;
  - the most open cases at once;
  - **working days** (auto-assign only plans on these days);
  - whether they get new cases from auto-assign.
- **What they know:** products, case categories and client types.
- **Away:** leave dates.
- **Their own targets:** per-person KPI targets. Empty means the team target.

Search and the All / Active / Inactive filter help find people. Nothing is saved until **Save changes** in the bar at the bottom.

**KPI targets.** The administrator chooses which measurements the Hub shows and sets each target. The available measurements:
- open, overdue and stale cases;
- cases ready to close and cases closed per period;
- average age and old cases;
- median time to close;
- escalated cases and new cases;
- share of reminders actioned.

The Performance screen and each person's scorecard use these measurements.

**Key clients.** For each important client, choose a first-choice consultant and up to two backups:
- **Always:** the client's cases go only to those consultants. Someone else gets the case only if none of them can take it, and the case then carries a warning.
- **Prefer:** they come first, but others are still possible.

The client is matched on its name or part of it (for example *Clover*).

### Creating a DevOps Support request from a case
On a case, go to **DevOps › Link or create**. The Hub chooses the **Support Request** type and reads from DevOps which fields that type requires, with their allowed values. It then fills in everything the case tells it:
- case number, client, practice number;
- contact, email and phone;
- product, category and priority.

Fields it filled in are marked *From the case*.
- The **Subject** says in short what was reported, for example *Hopelands: Invoice export missing tax line*.
- The **Description** is a draft. By default it is DevOps's own Support request template with its labels filled in. The alternative is the Support Hub layout: client and contact details, the issue the client reported, the latest email, and space for steps, expected and actual results, impact and what support already checked. *Improve with AI* tidies the draft.

The Hub lists any required field that's still empty before it creates the item. The new item gets the case number and a link back to the NetSuite case, and is linked on the case.

### Changing the case itself
The case's Overview has **Case details you can change**:
- the **Category** and **Sub category**. The list of sub categories follows the chosen category.
- **Change company:** find the right company by practice number, customer ID or name, and link the case to it. The old contact is cleared, because the contact belongs to the old company.
- **Contacts:** all the company's contacts, including those without an email address. You can make one the case contact, or add a new contact and optionally make them the case contact right away. New contacts also appear in the email To and Cc lists.

This needs connector version 7 and item 3 on the administrator's list (`netsuite/ADMIN_CHANGES.md`).

### DevOps numbers named in a case subject
When a case subject names a DevOps item, the Hub links the case and the item in both systems: the DevOps number goes into the case's DevOps field in NetSuite, and the case number into the DevOps item. It recognises these forms:
- *DevOps 2201* or *DevOps: 2201, 2202*
- *DO#2201* or *DO 2201* (capital letters)
- *ADO-2201*
- *work item 2201*
- *Bug 2201*

How it works:
- It runs after each refresh while NetSuite is live. Each case and item pair is done once.
- The administrator's Hub links every case. A consultant's Hub links only their own cases.
- A plain number that happens to match a DevOps item (for example *see 2252*) is not linked automatically, because it could be an invoice or another reference. It is only suggested under **Settings › Connections & data**, with **Link them** and **Not a DevOps number**.
- An item that already belongs to another case is never taken over. It is listed under Settings › Connections & data instead.
- The administrator can switch the automatic linking off on the same screen.

Inside a case, the DevOps tab and the Overview also say when the case subject or description (the case's own message, or the client's first email) mentions an unlinked DevOps item, with a one-click **Link** button.

### Automations: built by the administrator

**Only if** reads as sentences. Pick a condition from one list, such as *The CRM case is open* or *The CRM status …*. Lists of values (statuses, clients, products, people) are buttons you tick, and you can add one that isn't listed. Numbers read as *The case hasn't been updated for at least 7 days*. With two or more conditions, choose whether all or any must be true.


**Automation** is where the administrator builds their own automations, each with its own on/off switch, plus a master switch for all of them. Every automation reads **When → Only if → Then**:

- **When:** on a schedule (days and a time), or as soon as something changes. A change can be: DevOps state (optionally from/to), DevOps assignee, sprint or target date, a new DevOps comment, CRM status (from/to), CRM assignee, a new CRM case or a new DevOps item.
- **Works on:** CRM cases (with their linked DevOps items) or DevOps items (with their linked case).
- **Only if:** any number of conditions on CRM or DevOps fields, where all or any must match. Examples: status, client, client type, product, owner, days open, days since the last update, linked or not, all DevOps closed, DevOps state, type, project, sprint, tags, overdue, days to the target date.
- **Then:** one or more actions:
  - Email the client (through NetSuite, saved on the case, optionally changing the status)
  - Add to the DevOps discussion
  - Change the CRM status or the DevOps state
  - Add a CRM task for the case owner
  - Send a Teams message to the case or DevOps owner

  Texts use fill-ins such as {client}, {contact}, {case}, {devops}, {devopsState}, {planned}, {sprint}, {targetDate}, {latestComment} and {me}.
- **How often:** once per ticket, each time it happens or at every scheduled run, or at most every N days.
- **Approval:** do it automatically, or **ask me first**. Then each action waits under **Waiting for your OK**, where its text can be edited before it's approved.
- **When it's switched on:** only tickets that start matching from then on, or also the ones that already match. The Hub shows how many match first.

The editor starts from ready-made ideas that can be changed freely: keep the client updated while we work on it, tell the client the fix is ready, tell the client when the plan changes, remind the owner to close the case, thank the client for a new case, and ask the developers for a plan. It shows the automation as a plain sentence, which tickets match right now, and exactly what it would send for one of them.

**Done as the administrator.** Automations run from the Hub of the administrator who switched them on, while that Hub is open. They use that person's NetSuite login, DevOps token and Teams account, so every automated email, NetSuite change and DevOps comment is recorded under their name (Michael du Plessis). Another administrator can take over with **Run them from my Hub instead**.

**Excluding tickets.** In the case workspace, anyone can click **Exclude it from automation** and give a reason. Automations then skip that ticket and the tickets linked to it. Excluded tickets show **No automation** next to their number everywhere, and the administrator sees the list (with who excluded each one and why) on the Automation screen. Exclusions, and the record of what automations did, are kept in the browser of the Hub that runs the automations, so exclude tickets from that Hub. An exclusion can run **until a date**: from that date the ticket is back with automation by itself (noted in the activity as *Exclusion ended*). The end date can be changed or removed in the exclusion list.

The earlier built-in rules (automatic to-dos, escalations, the allocation rule and the two placeholders) and the older per-person "automatic reminders" that posted DevOps comments were retired. **Teams reminders** stay as before, at the bottom of the Automation screen.

### Connecting Teams (one time)

The Hub posts Teams messages through Microsoft Graph, as the signed-in administrator. It needs an app registration in Microsoft Entra. The Automation screen shows these steps, with the exact address to paste:

1. entra.microsoft.com › **App registrations** › **New registration**: name *AHT Support Hub*, *Accounts in this organizational directory only*. Under Redirect URI choose **Single-page application (SPA)** and paste the Hub's address (for example `https://michaelduplessis32-app.github.io/support-hub/`).
2. Copy the **Application (client) ID** and **Directory (tenant) ID** into the Hub.
3. **API permissions** › Microsoft Graph › **Delegated**: `Chat.Create`, `ChatMessage.Send`, `Chat.Read` (and `User.Read`). Then **Grant admin consent**. In most organisations only IT can do this.
4. Click **Connect Teams** and sign in.

There's no client secret. Tokens are kept only in the administrator's browser. Microsoft limits browser sign-ins to 24 hours, so the Hub asks for a quick sign-in once a day. If a send time arrives while the sign-in has expired, the Hub shows **Sign in and send**. Reminders go out only while the administrator's Hub is open. If it's closed at the send time, they go out when it's opened later that day, and a day that is missed completely is skipped. Only the Hub that connected Teams sends, so two administrators never send twice.

**Developer notes.** The portal code lives in `src/` and is built into `index.html` with `python3 build.py`. Core logic (`src/engine.js`) has unit tests. Run every test with `bash tests/run_all.sh`.
