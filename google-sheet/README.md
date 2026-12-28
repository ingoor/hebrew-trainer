# Optional: sync between your devices

You do not need this on a single device. The Hebrew Trainer works without it, and everything stays in your browser.

With it, several devices share the vocabulary and review dates, statistics, streak and badges, texts and books with your place in them, and settings.
The data is in a Google Sheet of your own, and books, pages and long texts are in the folder "Hebrew Trainer texts" in your Google Drive.
It is free and runs in your own Google account. `Code.gs` is the script that belongs in the sheet, `appsscript.json` lists its permissions.

## Set it up once

Best on a computer. It takes about ten minutes.

1. Create a new Google Sheet, for example "Hebrew Trainer". Do not use the sheet of one of the older apps.
2. In the sheet, choose **Extensions > Apps Script**. Replace the text there with the content of [Code.gs](Code.gs).
3. Open **Project Settings** (gear) and tick **Show "appsscript.json" manifest file in editor**. Go back to the editor and replace the text of `appsscript.json` with [this file](appsscript.json). Save.
4. Choose the function `setup` in the toolbar and press **Run**. Google asks you to authorise the script. It gets access to this one sheet and to files in Drive that it made itself, not to your other files. "Connect to an external service" is needed because the script talks to Google Drive by its web address.
5. Choose **Deploy > New deployment**, type **Web app**, execute as **Me**, access **Anyone**. Press **Deploy** and copy the web app address.
6. In the sheet, open the tab **Connect** and paste the address into cell B2.

"Anyone" is needed so that the app can reach the script. The script answers only when the secret key in your link is right.

## Connect a device

Open the sheet on the device, go to the tab **Connect** and tap the link in cell B4. The app opens and asks before it connects.
You can also use **Settings > Sync between devices > Copy link for another device**.

Data of the older apps: use **Settings > Data > Copy from the older apps** on one device. Sync brings it to the others.

The cloud button at the top is only there when the device is connected. A dot means that everything is synced, a ring that changes are being sent, `!` that the last sync failed.

**Keep the link private.** Whoever has it can read and change your data. Never put it in a repository. If it got into the wrong hands, run the function `newKey` in the script and connect your devices again.

## Good to know

- Connecting merges, nothing is replaced. If a setting differs, the sheet counts.
- If the same thing was changed on two devices, the later change counts. A word and its review dates are kept apart, and so are your places for reading, typing and writing.
- Text size, voice, keyboard, layout and the look stay separate on each device. The Gemini key is never synced.
- In the tab **Words** you can edit word, translation, note, status, sentence and source, and type new words in a new row. To delete a word, delete it in the app or set its status to `deleted`. A row that is simply removed comes back.
- The other tabs are only for looking.
- Removing a text removes it on all devices. Its file goes to the bin of Google Drive, where it stays for 30 days. The same happens when a text is no longer among the last 20.
- On mobile data, books wait for Wi-Fi or until you open them. Files over 100 MB stay on their own device.
- The hidden columns belong to the script.

## After a change to Code.gs

Paste it again, then **Deploy > Manage deployments > Edit (pencil) > Version: New version > Deploy**. The address stays the same, so the devices stay connected.

Checks: `node google-sheet/test/script.test.js` tests the script, `node test/sync.test.js` two devices with it. Both use simulated Google services.
