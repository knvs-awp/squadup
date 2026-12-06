# SquadUp Project Plan

SquadUp is a full-stack project for Advanced Web Frameworks. It helps players find a squad for game night.

## Product and workflow

- A host posts a squad for a game and time, for example, “Need 3 for Valorant, Friday at 20:00, chill ranked.”
- Players browse and join squads. The host manages the squad, and everyone in it can find it under **My squads**.
- The seed script imports 416 free-to-play games from the FreeToGame API, including cover images, genres, and platforms. The app reads game data from its own database at runtime.
- The browse API handles pagination, filtering, and sorting on the server. Players can filter squads by game, genre, platform, date, and available spots. They can search for games and filter them by genre and platform.
- The app supports two roles, player and admin.
- Admins can browse all squads, including past and cancelled squads, and open any squad to remove it.

### Server rules

- Return 409 if a player tries to join a squad that is full, has already started, or has been cancelled. Use the same status if the player has already joined or is in another squad at an overlapping time.
- Require a future start time (400). Reject player limits below the number of players already in the squad (409).
- Only the host can edit or cancel a squad or remove players from it. Admins can remove any squad. Reject unauthorized actions (403).
- Include the host in the squad automatically. Hosts can cancel their own squad, but they cannot leave it.

## Frontend

- Build the client with React, TypeScript, and Vite. Use Astryx UI (`@astryxdesign/core`, pinned to `0.7.17`).
- Build screens for login, squad browsing, squad details, squad creation and editing, and **My squads**. Include a game picker.
- Use React Router for navigation, TanStack Query for server data, and React Context for the signed-in user.
- Validate forms on the client with React Hook Form and Zod.
- Show loading, empty, success, and error states. Use responsive layouts, labelled inputs, keyboard navigation, and readable contrast.

## Backend

- Build the API with Express and TypeScript. Routes call services that use the data access layer and make sure each operation follows the business rules.
- Validate every request with Zod. Return the appropriate HTTP status codes (400, 401, 403, 404, and 409).
- Use a central error handler that keeps stack traces out of API responses. Document the endpoints in the README.

## Database

- Use SQLite with Drizzle migrations and a seed script. Define `User`, `Game`, and `Squad`.
- A game can have many squads, and a user can host many squads.
- Use database constraints to make sure foreign keys point to existing records, required fields are present, and usernames are unique. Validate squad status and constrain player limits to 2 through 10.
- Provide a one-command setup that seeds demo player and admin accounts, the full game catalog, and upcoming and past squads.

## Authentication and security

- Implement local authentication in Express with `express-session`, an `HttpOnly` cookie, and sessions stored in SQLite. Hash passwords with bcrypt.
- Check host ownership and user roles on every protected route.
- Keep `.env` out of Git and commit `.env.example`. Use parameterized queries through Drizzle, enable Helmet, and rate-limit login requests.

## Testing and documentation

- Run API tests with Mocha, send HTTP requests with Supertest, and check responses with Chai. Cover a successful operation, invalid input (400), missing authentication (401), insufficient permissions (403), and a business rule conflict (409).
- Manually verify the full workflow at mobile and desktop widths.
- Document setup, run and test commands, API endpoints, design decisions, and FreeToGame attribution in the README.
- The GitHub repository (`knvs-awp/squadup`) is public, so the instructor can open it from the submitted link without needing collaborator access.

## Build order

Finish and test each step before moving on.

### Done

1. Set up the repository and a stock React and TypeScript client.
2. Set up Express and TypeScript, the health endpoint, the central error handler, and `.env.example`.
3. Add the Drizzle schema and migrations. Seed FreeToGame games, demo users, and squads.
4. Add login, logout, the current-user endpoint, session storage, and tests for unauthenticated requests (401).
5. Build the squad API for creating, viewing, updating, cancelling, joining, and leaving squads. Make sure each operation follows the business rules, including the host’s ability to remove players. Test errors (400, 403, and 409).
6. Add server-side pagination, filtering, and sorting for squads and games.
7. Set up the client router, Astryx UI, login screen, and authentication context.
8. Build the squad browsing, details, creation and editing, and **My squads** screens. Add the game picker.
9. Allow admins to remove any squad.
10. Finish the loading, empty, success, and error states. Check accessibility and responsive layouts, update the README, and prepare the demo.
