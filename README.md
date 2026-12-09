# MeetSphere — Bring Everyone Together

MeetSphere is a video conferencing desktop and web application featuring real-time WebRTC audio/video, screen sharing, live captions & transcription, AI meeting summaries, noise suppression, virtual backgrounds, collaborative whiteboard, breakout rooms, waiting room, host controls, and calendar scheduling.

## Install on PC (Windows Desktop App)

Build the native Windows installer (`.exe`) and portable app:

```bash
npm install
npm run desktop:win
```

Output installers are generated in `release/`:
- `MeetSphere Setup 1.0.0.exe` — Standard Windows installer (creates Desktop & Start Menu shortcuts and registers `meetsphere://` deep links)
- `MeetSphere 1.0.0.exe` — Portable single-file Windows executable

You can also install MeetSphere as a Progressive Web App (PWA) directly from Chrome or Edge using the **Install App** button in the dashboard header.

## Connecting Across Different PCs

1. **Same Wi-Fi / LAN**:
   - Launch MeetSphere on Host PC and click **New meeting** (or open **Settings → Server & Network** to view your PC's LAN URL, e.g., `http://192.168.1.25:3001`).
   - Copy the invite link and send it to another PC.
   - On the other PC, paste that full invite link into **Enter a code or link** (or set the Signaling Server URL in **Settings → Server & Network**).

2. **Across the Internet**:
   - Deploy `server/` + `dist/` (`npm run build && npm start`) to any Node host (Railway, Render, Fly.io, or a VPS with HTTPS).
   - Set that server URL in **Settings → Server & Network** on each PC (or paste any meeting link hosted on that server).
   - For strict corporate NATs/firewalls, you can optionally add a TURN relay server in **Settings → Server & Network**.
