# SIWES Presentation & Report Form

A mobile-first, step-by-step form where Physics and Engineering Physics students (Obafemi Awolowo University,
Ile-Ife) submit the details and photos needed for their SIWES presentation slides and/or technical report.
Answers go to a Google Sheet, photos go to Google Drive, and a copy of each submission is emailed to you.

- **Frontend:** React + Vite, hosted on Vercel.
- **Backend:** Google Apps Script web app ([apps-script/Code.gs](apps-script/Code.gs)).
- **No database.** Drafts are saved on the student's phone (localStorage for answers, IndexedDB for photos).

## Current setup

| What | Value |
| --- | --- |
| Google Sheet ID | `1mEWIKPAl_tEV1Dpsv-zCyEqbWgfksHUZs8bSdZuggvc` (tab: **Submissions**) |
| Drive folder ID | `1hcth8NK0m1tjCLNJM04C8MSb2ESpt3L4` |
| Apps Script web app | `https://script.google.com/macros/s/AKfycbydz3naw_neZC4u2IVNaYiJf3_y9eM2sZq8d6M0c6RzcJkZLebS9WiWYdGdWzP8k8tS/exec` |
| Fixed for every student | Faculty of Science, Obafemi Awolowo University, Ile-Ife · Part 4 · 2025/2026 |
| Matric number format | `PHY/2022/` + 3–4 digits (students type only the digits; `16` is saved as `PHY/2022/016`) |

The Sheet and folder IDs are set in `CONFIG` at the top of `Code.gs`. The fixed faculty/level/session values
are in `FIXED` in both [src/config/form.js](src/config/form.js) and `Code.gs`. The script always saves its own
copy, so the Sheet is correct even if the website is out of date.

## Run locally

```bash
npm install
npm run dev
```

`npm run build` creates the production build in `dist/`.

## Deploying

### Apps Script (backend)

First time:

