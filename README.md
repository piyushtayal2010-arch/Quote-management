# Quote Maker (PDF -> Google Drive)

This is a minimal Node.js app that lets you create a simple quote in the browser, generate a PDF server-side (via Puppeteer), and upload the PDF to Google Drive.

Setup (quick):

1. Install dependencies

```powershell
cd "c:\Users\rspcb\Downloads\QuoteProject"
npm install
```

2. Google Drive API credentials

- Go to https://console.developers.google.com/
- Create a project, enable the Google Drive API
- Create OAuth 2.0 Client ID credentials (type: "Desktop" or "Web application")
- Add an authorized redirect URI. If you use the included endpoints, set one like: `http://localhost:3000/oauth2callback`
- Download the JSON and save it as `credentials.json` in the project root.

3. Authorize the app

- Start the server: `npm start`
- In your browser open `http://localhost:3000/` and click "Authorize Google Drive" (or go to `/auth`). Sign in and allow the requested scope. The token will be saved to `token.json`.

4. Create a quote and click "Generate PDF and upload". If authorized, the server will upload the generated PDF to your Drive and return file info.

Notes and next steps

- The app saves generated PDFs to `./tmp`. These are not cleaned automatically.
- For unattended server uploads consider using a Service Account (requires granting it access to the target Drive/folder) or a Drive Service account + domain-wide delegation.
- This repo is minimal and intended as a starting point; add robust error handling and security for production.

Expose to mobile / get a public link
----------------------------------

If you want to open the app on your phone, you can either use your computer's LAN IP (if your phone is on the same Wi‑Fi) or create a secure public tunnel with ngrok or localtunnel.

Option A — LAN (same Wi‑Fi)

- Find your PC's IP address (PowerShell):

```powershell
ipconfig
```

- Look for the IPv4 address (e.g. 192.168.1.42). Start the app (`npm start`), then open on your phone's browser:

```
http://192.168.1.42:3000
```

Note: Windows firewall may block incoming requests; allow Node.js / port 3000 through the firewall if needed.

Option B — ngrok (recommended — HTTPS)

- Install ngrok (or just use npx which will download/run it):

```powershell
cd "C:\Users\rspcb\Downloads\QuoteProject"
npm install
npm run tunnel:ngrok
```

- The command will print a forwarding URL like `https://abcd-1234.ngrok.io`. Open that on your phone.

Option C — localtunnel (simple, free):

```powershell
cd "C:\Users\rspcb\Downloads\QuoteProject"
npm install
npm run tunnel:lt
```

- localtunnel will print a URL such as `https://randomsub.localtunnel.me` you can open on your phone.

Which to use
- If you want HTTPS and a reliable, production-like tunnel, use ngrok. ngrok has a free tier suitable for development.
- localtunnel is simpler and sometimes faster to get going, but the URL may change each time.

Security
- Don't expose sensitive credentials. Keep `credentials.json` and `token.json` private (they're in `.gitignore`).

