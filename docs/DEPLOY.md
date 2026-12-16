# Deploying and publishing LOOTLINE yourself

Run these in Terminal, from the project folder:

```
cd /Users/a0000/Projects/LOOTLINE
```

1. **Get the latest code** (only needed on another computer): `git pull origin main`
2. **Install packages** (first time only): `npm install`
3. **Build the game:** `npm run build`. It should end with `✓ built in …s`. The game goes into `dist/`.
4. **Check it:** `opengame check`. It must say `"ok": true`. Notices are fine; errors must be fixed first.
5. **Sign in** (first time only): `opengame login`. A browser opens; sign in with your OpenGame account.
6. **Private preview deploy:** `opengame deploy`. It prints a preview link (`…?preview=…`). Open it and play it through
   once: film, Chapter I start, Q guards, Tab wheel, sound.
7. **Publish** (makes it public on OpenGame): `opengame publish`. It asks you to confirm the title, description and
   picture that review wrote. Accept or edit them.
8. **Enter the jam:** on the deploy's page on opengame.io, choose **Enter jam** and pick the track. Or run
   `opengame publish --help` to see the jam flag. Deadline: 18 Dec, 11:59 pm PT.

If a command is not found, put `npx` in front of it (for example `npx opengame deploy`).
If `opengame check` fails, the message names the file or the rule. Fix that, then run steps 3–4 again.
