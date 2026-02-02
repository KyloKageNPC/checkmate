const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const crypto = require('crypto');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    }
});

// Serve static files
app.use(express.static(path.join(__dirname, 'public')));

// Game rooms storage
const games = new Map();

// Generate a short game code
function generateGameCode() {
    return crypto.randomBytes(3).toString('hex').toUpperCase();
}

// Initialize a new game board
function createInitialBoard() {
    const board = [];
    for (let row = 0; row < 8; row++) {
        board[row] = [];
        for (let col = 0; col < 8; col++) {
            if ((row + col) % 2 === 1) {
                if (row < 3) {
                    board[row][col] = { color: 'black', king: false };
                } else if (row > 4) {
                    board[row][col] = { color: 'red', king: false };
                } else {
                    board[row][col] = null;
                }
            } else {
                board[row][col] = null;
            }
        }
    }
    return board;
}

// Socket.IO connection handling
io.on('connection', (socket) => {
    console.log(`Player connected: ${socket.id}`);

    // Create a new game
    socket.on('createGame', (playerName) => {
        const gameCode = generateGameCode();
        const game = {
            code: gameCode,
            players: {
                red: { id: socket.id, name: playerName || 'Player 1' },
                black: null
            },
            board: createInitialBoard(),
            currentTurn: 'red',
            status: 'waiting',
            selectedPiece: null,
            multiJump: false,
            capturedRed: 0,
            capturedBlack: 0
        };
        
        games.set(gameCode, game);
        socket.join(gameCode);
        socket.gameCode = gameCode;
        socket.playerColor = 'red';
        
        socket.emit('gameCreated', {
            gameCode,
            playerColor: 'red',
            playerName: game.players.red.name
        });
        
        console.log(`Game created: ${gameCode} by ${playerName}`);
    });

    // Join an existing game
    socket.on('joinGame', ({ gameCode, playerName }) => {
        const game = games.get(gameCode.toUpperCase());
        
        if (!game) {
            socket.emit('error', { message: 'Game not found. Check the code and try again.' });
            return;
        }
        
        if (game.status !== 'waiting') {
            socket.emit('error', { message: 'Game already in progress or finished.' });
            return;
        }
        
        if (game.players.black) {
            socket.emit('error', { message: 'Game is full.' });
            return;
        }
        
        game.players.black = { id: socket.id, name: playerName || 'Player 2' };
        game.status = 'playing';
        
        socket.join(gameCode.toUpperCase());
        socket.gameCode = gameCode.toUpperCase();
        socket.playerColor = 'black';
        
        socket.emit('gameJoined', {
            gameCode: game.code,
            playerColor: 'black',
            playerName: game.players.black.name,
            opponentName: game.players.red.name
        });
        
        // Notify the red player that opponent joined
        io.to(game.players.red.id).emit('opponentJoined', {
            opponentName: game.players.black.name
        });
        
        // Send initial game state to both players
        io.to(game.code).emit('gameStart', {
            board: game.board,
            currentTurn: game.currentTurn,
            players: {
                red: game.players.red.name,
                black: game.players.black.name
            }
        });
        
        console.log(`${playerName} joined game: ${gameCode}`);
    });

    // Handle piece selection
    socket.on('selectPiece', ({ row, col }) => {
        const game = games.get(socket.gameCode);
        if (!game || game.status !== 'playing') return;
        
        // Verify it's the player's turn
        if (game.currentTurn !== socket.playerColor) {
            socket.emit('error', { message: "It's not your turn!" });
            return;
        }
        
        const piece = game.board[row][col];
        if (!piece || piece.color !== socket.playerColor) return;
        
        // Check if in multi-jump and trying to select different piece
        if (game.multiJump && game.selectedPiece && 
            (game.selectedPiece.row !== row || game.selectedPiece.col !== col)) {
            socket.emit('error', { message: 'You must continue capturing!' });
            return;
        }
        
        const validMoves = getValidMoves(game.board, row, col, piece);
        const allCaptures = getAllCaptures(game.board, socket.playerColor);
        
        // If must capture, filter to only captures
        let filteredMoves = validMoves;
        if (allCaptures.length > 0 && !game.multiJump) {
            const hasCapture = validMoves.some(m => m.capture);
            if (!hasCapture) {
                socket.emit('error', { message: 'You must capture!' });
                return;
            }
            filteredMoves = validMoves.filter(m => m.capture);
        }
        
        if (game.multiJump) {
            filteredMoves = validMoves.filter(m => m.capture);
        }
        
        game.selectedPiece = { row, col };
        
        socket.emit('pieceSelected', {
            row,
            col,
            validMoves: filteredMoves
        });
    });

    // Handle move
    socket.on('makeMove', ({ fromRow, fromCol, toRow, toCol, move }) => {
        const game = games.get(socket.gameCode);
        if (!game || game.status !== 'playing') return;
        
        // Verify it's the player's turn
        if (game.currentTurn !== socket.playerColor) {
            socket.emit('error', { message: "It's not your turn!" });
            return;
        }
        
        const piece = game.board[fromRow][fromCol];
        if (!piece || piece.color !== socket.playerColor) return;
        
        // Execute the move
        game.board[toRow][toCol] = piece;
        game.board[fromRow][fromCol] = null;
        
        // Handle capture
        if (move.capture) {
            game.board[move.capturedRow][move.capturedCol] = null;
            if (piece.color === 'red') {
                game.capturedRed++;
            } else {
                game.capturedBlack++;
            }
        }
        
        // Check for king promotion
        if ((piece.color === 'red' && toRow === 0) || (piece.color === 'black' && toRow === 7)) {
            piece.king = true;
        }
        
        // Check for multi-jump
        if (move.capture) {
            const furtherCaptures = getValidMoves(game.board, toRow, toCol, piece).filter(m => m.capture);
            if (furtherCaptures.length > 0) {
                game.selectedPiece = { row: toRow, col: toCol };
                game.multiJump = true;
                
                io.to(game.code).emit('gameUpdate', {
                    board: game.board,
                    currentTurn: game.currentTurn,
                    capturedRed: game.capturedRed,
                    capturedBlack: game.capturedBlack,
                    multiJump: true,
                    multiJumpPiece: { row: toRow, col: toCol }
                });
                
                socket.emit('pieceSelected', {
                    row: toRow,
                    col: toCol,
                    validMoves: furtherCaptures
                });
                return;
            }
        }
        
        // Switch turns
        game.multiJump = false;
        game.selectedPiece = null;
        game.currentTurn = game.currentTurn === 'red' ? 'black' : 'red';
        
        // Check for winner
        const winner = checkWinner(game.board, game.currentTurn);
        if (winner) {
            game.status = 'finished';
            io.to(game.code).emit('gameOver', {
                winner: winner,
                winnerName: game.players[winner].name,
                board: game.board,
                capturedRed: game.capturedRed,
                capturedBlack: game.capturedBlack
            });
        } else {
            io.to(game.code).emit('gameUpdate', {
                board: game.board,
                currentTurn: game.currentTurn,
                capturedRed: game.capturedRed,
                capturedBlack: game.capturedBlack,
                multiJump: false
            });
        }
    });

    // Handle rematch request
    socket.on('requestRematch', () => {
        const game = games.get(socket.gameCode);
        if (!game) return;
        
        const opponent = socket.playerColor === 'red' ? game.players.black : game.players.red;
        if (opponent) {
            io.to(opponent.id).emit('rematchRequested', {
                from: socket.playerColor
            });
        }
    });

    // Handle rematch acceptance
    socket.on('acceptRematch', () => {
        const game = games.get(socket.gameCode);
        if (!game) return;
        
        // Reset the game
        game.board = createInitialBoard();
        game.currentTurn = 'red';
        game.status = 'playing';
        game.selectedPiece = null;
        game.multiJump = false;
        game.capturedRed = 0;
        game.capturedBlack = 0;
        
        io.to(game.code).emit('gameStart', {
            board: game.board,
            currentTurn: game.currentTurn,
            players: {
                red: game.players.red.name,
                black: game.players.black.name
            }
        });
    });

    // Handle chat messages
    socket.on('chatMessage', (message) => {
        const game = games.get(socket.gameCode);
        if (!game) return;
        
        const playerName = game.players[socket.playerColor]?.name || 'Unknown';
        io.to(game.code).emit('chatMessage', {
            sender: playerName,
            color: socket.playerColor,
            message: message
        });
    });

    // Handle disconnection
    socket.on('disconnect', () => {
        console.log(`Player disconnected: ${socket.id}`);
        
        if (socket.gameCode) {
            const game = games.get(socket.gameCode);
            if (game) {
                const opponent = socket.playerColor === 'red' ? game.players.black : game.players.red;
                if (opponent) {
                    io.to(opponent.id).emit('opponentDisconnected');
                }
                
                // Clean up game after a delay
                setTimeout(() => {
                    if (games.has(socket.gameCode)) {
                        const currentGame = games.get(socket.gameCode);
                        // Only delete if still disconnected
                        if (currentGame.status === 'waiting' || currentGame.status === 'finished') {
                            games.delete(socket.gameCode);
                            console.log(`Game ${socket.gameCode} cleaned up`);
                        }
                    }
                }, 60000); // Clean up after 1 minute
            }
        }
    });
});

