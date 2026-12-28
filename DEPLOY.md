# FriendlyFit operations

## Account recovery

A player who knows their PIN can keep using it. To upgrade, sign in, open **Account**, and use **Change password**. Replacing a password or recovery code signs other sessions out.

A player who forgot their login can use [Recover your account](https://phifit.vercel.app/recover) with their email and a saved one-time recovery code. After resetting, sign in again and generate a fresh code in Account.

For a returning player who never saved a code, the service operator can issue a short-lived code. Verify the player through a private channel you already know belongs to them. In a private terminal in the project, with the intended database configured, run the following with the verified email substituted.

```sh
npm run recover -- player@example.com --verified
```

Share the resulting code only with the verified account holder. It expires after 30 minutes. Never paste codes in issues or group chats. No organizer automatically has access to other accounts.

Optional automated delivery uses [Resend](https://resend.com/docs/api-reference/emails/send-email). Set both `RESEND_API_KEY` and `EMAIL_FROM` for a verified sender on Vercel, then redeploy. Without both, the recovery screen offers saved and host-issued codes only. The service uses a one-time code and a generic response to requests. See [OWASP’s recovery guidance](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html).

## Vercel

The production branch is main in chipstar5000/phifit. The [Vercel project](https://vercel.com/chip-boyds-projects/phifit) uses Node 24. Keep `DATABASE_URL` and `JWT_SECRET` stable. Use a separate database for interactive preview testing. Production needs a random `CRON_SECRET` in the environment before deployment. Vercel supplies it as a bearer token for the [hourly job](https://vercel.com/docs/cron-jobs/manage-cron-jobs).

Check the function logs for **Weekly rollover** and a zero failure count. A failed season transaction is retried on the next run. Open check-ins use stored start and end times even if a scheduled job is late. The organizer can correct locked weeks from the weekly admin grid. That action automatically reconciles the edited player’s award. **Recalculate Tokens** affects all players in that week and may change historical rankings.

## Database

For the upgrade from the 2026 schema, `prisma/upgrades/2027.sql` adds fields and tables. It was applied once to the existing production database. Do not rerun it. For another 2026 instance, review the schema diff, test the upgrade on an isolated database and apply the SQL once in a transaction over a direct connection. New empty development databases can use Prisma db push.

Legacy challenge dates and all prior scores and tokens remain unchanged. The app treats seasons with all weeks locked as past seasons. New seasons record COMPLETED at the last lock. The old date-repair scripts belong to the original UTC implementation and must not be used to reschedule new seasons.

If an app rollback is needed, revert the code to the previous deployment while retaining the added database columns and tables. The 2026 client does not accept new passwords, so restore support for the updated sign-in screen before inviting users to log in.
