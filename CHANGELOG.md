# AHT Support Hub: builds

Every change to the Hub gets the next build number. Times are South African time (SAST, UTC+2). The number shows at the bottom left of the Hub; click it to see what changed. `build.py` reads the newest entry from this file.

## Build 152 · 2026-12-15 17:04
- **Fixed: the 3CX web address didn't save** when the whole address bar was pasted (e.g. `https://…3cx…/#/people`): the Hub now keeps just `https://name[:port]` from whatever is pasted (with or without https://). The result (Saved / what's wrong) shows in the 3CX section itself; before, the message sat behind the open Your account window. If the settings can't be saved for everyone, it's saved for you and says why

## Build 151 · 2026-12-15 16:46
- **3CX setup moved to Your account** (with Azure DevOps and NetSuite CRM): the 3CX web address (an administrator saves it for everyone; otherwise each person for themselves) and the address to paste once in the 3CX Web Client › Settings › Integration, with Copy and Try it. Settings › Connections & data no longer has the 3CX section

## Build 150 · 2026-12-15 16:29
- **3CX calls, Phase A**:
  - **Who is calling**: 3CX's Web Client opens the Hub with the caller's number (`…/support-hub/?call=%CallerNumber%`, set once per consultant in 3CX › Settings › Integration). The Hub shows **Call from 011 555 0101** with the client (and contact) it belongs to, their **open CRM cases**, **DevOps items** and closed cases, **+ New case for this client** (client, contact and number filled in) and **Call back**. An open Hub tab takes the call over, so there's only one Hub
  - numbers are matched on their last 9 digits (+27…, 27…, 0…, spaces): NetSuite's contacts and clients (connector version 11), numbers seen on cases opened in the Hub, and clients chosen for a number before
  - unknown number: search the client by practice number, code or name; the Hub remembers it for next time
  - **📞 Caller** (top of every screen): look up any number by hand
  - **Making calls**: 📞 Call buttons for the case contact, the practice and the client's contacts dial through the 3CX Web Client (its own tab, reused)
  - **Settings › Connections & data › 3CX phone system**: the 3CX web address, and the address and steps each consultant sets in the 3CX Web Client
- Connector version 11: new *phoneLookup* (read only)

