# Checkers Online - Multiplayer Game

A real-time multiplayer checkers game built with Node.js, Express, and Socket.IO.

## Features

- **Real-time multiplayer** - Play against friends online
- **Room-based matchmaking** - Create or join games with a 6-character code
- **Live chat** - Chat with your opponent during the game
- **Full game rules** - Mandatory captures, multi-jumps, king promotion
- **Rematch system** - Request rematches after games
- **Responsive design** - Works on desktop and mobile

## How to Run Locally

### Prerequisites
- Node.js 14 or higher
- npm

### Installation

1. Navigate to the project directory:
```bash
cd checkers-online
```

2. Install dependencies:
```bash
npm install
```

3. Start the server:
```bash
npm start
```

4. Open your browser to `http://localhost:3000`

## How to Play Online with Friends

### Option 1: Deploy to a Cloud Platform

#### Deploy to Render (Free)
1. Create an account at [render.com](https://render.com)
2. Create a new "Web Service"
3. Connect your GitHub repository or upload the code
4. Set the build command: `npm install`
5. Set the start command: `npm start`
6. Deploy!

#### Deploy to Railway (Free tier available)
1. Create an account at [railway.app](https://railway.app)
2. Create a new project
3. Deploy from GitHub or drag & drop the folder
4. Railway will auto-detect Node.js and deploy

#### Deploy to Heroku
1. Install the Heroku CLI
2. Run these commands:
```bash
heroku login
heroku create your-checkers-game
git init
git add .
git commit -m "Initial commit"
git push heroku main
```

#### Deploy to Fly.io (Free tier available)
1. Install the Fly CLI
2. Run:
```bash
fly launch
fly deploy
```

### Option 2: Use ngrok for Quick Testing

If you just want to test with a friend quickly:

1. Start the server locally:
```bash
npm start
```

2. In another terminal, install and run ngrok:
```bash
npx ngrok http 3000
```

3. Share the ngrok URL with your friend

### Option 3: Self-Host on a VPS

1. Get a VPS from DigitalOcean, Linode, or AWS
2. Install Node.js on the server
3. Clone/upload the project
4. Install dependencies: `npm install`
5. Use PM2 for process management:
```bash
npm install -g pm2
pm2 start server.js
pm2 save
```
6. Set up nginx as a reverse proxy (optional but recommended)

## Game Rules

1. **Red moves first**
2. **Regular pieces** move diagonally forward only
3. **Kings** (crowned at opposite end) move diagonally in any direction
4. **Captures are mandatory** - if you can capture, you must
5. **Multi-jump** - if you can capture again after capturing, you must continue
6. **Win condition** - capture all opponent pieces or block all their moves

## Project Structure

```
checkers-online/
├── server.js          # Node.js server with Socket.IO
├── package.json       # Dependencies
├── public/
│   └── index.html     # Client-side game (HTML, CSS, JS)
└── README.md          # This file
```

## Environment Variables

- `PORT` - Server port (default: 3000)

## Tech Stack

- **Backend**: Node.js, Express, Socket.IO
- **Frontend**: Vanilla HTML, CSS, JavaScript
- **Real-time**: WebSockets via Socket.IO

## License

MIT License - feel free to use and modify!
