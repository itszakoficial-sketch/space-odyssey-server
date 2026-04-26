CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    username VARCHAR(50) UNIQUE NOT NULL,
    password TEXT NOT NULL,
    coins INT DEFAULT 1600,
    gems INT DEFAULT 30,
    "rankPoints" INT DEFAULT 0,
    "nickColor" VARCHAR(20) DEFAULT '#00f2ff',
    "selectedShip" INT DEFAULT 1
);

CREATE TABLE IF NOT EXISTS ships (
    id SERIAL PRIMARY KEY,
    name VARCHAR(50) NOT NULL,
    priceCoins INT DEFAULT 0,
    priceGems INT DEFAULT 0,
    color VARCHAR(20),
    speed FLOAT,
    fireRate FLOAT,
    hp INT
);

CREATE TABLE IF NOT EXISTS friends (
    "userId" INT REFERENCES users(id),
    "friendId" INT REFERENCES users(id),
    status VARCHAR(20),
    PRIMARY KEY ("userId", "friendId")
);

CREATE TABLE IF NOT EXISTS gifts (
    id SERIAL PRIMARY KEY,
    "senderId" INT REFERENCES users(id),
    "receiverId" INT REFERENCES users(id),
    type VARCHAR(50),
    amount INT,
    date TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS matches (
    id SERIAL PRIMARY KEY,
    players JSONB,
    scores JSONB,
    date TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS redeemed_codes (
    id SERIAL PRIMARY KEY,
    "userId" INT REFERENCES users(id),
    code VARCHAR(50),
    UNIQUE("userId", code)
);

-- 12 naves do jogo
INSERT INTO ships (name, priceCoins, priceGems, color, speed, fireRate, hp) VALUES 
('Booster', 0, 0, '#00f2ff', 300, 1.0, 100),
('Blaze', 8000, 200, '#ff2200', 600, 1.5, 80),
('Frost', 10000, 300, '#88ccff', 500, 1.3, 90),
('Phantom', 12000, 500, '#ff0077', 450, 1.8, 85),
('Vortex', 25000, 1000, '#00ffaa', 750, 2.0, 75),
('Nova', 50000, 2000, '#ffd700', 550, 2.2, 95),
('Nebula', 75000, 3000, '#4444ff', 400, 2.5, 100),
('Eclipse', 100000, 5000, '#333333', 650, 2.8, 90),
('Thunder', 200000, 10000, '#ffff00', 800, 3.0, 85),
('Titan', 350000, 20000, '#ff4400', 250, 3.5, 120),
('Kong', 500000, 50000, '#ff8800', 100, 4.0, 150),
('Ghost', 900000, 300000, '#a040ff', 900, 5.0, 80)
ON CONFLICT DO NOTHING;