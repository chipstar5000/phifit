# FriendlyFit (PhiFit)

[Open FriendlyFit](https://phifit.vercel.app) · [Organizer and deployment notes](DEPLOY.md)

FriendlyFit runs weekly fitness competitions with friends. The app uses Next.js 16, React, Tailwind CSS, Prisma and Postgres. Production runs on Vercel with a Neon database.

## Run a season

1. Create an account with your name, email and a six-digit PIN. Returning players can sign in with their existing email and PIN. If you previously set a password, select **Use a previous password**, then switch to a PIN in **Account**. For help, select **Forgot PIN?** on the sign-in screen.
2. Select **New season** for a ten-week workout challenge. Choose **Checklist** for custom tasks. **Run it again** copies the format, rules and prize settings with the organizer as the only player. Review the date, scoring and optional buy-in before saving.
3. **Workout days** awards one point when the activities logged on one Eastern calendar date reach 100%. Three qualifying days put a week on target. Five earn a perfect week and one token at closing. You can log up to seven days. Only five score. The most weeks on target wins, with total points breaking ties. Checklists can rank by target weeks or points alone. Weekly prizes always use that week’s points. Only closed weeks count in season standings.
4. Share an invite link privately. Replacing or disabling the link invalidates the old one. Players can join after kickoff, which can change the displayed pool. Players cannot be removed after kickoff. Finalize scoring and prize settings before the first week. Tasks freeze with the first check-in or locked week.
5. Choose **Log workout**, select a date and record the daily totals. Repeat an earlier workout or mix activities. A mile run and 50 push-ups on the same day earn one point. Save partial progress and add more later on the same date. Log earlier days until the week closes. Import the optional calendar download to get a 6 pm Eastern check-in event on each remaining deadline day. Reimport if you change dates. New weeks run until the end of the last calendar day in New York. No payment processing is included.
6. In checklist seasons completing every active task earns a token at closing. Players can stake tokens in head-to-head contests. Proposals expire in 48 hours or at the week deadline. Incomplete contests refund stakes at closing.

## Development

Use Node 24 and a disposable local Postgres database. The existing project environment may point to production. Set a separate database URL in your shell before running local commands. Keep secrets out of source control.

```sh
export DATABASE_URL=postgresql://127.0.0.1:5432/friendlyfit
export JWT_SECRET="$(openssl rand -hex 32)"
export CRON_SECRET="$(openssl rand -hex 32)"
npm ci
npm run db:generate
# Only for an empty disposable database
npm run db:push
npm run dev
```

## Checks

- `npm run lint`, `npm test` and `npm run build` check code, scoring and Eastern calendar boundaries.
- For integration tests, run `npm run start -- -H 127.0.0.1 -p 3317` after the build. In a second shell with the same exported variables, run `npm run test:integration`. The tests create synthetic accounts, seasons, and ledger entries and run week rollover. They require a disposable database named friendlyfit at 127.0.0.1.
- Test with two isolated browser profiles. Register the host, create a season starting today, create a link, register a second account via the link, join, check off tasks, review standings, change a PIN, sign out, and recover with a one-time code. Use a local test inbox or the private operator command for local testing.