## Build 149 · 2026-12-15 15:55
- **+ New case** (top of every screen): make a NetSuite CRM case from the Hub, with the fields of a new case on your NetSuite case form (connector version 11 reads them, with their choices and which ones NetSuite requires, marked *):
  - Subject; **Client** found by practice number, client code or name (never NetSuite's anonymous account); **Contact** from the client's contacts (fills in their email and phone); Priority, Status, Origin, Profile; AHT|CATEGORY with its **sub categories**; Type; anything else your case form requires (e.g. Product); Description
  - **Assigned to**: you by default, another consultant (Teams message) or nobody (team queue); AHT | SECURITY CHECKED = Yes when assigned
  - missing required fields are named and outlined before anything is sent; NetSuite's own checks run when it saves
  - afterwards: *Case N made* with **Open the case** and *Make another case*; the case is on My day straight away
- Connector version 11: new *newCaseForm* (read only) and *createCase*

## Build 148 · 2026-12-15 13:59
- **Connector version 11: AHT | SECURITY CHECKED is set to Yes** when a case is assigned to a support consultant (Grab, Reassign, auto-assign, automations, and cases assigned in NetSuite). The field is a Yes/No list on the AHT case form: the connector picks its "Yes" choice (a tick box or a text field works too)

## Build 147 · 2026-12-15 13:41
- **NetSuite connector is now version 11**: version 10 (the file uploaded before 15 December) is what's live in NetSuite; everything added to the connector since goes into version 11 (status check, Grab without the employee search, Security check, assignedBy, suggestClient, required fields, Profile, sturdier email pictures). The file's header lists what version 11 adds
- The Hub says "version 11" for what needs the new connector (e.g. *Required in NetSuite*), and a Grab refused for "permission to access employee data" now explains that version 11 fixes it (or the role's Lists › Employees permission)

## Build 146 · 2026-12-15 13:20
- **Pictures in clients' emails**:
  - pictures are recognised by NetSuite's file type too, so a screenshot saved without ".png" in its name still shows as a picture
  - pictures NetSuite saved on the **case** (not on the email) show in the client's email that came in within 10 minutes of them
  - the rest show under **Pictures on the case** at the top of Emails (click one for full size)
  - **Files** tab: pictures have **View** next to Download
- Connector (version 10 file updated): email attachments come with their file type; if NetSuite doesn't allow the combined search, each email's attachments are read on their own, so pictures still arrive

## Build 145 · 2026-12-15 12:55
- **Team › Auto-assign › 2. Client type › Profile in NetSuite** (new, standard in every Hub): a case whose NetSuite **Profile** is *AHT Corporate Support* counts as Strategic and glows **red**; *AHT Dealer Support* counts as Dealer and glows **blue** (and goes in that order). More profiles can be added. The profile comes from the saved search (a Profile column) and from the case when someone opens it
- Connector (version 10 file updated): the case's Profile is sent with the case

## Build 144 · 2026-12-15 12:39
- **A linked CRM case and DevOps item show once on My day**, however they're linked: also when only the case's DevOps field names the item (the DevOps item has no case number yet). The card keeps both lines (CRM and DevOps) and the more urgent next step

## Build 143 · 2026-12-15 12:14
- **NetSuite's anonymous account is never left as the client** (N159462 ANONYMOUS ACC FOR EMAIL SUPPORT CASES): such a case gets a red **Link the real client** card at the top of Overview, shows "⚠ Client not linked" on My day, and **can't be closed** until the real client is linked
  - **Suggested clients**: the client of the contact with the sender's email address, clients with that email address or (for a company domain) an address at it, practice numbers named in the email or description, and the clients of other cases from the same email address
  - **Search** by practice number, client name or description; numbers found in the email can be searched with one click
  - **Link this client** puts the client on the case (with the sender as the contact when NetSuite knows them)
- **Contact, the same way**: the person who sent the email is shown first ("sent the email"); if they're a contact but not the case contact, *Make them the case contact*; if they're not a contact yet, *Add them as the case contact* opens the form filled in from the email (name and address)
- **Security check ticked by default** whenever a case is put on a support consultant's name: Grab, Reassign, auto-assign, automations and cases assigned in NetSuite (the watching Hub ticks those)
- **Connector (version 10 file updated)**: new *suggestClient* (read only) and *securityCheck* actions; *assignCase* ticks the Security check in the same save. The field is found by its label "Security Check", or set custscript_aht_shc_sec on the deployment

## Build 142 · 2026-12-15 11:51
- **Grab works like Reassign in the case**: clicking Grab opens the case on Overview, chooses the person who clicked in *Reassign the case to* and reassigns it to them (no Teams message to yourself). The result shows next to the Reassign field and in My day; it's still recorded as grabbed from the team queue

## Build 141 · 2026-12-15 10:59
- **My day shows the change straight away** instead of after the next NetSuite/DevOps refresh:
  - **Grab**: the case moves to your Active support at once (counts, Not assigned and the team queue too), and NetSuite's list is asked for again
  - **Working on a ticket** (email, activity, time, status, category, escalation): the case shows as updated just now; the status and owner NetSuite sends back with the case go into My day
  - **DevOps changes from the Hub** (state, owner, comments): the item's state and last change follow at once
  - **Closing the case panel** redraws the screen behind it

## Build 140 · 2026-12-15 10:21
- **Nobody links DevOps by hand any more**: a DevOps number named in a case subject or description (also a plain number that matches a DevOps item, in the subject or the description) is linked automatically, in the background and as soon as the case is opened. The case panel says "Linking it…" instead of a Link button; with only DevOps connected the case number goes on the DevOps item straight away and the case side follows once NetSuite is live. *Not this one* stops a wrong number
- **Overview › Required in NetSuite**: the fields NetSuite's case form requires, with what's filled in; missing ones in red, with a count. Connector (version 10 file updated) sends them with the case

## Build 139 · 2026-12-15 10:05
- **Sheldon Browne** (sheldon.browne@altron.com, Consultant: Customer Support, Corporate Support) added to People & access in every Hub as an **administrator**, once (later changes stay)

## Build 138 · 2026-12-15 09:58
- **Connector (version 10 file updated): Grab works for roles that can't see employees.** Taking a case yourself no longer looks you up in NetSuite's employee list (it uses the signed-in user), so "You do not have permission to access employee data" doesn't stop a Grab. Assigning someone else from such a role gives a plain message: the role needs Lists › Employees (View)

## Build 137 · 2026-12-15 09:46
- **Every case and DevOps item is linked in both systems automatically**, whichever of the three places names the link:
  1. the case's DevOps field lists an item → the case number is written on the DevOps item
  2. a DevOps item's Case Number names a case → the DevOps number is added to the case
  3. a DevOps number in the case subject or description → both get it. A plain number that matches a DevOps item is now linked when it's in the subject; in a description it stays a suggestion (descriptions are full of other numbers)
- **Opening a case links the DevOps numbers it names straight away** ("DevOps 2271 linked automatically (named in the case description)") instead of offering a Link button
- Each pair is linked once: a link removed by hand isn't put back. Settings › Connections & data › *Linking cases and DevOps items* explains it and lists what was linked and from where
- Conflicts (the case and the DevOps item name different partners) are still left for a person to sort out

## Build 136 · 2026-12-15 09:32
- **A Teams message for every case put on a consultant's name** (on by default, switched on once in every Hub; Team › Auto-assign › Tell the consultant in Teams):
  - assigned in the Hub, by hand or automatically, or reassigned while someone is away (as before)
  - **new:** by an automation's "Assign the CRM case" action, from the case panel's Reassign, and **in NetSuite** (by someone, or NetSuite's own rules): one Hub keeps watch (the one that runs automatic assigning or automations, else the administrator's) and sends the message a few minutes after the case appears on their name, saying who assigned it
  - **no message** when they grab a case from Not assigned or put it on their own name themselves (in the Hub, or in NetSuite: the connector reads the case's system notes)
  - one message per case and person; the first look is only the starting point (no messages for cases already with people)
- **Connector (version 10 file updated)**: new read-only action *assignedBy* (who last changed Assigned To, from the case's system notes)
- Fixed: the one-time switch-on of the Teams message was undone when a Hub already had auto-assign settings

## Build 135 · 2026-12-15 08:22
- **Closing a case / changing its status is checked**: after the change the Hub reloads the case from NetSuite, and if NetSuite didn't keep the new status it says so plainly ("NetSuite didn't keep the new status: the case is still …") instead of "Status changed"
- **The new status shows on My work straight away** (closed cases drop off) instead of waiting for the saved search to refresh
- **Connector (version 10 file updated)**: setStatus checks the status in NetSuite after the quick update; if it didn't stick, it saves the full case record (which runs NetSuite's own checks and returns its reason), and reports when a workflow or script puts the status back
- **Email: the status choice is clearer**: it now sits next to Send email as "Case status after sending: No change (stays In Progress)", with a line saying it's optional and what it's for (e.g. Waiting on client, or Closed if the email resolves it)

## Build 134 · 2026-12-14 23:23
- **My targets › Reminders attended to** shows ✓ how many were attended to and ✗ how many were ignored (last 30 days) next to the percentage, as on Staff performance

## Build 133 · 2026-12-14 23:16
- **Response times use each person's last 5 working days** instead of the last 7 calendar days: weekends, SA public holidays and their own leave and project days are skipped (a half day counts), so after leave they're measured on the working days before it

## Build 132 · 2026-12-14 23:04
- **Two response times on My targets** (working time, Mon–Fri 08:00–17:00, last 7 days):
  - **First response to new cases**: under 2 working hours, from a new case being given to them (from a queue, or new with them) to their first response
  - **Response to work back with me** (new): under 4 working hours, from a ticket coming back to them to their next response. Back = a case waiting on development whose DevOps item was sent back to support, a case already in progress handed to them by someone else, or a DevOps item assigned back to them. Their response = any later change to the case or its DevOps item, or an email, activity, status, time or DevOps update from the Hub
  - The Hub starts these clocks only on changes it sees itself; a Hub that already had the targets gets the new one (4 hours) after First response, its own numbers kept

## Build 131 · 2026-12-14 22:39
- **My targets: the same six targets for every consultant** (set once in every Hub; personal targets are gone):
  - **Active support**: fewer than 10 (the number on My work › Active support)
  - **CRM case closed, DevOps still open**: none
  - **DevOps closed, CRM case still open**: none
  - **Reminders attended to**: 90% or more
  - **New cases assigned today**: 10 or more; fewer expected when someone is away part of the day (e.g. a morning off: 4 of 9 hours → 4), and not counted on a weekend, public holiday, leave or project day
  - **Active support response time**: under 2 working hours on average (last 7 days), from a case becoming theirs to their first response (the status moving on from Not Started, or an email, activity, status or time from the Hub); a case still waiting counts once it's past 2 working hours
- **Working time** is Monday to Friday 08:00–17:00: weekends, South African public holidays, leave and project days and the half of a half day aren't counted
- **Not assigned (team): "Take it" is now "Grab"**

## Build 130 · 2026-12-14 22:28
- **Call Centre switched off** (once, in every Hub): Petunia Thipe, Freddy Mahlaka, Gasie Van Rooyen, Inga Bacela, Ntombi Khoza, Ntswaki Mogola, Nyiko Shiburi, Pheladi Tjale, Phidolia Moloto. They can't sign in, get no cases, and are left out of Staff performance, Away today, the team lists and counts. They stay in Settings › People & access (team "Call Centre"): tick **Can sign in** to bring someone back
- The support team everywhere leaves out people who are switched off

## Build 129 · 2026-12-14 22:00
- **Team › Away today › Give it to** lists **every support person**, not only those the Hub would pick: first those with room (best first, with their score, the suggestion already chosen), then everyone else with the reason they weren't suggested (at their limit, away, doesn't get cases automatically). Choosing one of those asks to confirm, then reassigns

## Build 128 · 2026-12-14 21:54
- **Escalate to** on a case is a search box: type part of a department or name (e.g. "dev") and it finds it, or pick from the list that drops down. It says what it matched ("Escalates to Development"), lists the choices when several match, and says when nobody by that name is in NetSuite's Escalate To list. Escalate switches on once one is found
- **Client's tickets:** the CRM cases and DevOps items tables fit the panel: fixed columns (ticket, where it sits, linked, dates), text wraps, no sideways scrolling. On a narrow screen each ticket is shown as a block

## Build 127 · 2026-12-14 17:23
- **Faster.** With 3000 cases, in Chrome: My day 1.5 s → 0.1 s (redraws 0.5 s → 0.04 s), search 0.4 s per key → 0.04 s, Not assigned 0.7 s → 0.1 s, Assign cases 0.7 s → 0.2 s, the automation check every minute 0.4 s → 0.02 s
  - the number next to Not assigned in the menu was worked out by planning every waiting case's assignment on every redraw; it's now just a count
  - one redraw works each thing out once (each case's details, everyone's work, the assignment plan) instead of many times
  - each consultant's work calendar (weekends, leave, half days, appointments) is worked out once per redraw, not for every case × person
  - search waits until you pause typing; the automation check reads only what it compares

## Build 126 · 2026-12-14 16:24
- **Fixed: Active cases in Assign cases didn't match My work.** Who gets cases (and the Max active limit) now counts exactly what the consultant sees under My work › **Active support**: their cases that are with us, their DevOps items with support, a case and its DevOps item once; not work that's with the developers. It used an older rule and counted CRM cases only
- **Staff performance:**
  - **Open now** is what's on their My work right now (a case and its DevOps item once), with how many are active support; it counted every case and DevOps item separately
  - **Hours logged** also finds the person by their NetSuite email or their name (someone whose NetSuite email differs, e.g. benjamin.padayachee@ for Basim, showed no hours)

## Build 125 · 2026-12-14 16:17
- **Team › Assign cases › Set up › Who gets cases › Only these people for a category** (new): pick one or more categories or sub categories and the people, in order
  - **Only these people**: nobody else is suggested or given those cases; if they're all full or away, the case waits for them (Not assigned says so). Consultants who aren't named can't **Take it** from Not assigned (team) or the search either
  - **These people first**: they come first, anyone else can still get it
  - a category also matches its sub categories ("Payroll" matches "Payroll - Payslips"); the first rule that matches counts

## Build 124 · 2026-12-14 16:07
- **My work › search finds everyone's open tickets:** type a case or DevOps number, client, subject, product or person and **All open tickets** lists every open CRM case and DevOps item that matches, whoever has it: where it sits, who has it, what's linked, and **Open here** / **Open CRM** / **Open DevOps** (and **Take it** for a case nobody has). Your own matching work stays below under **In my work**
- A number the Hub hasn't loaded (closed, or not in the lists): **Open DevOps N** and **Find CRM case N in NetSuite** right away

## Build 123 · 2026-12-14 15:58
- NetSuite connector: the title line at the top of the file now says Version 10 (it still said Version 9; the file itself was already version 10)

## Build 122 · 2026-12-14 15:17
- **Fixed: Dealer (blue) cases listed among Strategic (red) ones.** The order and the glow worked out a case's type differently (the order also used the older prioritisation list and NetSuite's client type). Both now use the same type, so in Not assigned, Not assigned (team) and auto-assign: Strategic (red) first, then Dealer (blue), then Corporate and the rest; oldest first within each. (★ jump-the-queue clients and Project clients still go before them, as set up)

## Build 121 · 2026-12-14 14:58
- Client types by email, added once to every Hub (Team › Assign cases › Client types): **@eezieitsolutions.co.za → Dealer** (blue glow) and **@healthrad.co.za → Strategic** (red glow). A case from those addresses gets the type, its place in the queue and the glow, also when NetSuite didn't link the customer

## Build 120 · 2026-12-14 14:45
- **My work › Not assigned (team)**: a 4th box, first, for everyone in the team: every open case nobody has yet (empty, Unassigned, or a support queue such as Corporate Support / Dealer Support), with how many are urgent or soon
  - in the same order as Not assigned: ★ priority clients first, then Project, Strategic, Dealer, Corporate, the rest; oldest first (then by case number). Each card shows its place in the queue, the client type glow, how old it is and where it's escalated to
  - **Take it** makes the case yours in NetSuite; it moves to your Active support. **Open** / **Open CRM** to look first. The status filter (Urgent / Soon / On track) works here too: urgent when waiting more than 2 days, soon after 4 hours

## Build 119 · 2026-12-14 12:36
- **Fixed: how old a ticket is.** The Hub read NetSuite's created date without its time (14/12/2026 12:31 pm became midnight), so a case logged at 12:31 showed as "12 hours old". The time is now kept everywhere dates come from NetSuite: a new case shows e.g. "3 min old" or "5 hours old". When NetSuite only gives a date, it shows "came in today", "came in yesterday" or "4 days old", never hours from midnight
- **Teams message when a case is assigned:** the consultant gets a Teams message each time a case is assigned to them (by hand, automatically, or reassigned while someone is away), with the case number and subject, the client and its type, product, priority, when it was logged, why them, and a link to the case. Now on for everyone (Team › Assign cases › Set up › Working time › Tell the consultant in Teams). Sent from the Microsoft account connected under Teams reminders; Assign cases warns when Teams isn't connected in that Hub

## Build 118 · 2026-12-14 12:22
- **Open CRM case** button at the top of every ticket, also when you open a DevOps item: it opens its CRM case in NetSuite (even when the case isn't in the Hub's list, e.g. closed). Replaces "Open in NetSuite"
- **Client's tickets** (new tab in a case or DevOps item, with the number of open tickets): every CRM case and DevOps item of the client
  - each case: where it sits (Active support, With development, DevOps done: case to close, Not assigned yet, Closed), who has it, its linked DevOps items (state and who), logged and last update
  - each DevOps item: where it sits (With support, With development, Not assigned yet, Closed), who has it, its linked CRM case, created and last change
  - **Open here** opens it in the Hub, **Open CRM** / **Open DevOps** opens it in NetSuite or DevOps; the ticket you're on is marked **You're here**; **Show closed ones too** for the history

## Build 117 · 2026-12-14 12:12
- **Case › Tasks & time › Work done on this case** (new): every task and activity on the case with the whole message written in it, who did it, when, and the time logged on it. Still to do first, then what was done, newest first (Show all after 10). Completed tasks are no longer hidden behind a link
- NetSuite connector version 10 now sends a task's message up to 8000 characters (was 2000)
- **Fixed: dark mode in My targets** (the This week box was light grey), and the same for the Assign cases explanation box, the KPI preview and the schedule picker

## Build 116 · 2026-12-14 11:56
- **Team › Away today** (new tab between Assign cases and Performance, with the number of cases next to it): the list that was at the bottom of Assign cases
  - only **Active support** cases, as on My day: cases whose open DevOps items are all with the developers aren't listed (they wait for development either way)
  - who is away (leave, half day or project) and until when, with how many of their cases need someone; then each case with a suggested consultant and **Reassign**

## Build 115 · 2026-12-14 11:37
- **Client type from "Assigned to":** Team › Assign cases › Client types has a new table, **Cases assigned to**. A case NetSuite has assigned to one of these counts as that client type: it goes first in that order and glows on My day and Not assigned in the type's colour
  - standard: **Corporate Support → Strategic (red)**, **Dealer Support → Dealer (blue)**; add or remove any
  - the Hub remembers where a case came from: when it assigns a case from the queue (and when it has seen a case in the queue before NetSuite moved it), the type and glow stay on the consultant's My day

## Build 114 · 2026-12-14 11:28
- **Fixed: dark mode.** The Active support / With development / All my work boxes and the Staff performance cards were white with light text in the dark themes. They now use the theme's own background, and the lane colours are brighter in Dark and Dusk

## Build 113 · 2026-12-14 11:21
- **Automation conditions:** two new ones at the top of the list: **The CRM case is [30] days old or older** and **The DevOps item is [14] days old or older** (counted from the day it was logged or created; just type the number of days)
- **Category conditions** at the top too: **The CRM category**, **The CRM sub category** and **The CRM type**, with the values on the cases as buttons to pick (category and sub category are the AHT fields once NetSuite connector version 10 is uploaded)
- The automation's summary reads e.g. "the CRM case is 30 days old or older and the DevOps item is 14 days old or older"

## Build 112 · 2026-12-14 09:38
- **Fixed: work missing from My day when someone's name in NetSuite or DevOps differs from their Hub name.** Basim Padayachee's email is benjamin.padayachee@altron.com, so cases assigned to "Benjamin Padayachee" didn't count as his. A case or DevOps item now counts as someone's when the name matches their Hub name, the name in their email address, their NetSuite email, or a name under **Also known as**
- New in Settings › People & access, per person: **Also known as** (other names they have in NetSuite or DevOps, comma between)

## Build 111 · 2026-12-14 09:22
- **My day › My work split in two:** **Active support** (the case is with us: new cases, follow-ups, DevOps items assigned to support, cases or DevOps to close) and **With development** (every open DevOps item on the case is with the developers)
  - three boxes at the top: Active support, With development and All my work, each with how many and how many are urgent or soon. Click one to show only that work (remembered)
  - All my work: two sections, Active support first, then With development, each grouped Urgent / Soon / On track
  - **Status filter:** Urgent, Soon, On track (one or more, with counts); Show all statuses clears it
  - every work item says which work it is (Active support / With development) and its **Next step**; the List layout has the same filters, the badge and a Next step column
  - Everyone (Michael): one chip per consultant with their support and development work and urgent count; click one to see only their work
- **New colour rule:** work with development whose CRM case had no update for more than 5 days shows **Soon**: "Keep the client posted". It never turns Urgent. Change it under Settings › My day colours

## Build 110 · 2026-12-11 22:34
- Staff performance: **Days available** count South African working days only: Monday to Friday, public holidays left out (New Year, Human Rights Day, Good Friday, Family Day, Freedom Day, Workers' Day, Youth Day, Women's Day, Heritage Day, Reconciliation, Christmas, Day of Goodwill; a holiday on a Sunday moves to the Monday)
- **Reminders** column (shorter heading): ✓ attended to and ✗ ignored in the period
- **Hours logged** next to Activity: the time each person logged on activities in NetSuite in the period, in hours and minutes. Needs NetSuite connector version 10 (now also with this)

## Build 109 · 2026-12-11 22:16
- The section is called **Staff performance** and is locked with the other administrator sections (support users don't see it until it's unlocked)

## Build 108 · 2026-12-11 22:03
- **Staff performance is its own section** in the menu, between Schedule and Not assigned (no longer on My day). It's locked with the other administrator sections (Unlock / administrator sign-in)
- **Period:** Today, Yesterday, This week, Last week, This month, Last month, or your own **From** and **To** dates (remembered). Live when the period includes today
- **Time away per person** for the period: leave days, project days and half days (from People & access), **Days available** (working days minus time away) and **Closed per day** (closed ÷ days available), so a manager can see who was away before comparing. People away the whole period are marked and left out of the averages

## Build 107 · 2026-12-11 21:43
- **My day › Today's performance** (new, live): your numbers for today next to the team's
  - Closed today (CRM cases + DevOps items), Activity today (your tickets that changed today), New in today, Reminders attended, each with the team average and where you stand (e.g. "2nd of 6")
  - a table of the support team for today (Closed, Activity, New in, Reminders attended, Open now), you highlighted; people on leave are shown but left out of the averages. **Show less** hides the table
  - updates with every refresh; counts from midnight
- **Scorecard is now "My targets"**, in plain words: e.g. My open tickets, DevOps past due date, Tickets waiting for an update, Cases to close, Reminders attended to; "Aim: no more than 10" instead of "Target ≤ 10"; overall On target / Some targets need attention / Behind on targets. This week: New cases to me, Leave days, CRM cases closed, DevOps items closed
- **Teams reminders screen reworked**: one board at the top, **Reminded tickets attended to**, per person: reminded, attended to, waiting, not attended, a score and last week's result. A ticket counts once (the latest reminder decides). Click a name to see the tickets
  - starts again every Monday by itself; **Start again now** (administrator) restarts the count for everyone. Nothing is deleted
  - the detailed statistics (response times, Teams messages sent, every reminder) are folded under **More detail**

## Build 106 · 2026-12-11 21:21
- **Type and Priority** can be changed on the case, next to the category and sub category (Do something › **Save changes**). Type is NetSuite's standard Category field, labelled Type on the AHT case form
- **Escalation** on the case (under DevOps number): see who the case is escalated to, **Escalate** it to another department or person with a reason (the status becomes Escalated), and **take it off** one of them or **De-escalate all** (once nobody has it, the status goes back to In Progress). Same names as NetSuite's Escalate To list. Logged in the Hub's activity log
- Both need NetSuite connector version 10 (now also with these changes)

## Build 105 · 2026-12-11 21:03
- **Case category fixed:** the case shows the case's **AHT|CATEGORY** and **AHT|SUB-CATEGORY** (as in NetSuite), not NetSuite's standard Category. Needs NetSuite connector **version 10** (the CRM administrator uploads it; item 1 on the admin list)
  - the case list also takes the AHT|CATEGORY / AHT|SUB-CATEGORY columns when the saved search has them
  - until version 10 is uploaded, the case says the category may differ from NetSuite, and the category can't be changed from the Hub (so nothing is saved in the wrong field) or block closing

## Build 104 · 2026-12-11 20:53
- On Azure, Settings › People & access says **Settings for everyone** (kept on the server) instead of "on this computer"
- New **Change log** there (administrators, on Azure): when, who and what changed for every saved setting, newest first, in SAST

## Build 103 · 2026-12-11 20:31
- SETUP-AZURE.md: the first sign-in moves the settings with Download all Hub settings / Load that file (the new address has its own browser storage)

## Build 102 · 2026-12-11 20:19
- **Ready for Azure: Microsoft 365 sign-in with 2-step verification, and settings on a server for everyone.** Once IT has set it up (see SETUP-AZURE.md), the Hub runs on Azure Static Web Apps:
  - everyone signs in with their Microsoft 365 work account; 2-step verification comes from the company's Microsoft settings; only people IT assigned to the app get the sign-in
  - the Hub also checks its own user list: only people in Settings › People & access with **Can sign in** ticked get in; anyone else sees "You don't have access" with the account they used and Sign out. Untick someone and they're out at once
  - users, teams, clients, KPI, colours, targets and automation rules are kept in Azure Table Storage: the same for everyone, and only an administrator can change them (the server refuses anyone else)
  - administrator rights come from the sign-in, not a PIN; the Unlock button is gone there. New **Access** choice per person: User or Administrator
  - two administrators saving at once: the second is told to reload instead of overwriting; every save is logged (who, when, what changed)
  - each person's DevOps sign-in or token, NetSuite link and to-dos stay on their own computer
- New in People & access: **Download all Hub settings** and **Load Hub settings file** (a backup, and the way to move everything to the new address)
- The current GitHub address keeps working as before until the switch

## Build 101 · 2026-12-11 15:50
- New users in the **Development team**: Pratik Bhagwan, Clement Kiewiets and Sizathu Ntuli (@altron.com). Added once to every Hub. They sign in with their own DevOps token, and My day shows their own DevOps items and any CRM cases assigned to them
- New **Team** field per person (Settings › People & access › Who they are): Support (standard) or **Development**. Development people:
  - never get support cases (not in Assign cases, suggestions or the automatic run)
  - aren't "us": a DevOps item assigned to them is with the developers, so the case waits for development (On track) instead of "with support – action needed"
  - aren't sent the Teams reminder about support work

## Build 100 · 2026-12-11 15:43
- Case screen: the case's **own category and sub category** always show and are selected, also when NetSuite's lists leave them out (an inactive category, or a list NetSuite filters or cuts short). The details list shows the sub category too. Nothing from the previous case's category choice carries over to the next case
- Saved search columns: a column named "Category" is the category; a "Type" / "Case type" column only counts when there's no category column. A "Sub Category" column is read as the sub category
- Connector version 9 (not uploaded yet): the sub category field is found by its exact label ("Sub Category") first, not an older look-alike field

## Build 99 · 2026-12-11 14:04
- My day work items: the buttons (Open / Close / Update DevOps, Open CRM, Open DevOps) sit above each other in a narrow column on the right, so the item's details get more room. On a small screen they go full width under the item

## Build 98 · 2026-12-11 13:53
- Tests updated for Build 97 (a case and its DevOps item on one row); no change to the Hub itself

## Build 97 · 2026-12-11 13:47
- My day: a CRM case and its DevOps item that are both yours now show as **one** work item (with its CRM and DevOps lines), not twice. The item keeps the more urgent reason and button (e.g. "Update DevOps" when the DevOps item needs action); on a tie, the case's. In the Everyone view each person still sees their own part

## Build 96 · 2026-12-11 13:36
- New client type **Project**, above Strategic. The order in which new cases are assigned (and listed on Not assigned) is now: ★ jump-the-queue clients, then **Project, Strategic, Dealer, Corporate**, then everyone else (Standard); oldest first within each. When a case's name and email point to different types, the one higher in this order wins
- Project is offered in the type lists and in "3. Glow on My day", where it glows **purple** by default (can be changed)

## Build 95 · 2026-12-11 13:27
- The **time** is shown next to the created date (24-hour, e.g. "created 9 Sept 2026 14:05"): on each My day work item (CRM case and DevOps item), the Created column in the List view, and "Created … at 14:05" on Not assigned and Team › Assign cases. When NetSuite only gives a date, no time is shown

## Build 94 · 2026-12-11 13:20
- Client type for a case with **no customer linked** in NetSuite: the Hub now looks for the client's email address in more places, not only the saved search's Email column:
  - the case's own email address and any addresses written in its description (read in the background with the descriptions; needs connector **version 9** for the case's own address)
  - the saved search's Description column, when it has one
  - the client, contact and senders on the case's emails, once someone has opened the case in the Hub (kept on this computer)
