# Debt Note (iOS PWA)

A mobile-first Progressive Web App (PWA) to track personal borrows and debts on iPhone/iOS completely free.

## Features
- **Screen 1 (People List):** Lists each person and the **final net balance** colored **Green** (others pay you) or **Red** (you pay them), plus a **Mark Done (✓)** icon with a confirmation popup to settle & remove a person.
- **Screen 2 (Person Borrow Notes):** Tap any person to view all borrow notes between you and them (reason, date, green/red amount), add or edit notes, and tap **Mark Done (✓)** on any note to confirm and remove it.
- **100% Offline & iPhone Home Screen Ready:** Includes `manifest.json`, iOS `apple-touch-icon.png`, safe-area layout, `localStorage` persistence, JSON backup/restore, and an offline `sw.js` Service Worker.

## Deploy & Use on iPhone for Free (\$0)

### Fastest Way (No Git or CLI required — 30 seconds)
1. Open **https://app.netlify.com/drop** (or **Cloudflare Pages → Direct Upload**) in your browser and create a free account if needed.
2. Drag and drop this entire `debt-note-pwa` folder onto the page.
3. You will immediately get a free `https://...` URL.
4. On your **iPhone**, open that URL in **Safari** → tap **Share** → **Add to Home Screen**.

### Local Preview on Windows
Run with Node.js:
```powershell
npx serve .
```