1. Go to [script.google.com](https://script.google.com) → **New project**, delete the sample code and paste in
   everything from [apps-script/Code.gs](apps-script/Code.gs). Optionally set `NOTIFY_EMAIL` in `CONFIG`
   (empty = the Google account that deploys the script).
2. Choose **setup** in the function menu and click **Run**. Allow the permissions (Drive, Sheets, Gmail):
   **Advanced → Go to project (unsafe) → Allow** is normal for your own scripts. The log should say `OK`.
3. **Deploy → New deployment** → gear icon → **Web app**. **Execute as:** Me. **Who has access:** Anyone.
   Click **Deploy** and copy the URL ending in `/exec`.
4. Open the URL in a browser. You should see `{"success":true,"status":"SIWES form backend is running."}`.

**Every time `Code.gs` changes:** paste the new code over the old, click **Save**, then
**Deploy → Manage deployments → ✏️ (Edit) → Version: New version → Deploy**.
This keeps the same URL, so nothing needs to change on Vercel. (Don't use "New deployment"; that makes a new URL.)

### Website (Vercel)

1. On [vercel.com](https://vercel.com), click **Add New → Project** and import this GitHub repository.
   Vercel detects **Vite** automatically (build command `npm run build`, output `dist`).
2. Click **Deploy**. The web app URL above is already built into [src/lib/api.js](src/lib/api.js), so no
   environment variable is needed. If you ever make a *new* Apps Script deployment (new URL), either update
   `DEFAULT_ENDPOINT` there or add `VITE_APPS_SCRIPT_URL` in Vercel's **Environment Variables**.
3. Every push to `main` redeploys automatically.
   If you change the variable later, use **Deployments → ⋯ → Redeploy**, because Vite builds it into the site.

### Test it

Open `<web app URL>?check=1` in a browser. It shows which spreadsheet the script saves to, its tabs, which tab
gets the submissions (**Submissions**) and how many rows it has. Use it whenever "nothing shows in the Sheet".

Submit a test entry from your phone with two or three photos, then check that a new row appears in the Sheet,
a folder named `SIWES-XXXXXX - Your Name` appears in the Drive folder (with files like `logbook-1.jpg`),
and you receive the email.

## How it works

- **Service choice:** Step 1 asks *PowerPoint*, *Technical Report* or *Both*. Report-only fields and steps
  (cover page details, Acknowledgements, References, extra project/safety/course fields) appear only for
  Report or Both. Only the fields for the chosen service are sent.
- **Fixed details:** faculty, institution, level and session are never asked. Step 1 shows them as a read-only
  line, and they are saved with every submission.
- **Matric number:** the input shows a fixed `PHY/2022/` prefix. It accepts 1–4 digits, pads to 3
  (`16` → `016`), and shows a clear error if it's empty or contains anything but digits.
  The script checks the full format again before saving.
- **SIWES dates:** start and end dates are required for everyone and use the phone's native date picker,
  limited to 1 Sep 2026 – 1 Dec 2026. The end date can't be before the start date. The script checks the
  same rules and saves all dates in the Sheet as DD/MM/YYYY text.
- **SIWES duration:** required, asked before the dates: 1–13 weeks or 1–3 months. Picking a start date
  suggests the matching end date (start + duration), which the student can change. The dates are compared with
  the duration (days counted inclusive; weeks = n × 7 days; months = same day n months later minus 1 day), with
  4 days' tolerance. Outside that, a message explains the gap, and the student must fix it or tick
  "These dates are correct". The Sheet gets the duration, unit, both dates, the day count and a
  **Duration mismatch** Yes/No column, all worked out again by the script. The rules live in
  [src/lib/duration.js](src/lib/duration.js) and are repeated in `Code.gs`.
- **Autosave:** every change is saved on the phone after 500 ms; photos are kept in IndexedDB. Returning
  students see a "Welcome back" banner with a "Start over" option. The draft is cleared only after a
  successful submission.
- **Photos:** compressed in the browser (long side ≤ 1600 px, JPEG quality 0.75) as soon as they're chosen.
  Limit: 25 files for PowerPoint, 60 for Report/Both (to fit a full logbook); 10 MB each before compression.
- **Report mode:** figure photos (equipment, organogram, sketches) need a caption and an activity, and a full
  logbook is required. The script also writes a `List of Figures.txt` in the submission's folder.
- **Submission (answers first):** a submission ID (`SIWES-XXXXXX`) is created on the phone, then:
  1. **Answers:** all text answers are sent and the Sheet row is written straight away, with the submission ID,
     Drive folder link and Status *Answers saved, waiting for photos*.
  2. **Photos:** sent one at a time (each retried up to 3 times). After each one, the row's
     **Photos uploaded** count is updated (out of **Photos expected**). A photo that keeps failing can be
     retried or skipped; the row is already saved either way.
  3. **Finish:** sets Status to *Complete* (or *Complete, N photo(s) missing*), fills in
     **Files that failed to upload**, writes `List of Figures.txt` for reports, and emails you.
  Retries are safe: re-sending the answers updates the same row, and a re-sent photo replaces the earlier copy.
  A row stuck on *waiting for photos* means the student lost connection before finishing.
- **Errors:** every error is written to a hidden **Errors** tab (timestamp, submission ID, step, error text)
  and returned in the JSON reply. To see it in the Sheet: **View → Hidden sheets → Errors**, or the ☰ list of tabs.
- **Progress bars:** Apps Script can't report upload progress byte by byte, so each photo's bar shows
  waiting → uploading → done/failed, plus an overall bar across all photos.
- **Spam:** a hidden honeypot field, plus server-side validation of required fields, file names and file types.

## Project structure

```
apps-script/Code.gs        Apps Script backend (Sheet row, Drive folder, email)
src/config/form.js         Every step and field, fixed defaults, matric prefix
src/App.jsx                State, autosave/restore, navigation, submission
src/components/            Field, FileGroup (photos), Repeatable, Review, SubmitPanel, Screens, Icons
src/lib/                   storage (localStorage + IndexedDB), image compression, API + retry, validation
```

## Changing questions

All steps and fields are in [src/config/form.js](src/config/form.js). If you add a field, also add it to
`FIELDS` (or `REPEATS`) in `Code.gs` so it gets a Sheet column. New columns are added to the Sheet
automatically. Then push (Vercel redeploys) and update the Apps Script deployment as described above.