- So a case glows (and goes first in the queue) for a Strategic or Dealer client by its customer name **or** an email address that contains what's set under Client types
- Connector version 9 (not uploaded yet): caseTexts also returns each case's email address

## Build 93 · 2026-12-11 13:05
- Standard client types, batch 3: **23 Dealer** lines (BIT, Chrismart, Computer Solutions, Datasolve, Elsolve, Flexitron, Runtech, Contact Computers, Ian Richards / CDT Medical, Questit, JH Computers, Joan Boddy, Medvic, Perfect Solutions, Maysolve, 3GI, Parys, Pracworx) and **SABN, South African Bank Note (Strategic)**, each with its email addresses. Given once to every Hub: a client already listed keeps its type and gets the addresses; an address already on another line isn't added again
- A Client types line can now have **only an email address** (no client name): it's saved and matched on the address alone. Two lines for the same client are saved together with both addresses

## Build 92 · 2026-12-11 12:47
- The 15 standard strategic clients now come with their email addresses (Hopelands @hopelands.co.za, Toyota @toyota.co.za, Sandton Oncology @sandtononcology.co.za, Impala Platinum @implats.co.za, University of Pretoria @up.ac.za, North West University @nwu.ac.za, Stellenbosch @sun.ac.za, VWSA @vwsa.co.za, the Cancer Care practices @cancercare.co.za, Isuzu @isuzu.co.za). Given once to every Hub, to the matching client line when it has no addresses yet
- Client type by **name OR email**: a case counts as a client's type when either the customer's name or the case's email address matches. When they point to different types (or NetSuite's own client type column says something else), the one that goes first wins: Strategic, then Dealer, then the rest. This drives the glow, the strategic rules and the queue order

