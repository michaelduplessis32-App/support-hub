# NetSuite changes waiting for the CRM administrator

Michael collects the NetSuite changes the Hub needs here and sends them to the CRM administrator together, so the administrator isn't asked for each change separately.

**How this list works**
- Each new change gets the next number under *Waiting*. Changes to the connector script are all made in the next connector version, so one file upload covers all of them. Version 8 is uploaded (10 December); everything added since is in **version 10**, the file in this repository now.
- When Michael sends the list, the batch moves to *Sent* with the date. When the administrator confirms, it moves to *Done*.
- The detailed how-to for each kind of change is in the administrator steps doc: https://claude.ai/artifact/16TDVXGCntNcKwCMCJ5SKY

## Waiting (not sent yet)

### 1. Upload connector version 10
- **Why:** the administrator uploaded **version 8** on 10 December. These changes came after it (versions 9 and 10, all in the one file):
  - **Category and sub category:** the Hub now reads and saves the case's **AHT|CATEGORY** and **AHT|SUB-CATEGORY** fields. Version 8 reads NetSuite's standard *Category* field instead, so the Hub can show a different category from the case (e.g. "System issue - Customer environment" instead of "Clinical - HCR"). Until version 10 is uploaded, the Hub won't let anyone change the category, so nothing gets saved in the wrong field.
  - **Type and Priority:** consultants can change the case's **Type** (NetSuite's standard Category field, labelled Type on the AHT form) and **Priority** from the Hub, with the category.
  - **Escalation:** the Hub shows who a case is escalated to (the case's *Escalate To* list), can escalate it to another department or person (with the escalation message, status set to Escalated), and can take it off one or all of them again (de-escalate; once nobody is left, the status goes back to In Progress). The Hub offers the same names NetSuite's *Escalate To* list offers, so departments must be set up there the way you escalate in NetSuite today.
  - **Hours logged per person:** the Hub's Staff performance shows the time each consultant logged on cases and tasks in a period. The administrator who opens it needs to see other people's time entries: the role needs **Track Time** (or *Time Tracking*) at **View** level with access to all employees' time (Setup › Users/Roles › Manage Roles › Permissions › Transactions). Without it, the Hub only shows the hours the role may see.
  - Tasks made or completed from the Hub no longer make NetSuite send an email (*Notify assignee by email* is switched off on them).
  - The practice number is read from the customer's **AHT PRACTICE NO** field (Classification) by itself, so new DevOps items get it, and the *Practice number field* setting can stay empty.
  - The Hub gets each open case's **email address** (with the descriptions it already reads), so it knows a Strategic or Dealer client by its email when NetSuite didn't link the customer on the case.
- **What to do:**
  1. Documents › Files › File Cabinet: click **Edit** next to `aht_support_hub_connector_sl.js`, choose the version 10 file in **Select File**, keep the same name and folder, and click **Save**.
  2. Open the file again. It must say **VERSION = 10**. Nothing needs to be redeployed, and no settings change.
  3. Optional, only if the Hub still shows the wrong fields: on the deployment, set **Category field** (`custscript_aht_shc_cat`) and **Sub category field** (`custscript_aht_shc_subcat`) to the field IDs of AHT|CATEGORY and AHT|SUB-CATEGORY. (A new script parameter has to be added on the script record first: ID `custscript_aht_shc_cat`, type Free-Form Text.)
- **Check:** open a case in the Hub whose AHT|CATEGORY is e.g. *Clinical - HCR*: the Hub shows the same category, sub category, type and priority as NetSuite. Escalate a test case to a department in the Hub: in NetSuite the case's Escalate To list has it and the status is Escalated; take it off again in the Hub and it's gone in NetSuite. Log an activity on a test case: no notification email arrives. In the Hub's Staff performance, the consultants' hours logged this week appear.
- **File:** `netsuite/aht_support_hub_connector_sl.js` in this repository (version 10). It contains everything in versions 7, 8 and 9.

## Check with the administrator: may still be open from before 8 December

These were asked for earlier. Confirm whether they're done, and include any that aren't in the same batch.

- **Employees: View** on the role(s) that assign cases (Setup › Users/Roles › Manage Roles › Permissions › Lists). The Hub needs it to assign and reassign cases.
- **Consultants' email addresses** on their NetSuite employee records match the Hub's People & access.
- **The new saved search can be read by the connector.** It's `customsearch_aht_case_alert_ss_4_2_2__72`, and the error was *YOUR_SEARCH_CONTAINS_A_REFERENCE_TO_JOIN_FOR_WHICH_YOU_DO_NOT_HAVE_A_PERMISSION*. To fix it:
  - Check the connector's Execution Log to see which record the join is to.
  - Then either replace "Record : Field" columns and criteria with the case's own fields, or give the consultants' role View on that record, plus **Perform Search**.
- **Escalated To** added as a column on that saved search (Results subtab).
- **Saved search criteria** return the 137 cases from the list view. Filters on the results page don't count: the conditions must be on the **Criteria** subtab. Ideally the criteria also include cases closed in the last 6 months.

## Sent

(nothing yet)

## Done

### Batch of 10 December (connector version 8 and its settings), done as confirmed by Michael

#### 1. Upload connector version 8 (urgent: activities from the Hub land on the customer, not the case, until it's uploaded)
- **Why:** the file uploaded on 10 December is the version 7 file of **8 December 13:13**. Changes made after that are now in **version 8**:
  - Tasks from the Hub land on the case. In version 7, setting the company after the case cleared the case, so tasks ended up only on the customer.
  - Tasks are Completed unless the consultant keeps them open.
  - Pictures can be put inside emails sent from the Hub, and screenshots in clients' emails show in the Hub.
  - The case description is read, so the Hub finds DevOps numbers named in it.
  - The Hub's Schedule is kept as events in NetSuite, so Michael can see everyone's schedule (item 5).
  - The descriptions of open cases are read in one request, so DevOps numbers named in them are linked automatically.
  - The email addresses on the case's emails (sender, To, Cc) are read more reliably, so the Hub can suggest them when emailing the client.
- **What to do:**
  1. Documents › Files › File Cabinet: click **Edit** next to `aht_support_hub_connector_sl.js`, choose the version 8 file in **Select File**, keep the same name and folder, and click **Save**.
  2. Open the file again. Its second line must say **Version 8**, and the file must contain `schedSave`. Nothing needs to be redeployed.
- **Check:** in the Hub, log 15 minutes on a test case. In NetSuite, the **case's** Activities show a new completed task with a 0:15 time entry inside it.
- **File:** `netsuite/aht_support_hub_connector_sl.js` in this repository (version 8). It contains everything in version 7.

#### 2. Shared support sender for emails from the Hub (and the client's contacts)
- **Why:** when a consultant emails a client from the Hub, the client must see the consultant's name only, never their own email address. Otherwise clients start emailing support staff directly. The Hub signs each email with the consultant's name. The sender address must be a shared support address.
- **What to do:**
  1. Choose or create an employee record for the shared sender, for example **AHT Support**. Give it the support email address clients should see, and that replies should go to (the address that forwards to NetSuite's case capture). It needs no login access.
  2. Note its **Internal ID** (a number). Switch on Home › Set Preferences › General › Defaults › Show Internal IDs if the column isn't shown.
  3. On the connector **script** record (Customization › Scripting › Scripts › AHT Support Hub Connector › Edit › Parameters › New Parameter), add:
     - Label: **Email sender (employee ID)**
     - ID: `_aht_shc_from_emp` (NetSuite adds `custscript`)
     - Type: **Free-Form Text**
     - Preference: leave empty
     Save the parameter, then save the script.
  4. On the connector **deployment** (Customization › Scripting › Script Deployments › Edit › Parameters), fill in **Email sender (employee ID)** with that internal ID, then save.
  5. Check that the consultants' role can see **Contacts** (View) and **Customers** (View) (Setup › Users/Roles › Manage Roles › Permissions › Lists). The Hub lists the client's contacts in the To and Cc dropdowns.
- **Check:** in the Hub, open a case, click Email the client, and send a test email to your own address. It arrives from *AHT Support* with the support address, signed with the consultant's name. In NetSuite, it shows on the case's Communication › Messages.
- **Note:** the code for this is in version 7, which is uploaded. Only the steps above are still needed.

#### 3. Let consultants change the case's category, company and contacts from the Hub
- **Why:** on a case, consultants can now change the **Category** and **Sub Category**, see all of the company's contacts and add a new one, and move the case to the right company (found by practice number or name). They do this under their own NetSuite login, so NetSuite's permissions apply and the change is recorded under their name.
- **What to do:**
  1. **Two new connector parameters.** On the connector **script** record (Customization › Scripting › Scripts › AHT Support Hub Connector › Edit › Parameters › New Parameter), add both. Each is Type **Free-Form Text**, Preference empty:
     - Label **Sub category field**, ID `_aht_shc_subcat`
     - Label **Practice number field**, ID `_aht_shc_practice`

     Save the script.
  2. **Fill them in on the deployment** (Script Deployments › Edit › Parameters):
     - **Sub category field:** the case field ID for Sub Category, e.g. `custevent_sub_category`. Find it in Customization › Lists, Records & Fields › CRM Fields, in the ID column. If it's left empty, the connector looks for a case field whose label contains "Sub Category".
     - **Practice number field:** can stay empty. Version 8 finds the customer field labelled **AHT PRACTICE NO** by itself. Only fill it in (the field ID from Entity Fields) if that label is ever renamed.
  3. **Role permissions** for the consultants' role (Setup › Users/Roles › Manage Roles):
     - **Lists › Contacts: Create**. Edit isn't needed; the Hub never changes or deletes an existing contact.
     - **Lists › Customers: View**, so companies can be found.
     - **Transactions/Lists › Cases: Edit.** They likely have this already, because they change statuses.
     - The Sub Category field must not be hidden or read-only on the consultants' case form.
- **Check:** in the Hub, open a test case:
  - Change the category and sub category, then Save. The case in NetSuite shows the new values.
  - Add a contact. It appears on the customer's Contacts subtab.
  - Search a practice number and link the case to that company. The case's Company changes.
- **Note:** the code is in connector version 7, which is uploaded. Only the steps above are still needed.

#### 4. A folder for pictures in emails sent from the Hub (optional, needs version 8)
- **Why:** consultants can now paste a screenshot into the message of an email sent from the Hub. For the client's email program to show it inside the message, NetSuite has to keep the picture in a File Cabinet folder that can be read without a login. Without this folder, the picture is attached to the email instead, which still works.
- **What to do:**
  1. In Documents › Files › File Cabinet, create a folder, for example **AHT Support Hub email pictures**. Note its **Internal ID**.
  2. On the connector **script** record, add a parameter (Type **Free-Form Text**, Preference empty), then save the script:
     - Label **Email picture folder**, ID `_aht_shc_img_folder`
  3. On the **deployment**, fill in **Email picture folder** with the folder's Internal ID.
  4. The consultants' role needs **Lists › Documents and Files: Create**.
- **Good to know:** pictures saved there can be opened by anyone who has the exact link. The links are long and can't be guessed, the same as any picture in an email. Don't use this folder for anything else.
- **Check:** in the Hub, email yourself from a test case with a pasted screenshot. The picture shows inside the message, not as an attachment.
- **Also in version 8:** emails are read with their formatting, so the Hub can show screenshots that clients put in the body of their emails. No setup is needed for that.

#### 5. Schedules in NetSuite: let consultants create events (needs version 8)
- **Why:** the Hub's Schedule (callbacks, follow-ups, meetings, deadlines) is now saved as **events in each consultant's NetSuite calendar**, so it's on their other computers and Michael can see everyone's schedule. The Hub no longer keeps anything in DevOps.
- **What to do:**
  1. Upload connector version 8 (item 1). It includes the schedule actions.
  2. On the consultants' role, and on Michael's: **Lists › Events: Full**. This permission lets the Hub create and update events, and set an event to Cancelled. Nothing is deleted.
  3. To see other people's schedules, Michael's role must be able to see their events. Hub events are saved as **Public**, so the normal *Events* permission is enough. If his role only sees its own calendar, add **Lists › Employees: View** as well.
  4. On each consultant's employee record, check that the **email** matches the one they use in the Hub, and that the **Time Zone** (under Preferences) is *(GMT+02:00) Harare, Pretoria*. Event times are written in the user's own time zone.
- **Check:** in the Hub, add a callback in your Schedule. Within a few minutes it shows in your NetSuite calendar (Activities › Scheduling › Calendar) at the same time. Its message ends with `[AHT-Hub:…]`, so don't edit that last line. Then, as Michael, choose **Show schedule for › Everyone** on the Schedule page.

#### 6. The case's Email on the saved search (for priority clients)
- **Why:** priority clients can be recognised by the email address on the case (for example everyone from @toyota.co.za), so their new cases jump the queue.
- **What to do:** on the connector's saved search (`customsearch_aht_case_alert_ss_4_2_2__72`), Results subtab, add the case's **Email** field (the customer's email on the support case). Name the column *Email*.
- **Check:** after the next refresh, a client rule with an @domain (Team › Assign cases › Clients & their consultants) puts that client's new cases first under Not assigned, marked Priority client.


- **Connector version 7 uploaded** (10 December): the file of 8 December 13:13. It covers time inside a task, the case's category, sub category, company and contacts, the email address book and the shared sender (items 2 and 3 still need their settings).

- **Consultants' role permissions** (10 December, seen in a screenshot): Cases Edit, Contacts Create, Customers View, Documents and Files View, Employees View, Events Full, Perform Search Full, Tasks Edit. Still to check: Events Full on Michael's role too if it's a different role, and each consultant's employee email and time zone (item 5, step 4).
- **Email sender (employee ID)** set to `213076` on the connector deployment (10 December). Check that this is the shared *AHT Support* employee with the support email address, and send a test email from the Hub.

- Connector deployment Parameters set: Saved search ID, Dashboard address, DevOps number field (`custevent34`), Case reply-to address. Seen on 8 December.