// Helper function: Get valid moves for a piece
function getValidMoves(board, row, col, piece) {
    if (!piece) return [];
    
    const moves = [];
    const directions = piece.king 
        ? [[-1, -1], [-1, 1], [1, -1], [1, 1]]
        : piece.color === 'red' 
            ? [[-1, -1], [-1, 1]]
            : [[1, -1], [1, 1]];

    for (const [dr, dc] of directions) {
        const newRow = row + dr;
        const newCol = col + dc;

        // Simple move
        if (isValidPosition(newRow, newCol) && !board[newRow][newCol]) {
            moves.push({ row: newRow, col: newCol, capture: false });
        }

        // Capture move
        const jumpRow = row + dr * 2;
        const jumpCol = col + dc * 2;
        if (isValidPosition(jumpRow, jumpCol) && !board[jumpRow][jumpCol]) {
            const midPiece = board[newRow][newCol];
            if (midPiece && midPiece.color !== piece.color) {
                moves.push({ row: jumpRow, col: jumpCol, capture: true, capturedRow: newRow, capturedCol: newCol });
            }
        }
    }

    // Check backward captures for non-kings
    if (!piece.king) {
        const backDirections = piece.color === 'red' 
            ? [[1, -1], [1, 1]]
            : [[-1, -1], [-1, 1]];
        
        for (const [dr, dc] of backDirections) {
            const jumpRow = row + dr * 2;
            const jumpCol = col + dc * 2;
            const newRow = row + dr;
            const newCol = col + dc;
            
            if (isValidPosition(jumpRow, jumpCol) && !board[jumpRow][jumpCol]) {
                const midPiece = board[newRow][newCol];
                if (midPiece && midPiece.color !== piece.color) {
                    moves.push({ row: jumpRow, col: jumpCol, capture: true, capturedRow: newRow, capturedCol: newCol });
                }
            }
        }
    }

    return moves;
}

