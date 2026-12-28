# Optional: sync between your devices

You do not need this on a single device. The Hebrew Trainer works without it, and everything stays in your browser.

With it, several devices share the vocabulary and review dates, statistics, streak and badges, texts and books with your place in them, and settings.
The data is in a Google Sheet of your own, and books, pages and long texts are in the folder "Hebrew Trainer" in your Google Drive, which the script makes. Drag the sheet into that folder to have everything in one place; both keep working wherever you move them.
It is free and runs in your own Google account. `Code.gs` is the script that belongs in the sheet, `appsscript.json` lists its permissions.

## Set it up

The steps are in the app, with buttons that copy the two files: [Setup guide](https://ingoor.github.io/hebrew-trainer/#guide-sync) (in the app: Settings > Setup guide).

Data of the older apps: use **Settings > Data > Copy from the older apps** on one device. Sync brings it to the others.

The cloud button at the top is only there when the device is connected. A dot means that everything is synced, a ring that changes are being sent, `!` that the last sync failed.

**Keep the link private.** Whoever has it can read and change your data. Never put it in a repository. If it got into the wrong hands, run the function `newKey` in the script and connect your devices again.

## Good to know

- Connecting merges, nothing is replaced. If a setting differs, the sheet counts.
- If the same thing was changed on two devices, the later change counts. A word and its review dates are kept apart, and so are your places for reading, typing and writing.
- Text size, voice, keyboard, layout and the look stay separate on each device. The Gemini key is never synced.
- In the tab **Words** you can edit word, translation, note, status, sentence and source, and type new words in a new row. To delete a word, delete it in the app or set its status to `deleted`. A row that is simply removed comes back.
- The other tabs are only for looking.
- Removing a text removes it on all devices. Its file goes to the bin of Google Drive, where it stays for 30 days. The same happens when a text is no longer among the last 20. The last 5 books (EPUB, PDF) always stay, also after many newer texts. Settings > Sync lists the books and where they are.
- On mobile data, books wait for Wi-Fi or until you open them. Files over 100 MB stay on their own device.
- The hidden columns belong to the script.

## After a change to Code.gs

Paste it again, then **Deploy > Manage deployments > Edit (pencil) > Version: New version > Deploy**. The address stays the same, so the devices stay connected.

The sheets of the older apps have a `Code.gs` of their own. If one of those is in this sheet, the cloud shows `!` and Settings > Sync says so; nothing is lost, and the changes are sent when the right script is back. To see which script is live, open the web app address from the tab **Connect**: the sentence names the app.

Checks: `node google-sheet/test/script.test.js` tests the script, `node test/sync.test.js` two devices with it. Both use simulated Google services.