## Build 91 · 2026-12-11 12:26
- The client-type glow (Strategic red, Dealer blue, …) and its badge now also show on the **Not assigned** screen, the Not assigned panel on My day, and the list on Team › Assign cases. It uses the customer's name or the case's email address, like My day

## Build 90 · 2026-12-11 12:13
- **Which clients go first** when cases are assigned (automatic run, suggestions, Assign all, and the order of the Not assigned lists): ★ jump-the-queue clients, then **Strategic**, then **Dealer**, then everyone else; oldest first within each
- Client types (Team › Assign cases › Clients & their consultants): each line has an **Email contains** field (e.g. `@isuzu.co.za, isuzu`). A case whose email address contains one of these counts as that client's type, also when NetSuite didn't link the customer. It counts for the queue order, the strategic rules and the My day glow. The customer's name is still checked first

## Build 89 · 2026-12-11 12:06
- **Isuzu Motors South Africa (N1581259)** added to the standard strategic clients, next to the 14 from Build 87. Hubs that already have those 14 get Isuzu too, once (a Hub that already lists Isuzu, or later removes it, keeps its own choice)

## Build 88 · 2026-12-11 10:50
- The My day glow follows the **client type**: Team › Assign cases › Clients & their consultants › **3. Glow on My day** sets a colour per type (No colour, Red, Blue, Orange, Green, Purple). Standard: **Strategic red, Dealer blue, Corporate and Standard no colour**. Types you add yourself appear there too. The badge on the work item names the type, e.g. "★ Dealer customer"

