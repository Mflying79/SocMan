# SocMan

A social media manager you run on your own computer. Plan posts, check titles and
descriptions before they go out, and upload to your accounts automatically.

**Status:** step 3 of 4. Publishing to YouTube, Instagram and X, writing checks, the
calendar and reminders work today; the analytics dashboard is next.

| Step | What it adds | Status |
| --- | --- | --- |
| 1 | Sign-in, post library, YouTube connection, uploads as Private/Unlisted | Done |
| 2 | Grammar and spelling checks, content calendar, reminders | Done |
| 3 | Instagram and X publishing | Done |
| 4 | Analytics dashboard across all accounts | Next |

## Run it

You need [Node.js 20 or newer](https://nodejs.org).

```bash
git clone https://github.com/Mflying79/SocMan.git
cd SocMan
cp .env.example .env          # then fill in APP_SECRET (see the comment in the file)
npm run setup                 # installs packages and creates the local database
npm run dev                   # open http://localhost:3000
```

Create an account on the sign-up page. Each account has its own posts and
connected channels, so you can later manage other people's accounts too.

## Connect YouTube

SocMan talks to YouTube with your own Google Cloud project. This is free.

1. Go to <https://console.cloud.google.com/>, create a project (e.g. "SocMan").
2. **APIs & Services → Library**: enable **YouTube Data API v3**.
3. **APIs & Services → OAuth consent screen** (Google Auth Platform): choose
   **External**, fill in the app name and your email, and add yourself under
   **Test users**.
4. **Credentials → Create credentials → OAuth client ID**, type **Web application**.
   Add the authorized redirect URI `http://localhost:3000/api/oauth/youtube/callback`.
5. Copy the client ID and secret into `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`
   in `.env`, then restart `npm run dev`.
6. In SocMan open **Accounts → Connect YouTube** and pick your channel.

Things to know:

- Videos are always uploaded as **Private** (or **Unlisted** if you choose). SocMan
  never makes a video public itself. Setting a publish time asks YouTube to make it
  public at that time.
- Google locks videos uploaded through an **unaudited** API project to Private. That
  suits drafts, but scheduled publishing needs the project to pass Google's
  [API audit](https://support.google.com/youtube/contact/yt_api_form) or you to
  publish from YouTube Studio. Each upload costs about 1,600 of the default
  10,000 daily quota units, so about 6 uploads a day.
- While the consent screen is in "Testing", Google expires the connection after 7
  days; reconnect from the Accounts page.

## Connect Instagram

Instagram only allows publishing from **Professional** accounts (Business or Creator,
free to switch to in the Instagram app under *Settings → Account type and tools*).

1. Go to <https://developers.facebook.com/apps>, create an app of type **Business**.
2. Add the **Instagram** product and pick **API setup with Instagram login**.
3. Under *Business login settings*, add the redirect URL
   `http://localhost:3000/api/oauth/instagram/callback`. If Meta insists on HTTPS,
   run the app behind an HTTPS tunnel (for example `ngrok http 3000`) and set
   `APP_URL` to the tunnel address.
4. While the app is in development mode, add your Instagram account under
   *Roles → Instagram testers* and accept the invite in Instagram.
5. Copy the **Instagram app ID** and **Instagram app secret** into `INSTAGRAM_APP_ID`
   and `INSTAGRAM_APP_SECRET` in `.env`, restart, and use **Accounts → Connect Instagram**.

Posts go out as **Reels** (video required). Instagram has no drafts or private posts,
so a Reel is public as soon as it is published. SocMan keeps it as a draft until you
press **Publish now** or the scheduled time arrives.

## Connect X

1. Go to <https://developer.x.com/en/portal/dashboard> and create a project and app.
2. Under *User authentication settings*, turn on **OAuth 2.0**, set the type to
   **Web App, Automated App or Bot**, permissions **Read and write**, and the callback
   URI `http://localhost:3000/api/oauth/x/callback`. If X rejects `localhost`, use
   `http://127.0.0.1:3000/...` there, set `APP_URL="http://127.0.0.1:3000"` and open
   SocMan at that address.
3. Copy the **OAuth 2.0 Client ID and Client Secret** into `X_CLIENT_ID` and
   `X_CLIENT_SECRET` in `.env`, restart, and use **Accounts → Connect X**.

X's API is paid beyond a small free allowance, and the free allowance may not cover
video uploads. Check the current plans on the developer portal before relying on it.
X posts are public as soon as they are published; the text defaults to the post's
title and can be changed under *Instagram and X text*.

## Publishing

On a post's page, each connected account has its own row:

- **YouTube:** *Upload* sends the video as Private or Unlisted. If the post has a
  publish time, YouTube makes it public then.
- **Instagram and X:** *Publish now* (asks you to confirm) or *Publish at scheduled
  time*, which queues it. Queued posts publish automatically within a minute of their
  time, **as long as SocMan is running**.

## Writing checks

Titles and descriptions are checked for spelling, grammar and style two seconds after
you stop typing. Click a suggestion to apply it, or **Add to dictionary** for chess
terms and names (you can edit the list under **Settings**).

Full checks use the free public [LanguageTool](https://languagetool.org) API, which
means the text is sent to languagetool.org and is limited to about 20 checks a
minute. To keep text on your machine, run LanguageTool yourself
(`docker run -p 8010:8010 erikvl87/languagetool`) and set
`LANGUAGETOOL_URL="http://localhost:8010/v2"`. If the service can't be reached,
SocMan still runs its built-in checks (repeated words, extra spaces, capitals,
punctuation).

## Calendar and reminders

**Calendar** shows scheduled posts by month, coloured by upload status. Click **+**
on a day to plan a post for it.

Reminders go out before each scheduled post (1 hour by default; change it per post
or under **Settings**). They show in **Notifications**, as browser pop-ups once you
turn on **Browser alerts** in Settings, and by email if you add SMTP settings to
`.env`. SocMan has to be running for reminders to be sent.

## Project layout

```
prisma/schema.prisma      users, sessions, connected accounts, posts, per-platform targets
src/app/                  pages (dashboard, posts, accounts, sign-in) and API routes
src/app/actions.ts        server actions for forms
src/lib/youtube.ts        YouTube OAuth and video upload
src/lib/instagram.ts      Instagram Login and Reels publishing (resumable upload)
src/lib/x.ts              X OAuth 2.0 (PKCE), chunked video upload, posting
src/lib/publish.ts        per-platform checks, publish dispatcher, scheduled publishing
src/lib/validation.ts     platform limits for titles, descriptions, tags
src/lib/grammar.ts        spelling and grammar checks (LanguageTool + built-in rules)
src/lib/reminders.ts      finds due reminders; src/instrumentation.ts runs them every minute
src/lib/crypto.ts         AES-256-GCM encryption for stored tokens
storage/uploads/          video files you attach (not committed)
```

## Scripts

- `npm run dev` start locally
- `npm test` unit tests
- `npm run lint` type check
- `npm run db:migrate` create a migration after changing the schema
