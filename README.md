# ☁️ 云织村 · Cloudweave Village

> 🌬️ Swipe the sky to make wind · 💥 bump clouds into weather · 🏡 send it to the villagers who wished for it.
>
> 在天空里画风，把云撞成天气，再把天气送给许愿的村民。

An original watercolour picture-book game for the browser. Mostly relaxed, now and then a little tense. Plain HTML, CSS and ES modules, with no build step.

🎮 **Play:** `https://wcheng0820.github.io/yunzhi-village/` (once GitHub Pages is turned on, see [Deploy](#-deploy-to-github-pages))

---

## 🕹️ How to play

| | |
| --- | --- |
| 🌬️ **Swipe** | Draw across the sky to blow the clouds near your finger |
| 💥 **Bump** | Push two clouds into each other to brew weather: 💧 水汽 + 🔥 暖流 = 🌧️ 细雨 |
| 👆 **Tap** | Weather clouds sink slowly. Blow one over the house that wants it, or tap it to drop it right away |
| 🏡 **Deliver** | A granted wish pays 🪙 coins and grows the house. Wishes in a row build a 🔥 combo |

<details>
<summary>📖 <b>All weather recipes</b> (spoilers!)</summary>

| Weather | Recipe | Unlocks at |
| --- | --- | --- |
| 🌧️ 细雨 Rain | 💧 水汽 + 🔥 暖流 | Lv 1 |
| ☀️ 晴天 Sun | 🔥 暖流 + 🔥 暖流 | Lv 1 |
| 🌈 彩虹 Rainbow | 🌧️ 细雨 + ☀️ 晴天 | Lv 1 |
| ❄️ 飞雪 Snow | 💧 水汽 + 🧊 寒流 | Lv 2 |
| 🌫️ 晨雾 Fog | 🔥 暖流 + 🧊 寒流 | Lv 2 |
| ⛈️ 雷雨 Storm | 💧 水汽 + ⚡ 电荷 | Lv 4 |
| 🧊 冰雹 Hail | ❄️ 飞雪 + ⚡ 电荷 | Lv 4 |
| 🌌 极光 Aurora | 🧊 寒流 + ⚡ 电荷 | Lv 4 |
| 🌅 彩霞 Rosy glow | 🏜️ 沙尘 + ☀️ 晴天 | Lv 6 |
| 🥵 热浪 Heatwave | 🏜️ 沙尘 + 🔥 暖流 | Lv 6 |
| 🌠 流星雨 Meteor shower | ✨ 星尘 + 💧 水汽 | Lv 8 |
| 🌙 月虹 Moonbow | ✨ 星尘 + 🌈 彩虹 (three merges!) | Lv 8 |

Base clouds: 💧 水汽 and 🔥 暖流 from the start, 🧊 寒流 at Lv 2, ⚡ 电荷 at Lv 4, 🏜️ 沙尘 at Lv 6, ✨ 星尘 at Lv 8.

</details>

---

## ✨ What keeps players coming back

| | System | What it does |
| --- | --- | --- |
| 🌗 | **Day & night** | A village day lasts about 10 minutes: 🌄 dawn → ☀️ day → 🌇 dusk → 🌙 night, with moon, stars, fireflies and lit windows |
| 🍂 | **Four seasons** | 🌸 Spring → 🌻 Summer → 🍁 Autumn → ⛄ Winter, turning every 2 real days and repainting the land |
| 🌦️ | **Living weather** | Random background weather that follows the season: ☁️ overcast, 🌦️ drizzle, ⛈️ storms with thunder and gusts, 🌨️ snow, 🌫️ mist, 💨 wind |
| 🎯 | **It all matters** | Season, time of day and weather change which clouds drift in and what villagers wish for: 🌅 rosy glow at dusk, 🌠 meteors at night |
| 📅 | **Daily sky** | Each day gets a modifier (monsoon, rainbow festival, cold snap…) that changes spawns and rewards |
| ✅ | **Daily tasks** | 3 random tasks a day, one free swap, and a 🎁 chest when all 3 are claimed |
| 🔥 | **Check-in streak** | 7 days of rising rewards; missing a day restarts it |
| 📖 | **Weather book** | 12 weathers and 6 base clouds to collect, each with an animated discovery card |
| ⏱️ | **Rising pressure** | The higher the village, the shorter each wish's timer and the more houses wish at once |
| 🌀 | **Turbulence** | From Lv 3, a swirl flings nearby clouds about. Watch for the warning ring! |
| 😠 | **Gloom cloud** | From Lv 5, a grumpy cloud drifts in and swallows other clouds. Blow clouds away, or tap it 3 times to chase it off for 🪙 |
| 🛠️ | **Workshop** | 4 upgrades plus 🌈 rainbow jars |
| 💤 | **Offline income** | The village keeps earning for up to 8 hours |
| 🎈 | **Events** | Hot-air balloons drift by with gifts. Tap them! |
| 🎵 | **Sound** | A generative music-box soundtrack, rain and wind ambience, and effects, all synthesized with the Web Audio API (no audio files). Toggle music, effects and volume in ⚙️ Settings |

---

## 🌏 Languages

🇨🇳 简体中文 · 🇹🇼 繁體中文 · 🇬🇧 English · 🇯🇵 日本語 · 🇰🇷 한국어 · 🇲🇾 Bahasa Melayu

The game picks one from the browser language, and players can switch in ⚙️ Settings.

<details>
<summary>➕ <b>Adding a language</b></summary>

1. Copy the `en` block in [js/i18n.js](js/i18n.js) and translate it.
2. Add it to `LANGS`.
3. If it needs a different brush font for the cloud glyphs, add a rule in [css/style.css](css/style.css) and in `glyphFont()` in [js/game.js](js/game.js).

</details>

---

## 🚀 Run locally

```bash
npm install     # first time only
npm run dev     # starts Vite on http://localhost:5173 and opens the browser
```

- 🔁 Vite reloads the page when you save a file. Stop it with `Ctrl+C`.
- 🐍 Any static server works too (`python -m http.server 5173`), but ES modules don't load from `file://`.
- 💾 Without Firebase config the game runs fully, but progress is saved only on that device.

## 🗂️ Project layout

```
index.html            🏠 page shell
css/style.css         🎨 watercolour picture-book styling
js/i18n.js            🌏 translations and language switching
js/game.js            ☁️ simulation, sky, canvas painting, panels
js/audio.js           🎵 generative music and sound effects
js/main.js            🔑 boot, local save, Firebase login and cloud save
js/firebase-config.js ⚙️ your Firebase web config
firestore.rules       🔒 Firestore security rules
```

---

## 🔐 Set up login and cloud saves (Firebase)

<details>
<summary>Step-by-step setup</summary>

1. 🆕 Create a project at <https://console.firebase.google.com>.
2. 🔑 **Build → Authentication → Get started → Sign-in method**, then enable:
   - **Google**
   - **Email/Password**. Username accounts use it behind the scenes: `name` is stored as `name@players.yunzhi-village.game`.
3. 🗄️ **Build → Firestore Database → Create database** in production mode. Then open **Rules** and paste the contents of [firestore.rules](firestore.rules).
4. 🌐 **Project settings → Your apps → Add app → Web**. Copy the config values into [js/firebase-config.js](js/firebase-config.js).
5. ✅ **Authentication → Settings → Authorized domains**: add the domain you deploy to, for example `wcheng0820.github.io`. `localhost` is already there.

</details>

> 💡 The web config is not secret, and committing it is normal. Access is controlled by the Firestore rules, which let each player read and write only `saves/{their uid}`.

## 🌍 Deploy to GitHub Pages

1. ⬆️ Push to `main`.
2. ⚙️ In the repo, open **Settings → Pages → Build and deployment**, set Source to *Deploy from a branch*, and choose `main` with folder `/ (root)`.
3. 🎉 The game goes live at `https://wcheng0820.github.io/yunzhi-village/`. Add that domain to Firebase's authorized domains (step 5 above).

---

## 📝 Notes

- 👤 Usernames: 3–16 letters, digits or `_`. Passwords: at least 6 characters.
- ⚠️ Username accounts have no password reset, because there is no real e-mail behind them. Players who want recovery should sign in with Google.
- 🚪 Signing out uploads the save, then clears the device copy so the next person starts fresh.
- ♿ With the system's "reduce motion" setting on, lightning doesn't flash the screen and there are fewer falling particles.