## Build 87 · 2026-12-11 10:43
- AHT's 14 strategic clients are now standard in every Hub (Team › Assign cases › Clients & their consultants › Client types): Hopelands Cancer Centre (135192), Toyota SA Manufacturing (M_113397), Sandton Oncology (19693), Impala Platinum (M_113409, M_115051), University of PTA (M_113761), North West University (M_116435), University of Pretoria (M_113347), Stellenbosch University (153448), VWSA of SA (M_113762), Drs du Toit Mcadam (134706, M_112090), Cancer Care HealthOne (2581) and Mosselbay Cancer (M_112092). Matched on customer number and name, so their NetSuite names count. They're added once; a client that's already there (full name, or another type) is left as it is, and one removed later stays removed

## Build 86 · 2026-12-11 09:52
- My day: work items for **Strategic customers** flash with a red glow and show a red **★ Strategic customer** badge, so the consultant sees them first. Only strategic customers flash (client type "Strategic" under Team › Assign cases › Clients & their consultants, or a strategic rule). On computers set to reduce motion, the glow stays on without flashing

## Build 85 · 2026-12-11 09:36
- **Not assigned** (the menu item): filter the list by **Escalated** (tick one or more: escalated to each person or team, escalated but not known to whom, or not escalated, with a count each) and by **DevOps** (all / yes: has a DevOps item / no). The same filters are on Team › Assign cases, where "Assign all" then assigns only the cases shown. Remembered on this computer; **Clear filters** shows everything again
- The **Override** button from Build 84 (it was only on Team › Assign cases) is now also on the Not assigned screen, with the same PIN, and shared between the two
- Fixed: "No new cases waiting for an owner" didn't show when the list was empty

## Build 84 · 2026-12-11 09:28
- Not assigned: **Override** button next to Off / Suggest / Automatic. It asks for the administrator PIN; while it's on you can give a case to **any consultant**, also someone at their limit (active cases, new cases today, days of work waiting) or on leave / project. They show with a warning such as "On leave today (override)", the suggestions and Assign all use it too, and the assignment is recorded as "override"
- Override is for that screen only, never the automatic run. It switches off by itself after 15 minutes, when the Hub is locked, or with the button

## Build 83 · 2026-12-11 08:14
- Left menu: **Unlock** button at the bottom left, next to Account and Sign out. It asks for the administrator PIN; once unlocked it says **Lock**
- **Not assigned, Team, Automation and Settings** only appear in the menu after unlocking (they used to show with a padlock). Locking again, or 15 minutes unused, hides them again
- **Account** (bottom left) now holds both connections: **Azure DevOps** (organisation, token) and **NetSuite CRM** (the connector link, Get cases from NetSuite, Go live, Update every 2 min). Settings › Connections & data points there

## Build 82 · 2026-12-10 22:32
- Test updated for the new standard colours (a case ready to close is Urgent); no change to the Hub itself

## Build 81 · 2026-12-10 22:26
- My day colours, new standard (as set by Michael): "All its DevOps items are closed, but the CRM case is still open" is now **Urgent**
- New rule, **Urgent** by default: **DevOps item is assigned to us, the support team**. A DevOps item on My day, or a case whose open DevOps item is with someone on the support team, says "with support – action needed". It comes after overdue, reminders and closed work, and before due soon, new case and no update. Can be changed in Settings › My day colours

## Build 80 · 2026-12-10 22:19
- Team › Assign cases › Who gets cases, each person: **Away** now has two lists, filled in like half days:
  - **Leave**: any number of stretches (first day, last day, note), each shown as a chip you can remove
  - **Project / Other**: the same, for days someone isn't available for support work (a project, training, …)
- Nobody is given cases on these days, also when planning when work can be finished. "Away today" and Reassign say whether it's leave or a project
- Only Leave counts as "Days on leave" on the scorecard; Project / Other days don't
- The older single "Leave from / to" dates are moved into the Leave list when the setup is next saved

## Build 79 · 2026-12-10 22:09
- My day, each work item (and Up next): the green button stays; **Email client**, **Log activity** and **Start timer** are gone. Two white buttons instead: **Open CRM** (the case in NetSuite) and **Open DevOps** (the DevOps item), each in a new tab. A button is greyed out when there's no case or DevOps item to open. Emailing, logging activities and the timer are still in the case itself (the green button)

