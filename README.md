![FANVAULT — Made by fans. Delivered to artists. Festival prototype for web, Android and ESP32-CAM.](docs/assets/fanvault.png)

<p align="center">
  <a href="#app-tour"><strong>App tour</strong></a> &nbsp;·&nbsp;
  <a href="#quick-start"><strong>Quick start</strong></a> &nbsp;·&nbsp;
  <a href="#camera-demo"><strong>Camera demo</strong></a> &nbsp;·&nbsp;
  <a href="#architecture"><strong>Architecture</strong></a> &nbsp;·&nbsp;
  <a href="#github-pages"><strong>GitHub Pages</strong></a>
</p>

# FANVAULT

A fan spends days drawing a portrait for an artist. At a crowded festival, how does it get backstage?

**FANVAULT** gives the fan a place to submit the drawing, a station to bring it to and a way to follow its progress. Festival staff review the submission, compare the physical artwork with the uploaded photo and supervise the handoff. Fans can also share their work in a public gallery.

**Prototype scope** · Two concept festivals, eight demo stations and 96 simulated compartments. The maps, 2027 dates, artists and demand are illustrative. No festival or artist partnership is implied.

## App tour

| Find a campaign | Vote on fan art | Find a station |
| :---: | :---: | :---: |
| <img src="docs/assets/artists.png" alt="Artist campaigns and remaining capacity" width="245"> | <img src="docs/assets/poll.png" alt="Community poll with the original Pearl Noir and Blue Ink sketches" width="245"> | <img src="docs/assets/map.png" alt="Four concept locker stations on the festival map" width="245"> |

For an interactive tour, open [`docs/index.html`](docs/index.html) in a browser after downloading the project. It works offline without an account, camera or server.

1. **Choose an artist.** Check accepted categories, capacity and deadlines. Upload a photo of a handmade gift and follow its status in **My Gifts**.
2. **Share by choice.** Publish an eligible creation with consent. Visitors can browse the gallery. Signed-in fans can like, save privately and vote in community polls.
3. **Get a place.** Selection requires a verified ticket for the same festival. When demand exceeds capacity, a raffle allocates places. Community likes and votes have no effect on selection.
4. **Bring the original.** Staff inspect the piece, supervise the deposit and record final clearance and delivery.

> **Two different codes**  
> The artwork QR identifies a submission for the camera check. The separate locker access pass requires staff inspection. A photo match alone cannot authorize a deposit or operate a door.

## Quick start

For the working application, use **Windows, Node.js 26, npm** and a Base44 app you can access. The gallery and festival map work without an ESP32-CAM.

From a fresh checkout, install dependencies and link your Base44 app if this folder is not already linked.

```powershell
npm.cmd ci
npx.cmd --yes base44@0.3.10 link
```

Set `VITE_BASE44_APP_ID` in the ignored `.env.local` file to your public app ID. Add only the optional settings you need from [`.env.example`](.env.example). Keep provider keys and device tokens server-side.

```powershell
.\Start-FanVault.cmd
```

