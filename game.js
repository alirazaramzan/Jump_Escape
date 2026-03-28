const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');
const startScreen = document.getElementById('start-screen');
const gameOverScreen = document.getElementById('game-over-screen');
const scoreDisplay = document.getElementById('score-display');
const startBtn = document.getElementById('start-btn');
const restartBtn = document.getElementById('restart-btn');
const finalScoreEl = document.getElementById('final-score');
const bestScoreEl = document.getElementById('best-score');

// Game State Enum
const STATE_START = 0;
const STATE_PLAYING = 1;
const STATE_GAMEOVER = 2;
let gameState = STATE_START;

// Dimensions
let width, height;
function resizeCanvas() {
    const container = document.getElementById('game-container');
    width = canvas.width = container.clientWidth;
    height = canvas.height = container.clientHeight;
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

// Game Variables
let frames = 0;
let score = 0;
let bestScore = localStorage.getItem('jumpEscapeBest') || 0;

// Physics / Mechanics Constants
const GRAVITY = 0.25;
const JUMP_FORCE = -5.5;
let SPEED = 2.5; // moving ground and pipes
const BASE_SPEED = 2.5;
const OBSTACLE_SPAWN_RATE = 120; // in frames
let obstacleSpawnCounter = 0;

const GROUND_HEIGHT = Math.min(height * 0.15, 120); // capped max ground height

// Player Object
const player = {
    x: 60,
    y: 150,
    radius: 18,
    velocity: 0,
    color: '#ffeb3b', // Bright yellow
    rotation: 0,

    draw() {
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.rotation);

        // Draw bird body
        ctx.beginPath();
        ctx.arc(0, 0, this.radius, 0, Math.PI * 2);
        ctx.fillStyle = this.color;
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = '#212121';
        ctx.stroke();

        // Wing
        ctx.beginPath();
        ctx.ellipse(-this.radius / 4, this.radius / 4, this.radius / 2, this.radius / 3, 0, 0, Math.PI * 2);
        ctx.fillStyle = '#fff';
        ctx.fill();
        ctx.stroke();

        // Eye
        ctx.beginPath();
        ctx.arc(this.radius / 2.5, -this.radius / 3.5, this.radius / 3.5, 0, Math.PI * 2);
        ctx.fillStyle = '#fff';
        ctx.fill();

        // Pupil
        ctx.beginPath();
        ctx.arc(this.radius / 1.8, -this.radius / 3.5, this.radius / 7, 0, Math.PI * 2);
        ctx.fillStyle = '#000';
        ctx.fill();

        // Beak
        ctx.beginPath();
        ctx.moveTo(this.radius * 0.8, -this.radius * 0.1);
        ctx.lineTo(this.radius * 1.5, 0);
        ctx.lineTo(this.radius * 0.8, this.radius * 0.3);
        ctx.fillStyle = '#ff9800'; // Orange
        ctx.fill();
        ctx.stroke();

        ctx.restore();
    },

    update() {
        this.velocity += GRAVITY;
        this.y += this.velocity;

        // Rotation based on velocity
        if (this.velocity >= JUMP_FORCE) {
            this.rotation = Math.min(Math.PI / 3, this.rotation + 0.1);
        } else {
            this.rotation = -Math.PI / 6;
        }

        // Floor collision
        if (this.y + this.radius >= height - GROUND_HEIGHT) {
            this.y = height - GROUND_HEIGHT - this.radius;
            gameOver();
        }

        // Ceiling collision
        if (this.y - this.radius <= 0) {
            this.y = this.radius;
            this.velocity = 0;
        }
    },

    jump() {
        this.velocity = JUMP_FORCE;
        this.rotation = -Math.PI / 4;
        playSound('jump');
    },

    reset() {
        this.y = height / 3;
        this.velocity = 0;
        this.rotation = 0;
    }
};

