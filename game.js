import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// ゲーム定数
const BOARD_SIZE = 8;
const CELL_SIZE = 1;
const PIECE_HEIGHT = 0.2;
const PIECE_RADIUS = 0.4;

// プレイヤー
const PLAYER_BLACK = 1;
const PLAYER_WHITE = -1;

class OthelloGame {
    constructor() {
        this.board = this.initializeBoard();
        this.currentPlayer = PLAYER_BLACK;
        this.scene = null;
        this.camera = null;
        this.renderer = null;
        this.controls = null;
        this.pieces = [];
        this.boardMesh = null;
        this.raycaster = new THREE.Raycaster();
        this.mouse = new THREE.Vector2();
        this.hoveredCell = null;
        this.validMoves = [];
        this.isDragging = false;
        this.gameOver = false;
        
        this.init();
    }
    
    initializeBoard() {
        const board = Array(BOARD_SIZE).fill(null).map(() => Array(BOARD_SIZE).fill(0));
        // 初期配置
        board[3][3] = PLAYER_WHITE;
        board[3][4] = PLAYER_BLACK;
        board[4][3] = PLAYER_BLACK;
        board[4][4] = PLAYER_WHITE;
        return board;
    }
    
    init() {
        this.setupScene();
        this.createBoard();
        this.createPieces();
        this.setupEventListeners();
        this.updateUI();
        this.animate();
    }
    
    setupScene() {
        // シーン
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x1a1a2e);
        
        // カメラ
        const container = document.getElementById('game-container');
        const width = container.clientWidth;
        const height = Math.min(window.innerHeight * 0.6, width);
        
