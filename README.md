# 云织村 · Cloudweave Village

An original watercolour web game. Swipe across the sky to make wind, bump clouds together to brew weather, and steer that weather onto the villagers who wished for it.

在天空里画风，把云撞成天气，再把天气送给许愿的村民。

## How to play

- **Swipe** across the sky to blow the clouds nearby.
- **Bump two clouds together** to make weather: 水汽 + 暖流 = 细雨, 暖流 + 暖流 = 晴天, 细雨 + 晴天 = 彩虹. More recipes are hidden in the weather book.
- Weather clouds sink slowly. Blow one above the house whose bubble asks for that weather, or **tap it** to drop it right away.
- A wish granted pays coins and grows the house. Granting wishes in a row builds a combo bonus.

## What keeps players coming back

| System | What it does |
| --- | --- |
| Living sky | A village day lasts about 10 minutes (dawn, day, dusk, night with moon, stars and fireflies). Seasons turn every 2 real days and repaint the land. Random background weather (overcast, drizzle, storm with thunder and gusts, snow, mist, wind) follows the season. All of them shift which clouds appear and what villagers wish for |
| Daily sky | Each day gets a seeded modifier (monsoon, rainbow festival, cold snap…) that changes spawns and rewards |
| Daily tasks | 3 random tasks a day, one free swap, and a chest when all 3 are claimed |
| Check-in | 7-day streak with rising rewards; missing a day restarts it |
| Weather book | 12 weathers and 6 base clouds to discover. New clouds arrive at village levels 2, 4, 6 (沙尘 dust) and 8 (星尘 stardust) |
| Rising pressure | The higher the village, the shorter each wish's timer and the more houses wish at once |
| Weather mischief | From level 3, turbulence flings clouds about. From level 5, a gloom cloud drifts in and swallows clouds: blow clouds away from it, or tap it 3 times to chase it off for coins |
| Workshop | 4 upgrades plus rainbow jars |
| Offline income | The village keeps earning for up to 8 hours |
| Events | Hot-air balloons drift by with gifts |
| Sound | A generative music-box soundtrack and effects, all synthesized with the Web Audio API (no audio files). Music, effects and volume can be set in Settings |

## Languages

简体中文, 繁體中文, English, 日本語, 한국어 and Bahasa Melayu. The game picks one from the browser language, and players can switch in the header.

To add a language, copy the `en` block in [js/i18n.js](js/i18n.js), translate it, and add it to `LANGS`. If it needs a different brush font for the cloud glyphs, add a rule in [css/style.css](css/style.css) and in `glyphFont()` in [js/game.js](js/game.js).

## Project layout

```
index.html            page shell
css/style.css         watercolour picture-book styling
js/i18n.js            translations and language switching
js/game.js            simulation, canvas painting, side panel
js/main.js            boot, local save, Firebase login and cloud save
js/firebase-config.js your Firebase web config
firestore.rules       Firestore security rules
```

No build step. It is plain HTML, CSS and ES modules.

## Run locally

```bash
npm install     # first time only
npm run dev     # starts Vite on http://localhost:5173 and opens the browser
```

Vite reloads the page when you save a file. Stop it with `Ctrl+C`. Any other static server works too (`python -m http.server 5173`), but ES modules don't load from `file://`.

Without Firebase config the game runs fully, but progress is saved only on that device.

## Set up login and cloud saves (Firebase)

1. Create a project at <https://console.firebase.google.com>.
2. **Build → Authentication → Get started → Sign-in method**, then enable:
   - **Google**
   - **Email/Password**. Username accounts use it behind the scenes: `name` is stored as `name@players.yunzhi-village.game`.
3. **Build → Firestore Database → Create database** in production mode. Then open **Rules** and paste the contents of [firestore.rules](firestore.rules).
4. **Project settings → Your apps → Add app → Web**. Copy the config values into [js/firebase-config.js](js/firebase-config.js).
5. **Authentication → Settings → Authorized domains**: add the domain you deploy to, for example `wcheng0820.github.io`. `localhost` is already there.

The web config is not secret, and committing it is normal. Access is controlled by the Firestore rules, which let each player read and write only `saves/{their uid}`.

## Deploy to GitHub Pages

1. Push to `main`.
2. In the repo, open **Settings → Pages → Build and deployment**, set Source to *Deploy from a branch*, and choose `main` with folder `/ (root)`.
3. The game goes live at `https://wcheng0820.github.io/yunzhi-village/`. Add that domain to Firebase's authorized domains (step 5 above).

## Notes

- Usernames: 3–16 letters, digits or `_`. Passwords: at least 6 characters.
- Username accounts have no password reset, because there is no real e-mail behind them. Players who want recovery should sign in with Google.
- Signing out uploads the save, then clears the device copy so the next person starts fresh.