Open [FANVAULT](http://localhost:5173/) and keep the terminal running. The launcher starts Base44 on port **4400** and Vite on **5173**. It reuses an existing FANVAULT session.

| Try locally | What to look for |
| --- | --- |
| [Artists](http://localhost:5173/artists) | Filter campaigns and compare capacity. |
| [Community](http://localhost:5173/community) | Open **Polls** to see the portrait matchup. Sign in to vote. |
| [Vault map](http://localhost:5173/vaultmap) | Switch festivals and select a station. |
| [Hardware settings](http://localhost:5173/admin/hardware) | Staff can run a camera check with the bridge connected. |

<details>
<summary><strong>Android over USB</strong></summary>

The debug APK displays the web app served by your PC. Install Android SDK Platform-Tools. To build the APK, use Android Studio's JDK 21, Android SDK 36 and Build Tools 35.0.0.

1. Run `Build-APK.cmd` to build and verify `FANVAULT.apk` from [mobile](mobile/).
2. Connect one unlocked phone, enable USB debugging and accept the authorization prompt.
3. Run `Install-APK.cmd` to install the APK, start or reuse the server, forward both ports and open the app.
4. Keep the cable connected. After reconnecting, run `Connect-Android.cmd` and tap **Reîncearcă** if the connection screen remains visible.

The PC serves web updates directly. Standalone use requires a hosted HTTPS application and a new Android build.

</details>

## Camera demo

The [Windows hardware guide](hardware/README.md) covers the AI Thinker ESP32-CAM, firmware, private configuration, Python 3.12 environment and troubleshooting. Use a private test network. Keep the camera off the public internet.

**With the board configured**, start FANVAULT, then run `Connect-Camera.cmd` with the IP shown in the serial monitor. Reuse `Start-Camera.cmd` if the saved address is unchanged.

| On the phone | At the staff console |
| --- | --- |
| Submit a drawing. In local demo mode, choose **Authorize camera check**. | Open **Hardware Settings**. Select **Test connection**, then **Capture photo** to check the frame. |
| Tap the artwork QR to enlarge it. Keep the white border visible. | Select **Start QR scanning**. Center one code in the guide. |
| Replace the phone with the original drawing when prompted. | Select **Start object verification**. Review the comparison before continuing. |

The bridge reads QR codes with ZXing and compares photos with OpenCV. A visual match cannot prove physical identity or safety. Local demo authorization is separate from the supervised deposit workflow.

## Architecture

| Layer | Implementation |
| --- | --- |
| Interface | [React 19 and TanStack Start routes](src/routes/), Tailwind CSS, TanStack Query and an [Android wrapper](mobile/) |
| Server | [Server functions](src/lib/api/) and [HTTP routes](src/routes/api/) running in the Cloudflare Vite runtime |
| Data | [Base44 entities](cofigdata_fold/entities/) for hosting and a [local D1 store](src/lib/local-store.server.js) for development |
| Camera | [Arduino firmware](firmware/FanVault/), a [Python bridge](hardware/bridge.py) and [image comparison](hardware/vision.py) |
| Project site | [Static HTML, CSS and JavaScript](docs/) with bundled screenshots and fonts |

<details>
<summary><strong>Local storage, secrets and deployment</strong></summary>

- The CLI handles sign-in and private files. Local accounts and uploads can be temporary. Leave `%LOCALAPPDATA%\FanVault\DevTemp` intact during development. If the active media directory is removed, restart and reselect the photo. Restarting cannot recover deleted files.
- Demo records persist under `.wrangler`. The [event configuration](src/lib/events.ts) supplies concept stations and campaigns. Local startup makes no production writes. In an authorized hosted demo, use **Load demo data** to create missing records before accepting gifts. The fallback catalog alone cannot provision hardware.
- The [request middleware](src/lib/auth-middleware.js) forwards the visitor's identity. Protected handlers require authentication and ownership or role checks. See [server security](AGENTS.md#server-security).
- Restart after changing `.env.local`. For hosting, configure secrets in the Base44 dashboard or with `base44 secrets set`. Read them in server handlers through `secrets.get()` from `base44:runtime`. Never prefix credentials with `VITE_`.
- `GEMINI_API_KEY` enables VAULTBOT. `GEMINI_MODEL` selects the model. Signed-in chat is limited to eight model requests per user per minute per Worker. Use a shared quota for high-volume deployments.
- `CV_SERVICE_KEY` and `CV_SERVICE_SECRET` enable Imagga checks on uploaded image bytes. Without them the app uses demo or manual review. Google Cloud Vision and the legacy custom endpoint use separate `GCV_SERVICE_KEY` and `CV_CUSTOM_KEY` credentials. Configured providers can incur charges.
- The app renders HTML through [the root route](src/routes/__root.jsx). A production build emits `dist/client` and `dist/server`. To publish the full application, verify the linked project and its secrets, then use the Base44 builder or `base44 deploy`.

</details>

## Verification

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
```

The [workflow tests](tests/workflow.test.js) use in-memory SQLite and mocked provider responses. The type check covers event configuration. After setting up the hardware environment, run the camera tests with synthetic and fixture images.

```powershell
.\.venv\Scripts\python.exe hardware\test_qr.py
.\.venv\Scripts\python.exe hardware\test_bridge.py
```

Test focus, lighting, phone glare and physical placement on the actual board before a live demonstration.

## GitHub Pages

The [showcase](docs/) is self-contained. On GitHub, open **Settings → Pages**, choose **Deploy from a branch**, select the branch containing this project and the **/docs** folder, then save. See [GitHub’s publishing guide](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).

GitHub Pages serves the tour only. Sign-in, uploads, voting and the camera bridge require the running application. The site links back to the repository automatically on standard `github.io` project URLs.

Screenshots include the **Pearl Noir** and **Blue Ink** sketches. The site bundles [Barlow Condensed](docs/assets/barlow-license.txt) and [Inter](docs/assets/inter-license.txt) under their SIL Open Font Licenses.
