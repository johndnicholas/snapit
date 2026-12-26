# Server-side audit logging

SnapIt records selected user actions in the Supabase `public.user_logs` table. The table stores:

- `id`: UUID primary key.
- `created_at`: server-generated timestamp.
- `user_id`: the Auth user UUID. All rows for the user are deleted during account closure.
- `action`: numeric action code from 0 to 9.
- `message`: server-generated human-readable message.

## Action codes

| Code | Name | Message format |
| ---: | --- | --- |
| 0 | `USER_LOGIN` | `Login (<user id>)` |
| 1 | `USER_LOGOUT` | `Logout (<user id>)` |
| 2 | `SNAP_CREATED` | `Snap created (<user id>, <snap id>)` |
| 3 | `SNAP_UPDATED` | `Snap updated (<user id>, <snap id>)` |
| 4 | `SNAP_DELETED` | `Snap deleted (<user id>, <snap id>)` |
| 5 | `ALBUM_CREATED` | `Album created (<user id>, <album id>)` |
| 6 | `ALBUM_UPDATED` | `Album updated (<user id>, <album id>)` |
| 7 | `ALBUM_DELETED` | `Album deleted (<user id>, <album id>)` |
| 8 | `ACCOUNT_CLOSED` | `Account closed (<user id>)` |
| 9 | `OTHER` | `Other (<user id>)`, optionally with detail |

## Endpoints and server behavior

### Authentication events

The app uses the authenticated Supabase PostgREST RPC endpoint:

```text
POST /rest/v1/rpc/log_user_action
```

Example request body:

```json
{
  "p_action": 0,
  "p_detail": null
}
```

The request must include the user's Supabase access token. The `SECURITY DEFINER` function obtains the user ID from `auth.uid()` and creates the message on the server. The client cannot provide a user ID or use this RPC to create snap or album events.

The client helper is `src/lib/user-logs.ts`. The app records login after successful authentication and logout before signing out.

### Snap and album events

Snap and album create, update and delete events are written by database triggers. They do not use a client logging endpoint:

- `snaps_user_log` on `public.snaps`
- `albums_user_log` on `public.albums`

This keeps the audit record inside the same database transaction as the data change.

### Account closure

Account closure is logged by the protected Edge Function before the Auth user is deleted:

```text
POST /functions/v1/delete-account
```

The request requires:

```text
Authorization: Bearer <user access token>
```

The function writes the `ACCOUNT_CLOSED` event during the deletion flow, then deletes every `user_logs` row for the user before removing the Auth user. The account-closure log is therefore deleted too; no user-identifying audit records remain after closure.

## Security and deployment

- The `user_logs` table has row-level security enabled.
- The client role has no direct read or write access to the table.
- Account closure explicitly deletes all logs for the user, including the `ACCOUNT_CLOSED` record, before Auth deletion. The foreign key also uses `ON DELETE CASCADE` as a safety net.
- Only the restricted `log_user_action` RPC, database triggers and the account-deletion Edge Function can write logs.
- Apply `infrastructure/supabase/migrations/20261224200000_user_logs.sql` in the Supabase SQL Editor before using the feature.
- Deploy the updated `delete-account` Edge Function after applying the migration.