// Helper function: Get all captures for a player
function getAllCaptures(board, player) {
    const captures = [];
    for (let row = 0; row < 8; row++) {
        for (let col = 0; col < 8; col++) {
            const piece = board[row][col];
            if (piece && piece.color === player) {
                const moves = getValidMoves(board, row, col, piece);
                const pieceCaptures = moves.filter(m => m.capture);
                if (pieceCaptures.length > 0) {
                    captures.push({ row, col, captures: pieceCaptures });
                }
            }
        }
    }
    return captures;
}

// Helper function: Check if position is valid
function isValidPosition(row, col) {
    return row >= 0 && row < 8 && col >= 0 && col < 8;
}

// Helper function: Check for winner
function checkWinner(board, currentTurn) {
    let redPieces = 0;
    let blackPieces = 0;
    let redMoves = false;
    let blackMoves = false;

    for (let row = 0; row < 8; row++) {
        for (let col = 0; col < 8; col++) {
            const piece = board[row][col];
            if (piece) {
                if (piece.color === 'red') {
                    redPieces++;
                    if (getValidMoves(board, row, col, piece).length > 0) redMoves = true;
                } else {
                    blackPieces++;
                    if (getValidMoves(board, row, col, piece).length > 0) blackMoves = true;
                }
            }
        }
    }

    if (redPieces === 0 || (currentTurn === 'red' && !redMoves)) {
        return 'black';
    }
    if (blackPieces === 0 || (currentTurn === 'black' && !blackMoves)) {
        return 'red';
    }
    return null;
}

// Start the server
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`Checkers server running on http://localhost:${PORT}`);
});
