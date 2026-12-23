# Framehouse

A responsive movie and series discovery site with cinematic title pages, a watchlist, playback history, season browsing and title discussions.

## Run locally

Use Node.js 18 or newer. In this folder, run `npm start` and open [Framehouse](http://127.0.0.1:3000/). No package installation is needed.

Run `npm run check` for syntax checks and `npm test` for focused server tests.

## Progressive Web App

The site includes an installable web manifest and a service worker that caches the app shell for offline startup. API requests, comments, watch-party updates and video streams are never cached. Deploy Framehouse over HTTPS (or use localhost while developing), then use the browser's install option.

## Render deployment

`render.yaml` defines the Framehouse Node web service and health check. Put this project in a GitHub repository, then in Render choose **New + → Blueprint** and connect that repository. Render will create the `framehouse-movies` service; its expected URL is `https://framehouse-movies.onrender.com`. If Render assigns a different URL, set `FRAMEHOUSE_SERVER_URL` to that URL when building the Android app. The free Render plan may sleep when idle, so its first request can take longer.

## Android app (Capacitor)

Install dependencies with `npm install`, then run `npm run android:sync`. This builds the web assets into `dist/` and syncs the Android project. Open the `android/` folder in Android Studio, allow Gradle sync, then choose **Build → Build Bundle(s) / APK(s)**. Install Android Studio with its Android SDK and bundled JDK first.

The packaged app loads its UI locally and sends catalog, playback relay, comments and watch-party requests to the Framehouse server. The build defaults to `https://framehouse-movies.onrender.com`; override it in PowerShell before syncing if your Render URL differs:

```powershell
$env:FRAMEHOUSE_SERVER_URL = "https://your-framehouse-service.onrender.com"
npm run android:sync
```

Capacitor's Android WebView origin is allowed by the server's CORS policy. Keep this project and the deployed Node server on the same release when updating the app.

## Catalog and playback

Framehouse uses the [Coreframe Movies API](https://coreframemovies.up.railway.app/) for its homepage, catalog, search, title details, episodes, streams and captions. The homepage and Top 10 shelf use the same `/home` response. The app relays API calls through its own server and proxies authorized media URLs with byte-range support so seeking works in the player. The player supports quality/source selection, playback speed and picture fit, brightness/contrast, custom subtitle font, size, color, position, background and delay, plus a sleep timer and scene-frame previews while seeking.

The site uses a small preview catalog if the API is unavailable. Preview titles cannot be played. Search also checks the locally cached catalog.

The API supplies season and episode counts. When a matching show is available, [TVmaze](https://www.tvmaze.com/api) supplies episode names, artwork, dates, ratings and summaries. TVmaze data is credited in the episode section under [CC BY-SA](https://creativecommons.org/licenses/by-sa/4.0/). Recap links open YouTube search results for the selected season. Summaries may contain spoilers.

## Discussions

Each title has a generated discussion starter and a comment form. Visitors can post with a display name and reply to comments. The server stores comments in `data/comments.json` and refreshes the discussion about every 20 seconds. Display names are unverified.

The local preview binds to `127.0.0.1`. For a shared site, run the server on a host reachable by your users and keep its data directory on persistent storage. The `PORT`, `HOST` and `COMMENTS_FILE` environment variables can be configured for that deployment. A public deployment also needs an appropriate moderation and account strategy.

Watch history, saved titles and player preferences remain in each visitor's browser. Watch parties use short room codes and synchronize play/pause/position to the host for people watching the same title and episode. Party rooms are held in server memory, support up to 10 participants, and end when the host leaves or the server restarts; run a single shared server process for participants to meet in the same room.

## API and media relay

`npm start` serves Framehouse and same-origin relays for the Coreframe Movies API and its media CDNs. The API relay only allows documented read-only catalog and playback routes. The media relay accepts HTTPS media from the API's configured CDN domains, forwards `Range` and `If-Range`, and returns partial-content headers to support seeking. Restart the site after changing server files.
