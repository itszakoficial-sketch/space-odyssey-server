const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const { Pool } = require('pg');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcrypt');
const cors = require('cors');
require('dotenv').config();

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
    cors: { origin: "*" }
});

app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'supersecretkey';

// Database Setup
const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
});

// Middleware JWT
const authenticateToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    if (!token) return res.sendStatus(401);
    jwt.verify(token, JWT_SECRET, (err, user) => {
        if (err) return res.sendStatus(403);
        req.user = user;
        next();
    });
};

// --- REST API ROUTES ---

app.post('/register', async (req, res) => {
    const { username, password } = req.body;
    try {
        const hashedPassword = await bcrypt.hash(password, 10);
        const result = await pool.query(
            'INSERT INTO users (username, password, coins, gems, "rankPoints", "nickColor", "selectedShip") VALUES ($1, $2, 1600, 30, 0, \'#00f2ff\', 1) RETURNING id',
            [username, hashedPassword]
        );
        res.status(201).json({ userId: result.rows[0].id });
    } catch (err) {
        res.status(500).json({ error: 'Username already exists or server error' });
    }
});

app.post('/login', async (req, res) => {
    const { username, password } = req.body;
    try {
        const result = await pool.query('SELECT * FROM users WHERE username = $1', [username]);
        if (result.rows.length === 0) return res.status(400).json({ error: 'User not found' });
        const user = result.rows[0];
        if (await bcrypt.compare(password, user.password)) {
            const token = jwt.sign({ id: user.id, username: user.username }, JWT_SECRET);
            res.json({ token });
        } else {
            res.status(400).json({ error: 'Wrong password' });
        }
    } catch (err) {
        res.status(500).json({ error: 'Server error' });
    }
});

app.get('/profile', authenticateToken, async (req, res) => {
    try {
        const result = await pool.query('SELECT id, username, coins, gems, "rankPoints", "nickColor", "selectedShip" FROM users WHERE id = $1', [req.user.id]);
        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: 'Server error' });
    }
});

app.post('/buy-ship', authenticateToken, async (req, res) => {
    const { shipId } = req.body;
    try {
        const shipRes = await pool.query('SELECT * FROM ships WHERE id = $1', [shipId]);
        const userRes = await pool.query('SELECT coins, gems FROM users WHERE id = $1', [req.user.id]);
        const ship = shipRes.rows[0];
        const user = userRes.rows[0];

        if (user.coins >= ship.priceCoins && user.gems >= ship.priceGems) {
            await pool.query('UPDATE users SET coins = coins - $1, gems = gems - $2 WHERE id = $3', [ship.priceCoins, ship.priceGems, req.user.id]);
            res.json({ success: true });
        } else {
            res.status(400).json({ error: 'Insufficient funds' });
        }
    } catch (err) {
        res.status(500).json({ error: 'Server error' });
    }
});

app.post('/redeem-code', authenticateToken, async (req, res) => {
    const { code } = req.body;
    
    if (code === '3400Gold+15Diamond') {
        // Verificar se já foi usado
        const alreadyUsed = await pool.query('SELECT * FROM redeemed_codes WHERE "userId" = $1 AND code = $2', [req.user.id, code]);
        if (alreadyUsed.rows.length > 0) {
            return res.status(400).json({ error: 'Code already used' });
        }
        
        await pool.query('UPDATE users SET coins = coins + 3400, gems = gems + 15 WHERE id = $1', [req.user.id]);
        await pool.query('INSERT INTO redeemed_codes ("userId", code) VALUES ($1, $2)', [req.user.id, code]);
        return res.json({ success: true, reward: '3400 moedas + 15 diamantes' });
    }
    
    res.status(400).json({ error: 'Invalid code' });
});

app.post('/add-friend', authenticateToken, async (req, res) => {
    const { username } = req.body;
    try {
        const friendRes = await pool.query('SELECT id FROM users WHERE username = $1', [username]);
        if (friendRes.rows.length === 0) return res.status(404).json({ error: 'User not found' });
        await pool.query('INSERT INTO friends ("userId", "friendId", status) VALUES ($1, $2, \'pending\')', [req.user.id, friendRes.rows[0].id]);
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: 'Server error' });
    }
});

app.post('/send-gift', authenticateToken, async (req, res) => {
    const { friendId, type, amount } = req.body;
    try {
        // Verificar limite de 5 presentes por dia
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const giftCount = await pool.query('SELECT COUNT(*) FROM gifts WHERE "senderId" = $1 AND date >= $2', [req.user.id, today]);
        
        if (giftCount.rows[0].count >= 5) {
            return res.status(400).json({ error: 'Daily gift limit reached (5/day)' });
        }
        
        await pool.query('INSERT INTO gifts ("senderId", "receiverId", type, amount, date) VALUES ($1, $2, $3, $4, NOW())', [req.user.id, friendId, type, amount]);
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: 'Server error' });
    }
});

app.get('/ranking', async (req, res) => {
    try {
        const result = await pool.query('SELECT username, "rankPoints" FROM users ORDER BY "rankPoints" DESC LIMIT 100');
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: 'Server error' });
    }
});

app.post('/update-profile', authenticateToken, async (req, res) => {
    const { nickColor, selectedShip } = req.body;
    try {
        await pool.query('UPDATE users SET "nickColor" = $1, "selectedShip" = $2 WHERE id = $3', [nickColor, selectedShip, req.user.id]);
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: 'Server error' });
    }
});

// --- SOCKET.IO MULTIPLAYER ---

const rooms = {};

io.on('connection', (socket) => {
    console.log('User connected:', socket.id);

    socket.on('joinRoom', ({ roomCode, username }) => {
        socket.join(roomCode);
        if (!rooms[roomCode]) rooms[roomCode] = { players: {} };
        rooms[roomCode].players[socket.id] = { username, x: 0, y: 0, rotation: 0 };
        io.to(roomCode).emit('updatePlayers', rooms[roomCode].players);
    });

    socket.on('playerMovement', ({ roomCode, movementData }) => {
        if (rooms[roomCode] && rooms[roomCode].players[socket.id]) {
            rooms[roomCode].players[socket.id] = { ...rooms[roomCode].players[socket.id], ...movementData };
            socket.to(roomCode).emit('playerMoved', { id: socket.id, ...movementData });
        }
    });

    socket.on('fire', ({ roomCode, bulletData }) => {
        socket.to(roomCode).emit('bulletFired', { id: socket.id, ...bulletData });
    });

    socket.on('disconnect', () => {
        for (const roomCode in rooms) {
            if (rooms[roomCode].players[socket.id]) {
                delete rooms[roomCode].players[socket.id];
                io.to(roomCode).emit('updatePlayers', rooms[roomCode].players);
            }
        }
    });
});

server.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});