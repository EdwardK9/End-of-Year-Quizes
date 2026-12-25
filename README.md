# End Of Year Quiz

A family quiz for a shared screen and phones. The host chooses a year, shares the six-digit PIN or join link and starts the game. The host can play on a phone or open the lobby’s play-along link in a separate tab. Each player gets one answer per question. The host reveals the answer and standings, then advances. Correct answers score 100 points. Ties share a rank.

## Cloudflare

1. In Workers & Pages choose Create application and import this GitHub repository as a Worker.
2. Use project name `end-of-year-quiz`, branch `main`, repository root, no build command and deploy command `npx wrangler deploy`.
3. Save and deploy. Open the workers.dev address. The included wrangler.toml publishes public/ and creates the SQLite-backed Durable Object binding for live rooms. No separate Pages site or database setup is needed.
4. Optionally add a custom domain under the Worker’s Settings → Domains & Routes.

## Playing

Keep the host tab open. Refreshing that tab restores the session. Rooms expire 24 hours after creation. Use a nickname. Anyone with the site URL can start a room, and anyone with a PIN can join. This is intended for small family games. Public repository files include spoilers. The 2026 pack has 55 questions. Forty use remote photos and eight have YouTube video links. The seven song questions also work from text clues.

## Song rounds

In the host lobby, expand Song rounds. Paste seven YouTube links in quiz order (5, 13, 20, 27, 35, 43, 48) and save. The equivalent Kahoot slides are 6, 14, 21, 28, 36, 44 and 49. You can also add a single URL or choose audio or video files. Start times are in seconds. Links and offsets are remembered in local browser storage on this device. Use Clear to remove a saved link. Files stay local and must be selected again on refresh.

The host requests up to 25 seconds of playback in each 30-second media round. YouTube may display titles, block a video or require a click. Use local audio for a round without visual spoilers. Players get the question and choices on their own screens. The background theme pauses for clips. Save seven links checks URL format and duplicates only.

## New editions

Copy data/2026.json to data/YYYY.json. Each entry has a question, two to four choices, zero-based answer index, seconds, icon and optional image URL. Import the new file alongside the existing import in worker/index.js and register it in editions. Push to main between games. Avoid changing an active edition during play.

For local development use Node 24, npm install and npm run dev.
