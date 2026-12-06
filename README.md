# SquadUp

Find players for game night. Hosts post a squad for a game and a time, other players browse and join, and the server makes sure squads don't overfill and nobody is double-booked.

Advanced Web Frameworks full-stack project. See [plan.md](plan.md) for the requirements and the build order.

## Local development

Requires Node.js 20.19 or newer.

### Client

```powershell
cd client
npm install
npm run dev        # http://localhost:5173
```

Start the API in a separate terminal, then open `http://localhost:5173` and sign in with a demo account. Vite proxies `/api` requests to `http://127.0.0.1:3000` during development and local preview. If you change the API port, set `API_TARGET` in `client/.env.local` to the API origin.

### API

From the project root, run these commands in a separate terminal on first setup.

```powershell
cd server
npm install
Copy-Item .env.example .env
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Set `SESSION_SECRET` in `server/.env` to the generated value. Then run these commands from `server`.

```powershell
npm run db:setup
npm run dev
```

The API defaults to port `3000`. Set `PORT` in `server/.env` to use a different port.

`GET /health` returns HTTP 200 with `{"status":"ok"}`. For a compiled build, run `npm run build` and then `npm start` from `server`.

| Method and path | Result |
| --- | --- |
| `POST /auth/login` | Send JSON with `username` and `password`. Returns the public user and sets a session cookie, or returns `401` for incorrect credentials. |
| `GET /auth/me` | Returns the signed-in user with the session cookie, or `401` when signed out. |
| `POST /auth/logout` | Ends the session and returns `204`. |

Login and the current-user endpoint return an object such as `{ "user": { "id": 1, "username": "demo-alex", "role": "player" } }`. Run `npm test` from `server` to exercise the API against an in-memory SQLite database.

### Squads API

Send the session cookie from login with each squad request. Create and update accept `gameId`, `title`, `startsAt`, `endsAt`, and `playerLimit`. Send times as ISO 8601 strings with a time zone, such as `2026-12-04T20:00:00-05:00`. All five fields are required on create, and updates accept any subset.

| Method and path | Result |
| --- | --- |
| `POST /squads` | Creates a squad and returns `201` with `{ squad }`. |
| `GET /squads/mine` | Returns `{ squads }` for the signed-in player, including past and cancelled squads they host or are in. Each squad includes its game. |
| `GET /squads/all` | Lets an admin list all squads, including past and cancelled squads. Uses the same filters, sorting, pagination, and response format as `GET /squads`. Players receive `403`. |
| `GET /squads/:id` | Returns `{ squad }` for a squad by ID, with its game and roster usernames. |
| `PATCH /squads/:id` | Lets the host edit a squad and returns `{ squad }`. |
| `DELETE /squads/:id` | Lets an admin permanently remove any squad and returns `204`. Players receive `403`. |
| `POST /squads/:id/cancel` | Lets the host cancel the squad and returns `{ squad }`. |
| `POST /squads/:id/join` | Adds the signed-in player and returns `{ squad }`. |
| `POST /squads/:id/leave` | Removes the signed-in player and returns `{ squad }`. |
| `DELETE /squads/:id/players/:playerId` | Lets the host remove a player and returns `{ squad }`. |

Each squad includes a `playerIds` array with the host first. The host counts toward the player limit of 2 to 10. The additional player IDs are stored on the squad. SQLite transactions keep roster and schedule checks consistent with each write.

Admins can find every squad under **All squads** and remove it from its details page. Removal takes the squad out of **All squads**, browse results, and **My squads** for every member.

### Browse API

I considered cursor-based pagination for scrolling through a long list of squads. I chose offset-based pagination because the game catalog and squad lists are small. The total count lets the client show "Page 2 of 3" with **Previous** and **Next** buttons, and changing a filter returns to page 1. Results are sorted with the ID as a tie-breaker, so each page has a stable order. The API also accepts any `page` number directly.

Use the login session cookie for both browse endpoints. Results default to page 1 with 20 items per page. Set `pageSize` from 1 to 100 and `order` to `asc` or `desc`. Each response includes `pagination` with `page`, `pageSize`, `total`, and `totalPages`. Totals count all matches across pages.

| Endpoint | Filters | Sort fields |
| --- | --- | --- |
| `GET /games` | `search` matches part of a title. `genre` and `platform` match a catalog value, including individual platforms on cross-platform games. | `title` (default), `genre`, `platform` |
| `GET /squads` | `gameId`, `genre`, `platform`, `date` (UTC start date in `YYYY-MM-DD`), `minSpots` (minimum remaining places) | `startsAt` (default), `title`, `availableSpots` |

`GET /games/filters` returns the catalog's `genres` and `platforms` for the filter controls.

For example, `GET /squads?minSpots=2&sort=availableSpots&order=desc` lists upcoming active squads with room for two players, largest openings first. Each result includes its game and available spot count. `GET /games?search=arena&pageSize=5` returns up to five matching games.

### Database

`npm run db:setup` applies the Drizzle migrations and seeds the local SQLite file. On the first run it imports the FreeToGame catalog and creates demo accounts plus 12 upcoming evening squads over the next six days, two past squads, and one cancelled squad. Run the same command again after pulling new migrations. It only adds missing rows and keeps existing ones.

To start fresh, stop the API, delete `server/squadup.sqlite`, and run `npm run db:setup` again. Do this before a demo so the seeded squads start in the future.

The database defaults to `server/squadup.sqlite`. Set `DATABASE_PATH` in `server/.env` to use a different SQLite file. After editing the schema, run `npm run db:generate` from `server` to generate a migration.

The local demo accounts are `demo-alex`, `demo-jamie`, `demo-sam`, `demo-riley`, `demo-max`, and `demo-taylor` (players) and `demo-admin` (admin). Their password is `squadup-demo`.

## Design

- **Architecture.** The React client (Vite, React Router, TanStack Query) calls the Express API through the Vite `/api` proxy. Forms validate with React Hook Form and Zod, and the server validates every request again with Zod. Routes call services that apply the business rules and query SQLite through Drizzle ORM. One error handler returns JSON errors without stack traces.
- **Data.** Each squad belongs to one game and one host user through foreign keys. The other players' IDs are stored as a JSON array on the squad, because a roster has at most 10 players and is always read with its squad. Login sessions are stored in a `sessions` table.
- **Authentication.** `POST /auth/login` checks the password against a bcrypt hash and starts an `express-session` session stored in SQLite. The browser only holds an `HttpOnly`, `SameSite=Lax` cookie that scripts cannot read. The session ID is regenerated on login, login attempts are rate-limited, and Helmet sets security headers.
- **Authorization.** Every squad and game route loads the user from the session or returns `401`. The acting user always comes from the session, and unknown fields such as `hostId` are rejected with `400`. Only the host can edit or cancel a squad or remove players, and only admins can list all squads or delete one. Other users receive `403`.
- **Business rules.** Creating, editing, and joining squads run in SQLite transactions. The server rejects full, started, or cancelled squads, duplicate joins, and overlapping squads for any player with `409`.
- **Advanced feature.** Search, filtering, sorting, and pagination run on the server, so the client downloads one page at a time and totals stay correct across filters.

## Demo walkthrough

### Before the demo

Use the same Node.js version you ran `npm install` with. If you see a `NODE_MODULE_VERSION` error, run `npm rebuild better-sqlite3` from `server`.

In one terminal, reset the database, run the tests, and start the API. Stop the API first if it is already running.

```powershell
cd server
Remove-Item squadup.sqlite -ErrorAction Ignore
npm run db:setup
npm test
npm run dev
```

In a second terminal, start the client and open `http://localhost:5173`.

