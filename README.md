# APD SWAT Callout Tracker

Static web app (HTML/CSS/JS, no server). Works in Safari on iPhone, installs to the Home Screen, and works offline after the first load. Selections are saved on the phone (localStorage), so a callout survives closing the app.

## Files

| File | Purpose |
|---|---|
| `index.html` | Page layout |
| `roster.js` | **Roster data. Edit names here.** |
| `app.js` | Logic: selections, counts, log, roster editor, backup, saving |
| `style.css` | Appearance |
| `manifest.webmanifest`, `icons/` | Home Screen app name and icon |
| `sw.js` | Offline support |

## Publish on GitHub Pages

The site will be public: anyone with the URL can open it. The page has a `noindex` tag so search engines should not list it.

Use a computer for these steps. The GitHub website on iPhone cannot easily upload a folder.

1. Unzip `callout-tracker.zip`. Sign in at github.com. Select **+** > **New repository**. Name it (for example `callout-tracker`), set it to **Public**, and select **Create repository**.
2. On the new repository page, select **uploading an existing file**. Open the unzipped `callout-tracker` folder and drag everything inside it (all files and the `icons` folder) into the browser. `index.html` must be at the top level of the repository, not inside a subfolder. Select **Commit changes**.
3. Go to **Settings** > **Pages**. Under **Build and deployment**, set Source to **Deploy from a branch**, branch **main**, folder **/(root)**. Select **Save**.
4. Wait 1 to 2 minutes. The URL appears at the top of the Pages screen, in the form `https://<username>.github.io/callout-tracker/`.

### Updating the site later

1. Edit the file on GitHub (open it, select the pencil icon), or upload the changed files again with **Add file** > **Upload files**.
2. In `sw.js`, change `VERSION` (for example `callout-v14` to `callout-v15`), and in `app.js` change `BUILD` to match (`v15`). Do this for ANY change.
3. Commit, and wait 1 to 2 minutes for Pages to update.
4. On the phone, open the app while online. Check the **Build** label next to the title: it should show the new number. If it still shows the old one, close the app fully and reopen it.
5. Check the roster before you rely on it in a callout.

## Add to the iPhone Home Screen

1. Open the URL in **Safari** (not Chrome).
2. Tap the **Share** button.
3. Tap **Add to Home Screen**, then **Add**.
4. Open the Home Screen app once while online so it is stored for offline use.
5. **Check offline mode:** turn on Airplane Mode, close the app fully (swipe up and swipe it away), then open it from the Home Screen. It should load normally. Turn Airplane Mode off.
6. Test it: mark one member, close the app fully (swipe it away), reopen it, and confirm the selection is still there. Tap **Share status** once to confirm the share sheet opens. Then tap **End callout** twice and **Undo** (or delete the test callout from the Log).

Notes:
- The Home Screen app and a Safari tab may keep separate saved data. Use the Home Screen app for callouts.
- If the app shows a yellow "not saving" warning, Safari is in Private Browsing or saving is blocked. Selections will be lost when the app closes.

## Changing the roster

**In the app (Build v10 and later):** open **Roster**. Tap **Edit** on a member, or **Add member**. Changes save on this phone only. Removing a member clears their callout marks (Undo is offered for 15 seconds).

**In the app file:** edit `roster.js` and publish (see "Updating the site later"). Keep each member's `id` the same. Once you have edited the roster in the app, the phone keeps its own copy: use **Roster > Load roster from app file** to switch back to `roster.js`.

## Backup and restore

**Roster > Back up data** creates a file with the roster, the current callout and the Log. On iPhone, pick **Save to Files** in the share sheet. **Restore from backup** reads that file and, after a second confirming tap, replaces all data on the phone (Undo is offered for 15 seconds). Back up before you change phones or clear Safari data.

## Which version am I running?

The title shows a **Build** label (for example "Build v14"). Compare it with `BUILD` in `app.js`. If the phone shows an older build, GitHub Pages may still be updating (wait 2 minutes) or the phone has the old copy (close the app fully and reopen it while online).

## If the app shows a blank or white screen

Build v12 (Callout) and v2 (Training) show a red "The app did not start" box that names the file that failed to load, instead of a blank screen.

1. On GitHub, open the repository's main page. `index.html`, `app.js`, `roster.js`, `style.css`, `sw.js`, `manifest.webmanifest` and the `icons` folder must all be listed **at the top level**, not inside a folder such as `callout-tracker/`. If they are inside a folder, move them up or upload them again from inside the unzipped folder.
2. Open the site URL in Safari (not the Home Screen icon) and check the **Build** label.
3. If the old version or a blank screen persists, tap **Clear saved copy and reload** in the red box, or in iPhone Settings > Apps > Safari > Advanced > Website Data, delete the github.io entry. Note: deleting website data also deletes saved callouts on that phone, so back up first if you can.

## How it works

Rosters (in `roster.js`): Blue Team 12, Red Team 11, Full Team 24 (Team Sergeant Sgt. Eric Smith, D-24, plus Blue and Red). Sgt. Smith appears in his own "Team Sergeant" section at the top of the Full Team tab. Lt. Henry (D-1) is not listed.

The top switch has three sections: **Callout**, **Log** and **Roster**.

Training tracking moved to its own app, the **APD SWAT Training Tracker**, in Build v11. It has its own README.

### Callout

- **Responding** / **Delayed** / **Unavailable**: tap to record. Tap the same button again to clear it.
- **Delayed** (added 12/6/2026) = responding but late. Delayed people count toward **Confirmed responding** and also have their own **Delayed** count. In the share text they are listed under RESPONDING with "- DELAYED".
- **Unconfirmed** = members with no selection (neither Responding nor Unavailable).
- Selections are kept per member, so they carry over between the Blue, Red and Full Team tabs.
- **End callout** saves the callout to the **Log** (final status of every member plus each time-stamped change) and clears all selections. It needs two taps (the second within 4 seconds). **Undo** is offered for 15 seconds.
- **Search** filters the list by name, unit or role. Counts always cover the whole roster.
- **Share by role** sends the responding list grouped as Leadership, Operators, Breachers, Snipers, K9 and Medics. A specialty wins over a leadership title (for example "Sniper ATL" is listed under Snipers).
- **Export order:** in every exported list, the Team Sergeant comes first, then Team Leaders (Barth, Butler), then Assistant Team Leaders (Mulvaney, Weinrick), then everyone else in roster order.
- **Old callout warning**: if the selections are more than 8 hours old, a banner offers to end that callout (saving it to the Log) or keep going.
- **Callout started** shows the time of the first selection.
- Colors: the app is greys and blacks. Only Responding (muted green, ✓), Delayed (muted amber, ◷) and Unavailable (muted red, ✕) use color, and each card also shows its state in text.
- **Share status**: builds a plain-text summary (roster, time, responding names by team, unavailable, unconfirmed). Each name includes unit number and role, for example "Sgt. Matt Barth (D-14, Team Leader)" (roles added in Build v9). It opens the iPhone share sheet. Pick Messages and add the other team leaders. If sharing is not available, the text is copied and shown on the page so you can paste it. The summary covers the roster that is open. The button names it (for example "Share Blue Team status"), and a Blue or Red Team summary says that the other team is not included.

### Log

- **Current callout**: every status change with its time, newest first.
- **Saved callouts**: the newest 50 ended callouts. Tap one to see its log, **Share record** (final status and time-stamped log as text), or **Delete** (two taps, with Undo).
