# SIWES Presentation & Report Form

A mobile-first, step-by-step form where students submit the details and photos needed for their SIWES
presentation slides and/or technical report. Answers go to a Google Sheet, photos go to Google Drive,
and you get an email copy of each submission.

- **Frontend:** React + Vite (in this folder), hosted on Vercel.
- **Backend:** Google Apps Script web app ([apps-script/Code.gs](apps-script/Code.gs)).
- No database. Drafts are saved on the student's phone (localStorage for answers, IndexedDB for photos).

## Run locally

```bash
npm install
cp .env.example .env.local   # then paste your Apps Script URL into it
npm run dev
```

`npm run build` creates the production build in `dist/`.

## Setup

### 1. Google Sheet and Drive folder (already done)

`apps-script/Code.gs` is already set up with your IDs:

- **Sheet ID:** `1mEWIKPAl_tEV1Dpsv-zCyEqbWgfksHUZs8bSdZuggvc`
- **Drive folder ID:** `1hcth8NK0m1tjCLNJM04C8MSb2ESpt3L4`

Submissions are saved to a **Submissions** tab in that Sheet (created automatically), and each student gets a
sub-folder inside that Drive folder. To use a different Sheet or folder later, change `SPREADSHEET_ID` /
`PARENT_FOLDER_ID` in `CONFIG` at the top of `Code.gs`.

### 2. Add the Apps Script

1. Go to [script.google.com](https://script.google.com) → **New project** (or, in the Sheet, **Extensions → Apps Script**).
2. Delete the sample code in `Code.gs` and paste in everything from [apps-script/Code.gs](apps-script/Code.gs).
3. Optionally set `NOTIFY_EMAIL` in `CONFIG` (empty means your own Google account's email).
4. Click **Save**. In the function menu choose **setup** and click **Run**. Google will ask for permission
   (Drive, Sheets, Gmail). Click **Advanced → Go to project (unsafe) → Allow**. That's normal for your own scripts.
   The log should say `OK`, and the Sheet gets a **Submissions** tab with headers.

### 3. Deploy the script as a web app

1. Click **Deploy → New deployment**, then the gear icon → **Web app**.
2. **Execute as:** Me. **Who has access:** Anyone.
3. Click **Deploy** and copy the **Web app URL** (it ends in `/exec`).
4. Check it: open the URL in a browser. You should see `{"success":true,"status":"SIWES form backend is running."}`.

> Whenever you change `Code.gs` later: **Deploy → Manage deployments → ✏️ Edit → Version: New version → Deploy**.
> This keeps the same URL. Using "New deployment" instead creates a new URL.

### 4. Deploy the website to Vercel

1. Push this folder to a GitHub repository (the `.gitignore` already excludes `node_modules`, `dist` and `.env*`).
2. On [vercel.com](https://vercel.com), click **Add New → Project** and import the repository.
   Vercel detects **Vite** automatically (build command `npm run build`, output `dist`).
3. Under **Environment Variables**, add:
   - **Name:** `VITE_APPS_SCRIPT_URL`
   - **Value:** your web app URL from step 3
4. Click **Deploy**. If you add or change the variable after deploying, open **Deployments → ⋯ → Redeploy**,
   because Vite builds the value into the site.

Alternatively, with the Vercel CLI: `npx vercel`, then `npx vercel env add VITE_APPS_SCRIPT_URL`, then `npx vercel --prod`.

### 5. Test it

Submit a test entry from your phone with two or three photos. Check that:
- a new row appears in the Sheet,
- a folder named `SIWES-XXXXXX - Your Name` appears in your Drive folder, with files like `logbook-1.jpg`,
- you receive the email.

## How it works

- **Service choice:** Step 1 asks *PowerPoint*, *Technical Report* or *Both*. Report-only fields and steps
  (cover page details, Acknowledgements, References, extra project/safety/course fields) appear only for
  Report or Both. Only the fields for the chosen service are sent.
- **Autosave:** every change is saved to the phone after 500 ms; photos are saved in IndexedDB. Returning
  students see a "Welcome back" banner. The draft is cleared only after a successful submission.
- **Photos:** compressed in the browser (long side ≤ 1600 px, JPEG quality 0.75) when chosen, so uploads
  are small. Limit: 25 files for PowerPoint, 60 for Report/Both (to fit a full logbook); 10 MB each before compression.
- **Report mode:** figure photos (equipment, organogram, sketches) need a caption and an activity, and a
  full logbook is required. The script also writes a `List of Figures.txt` in the submission folder.
- **Submission:** a submission ID (`SIWES-XXXXXX`) is made on the phone. Photos upload one at a time, each
  retried up to 3 times. Then the answers are sent as one JSON payload. Retries are safe: re-sent photos
  replace the earlier copy, and a re-sent submission is not added to the Sheet twice.
- **Progress bars:** Apps Script can't report upload progress byte by byte, so each photo's bar shows
  waiting → uploading → done/failed, with an overall bar across all photos.
- **Spam:** a hidden honeypot field, plus server-side validation of required fields, file names and file types.

## Changing questions

All steps and fields are in [src/config/form.js](src/config/form.js). If you add a field, also add it to
`FIELDS` (or `REPEATS`) in `Code.gs` so it gets a column. New columns are added to the Sheet automatically.
Then redeploy both.
