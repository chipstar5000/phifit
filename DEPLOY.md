# FriendlyFit operations

## Account recovery

New accounts use a six-digit PIN. Existing PINs still work. A player with a password can select **Use a previous password**, sign in, then switch to a PIN under **Account**. Changing a PIN revokes other sessions. Resetting it revokes every session and invalidates earlier codes.

For [PIN recovery](https://phifit.vercel.app/recover), configure a [verified Resend domain](https://resend.com/docs/dashboard/domains/introduction) and set `RESEND_API_KEY` and `EMAIL_FROM` in the Vercel production environment. Use a sending-only key restricted to `friendlyfit.chipstar.net` and set the sender to `FriendlyFit <codes@friendlyfit.chipstar.net>`. This subdomain is for outgoing email only. The site stays at `phifit.vercel.app`. Redeploy after setting both variables. Keep the sender disabled until verification succeeds.

Players enter their account email and select **Email me a code**. The latest six-digit code works once for ten minutes. Requests have the same response whether an account exists or not. Each email address gets at most one request per minute and three per 15 minutes. Check server logs for delivery errors if email is delayed. Previously saved backup codes still work under **I already have a code** until the PIN changes.

Without a sender the recovery page accepts existing backup codes and operator-issued codes. If a player cannot get email, the service operator can issue a code. Verify the player through a private channel you already know belongs to them. In a private terminal in the project, with the intended database configured, run the following with the verified email substituted.

```sh
npm run recover -- player@example.com --verified
```

Share the resulting code only with the verified account holder. It expires after 10 minutes. Never paste codes in issues or group chats. No organizer automatically has access to other accounts.

## Vercel

The production branch is main in chipstar5000/phifit. The [Vercel project](https://vercel.com/chip-boyds-projects/phifit) uses Node 24. Keep `DATABASE_URL` and `JWT_SECRET` stable. Use a separate database for interactive preview testing. Production needs a random `CRON_SECRET` in the environment before deployment. Vercel supplies it as a bearer token for the [hourly job](https://vercel.com/docs/cron-jobs/manage-cron-jobs).

Check the function logs for **Weekly rollover** and a zero failure count. A failed season transaction is retried on the next run. Open check-ins use stored start and end times even if a scheduled job is late. The organizer can correct locked weeks from the weekly admin grid. That action automatically reconciles the edited player’s award. **Recalculate Tokens** affects all players in that week and may change historical rankings.

## Workout days

Apply the additive Prisma upgrade in \`prisma/upgrades/workout-days.sql\` once in a transaction before deploying workout support to a 2027-schema database. Existing seasons default to checklist scoring. The PhiFit Winter 2027 rollout enables workout mode on the unstarted January 4 season and deactivates its five unused templates. Leave locked seasons and their existing templates intact.

The workout log stores one record per player, week and Eastern day offset. Only qualified days earn points. Changing a locked workout in the organizer view also reconciles the player’s token. To recover a mistaken edit, select the player, restore the daily totals and save. Keep the activity targets in \`lib/workouts.ts\` stable during play.

## Database

For the upgrade from the 2026 schema, `prisma/upgrades/2027.sql` adds fields and tables. It was applied once to the existing production database. Do not rerun it. For another 2026 instance, review the schema diff, test the upgrade on an isolated database and apply the SQL once in a transaction over a direct connection. New empty development databases can use Prisma db push.

Legacy challenge dates and all prior scores and tokens remain unchanged. The app treats seasons with all weeks locked as past seasons. New seasons record COMPLETED at the last lock. The old date-repair scripts belong to the original UTC implementation and must not be used to reschedule new seasons.

If an app rollback is needed, revert the code to the previous deployment while retaining the added database columns and tables. Keep the sign-in screen compatible with previous PINs and passwords before inviting players to log in.
