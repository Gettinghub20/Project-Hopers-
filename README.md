# PROJECT HOPPERS (Bleak Ascent)

First-person PS2-era horror parkour campaign & Runner Extraction playtest by **FAZZBUNNY Entertainment™**.

## Downloadable GitHub Releases (Android, iOS, Windows & Linux)

This repository includes an automated GitHub Actions pipeline (`.github/workflows/build-and-deploy.yml`) using Capacitor and Electron Builder—with no GitHub Pages site deployment required:

1. **Export / Push to your GitHub repository** (using AI Studio's **Save to GitHub** or `git push` to `main`).
2. In your GitHub repository, go to **Settings → Actions → General → Workflow permissions** and ensure **Read and write permissions** is enabled so the workflow can attach binaries to GitHub Releases.
3. Once the workflow finishes, open your repository's **Releases** tab (`latest-test`) to download:
   - **Android**: `ProjectHoppers-Android.apk` (enable "Install unknown apps" on Android)
   - **iOS**: `ProjectHoppers-iOS-Unsigned.ipa` (unsigned IPA — sideload with AltStore, SideStore, or Sideloadly)
   - **Windows**: `ProjectHoppers-Windows-Portable.exe` (no install) or `ProjectHoppers-Windows-Setup.exe`
   - **Linux**: `ProjectHoppers-Linux.AppImage` (`chmod +x` and run) or `ProjectHoppers-Linux.deb`

## Local Web Development

```bash
npm install
npm run dev
```