// Obstacle (Pipes) Management
const obstacles = {
    list: [],
    width: 65,
    gapY: 160, // Gap between top and bottom pipe

    draw() {
        for (let i = 0; i < this.list.length; i++) {
            let p = this.list[i];

            // Pipe color
            ctx.fillStyle = '#4caf50'; // Green
            ctx.strokeStyle = '#2e7d32';
            ctx.lineWidth = 3;

            // Top pipe gradient
            let topGrad = ctx.createLinearGradient(p.x, 0, p.x + this.width, 0);
            topGrad.addColorStop(0, '#4caf50');
            topGrad.addColorStop(1, '#81c784');
            ctx.fillStyle = topGrad;

            // Top pipe body
            ctx.fillRect(p.x, 0, this.width, p.top);
            ctx.strokeRect(p.x, 0, this.width, p.top);

            // Top pipe cap
            ctx.fillRect(p.x - 4, p.top - 25, this.width + 8, 25);
            ctx.strokeRect(p.x - 4, p.top - 25, this.width + 8, 25);

            // Bottom pipe
            ctx.fillRect(p.x, height - p.bottom, this.width, p.bottom);
            ctx.strokeRect(p.x, height - p.bottom, this.width, p.bottom);

            // Bottom pipe cap
            ctx.fillRect(p.x - 4, height - p.bottom, this.width + 8, 25);
            ctx.strokeRect(p.x - 4, height - p.bottom, this.width + 8, 25);
        }
    },

    update() {
        obstacleSpawnCounter++;
        // Spawn rate speeds up slightly as speed increases
        let currentSpawnRate = Math.max(80, Math.floor(OBSTACLE_SPAWN_RATE * (BASE_SPEED / SPEED)));

        if (obstacleSpawnCounter >= currentSpawnRate) {
            obstacleSpawnCounter = 0;

            this.list.push({
                x: width,
                top: Math.random() * (height - GROUND_HEIGHT - this.gapY - 60) + 30,
                bottom: 0,
                passed: false
            });
            let last = this.list[this.list.length - 1];
            last.bottom = height - GROUND_HEIGHT - last.top - this.gapY;
        }

        for (let i = 0; i < this.list.length; i++) {
            let p = this.list[i];
            p.x -= SPEED;

            // Collision detection (AABB vs Circle)
            let testX = player.x;
            let testYTop = player.y;
            let testYBottom = player.y;

            // Which edge is closest?
            if (player.x < p.x) testX = p.x;
            else if (player.x > p.x + this.width) testX = p.x + this.width;

            // Top pipe coll check
            if (player.y > p.top) testYTop = p.top;

            let distXTop = player.x - testX;
            let distYTop = player.y - testYTop;
            let distanceTop = Math.sqrt((distXTop * distXTop) + (distYTop * distYTop));

            // Bottom pipe coll check
            if (player.y < height - p.bottom) testYBottom = height - p.bottom;

            let distXBottom = player.x - testX;
            let distYBottom = player.y - testYBottom;
            let distanceBottom = Math.sqrt((distXBottom * distXBottom) + (distYBottom * distYBottom));

            if (distanceTop <= player.radius - 2 || distanceBottom <= player.radius - 2) {
                gameOver();
            }

            // Score update
            if (p.x + this.width < player.x && !p.passed) {
                score++;
                p.passed = true;
                scoreDisplay.innerText = score;
                playSound('score');

                // Difficulty increase (max speed cap)
                if (score % 5 === 0 && SPEED < 4.5) {
                    SPEED += 0.2;
                }
            }

            // Remove pipe if off screen
            if (p.x + this.width < 0) {
                this.list.shift();
                i--;
            }
        }
    },

    reset() {
        this.list = [];
        obstacleSpawnCounter = 0;
    }
};

// Environment Variables
const background = {
    draw() {
        // Gradient sky
        let bgGradient = ctx.createLinearGradient(0, 0, 0, height);
        bgGradient.addColorStop(0, '#b3e5fc');
        bgGradient.addColorStop(1, '#e1f5fe');
        ctx.fillStyle = bgGradient;
        ctx.fillRect(0, 0, width, height);

        // Parallax clouds
        ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';

        // Loop clouds across screen based on a slow parallax timer
        let bgScroll = (frames * 0.3) % (width + 200);
        let bgScrollFast = (frames * 0.5) % (width + 200);

        // drawCloud(x, y, scale)
        const drawCloud = (x, y, scale) => {
            ctx.beginPath();
            ctx.arc(x, y, 30 * scale, 0, Math.PI * 2);
            ctx.arc(x + 25 * scale, y + 10 * scale, 20 * scale, 0, Math.PI * 2);
            ctx.arc(x - 25 * scale, y + 10 * scale, 20 * scale, 0, Math.PI * 2);
            ctx.fill();
        };

        drawCloud(width - bgScroll + 100, height * 0.2, 1);
        drawCloud(width * 1.5 - bgScrollFast + 100, height * 0.3, 1.5);
    }
};