## Build 78 · 2026-12-10 22:02
- My day: a CRM case whose open DevOps items are all with the developers (assigned to someone who isn't on the support team, or to nobody) is **Waiting for development**: On track, never Urgent, whatever its age or last update. It says who has the DevOps item. When a DevOps item comes back to someone on the support team, the normal colour rules apply again
- The group "Waiting on DevOps" is now called **Waiting for development**; the rule in Settings › My day colours says what it means

## Build 77 · 2026-12-10 21:46
- Scorecard: a CRM case or DevOps item that no longer shows in the Hub (NetSuite's saved search or DevOps no longer returns it) counts as **closed** for the person it was assigned to, on the day it left. It counts in This week (Cases closed / DevOps closed, with "incl. N no longer in the Hub"), in the Cases closed KPI and in your own measurements. If it shows up again, it's taken off. A big drop all at once (a list that only half loaded) is ignored. Kept on this computer for 120 days

## Build 76 · 2026-12-10 21:36
- Automation › Remind staff in Teams, step 3, **Only remind them when**:
  - **The CRM case and its DevOps item are both assigned to them** (on by default): no reminder about a case whose DevOps item is assigned to someone else, nor about a DevOps item whose case is someone else's
  - **Also about cases with no DevOps item, and DevOps items with no case** (on by default): untick to remind only about linked work

## Build 75 · 2026-12-10 21:20
- My day colours, new standard: a new CRM case (first response, within 1 day) is **Urgent**, and no update for more than **5 days** is **Urgent**. The rest stays as it was. "Back to the standard colours" now goes back to these

## Build 74 · 2026-12-10 21:05
- **Settings › People & access › My day colours**: choose for each situation whether a work item shows as Urgent (red), Soon (orange) or On track (green), and change the days (due within, new case within, no update for more than). A new optional rule makes items with no update for a long time Urgent. **Back to the standard colours** undoes your choices
- My day lists Urgent items first, then Soon, then On track
- My day: the layout buttons are swapped round: **Table** is the grouped view, **List** is the one-line-per-item view

## Build 73 · 2026-12-10 19:43
- Undid Build 72: the word Settings in the left menu is back to its normal colour, and the tree picture is removed

## Build 72 · 2026-12-10 19:36
- Left menu: the word **Settings** is pink, with a picture of a tree (no background) below it

## Build 71 · 2026-12-10 16:28
- The NetSuite connector file with the two newest changes (no task emails, practice number from AHT PRACTICE NO) is now **version 9**, because version 8 is already uploaded. The admin list says to upload version 9; the version 8 batch is moved to Done

## Build 70 · 2026-12-10 16:18
- New tasks from the Hub (Log an activity, time, kept-open tasks) no longer make NetSuite send an email; completing one doesn't either (connector version 8)
- New DevOps item:
  - The subject no longer starts with the client's name
  - The practice number comes from the customer's **AHT PRACTICE NO** field (Classification); version 8 of the connector finds that field by itself. The company's code is no longer used instead
  - No "Support Hub" tag by default (it's still in the list of tags to pick)
  - **Client Discipline Type** starts empty, even when DevOps has a default for it
  - Every new item goes to the area **Altron HealthTech\Support** (shown on the form as **Area**, so it can be changed). The Altron HealthTech project is chosen first when it's there
- DevOps discussion: paste a screenshot (Ctrl+V), drop a picture, or click **Add a picture** in **Add to the discussion**. It's uploaded to DevOps and shows inside the comment where «Picture N» is

## Build 69 · 2026-12-10 15:48
- Log an activity (on the case, and the quick Log activity on My day): **Task title** (was "What did you do?") and **What did you do - Detailed feedback required** (was "Notes (optional)"). Both are required and marked with a red *; the Hub says which one is missing and puts the cursor there. This also applies when adding more time to an open activity
- The task title becomes the NetSuite task's title; the detailed feedback goes in the task's message and on the time entry
- My day's quick Log activity now has both fields; Enter in the feedback box starts a new line instead of saving

## Build 68 · 2026-12-10 15:33
- My day: each ticket shows when the CRM case and its DevOps item were **created** (next to when they were last updated)
- My day: a **Sort** dropdown (priority; created, newest or oldest first; last update, oldest or newest first), remembered on this computer. The Table view has a **Created** column you can click to sort. Sorting by created uses the CRM case's date, or the DevOps item's when there is no case

## Build 67 · 2026-12-10 14:32
- NetSuite admin list: the check for the case Email column no longer points to CRM Cases (removed in Build 64)

## Build 66 · 2026-12-10 14:28
- NetSuite admin list: the consultants' role permissions and the shared email sender (213076) are marked as done

## Build 65 · 2026-12-10 13:53
- **Create your own KPI measurements** (Settings › People & access › KPI targets › **+ Create your own measurement**). Pick cases or DevOps items; which ones (open, closed / opened / not updated in the last N days, or all); optionally only those whose status, subject, client, category, priority, product, client type (cases) or state, type, title, tags, priority (DevOps) contain certain words; show it as a count, a percentage or average days open; and set a target (at most, at least, or none). It reads back in plain words with a live preview per person, then sits on everyone's scorecard like the built-in ones. Edit or remove it at any time, switch it on or off, and give someone their own target on their card
- **Scorecard: This week** (Monday to Sunday): cases assigned, days on leave, cases closed and DevOps closed. On My day above the scorecard, and as four columns on Team › Performance. Cases assigned = cases given to the person through the Hub this week plus their cases opened this week; leave counts their working days, half days as 0,5

## Build 64 · 2026-12-10 13:37
- **CRM Cases is removed** from the left menu (All cases, Out of step, Link check). Its live controls (**Go live**, **Update every 2 min**) and the automatic DevOps linking list are now under **Settings › Connections & data**
- **Clients & their consultants** (was "Priority & client rules") under Team › Assign cases › Set up: a short explanation with an example, each client shown as a sentence (*Clover → Petunia, then Lerato*), **★ Jump the queue** for important clients, and a plain choice for when none of their consultants has room. Client types are an optional second step on the same tab
- Settings › People & access points to the new place, with an **Open it** button
- Automation › Remind staff in Teams: **Show less / Show more**. Shown small by default, as a one-line summary (on or off, days and time, how many people, next send) with Preview and Send now; Show more opens every setting. The Hub remembers your choice

## Build 63 · 2026-12-10 12:52
- Email the client: when NetSuite gives only the sender's name, the Hub finds their address from the client's contacts (by name), the case contact or company, or their own signature in the email; otherwise the case's email address. So **To** is the person who emailed last again, with them in the dropdown
- Every other address in the email trail is found too: To and Cc of earlier emails, signatures, and quoted "From:" / "Cc:" lines (with names). They're in the To/Cc dropdown under "In the email trail", and shown as one-click suggestions below Cc ("Also on this case")
- Connector version 8 reads the sender, To and Cc addresses more reliably (one unsupported column no longer drops them all, and the sender's own email is read from their record)

## Build 62 · 2026-12-10 12:23
- Connector version 8: a task (activity) from the Hub sets only the **case**; NetSuite takes the company from the case. Setting the company too is what made NetSuite file it on the customer. It's checked after saving, and put on the case again if needed
- Log an activity: while the uploaded connector is older than version 8, the form says activities land on the customer and that version 8 fixes it

## Build 61 · 2026-12-10 12:13
- Checks updated for the Build 60 fix (no change to how the Hub works)

## Build 60 · 2026-12-10 12:02
- Fixed: logging an activity failed with "Invalid Field Value … casetaskevent". NetSuite only accepts a time entry on an **open** task, and the new task was saved as Completed before the time went in. The Hub now makes the task open, saves the time inside it, then sets it to Completed (works with the connector version 7 that's uploaded)
- Connector version 8 does the same itself, and also takes time on an existing completed task (opens it for the time entry, then completes it again)

## Build 59 · 2026-12-10 11:34
- Team › Assign cases › Set up › Who gets cases: one card per person instead of a wide table. The line shows whether they get cases, their active cases against their limit, seniority, pace, products, strategic and any leave; click it to change max active cases, seniority, pace, case hours, strategic clients, products, case categories, client types, leave (with a note) and half days off

## Build 58 · 2026-12-10 11:28
- Settings › People & access is now only for setting up users: who they are (name, emails, job title, phone, role, can sign in), their working days, and their KPI targets (team targets and their own)
- Everything about how cases are given out moved to Team › Assign cases › Set up: seniority, pace, case hours a day, max active cases, products, categories, **client types**, strategic clients, leave (with a note) and half days are under **Who gets cases** (which also shows each person's working days); the client types list and the client rules are under **Priority & client rules**
- The old "Most open cases at once" field is gone: the limit is **Max active** under Who gets cases (or the team limit under Limits)

## Build 57 · 2026-12-10 10:57
- Every case: **Category** and **Sub category** now sit right above the Status (Overview), as dropdowns with NetSuite's own lists; the sub categories follow the chosen category, as in NetSuite
- Closing a case: the Hub asks for the category (and sub category, where the category has them) before it closes; a changed category is saved together with the Closed status. "Close the case" from My day says to check them too

## Build 56 · 2026-12-10 10:50
- My day › Show My day for › Everyone: a **Total issues** bubble. An issue is one problem a client reported, counted once whether it's a CRM case, a DevOps item, or a case with its linked DevOps items. It shows how many are in both CRM and DevOps, CRM only, and DevOps only; clicking it lists one ticket per issue (the case, if there is one)

## Build 55 · 2026-12-10 09:47
- **Half days off** per staff member, morning (08:00–13:00) or afternoon (13:00–17:00): under Settings › People & access (Away) and Team › Assign cases › Set up › Who gets cases. During a half day off a person gets no new cases, and auto-assign plans their work around it (half a day's case time that day)
- Team › Assign cases: **Away today: their cases need someone**: the active support cases of people on leave today, with who could take each over and a Reassign button, so cases don't sit waiting for someone who's away
- **DevOps numbers in the case description** are linked automatically, like the subject: after every DevOps refresh and every DevOps change the Hub makes, the descriptions of new or changed open cases are read from NetSuite (connector version 8, one request for up to 200 cases), or from a Description column on the saved search. A case's description is also kept when it's opened in the Hub
- My day › Show My day for: **Everyone**: the whole team's open work in one list, each ticket with whose it is, and everyone's schedule today (read-only)

## Build 54 · 2026-12-10 09:33
- Excluding a case or DevOps item from automation now asks why **and until when**: until a date (a week ahead by default) or until someone includes it again
- On that date the ticket is automatically back with automation; the Automation activity notes it ("Exclusion ended")
- The exclusion list on the Automation screen shows the end date and lets the administrator change or remove it; the "No automation" badge shows the date
- Also when skipping and excluding from the approval queue

## Build 53 · 2026-12-10 09:01
- Settings › NetSuite and AI: AHT's connector link (`https://8589638.app.netsuite.com/app/site/hosting/scriptlet.nl?script=6506&deploy=1`) is now the default on every computer, so staff no longer paste it. Another link can still be saved on a computer; clearing the box goes back to the default
- (Build 52 was the update to the NetSuite administrator list, with no change to the Hub)

## Build 51 · 2026-12-10 08:51
- My day: every ticket shows two statuses, the **CRM** case and its **DevOps** item(s), each with a robot (traffic light) for when it was last updated and **who we're waiting for**
- Robot: green = updated within a day, orange = due for an update, red = no update for longer than the update target (Settings › People & access › Targets, now 3 days by default), grey = not known
- Waiting on, CRM: the client (status like Waiting for Customer / Pending Info), the developers (escalated to DevOps), an escalation team (Escalated To), a third party, or us (the consultant who has the case)
- Waiting on, DevOps: the developers (with who has it), or us when it's back with support (Resolved, Ready for Testing, Waiting for Support… as listed under Assign cases › Limits), assigned to someone in support, or closed while the case is still open

## Build 50 · 2026-12-10 08:00
- The NetSuite connector in the Hub is now **version 8**. The version 7 uploaded on 10 December is the file of 8 December; everything added after that (tasks on the case and Completed, pictures inside emails, screenshots from clients' emails, schedules in NetSuite) is in version 8
- The Hub checks for version 8 before putting pictures inside an email; with version 7 they're attached, with a note where each one goes, so they're never lost
- Schedule and automation messages say version 8 where it's needed

## Build 49 · 2026-12-09 22:46
- Team › Assign cases reworked: summary at the top (waiting, priority clients, with a suggestion, nobody has room); priority cases first, marked ★; each case that can't be assigned says why
- Set up is now in tabs, each showing what's set: Who gets cases · Limits · Priority & client rules · Subject rules · What matters most · Case size · Working time
- Limits: max **active support cases** per person (team default 12, or per person), max new cases a day, and max days of work already waiting. Someone at a limit gets nothing new; if everyone is full the case waits and is assigned as soon as someone has room
- Active support work = open cases, except those whose linked DevOps items are all still with the developers. A case counts again when a DevOps item is closed, assigned to the consultant, or in a state like Resolved or Waiting for Support (the list can be changed)
- Priority & client rules: match a client by name, email address or @domain (from the case's Email column); ranked consultants (first choice first, ◀ moves up); "Only these people" or "Prefer these people"; **Priority** makes their cases jump the queue, skip the automatic wait, and may go over a limit for their own consultants
- Subject rules: if the case subject contains certain words, it goes only (or preferably) to chosen people, in order
- Words, client names, emails, people, DevOps states and the "not assigned yet" names are typed like email addresses (Enter, comma or Tab adds one; ✕ removes it)
- The "not assigned yet" names (Working time) are a full-width field
- Key clients moved from Settings › People & access to these client rules (existing ones are kept)
- Workload table shows active support cases against each person's limit

## Build 48 · 2026-12-09 22:23
- Shared storage removed: no DevOps repositories or storage work items, and no *Set up shared settings* under Settings › People & access. Settings stay in the browser of the computer they're saved on; once People & access is saved there, it's the team list
- There's no access list check any more: anyone with a DevOps token uses the Hub, and the administrator sections stay locked with the password
- *Time on the Support Hub* (Team › Performance) removed: it could only work with shared storage
- Schedule: kept in NetSuite as events in each consultant's NetSuite calendar (connector version 7), so it's on their other computers and the administrator can see it; a change made in NetSuite comes back to the Hub, and a deleted arrangement is set to Cancelled in NetSuite
- Schedule › Show schedule for: **Me**, **Everyone**, **Choose people…** (pick several) or one person; with several people, each arrangement shows whose it is
- My day › Today's schedule: the same *Show schedule for* picker for the administrator
- *Show My day for* is only for Michael du Plessis, also on computers with no saved settings
- Automation follow-ups for someone else go to their NetSuite calendar

## Build 47 · 2026-12-09 21:50
- Automation › Then: five new actions: **Assign the CRM case** (to a chosen consultant, or to whoever auto-assign suggests), **Assign the DevOps item** (to a person, or to whoever has the case), **Add a DevOps tag**, **Change the DevOps priority**, and **Put a follow-up in someone's schedule** (the case owner, the DevOps owner, me or anyone, in N working days at a set time)
- "Add a CRM task" can now log a completed activity instead of a to-do; automation tasks that are to-dos stay open (they were being closed by connector version 7)
- Send a Teams message: also to **specific people** (anyone in the organisation: pick from People & access and the people in your Teams chats, or type an email; added like email addresses) or to **a Teams group chat** the connected account is in
- Automation › Only if: new criteria: CRM priority, CRM category, escalated to, case not assigned yet, key client, case owner on leave, hours since the case was updated / opened, number of linked DevOps items, a linked DevOps item overdue, hours since DevOps changed, DevOps has a due date, number of DevOps comments, DevOps created by, DevOps remaining work
- Automation › When: **Every few hours** (1, 2, 3, 4, 5, 6 or 9) between 08:00 and 17:00 SAST on the chosen days
- Automation › How often: **At most every N hours per ticket, only between 08:00 and 17:00**; a change outside those hours is handled at 08:00
- Two new ready-made automations: "Alert the team about cases nobody has" and "Cover cases while the owner is on leave"

## Build 46 · 2026-12-09 21:23
- Reminders: the administrator can list words (Automation › Teams reminders › Leave out cases whose subject contains); a case whose subject contains one gets no reminders, and neither do its DevOps items
- The words are typed like email addresses: Enter, comma or Tab adds one, Backspace removes the last, ✕ removes any
- Applies to the automatic Teams reminders and to the Reminders list under Team

## Build 45 · 2026-12-09 17:30
- Pictures pasted into an email are no longer lost with the current NetSuite connector: they're sent as attachments, with a note in the text where each one goes (inside the message once connector version 7 is uploaded)
- Faster DevOps refresh: one DevOps number that doesn't exist no longer makes the Hub ask for up to 200 items one by one; numbers that don't exist aren't asked again for a day; DevOps items of old closed cases are no longer looked up; the search for case numbers in DevOps titles runs at most once an hour
- The screen updates as soon as your work and the team's work are in; the extra lookups follow in the background
- Settings › Connections & data shows how long each step of the last refresh took

## Build 44 · 2026-12-09 17:11
- Tasks are always created on the case itself (connector version 7): the company is set before the case, and the Hub checks the task really sits on the case
- New tasks are saved as Completed unless "Still to do: keep it open" is ticked
- One form, "Log an activity": what you did, time spent and notes go into one task; time can no longer be logged on its own, only as part of an activity (a new one, or more time on an open one)
- My day's quick "Log activity" needs what you did, and keeps what was typed if saving fails

## Build 43 · 2026-12-09 16:51
- "Show My day for" is back for Michael, whether the administrator sections are locked or not; no one else sees it, even after unlocking

## Build 42 · 2026-12-09 11:32
- "Not assigned yet" moved off My day into its own section, Not assigned, right below Schedule, locked with the administrator password
- Shows the number of unassigned cases next to it once unlocked

## Build 41 · 2026-12-09 10:40
- Everyone sees every section; Team, CRM Cases, Automation and Settings are locked with the administrator password
- Unlocking also shows the administrator parts of My day; it stays unlocked until the browser is closed, Lock is clicked, or 15 minutes without use
- The password can be changed under Settings › People & access; only a scrambled check value is kept, never the password
- No more Administrator/User access per person: the password decides
- The Enhancements section is removed

## Build 40 · 2026-12-09 09:33
- Sign in with Microsoft: staff sign in with their Altron work account instead of a DevOps token (switched on once the app registration's two IDs are in auth-config.json)
- DevOps is used with that sign-in, so changes are still recorded under each person's name; the sign-in renews itself
- Clear messages when Microsoft refuses (approval needed, not assigned, wrong set-up, expired)
- Token sign-in still available until the administrator switches it off

## Build 39 · 2026-12-08 15:58
- All dates and times in the Hub are shown in South African time (SAST), whatever the computer's time zone, with a 24-hour clock
- Build times are SAST and shown as such; the times of builds 36 to 38 are corrected

## Build 38 · 2026-12-08 15:56
- Shared settings and team data can be kept in Azure Boards work items, so they work for Stakeholders (no Repos or Basic licences needed)
- One-time setup under Settings › People & access: pick the project; the Hub makes the "Support Hub settings" and "Support Hub data" areas (if allowed) and the settings work item
- Settings are only accepted from an administrator: an edit by anyone else is ignored and the administrator is told
- The storage work items are hidden from boards (Removed state) and never appear in the Hub's work lists
- A DevOps repository still works if you have one

## Build 37 · 2026-12-08 14:57
- Emails show the client's screenshots: pictures in the email body appear where the client put them, other attached pictures show as pictures; click one to see it full size
- Pictures in the message of an email from the Hub: paste a screenshot (Ctrl+V), drop it or choose it; it goes where «Picture N» is (needs connector version 7 and the new picture folder setting, otherwise it's attached)
- Maximise the case workspace (for long emails)
- New DevOps items: type Support request and priority 3 by default
- DevOps form: all fields under Information, Client Information, Tariff Information and Conversion Information, filled in from the case where possible (case number, client, client code, practice number, contact, email, phone)
- DevOps tags: choose from the project's tags or type new ones
- Screenshots in the DevOps description (pasted, or the client's pictures from the case) are uploaded to DevOps and shown in the description
- Schedule: each person has their own schedule, also when several people use the same computer; changes from a person's other computers are merged in instead of overwritten, so Today is right everywhere

## Build 36 · 2026-12-08 14:24
- DevOps items of every type (User Story, Bug, Feature, Support Request…) link to CRM cases: every case number field is found, whatever the type calls it
- DevOps items a case points to are read even when they belong to someone outside the team, so the link can be checked and fixed
- Items with the case number in the title or tags (for example "CRM 141770") are found for open cases nothing points to yet
- Writing the case number into a DevOps item uses the field that item's type has
- Several case number field names can be entered under Settings › Connections & data, shared with everyone
- Build number at the bottom left, with what changed and a notice when a newer build is ready

## Build 35 · 2026-12-08 14:07
- Administrator or User per person; users see only My day and Schedule; time on the Hub

## Build 34 · 2026-12-08 13:52
- Link cases to DevOps items named in the case subject or description

## Build 33 · 2026-12-08 13:13
- People & access cards, admin KPI targets, key-client auto-assign, DevOps Support request from a case, case category/company/contact edits

## Build 32 · 2026-12-08 12:47
- Email: To = last sender, Cc = the rest of that email, greeting by name, address book from the trail and NetSuite contacts, shared support sender (connector v7)

## Build 31 · 2026-12-08 12:34
- Log time: time spent always h:mm (0:00); quick times 3min to 2h

## Build 30 · 2026-12-08 12:14
- Track NetSuite changes for the CRM administrator in one list (netsuite/ADMIN_CHANGES.md); item 1: connector v7

## Build 29 · 2026-12-08 12:11
- Log time inside a task (activity) on the case: pick a task or create one (connector v7)

## Build 28 · 2026-12-08 11:53
- CRM Cases: show which saved search and connector version the data came from

## Build 27 · 2026-12-08 11:09
- Unassigned cases: nobody, Corporate Support or Dealer Support in Assigned To

## Build 26 · 2026-12-08 11:01
- Say exactly why the Hub can't assign yet (NetSuite not connected, or connector older than version 4)

## Build 25 · 2026-12-08 10:48
- Unassigned cases: show where the case is escalated to (NetSuite Escalated To column)

## Build 24 · 2026-12-08 10:25
- Unassigned cases: oldest first, with the CRM created date and age (My day and Assign cases)

## Build 23 · 2026-12-08 10:16
- Unassigned cases: show who created the linked DevOps item and suggest them first (switchable)

## Build 22 · 2026-12-08 09:49
- Side menu: Cases is now CRM Cases

## Build 21 · 2026-12-08 09:46
- Reassign the CRM case and DevOps items from the case workspace, with an optional Teams note

## Build 20 · 2026-12-08 09:37
- My day: administrator sees cases not assigned yet, with Assign and Close case

## Build 19 · 2026-12-07 22:06
- Connector v6: DevOps field parameter is custscript_aht_shc_do_field (the old ID was over NetSuite's 30 characters); old name still read

## Build 18 · 2026-12-07 21:57
- Fix: work timer showed by itself (shared a name with the auto-refresh interval); only a real timer is ever shown

## Build 17 · 2026-12-07 21:51
- Teams reminders: sections start open at 5 rows (Minimise is remembered)

## Build 16 · 2026-12-07 21:44
- Teams reminders: clearer consultant filter; Actioned, By consultant and Reminders show 5 rows with Show all and Minimise

## Build 15 · 2026-12-07 21:39
- Timer only runs when started by hand; a left-over timer is paused and asks to log, carry on or discard

## Build 14 · 2026-12-07 21:34
- Time buttons 1min to 2h (and typed times); to-do list above the scorecard; Enhancements for the administrator only

## Build 13 · 2026-12-07 21:22
- AI 'Write the message for me' with strict client-email rules and blank check; @mentions in DevOps discussion

## Build 12 · 2026-12-07 21:16
- Teams reminders: filter the Reminders list by consultant; remind them about all outstanding work or ticked items

## Build 11 · 2026-12-07 20:38
- Consultant My day, AI assist, plain-sentence conditions, Teams tracking for automations, one administrator

## Build 10 · 2026-12-07 20:16
- Quieter NetSuite window: tucked in the corner, focus back to the Hub, updates as data (connector v5)

## Build 9 · 2026-12-07 20:07
- Logo: linked rings mark in the side menu, sign-in page and browser tab; SVG files in assets/

## Build 8 · 2026-12-07 19:13
- Auto-assign: fair share of new work and workload/speed tracking

## Build 7 · 2026-12-07 19:02
- Auto-assign rework: capacity-aware assignment with Off/Suggest/Automatic

## Build 6 · 2026-12-07 18:40
- Automations built by the administrator (When → Only if → Then)

## Build 5 · 2026-12-07 18:09
- Show who each CRM case and DevOps item is assigned to

## Build 4 · 2026-12-07 17:58
- Show the CRM and DevOps number on every listed ticket

## Build 3 · 2026-12-07 17:19
- Case workspace: work on cases in the Hub (NetSuite and DevOps writes)

## Build 2 · 2026-12-07 14:08
- Automatic Teams reminders sent from the administrator's own Teams account

## Build 1 · 2026-12-05 17:06
- Schedule: shared schedules in DevOps (aht-support-hub-data) and an admin-only 'Show schedule for' picker; My day shows the person's schedule too
