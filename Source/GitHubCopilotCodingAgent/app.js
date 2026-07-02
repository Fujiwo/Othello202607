/**
 * UI wiring for the Reversi game. Consumes the pure game logic exposed by
 * `window.ReversiGame` (game.js) and renders/handles interaction for
 * index.html. Contains no game-rule logic of its own.
 */
(function () {
    'use strict';

    var Reversi = window.ReversiGame;

    var boardEl = document.getElementById('board');
    var blackScoreEl = document.getElementById('blackScore');
    var whiteScoreEl = document.getElementById('whiteScore');
    var turnMessageEl = document.getElementById('turnMessage');
    var difficultySelect = document.getElementById('difficultySelect');
    var restartButton = document.getElementById('restartButton');
    var statusMessageEl = document.getElementById('statusMessage');

    var HUMAN = Reversi.BLACK;
    var AI = Reversi.WHITE;
    var HARD_DEPTH_LIMIT_MS = 500;

    var state = Reversi.createInitialState();
    var difficulty = difficultySelect.value;
    var isAIThinking = false;
    var hardSearchDepth = 5; // Reduced to 4 automatically if a move exceeds 500ms.

    function buildBoardDom() {
        boardEl.innerHTML = '';
        for (var r = 0; r < Reversi.BOARD_SIZE; r++) {
            for (var c = 0; c < Reversi.BOARD_SIZE; c++) {
                var cell = document.createElement('div');
                cell.className = 'cell';
                cell.dataset.row = String(r);
                cell.dataset.col = String(c);
                cell.setAttribute('role', 'gridcell');
                cell.addEventListener('click', onCellClick);
                boardEl.appendChild(cell);
            }
        }
    }

    function createDiscElement(color) {
        var disc = document.createElement('div');
        disc.className = 'disc';
        disc.dataset.color = color === Reversi.BLACK ? 'black' : 'white';

        var front = document.createElement('div');
        front.className = 'disc-face front';
        var back = document.createElement('div');
        back.className = 'disc-face back';

        disc.appendChild(front);
        disc.appendChild(back);
        return disc;
    }

    function render() {
        var legalMoves = state.status === 'playing' && state.currentPlayer === HUMAN
            ? Reversi.getLegalMoves(state.board, HUMAN)
            : [];
        var legalMap = {};
        legalMoves.forEach(function (m) {
            legalMap[m.row + ',' + m.col] = true;
        });

        var flippedMap = {};
        var lastMoveKey = null;
        if (state.lastMove) {
            lastMoveKey = state.lastMove.row + ',' + state.lastMove.col;
            state.lastMove.flips.forEach(function (f) {
                flippedMap[f[0] + ',' + f[1]] = true;
            });
        }

        var cells = boardEl.children;
        for (var i = 0; i < cells.length; i++) {
            var cell = cells[i];
            var r = Number(cell.dataset.row);
            var c = Number(cell.dataset.col);
            var key = r + ',' + c;

            cell.innerHTML = '';
            cell.classList.remove('last-move', 'flipped');

            var value = state.board[r][c];
            if (value !== Reversi.EMPTY) {
                var disc = createDiscElement(value);
                cell.appendChild(disc);
                if (flippedMap[key]) {
                    cell.classList.add('flipped');
                    // Trigger the flip animation on the next frame.
                    requestAnimationFrame(function (discEl) {
                        return function () {
                            discEl.classList.add('flip-animate');
                        };
                    }(disc));
                }
                if (key === lastMoveKey) {
                    cell.classList.add('last-move');
                }
            } else if (legalMap[key]) {
                var dot = document.createElement('div');
                dot.className = 'legal-move-dot';
                cell.appendChild(dot);
            }
        }

        var score = Reversi.getScore(state.board);
        blackScoreEl.textContent = String(score.black);
        whiteScoreEl.textContent = String(score.white);

        updateStatusMessages();
    }

    function updateStatusMessages() {
        if (state.status === 'over') {
            var score = Reversi.getScore(state.board);
            var message;
            if (state.winner === Reversi.BLACK) {
                message = 'Game Over — Black wins!';
            } else if (state.winner === Reversi.WHITE) {
                message = 'Game Over — White wins!';
            } else {
                message = 'Game Over — Draw!';
            }
            turnMessageEl.textContent = message;
            statusMessageEl.textContent = 'Final score — Black: ' + score.black + ', White: ' + score.white;
            return;
        }

        statusMessageEl.textContent = '';

        if (isAIThinking) {
            turnMessageEl.textContent = 'White (Computer) is thinking…';
            return;
        }

        if (state.currentPlayer === HUMAN) {
            turnMessageEl.textContent = "Black's turn (You)";
        } else {
            turnMessageEl.textContent = "White's turn (Computer)";
        }
    }

    function onCellClick(event) {
        if (isAIThinking || state.status !== 'playing' || state.currentPlayer !== HUMAN) {
            return;
        }

        var cell = event.currentTarget;
        var row = Number(cell.dataset.row);
        var col = Number(cell.dataset.col);

        var flips = Reversi.getFlipsForMove(state.board, row, col, HUMAN);
        if (flips.length === 0) {
            return;
        }

        state = Reversi.makeMove(state, row, col);
        render();
        maybeTriggerAITurn();
    }

    function maybeTriggerAITurn() {
        if (state.status !== 'playing' || state.currentPlayer !== AI) {
            return;
        }

        isAIThinking = true;
        updateStatusMessages();

        // Defer so the UI can repaint ("thinking…") before the (potentially
        // expensive) synchronous AI search runs.
        setTimeout(runAITurn, 30);
    }

    function runAITurn() {
        if (state.status !== 'playing' || state.currentPlayer !== AI) {
            isAIThinking = false;
            return;
        }

        var startTime = Date.now();
        var move = Reversi.chooseAIMove(state.board, AI, difficulty, { depth: hardSearchDepth });
        var elapsed = Date.now() - startTime;

        if (difficulty === 'hard' && elapsed > HARD_DEPTH_LIMIT_MS && hardSearchDepth > 4) {
            hardSearchDepth = 4;
        }

        isAIThinking = false;

        if (move) {
            state = Reversi.makeMove(state, move.row, move.col);
        }

        render();
        maybeTriggerAITurn();
    }

    function restartGame() {
        state = Reversi.createInitialState();
        isAIThinking = false;
        hardSearchDepth = 5;
        render();
        maybeTriggerAITurn();
    }

    difficultySelect.addEventListener('change', function () {
        difficulty = difficultySelect.value;
    });

    restartButton.addEventListener('click', restartGame);

    buildBoardDom();
    render();
})();
