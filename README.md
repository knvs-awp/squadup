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

### API

From the project root, run these commands in a separate terminal.

```powershell
cd server
npm install
npm run db:setup
npm run dev
```

The API defaults to port `3000`. To use a different port, copy `.env.example` to `.env` inside `server` and update `PORT`.

`GET /health` returns HTTP 200 with `{"status":"ok"}`. For a compiled build, run `npm run build` and then `npm start` from `server`.

### Database

`npm run db:setup` applies the Drizzle migrations and seeds the local SQLite file. On the first run it imports the FreeToGame catalog and creates demo accounts plus one upcoming and one past squad. Run the same command again after pulling new migrations. Existing seed rows are kept.

The database defaults to `server/squadup.sqlite`. Set `DATABASE_PATH` in `server/.env` to use a different SQLite file. After editing the schema, run `npm run db:generate` from `server` to generate a migration.

The local demo accounts are `demo-alex` and `demo-jamie` (players) and `demo-admin` (admin). Their password is `squadup-demo`.

## Credits

- Game data and images from the [FreeToGame API](https://www.freetogame.com/api-doc)