```powershell
cd client
npm run lint
npm run dev
```

Sign in as `demo-alex` in a normal browser window and as `demo-jamie` in a private window, because each window keeps its own session cookie. In step 4, sign out of the private window and sign in as `demo-admin`.

### Steps

1. Sign in as `demo-alex` and choose **Create squad**. Search for a game, set the start and end for tomorrow afternoon in your device's time zone (the seeded squads run in the evening), and set the player limit to two. Confirm that the new squad appears under **My squads**.
2. Sign in as `demo-jamie`. Find the squad in **Browse squads** using the game filter, then join. Confirm it shows **Full** and appears under **My squads**. Leave and rejoin to show the roster and spot count updating.
3. As `demo-alex`, edit the title, remove `demo-jamie` from the roster, and cancel the squad. It remains in the host's **My squads** with a **Cancelled** status.
4. As `demo-admin`, find the cancelled squad under **All squads**, open its details, and confirm **Remove squad**. Verify that its card disappears from **All squads**.

Both directories support `npm run build`. At a narrow viewport, check that the form and roster fit without horizontal scrolling. With the keyboard, use **Skip to content**, open the game picker, search, and press Escape to return to the picker button.

## References

- Client started from the [Vite](https://vite.dev) React + TypeScript template (the favicon is the template's Vite logo).
- Game data and images from the [FreeToGame API](https://www.freetogame.com/api-doc).
- UI components and the Figtree font from [Astryx UI](https://github.com/meta/astryx).
- Client libraries: React, React Router, TanStack Query, React Hook Form, Zod.
- Server libraries: Express, express-session, express-rate-limit, Helmet, bcryptjs, Drizzle ORM, better-sqlite3, Zod.
- Testing and tooling: Mocha, Chai, Supertest, TypeScript, tsx, oxlint.