const ground = {
    x: 0,
    draw() {
        ctx.fillStyle = '#dec885'; // Sandy dirt
        ctx.fillRect(this.x, height - GROUND_HEIGHT, width, GROUND_HEIGHT);
        ctx.fillRect(this.x + width, height - GROUND_HEIGHT, width, GROUND_HEIGHT);

        // Ground top border/grass
        ctx.fillStyle = '#7cb342';
        ctx.fillRect(this.x, height - GROUND_HEIGHT, width, 20);
        ctx.fillRect(this.x + width, height - GROUND_HEIGHT, width, 20);

        ctx.fillStyle = '#558b2f';
        ctx.fillRect(this.x, height - GROUND_HEIGHT + 20, width, 5);
        ctx.fillRect(this.x + width, height - GROUND_HEIGHT + 20, width, 5);

        // Ground texture lines
        ctx.strokeStyle = '#c4ae6d';
        ctx.lineWidth = 3;
        ctx.beginPath();
        for (let i = 0; i < 5; i++) {
            ctx.moveTo(this.x + 50 + i * 100, height - GROUND_HEIGHT + 40);
            ctx.lineTo(this.x + 80 + i * 100, height - GROUND_HEIGHT + 40);

            ctx.moveTo(this.x + width + 50 + i * 100, height - GROUND_HEIGHT + 40);
            ctx.lineTo(this.x + width + 80 + i * 100, height - GROUND_HEIGHT + 40);
        }
        ctx.stroke();
    },
    update() {
        this.x = (this.x - SPEED) % width;
    }
};

// Draw and Update Loops
function draw() {
    background.draw();
    obstacles.draw();
    ground.draw();
    player.draw();
}

function update() {
    if (gameState === STATE_PLAYING) {
        player.update();
        obstacles.update();
        ground.update();
        frames++;
    }
}

// Main Game Loop
function loop() {
    update();
    draw();
    requestAnimationFrame(loop);
}

// Interactions
function handleAction() {
    if (gameState === STATE_PLAYING) {
        player.jump();
    } else if (gameState === STATE_START) {
        startGame(); // User initiating game after full page load prepares audio context
    }
}

function startGame() {
    if (audioCtx.state === 'suspended') {
        audioCtx.resume();
    }

    gameState = STATE_PLAYING;
    startScreen.classList.add('hidden');
    scoreDisplay.classList.remove('hidden');

    player.reset();
    obstacles.reset();
    frames = 0;
    score = 0;
    SPEED = BASE_SPEED;
    scoreDisplay.innerText = score;
}

function gameOver() {
    gameState = STATE_GAMEOVER;
    scoreDisplay.classList.add('hidden');
    gameOverScreen.classList.remove('hidden');
    playSound('crash');

    if (score > bestScore) {
        bestScore = score;
        localStorage.setItem('jumpEscapeBest', bestScore);
    }

    finalScoreEl.innerText = score;
    bestScoreEl.innerText = bestScore;
}

function restartGame() {
    gameOverScreen.classList.add('hidden');
    startGame();
}

// Event Listeners
window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') {
        e.preventDefault();
        if (gameState === STATE_GAMEOVER) {
            restartGame();
        } else {
            handleAction();
        }
    }
});

// Canvas touch / click
canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (gameState === STATE_PLAYING) {
        handleAction();
    }
});

startBtn.addEventListener('click', startGame);
restartBtn.addEventListener('click', restartGame);

// Synthesized Sound Generator
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();

function playSound(type) {
    if (audioCtx.state === 'suspended') {
        audioCtx.resume();
    }

    const osc = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();

    osc.connect(gainNode);
    gainNode.connect(audioCtx.destination);

    const now = audioCtx.currentTime;

    if (type === 'jump') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(300, now);
        osc.frequency.exponentialRampToValueAtTime(600, now + 0.1);
        gainNode.gain.setValueAtTime(0.3, now);
        gainNode.gain.exponentialRampToValueAtTime(0.01, now + 0.1);
        osc.start(now);
        osc.stop(now + 0.1);
    } else if (type === 'score') {
        osc.type = 'square';
        osc.frequency.setValueAtTime(400, now);
        osc.frequency.setValueAtTime(600, now + 0.1);
        gainNode.gain.setValueAtTime(0.2, now);
        gainNode.gain.exponentialRampToValueAtTime(0.01, now + 0.2);
        osc.start(now);
        osc.stop(now + 0.2);
    } else if (type === 'crash') {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(150, now);
        osc.frequency.exponentialRampToValueAtTime(20, now + 0.3);
        gainNode.gain.setValueAtTime(0.4, now);
        gainNode.gain.exponentialRampToValueAtTime(0.01, now + 0.3);
        osc.start(now);
        osc.stop(now + 0.3);
    }
}

// Initial Call
requestAnimationFrame(() => {
    resizeCanvas();
    draw(); // Draw first frame to show background
    loop();
});
