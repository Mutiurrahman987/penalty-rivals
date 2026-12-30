# Penalty Rivals — deployment-ready package

This is a Node.js WebSocket game server. It must be deployed as a **Web Service**,
not as a static website, because multiplayer uses WebSockets.

## Local run
1. Install Node.js 18 or later.
2. Run `npm install`
3. Run `npm start`
4. Open `http://localhost:3000`

## Render deployment
The included `render.yaml` configures a Node web service:
- Build command: `npm install`
- Start command: `npm start`
- Health check: `/`

To publish:
1. Put this folder in a GitHub repository.
2. In Render, create a new Blueprint or Web Service from that repository.
3. If using the Blueprint, select the repository containing `render.yaml`.
4. Deploy and open the HTTPS `onrender.com` URL.
5. Create a private room and share its invite link with the second player.

## Important
- The server listens on `process.env.PORT` (or 3000 locally), as required by Render.
- Multiplayer rooms are stored in memory. Keep one service instance; a server restart
  clears active rooms.
- The game currently uses WebSockets for multiplayer. Optional live video chat is
  not included in this project.
- Deployment requires access to a hosting account and repository. No public game
  URL exists until the service has been deployed successfully.