        this.camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000);
        this.camera.position.set(10, 8, 10);
        this.camera.lookAt(0, 0, 0);
        
        // レンダラー
        this.renderer = new THREE.WebGLRenderer({ 
            canvas: document.getElementById('game-canvas'),
            antialias: true 
        });
        this.renderer.setSize(width, height);
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        
        // コントロール
        this.controls = new OrbitControls(this.camera, this.renderer.domElement);
        this.controls.enableDamping = true;
        this.controls.dampingFactor = 0.05;
        this.controls.minDistance = 8;
        this.controls.maxDistance = 20;
        this.controls.maxPolarAngle = Math.PI / 2.2;
        
        // ライト
        const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
        this.scene.add(ambientLight);
        
        const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
        directionalLight.position.set(5, 10, 5);
        directionalLight.castShadow = true;
        directionalLight.shadow.mapSize.width = 2048;
        directionalLight.shadow.mapSize.height = 2048;
        directionalLight.shadow.camera.near = 0.5;
        directionalLight.shadow.camera.far = 50;
        directionalLight.shadow.camera.left = -10;
        directionalLight.shadow.camera.right = 10;
        directionalLight.shadow.camera.top = 10;
        directionalLight.shadow.camera.bottom = -10;
        this.scene.add(directionalLight);
        
        const pointLight = new THREE.PointLight(0xffffff, 0.5);
        pointLight.position.set(-5, 5, -5);
        this.scene.add(pointLight);
        
        // ウィンドウリサイズ処理
        window.addEventListener('resize', () => {
            const container = document.getElementById('game-container');
            const width = container.clientWidth;
            const height = Math.min(window.innerHeight * 0.6, width);
            
            this.camera.aspect = width / height;
            this.camera.updateProjectionMatrix();
            this.renderer.setSize(width, height);
        });
    }
    
    createBoard() {
        const boardGroup = new THREE.Group();
        
        // ボードのベース
        const boardGeometry = new THREE.BoxGeometry(
            BOARD_SIZE * CELL_SIZE,
            0.2,
            BOARD_SIZE * CELL_SIZE
        );
        const boardMaterial = new THREE.MeshStandardMaterial({ 
            color: 0x8b4513,
            roughness: 0.7,
            metalness: 0.1
        });
        const boardBase = new THREE.Mesh(boardGeometry, boardMaterial);
        boardBase.position.y = -0.1;
        boardBase.receiveShadow = true;
        boardGroup.add(boardBase);
        
        // グリッド線
        const gridHelper = new THREE.GridHelper(
            BOARD_SIZE * CELL_SIZE,
            BOARD_SIZE,
            0x000000,
            0x000000
        );
        gridHelper.position.y = 0.01;
        boardGroup.add(gridHelper);
        
        // セル用の透明なプレーン（クリック検出用）
        const cellGeometry = new THREE.PlaneGeometry(CELL_SIZE, CELL_SIZE);
        const cellMaterial = new THREE.MeshBasicMaterial({ 
            visible: false 
        });
        
        this.cellMeshes = [];
        for (let row = 0; row < BOARD_SIZE; row++) {
            for (let col = 0; col < BOARD_SIZE; col++) {
                const cell = new THREE.Mesh(cellGeometry, cellMaterial);
                cell.position.set(
                    (col - BOARD_SIZE / 2 + 0.5) * CELL_SIZE,
                    0.01,
                    (row - BOARD_SIZE / 2 + 0.5) * CELL_SIZE
                );
                cell.rotation.x = -Math.PI / 2;
                cell.userData = { row, col };
                boardGroup.add(cell);
                this.cellMeshes.push(cell);
            }
        }
        
        this.scene.add(boardGroup);
        this.boardMesh = boardGroup;
    }
    
    createPieces() {
        this.pieces = [];
        for (let row = 0; row < BOARD_SIZE; row++) {
            this.pieces[row] = [];
            for (let col = 0; col < BOARD_SIZE; col++) {
                this.pieces[row][col] = null;
                if (this.board[row][col] !== 0) {
                    this.addPiece(row, col, this.board[row][col]);
                }
            }
        }
    }
    
    addPiece(row, col, player) {
        const geometry = new THREE.CylinderGeometry(
            PIECE_RADIUS,
            PIECE_RADIUS,
            PIECE_HEIGHT,
            32
        );
        const material = new THREE.MeshStandardMaterial({
            color: player === PLAYER_BLACK ? 0x000000 : 0xffffff,
            roughness: 0.3,
            metalness: 0.2
        });
        
        const piece = new THREE.Mesh(geometry, material);
        piece.position.set(
            (col - BOARD_SIZE / 2 + 0.5) * CELL_SIZE,
            PIECE_HEIGHT / 2,
            (row - BOARD_SIZE / 2 + 0.5) * CELL_SIZE
        );
        piece.castShadow = true;
        piece.receiveShadow = true;
        piece.userData = { row, col, player };
        
        this.scene.add(piece);
        this.pieces[row][col] = piece;
        this.board[row][col] = player;
    }
    
    removePiece(row, col) {
        if (this.pieces[row][col]) {
            this.scene.remove(this.pieces[row][col]);
            this.pieces[row][col] = null;
            this.board[row][col] = 0;
        }
    }
    
    flipPiece(row, col) {
        if (this.pieces[row][col]) {
            const piece = this.pieces[row][col];
            const newPlayer = -piece.userData.player;
            piece.userData.player = newPlayer;
            piece.material.color.setHex(newPlayer === PLAYER_BLACK ? 0x000000 : 0xffffff);
            this.board[row][col] = newPlayer;
        }
    }
    
    isValidMove(row, col, player) {
        if (this.board[row][col] !== 0) return false;
        
        const directions = [
            [-1, -1], [-1, 0], [-1, 1],
            [0, -1],           [0, 1],
            [1, -1],  [1, 0],  [1, 1]
        ];
        
        for (const [dr, dc] of directions) {
            let r = row + dr;
            let c = col + dc;
            let foundOpponent = false;
            
            while (r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE) {
                if (this.board[r][c] === 0) break;
                if (this.board[r][c] === -player) {
                    foundOpponent = true;
                } else if (this.board[r][c] === player && foundOpponent) {
                    return true;
                } else {
                    break;
                }
                r += dr;
                c += dc;
            }
        }
        
        return false;
    }
    
    getValidMoves(player) {
        const moves = [];
        for (let row = 0; row < BOARD_SIZE; row++) {
            for (let col = 0; col < BOARD_SIZE; col++) {
                if (this.isValidMove(row, col, player)) {
                    moves.push([row, col]);
                }
            }
        }
        return moves;
    }
    
    makeMove(row, col, player) {
        if (!this.isValidMove(row, col, player)) return false;
        
        this.addPiece(row, col, player);
        
        const directions = [
            [-1, -1], [-1, 0], [-1, 1],
            [0, -1],           [0, 1],
            [1, -1],  [1, 0],  [1, 1]
        ];
        
        const piecesToFlip = [];
        
        for (const [dr, dc] of directions) {
            let r = row + dr;
            let c = col + dc;
            const candidates = [];
            
            while (r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE) {
                if (this.board[r][c] === 0) break;
                if (this.board[r][c] === -player) {
                    candidates.push([r, c]);
                } else if (this.board[r][c] === player) {
                    piecesToFlip.push(...candidates);
                    break;
                } else {
                    break;
                }
                r += dr;
                c += dc;
            }
        }
        
        // アニメーション付きで反転
        piecesToFlip.forEach(([r, c], index) => {
            setTimeout(() => {
                this.flipPiece(r, c);
            }, 100 * index);
        });
        
        return true;
    }
    
    switchPlayer() {
        this.currentPlayer = -this.currentPlayer;
    }
    
    checkGameOver() {
        const blackMoves = this.getValidMoves(PLAYER_BLACK);
        const whiteMoves = this.getValidMoves(PLAYER_WHITE);
        
        if (blackMoves.length === 0 && whiteMoves.length === 0) {
            return true;
        }
        return false;
    }
    
    getScore() {
        let black = 0;
        let white = 0;
        for (let row = 0; row < BOARD_SIZE; row++) {
            for (let col = 0; col < BOARD_SIZE; col++) {
                if (this.board[row][col] === PLAYER_BLACK) black++;
                if (this.board[row][col] === PLAYER_WHITE) white++;
            }
        }
        return { black, white };
    }
    
    setupEventListeners() {
        const canvas = this.renderer.domElement;
        
        canvas.addEventListener('mousedown', () => {
            this.isDragging = false;
        });
        
        canvas.addEventListener('mousemove', (event) => {
            if (event.buttons !== 0) {
                this.isDragging = true;
            }
            
            const rect = canvas.getBoundingClientRect();
            this.mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
            this.mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
            
            this.raycaster.setFromCamera(this.mouse, this.camera);
            const intersects = this.raycaster.intersectObjects(this.cellMeshes);
            
            if (intersects.length > 0 && !this.isDragging) {
                const cell = intersects[0].object;
                const { row, col } = cell.userData;
                
                if (this.hoveredCell !== cell) {
                    this.hoveredCell = cell;
                    this.updateValidMovesDisplay();
                }
            } else {
                this.hoveredCell = null;
                this.clearValidMovesDisplay();
            }
        });
        
        canvas.addEventListener('click', (event) => {
            if (this.isDragging || this.gameOver) return;
            
            this.raycaster.setFromCamera(this.mouse, this.camera);
            const intersects = this.raycaster.intersectObjects(this.cellMeshes);
            
            if (intersects.length > 0) {
                const cell = intersects[0].object;
                const { row, col } = cell.userData;
                
                if (this.isValidMove(row, col, this.currentPlayer)) {
                    this.makeMove(row, col, this.currentPlayer);
                    
                    // 次のプレイヤーに切り替え
                    this.switchPlayer();
                    this.validMoves = this.getValidMoves(this.currentPlayer);
                    
                    // パスのチェック
                    if (this.validMoves.length === 0) {
                        this.switchPlayer();
                        this.validMoves = this.getValidMoves(this.currentPlayer);
                        if (this.validMoves.length === 0) {
                            this.endGame();
                        } else {
                            this.showMessage(`${this.currentPlayer === PLAYER_BLACK ? '黒' : '白'}のターンです（パス）`);
                        }
                    }
                    
                    this.updateUI();
                    
                    if (this.checkGameOver()) {
                        this.endGame();
                    }
                }
            }
        });
        
        document.getElementById('reset-btn').addEventListener('click', () => {
            this.reset();
        });
        
        document.getElementById('close-result-btn').addEventListener('click', () => {
            this.closeResultModal();
        });
        
        document.getElementById('new-game-btn').addEventListener('click', () => {
            this.closeResultModal();
            this.reset();
        });
        
        // モーダルの背景をクリックしても閉じる
        document.getElementById('result-modal').addEventListener('click', (event) => {
            if (event.target.id === 'result-modal') {
                this.closeResultModal();
            }
        });
    }
    
    updateValidMovesDisplay() {
        this.clearValidMovesDisplay();
        
        if (this.hoveredCell) {
            const { row, col } = this.hoveredCell.userData;
            if (this.isValidMove(row, col, this.currentPlayer)) {
                // ハイライト表示（オプション）
                const highlightGeometry = new THREE.RingGeometry(0.3, 0.4, 32);
                const highlightMaterial = new THREE.MeshBasicMaterial({
                    color: 0x00ff00,
                    transparent: true,
                    opacity: 0.5
                });
                const highlight = new THREE.Mesh(highlightGeometry, highlightMaterial);
                highlight.rotation.x = -Math.PI / 2;
                highlight.position.set(
                    (col - BOARD_SIZE / 2 + 0.5) * CELL_SIZE,
                    0.02,
                    (row - BOARD_SIZE / 2 + 0.5) * CELL_SIZE
                );
                highlight.userData.isHighlight = true;
                this.scene.add(highlight);
            }
        }
    }
    
    clearValidMovesDisplay() {
        const highlights = this.scene.children.filter(
            child => child.userData.isHighlight
        );
        highlights.forEach(highlight => this.scene.remove(highlight));
    }
    
    updateUI() {
        const playerName = this.currentPlayer === PLAYER_BLACK ? '黒' : '白';
        document.getElementById('current-player').textContent = playerName;
        document.getElementById('current-player').style.background = 
            this.currentPlayer === PLAYER_BLACK ? '#000000' : '#ffffff';
        document.getElementById('current-player').style.color = 
            this.currentPlayer === PLAYER_BLACK ? '#ffffff' : '#000000';
        
        const score = this.getScore();
        document.getElementById('black-score').textContent = score.black;
        document.getElementById('white-score').textContent = score.white;
        
        this.validMoves = this.getValidMoves(this.currentPlayer);
    }
    
    showMessage(message) {
        const statusEl = document.getElementById('status-message');
        statusEl.textContent = message;
        setTimeout(() => {
            if (!this.gameOver) {
                statusEl.textContent = '';
            }
        }, 3000);
    }
    
    endGame() {
        this.gameOver = true;
        const score = this.getScore();
        
        // 結果を計算
        let winner = '';
        let winnerText = '';
        if (score.black > score.white) {
            winner = '黒';
            winnerText = '黒の勝利！';
        } else if (score.white > score.black) {
            winner = '白';
            winnerText = '白の勝利！';
        } else {
            winner = '引き分け';
            winnerText = '引き分け！';
        }
        
        // モーダルに結果を表示
        const modal = document.getElementById('result-modal');
        const resultTitle = document.getElementById('result-title');
        const resultDetails = document.getElementById('result-details');
        
        resultTitle.textContent = 'ゲーム終了';
        resultDetails.innerHTML = `
            <div class="winner">${winnerText}</div>
            <div class="score">最終スコア: 黒 ${score.black} - 白 ${score.white}</div>
        `;
        
        modal.classList.add('show');
        
        // 操作を無効化
        this.clearValidMovesDisplay();
    }
    
    closeResultModal() {
        const modal = document.getElementById('result-modal');
        modal.classList.remove('show');
    }
    
    reset() {
        // ゲーム終了フラグをリセット
        this.gameOver = false;
        
        // モーダルを閉じる
        this.closeResultModal();
        
        // 既存のピースを削除
        for (let row = 0; row < BOARD_SIZE; row++) {
            for (let col = 0; col < BOARD_SIZE; col++) {
                this.removePiece(row, col);
            }
        }
        
        // ボードをリセット
        this.board = this.initializeBoard();
        this.currentPlayer = PLAYER_BLACK;
        this.validMoves = [];
        
        // ピースを再作成
        this.createPieces();
        this.updateUI();
        this.clearValidMovesDisplay();
        document.getElementById('status-message').textContent = '';
    }
    
    animate() {
        requestAnimationFrame(() => this.animate());
        this.controls.update();
        this.renderer.render(this.scene, this.camera);
    }
}

// ゲーム開始
const game = new OthelloGame();
