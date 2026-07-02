/**
 * Reversi (Othello) core game logic and AI implementation.
 * Exposed globally as `window.ReversiGame` so that it can be consumed both
 * by the UI (index.html) and by the test runner (tests/tests.html) without
 * using ES module imports.
 */
(function (root) {
    'use strict';

    var BOARD_SIZE = 8;
    var EMPTY = 0;
    var BLACK = 1;
    var WHITE = -1;

    var DIRECTIONS = [
        [-1, -1], [-1, 0], [-1, 1],
        [0, -1], [0, 1],
        [1, -1], [1, 0], [1, 1]
    ];

    // Static weight matrix used by the Normal (greedy) AI and as the
    // positional component of the Hard (minimax) AI's evaluation function.
    var WEIGHT_MATRIX = [
        [100, -20, 10, 5, 5, 10, -20, 100],
        [-20, -50, -2, -2, -2, -2, -50, -20],
        [10, -2, -1, -1, -1, -1, -2, 10],
        [5, -2, -1, -1, -1, -1, -2, 5],
        [5, -2, -1, -1, -1, -1, -2, 5],
        [10, -2, -1, -1, -1, -1, -2, 10],
        [-20, -50, -2, -2, -2, -2, -50, -20],
        [100, -20, 10, 5, 5, 10, -20, 100]
    ];

    /**
     * Creates a new 8x8 board with the standard Othello starting position.
     * @returns {number[][]} a new board (array of arrays)
     */
    function createBoard() {
        var board = [];
        for (var r = 0; r < BOARD_SIZE; r++) {
            board.push(new Array(BOARD_SIZE).fill(EMPTY));
        }
        var mid = BOARD_SIZE / 2;
        board[mid - 1][mid - 1] = WHITE;
        board[mid - 1][mid] = BLACK;
        board[mid][mid - 1] = BLACK;
        board[mid][mid] = WHITE;
        return board;
    }

    /**
     * Deep clones a board (array of arrays of numbers).
     * @param {number[][]} board
     * @returns {number[][]}
     */
    function cloneBoard(board) {
        return board.map(function (row) {
            return row.slice();
        });
    }

    function isOnBoard(row, col) {
        return row >= 0 && row < BOARD_SIZE && col >= 0 && col < BOARD_SIZE;
    }

    /**
     * Returns the list of opponent discs that would be flipped if `player`
     * played at (row, col) on `board`. Returns an empty array if the move is
     * illegal (occupied cell or no discs would be flipped).
     */
    function getFlipsForMove(board, row, col, player) {
        if (!isOnBoard(row, col) || board[row][col] !== EMPTY) {
            return [];
        }
        var opponent = -player;
        var flips = [];

        for (var d = 0; d < DIRECTIONS.length; d++) {
            var dr = DIRECTIONS[d][0];
            var dc = DIRECTIONS[d][1];
            var r = row + dr;
            var c = col + dc;
            var line = [];

            while (isOnBoard(r, c) && board[r][c] === opponent) {
                line.push([r, c]);
                r += dr;
                c += dc;
            }

            if (line.length > 0 && isOnBoard(r, c) && board[r][c] === player) {
                flips = flips.concat(line);
            }
        }

        return flips;
    }

    /**
     * Returns all legal moves for `player` on `board`.
     * @returns {{row: number, col: number, flips: Array}[]}
     */
    function getLegalMoves(board, player) {
        var moves = [];
        for (var r = 0; r < BOARD_SIZE; r++) {
            for (var c = 0; c < BOARD_SIZE; c++) {
                var flips = getFlipsForMove(board, r, c, player);
                if (flips.length > 0) {
                    moves.push({ row: r, col: c, flips: flips });
                }
            }
        }
        return moves;
    }

    /**
     * Returns true if `player` has at least one legal move on `board`.
     */
    function hasLegalMove(board, player) {
        for (var r = 0; r < BOARD_SIZE; r++) {
            for (var c = 0; c < BOARD_SIZE; c++) {
                if (getFlipsForMove(board, r, c, player).length > 0) {
                    return true;
                }
            }
        }
        return false;
    }

    /**
     * Applies a move for `player` at (row, col) on `board`, returning a NEW
     * board with the move applied and discs flipped. Throws if the move is
     * illegal so callers (UI/AI) can validate before committing state.
     * @returns {{board: number[][], flips: Array}}
     */
    function applyMove(board, row, col, player) {
        var flips = getFlipsForMove(board, row, col, player);
        if (flips.length === 0) {
            throw new Error('Illegal move: (' + row + ', ' + col + ')');
        }
        var newBoard = cloneBoard(board);
        newBoard[row][col] = player;
        for (var i = 0; i < flips.length; i++) {
            newBoard[flips[i][0]][flips[i][1]] = player;
        }
        return { board: newBoard, flips: flips };
    }

    /**
     * Computes the current score for both players.
     * @returns {{black: number, white: number}}
     */
    function getScore(board) {
        var black = 0;
        var white = 0;
        for (var r = 0; r < BOARD_SIZE; r++) {
            for (var c = 0; c < BOARD_SIZE; c++) {
                if (board[r][c] === BLACK) {
                    black++;
                } else if (board[r][c] === WHITE) {
                    white++;
                }
            }
        }
        return { black: black, white: white };
    }

    /**
     * Determines whether the game is over: neither player has a legal move.
     */
    function isGameOver(board) {
        return !hasLegalMove(board, BLACK) && !hasLegalMove(board, WHITE);
    }

    /**
     * Returns the winner of a finished game: BLACK, WHITE, or 0 for a tie.
     */
    function getWinner(board) {
        var score = getScore(board);
        if (score.black > score.white) {
            return BLACK;
        }
        if (score.white > score.black) {
            return WHITE;
        }
        return 0;
    }

    // ---------------------------------------------------------------------
    // Game state management
    // ---------------------------------------------------------------------

    /**
     * Creates a fresh game state object.
     */
    function createInitialState() {
        return {
            board: createBoard(),
            currentPlayer: BLACK,
            status: 'playing', // 'playing' | 'over'
            lastMove: null, // {row, col, flips, player}
            winner: null
        };
    }

    /**
     * Deep clones a game state object.
     */
    function cloneState(state) {
        return {
            board: cloneBoard(state.board),
            currentPlayer: state.currentPlayer,
            status: state.status,
            lastMove: state.lastMove
                ? {
                    row: state.lastMove.row,
                    col: state.lastMove.col,
                    flips: state.lastMove.flips.map(function (f) { return f.slice(); }),
                    player: state.lastMove.player
                }
                : null,
            winner: state.winner
        };
    }

    /**
     * Advances turn/status bookkeeping after a move or pass: switches the
     * current player, auto-passes if necessary, and detects game over.
     * Mutates and returns `state`.
     */
    function advanceTurn(state) {
        var next = -state.currentPlayer;

        if (hasLegalMove(state.board, next)) {
            state.currentPlayer = next;
        } else if (hasLegalMove(state.board, state.currentPlayer)) {
            // Opponent has no move; current player goes again (pass for opponent).
        } else {
            state.status = 'over';
            state.winner = getWinner(state.board);
            return state;
        }

        if (isGameOver(state.board)) {
            state.status = 'over';
            state.winner = getWinner(state.board);
        }

        return state;
    }

    /**
     * Applies a move by the current player of `state`, returning a NEW state.
     * Throws if the move is illegal or the game has already ended.
     */
    function makeMove(state, row, col) {
        if (state.status === 'over') {
            throw new Error('Game is already over');
        }
        var result = applyMove(state.board, row, col, state.currentPlayer);
        var newState = {
            board: result.board,
            currentPlayer: state.currentPlayer,
            status: 'playing',
            lastMove: { row: row, col: col, flips: result.flips, player: state.currentPlayer },
            winner: null
        };
        return advanceTurn(newState);
    }

    // ---------------------------------------------------------------------
    // AI
    // ---------------------------------------------------------------------

    function randomChoice(array) {
        return array[Math.floor(Math.random() * array.length)];
    }

    /**
     * Easy AI: picks a completely random legal move.
     */
    function chooseEasyMove(board, player) {
        var moves = getLegalMoves(board, player);
        if (moves.length === 0) {
            return null;
        }
        return randomChoice(moves);
    }

    /**
     * Normal AI: greedy evaluation using the static weight matrix. Picks the
     * move whose destination square has the highest weight (ties broken by
     * number of discs flipped, then randomly).
     */
    function chooseNormalMove(board, player) {
        var moves = getLegalMoves(board, player);
        if (moves.length === 0) {
            return null;
        }

        var bestScore = -Infinity;
        var bestMoves = [];
        for (var i = 0; i < moves.length; i++) {
            var move = moves[i];
            var score = WEIGHT_MATRIX[move.row][move.col];
            if (score > bestScore) {
                bestScore = score;
                bestMoves = [move];
            } else if (score === bestScore) {
                bestMoves.push(move);
            }
        }

        return randomChoice(bestMoves);
    }

    function isStableSquare(row, col) {
        return row === 0 || row === BOARD_SIZE - 1 || col === 0 || col === BOARD_SIZE - 1;
    }

    /**
     * Evaluates `board` from the perspective of `player` using:
     *  1. Positional weights
     *  2. Mobility (legal move count difference) * 5
     *  3. Stability (edge/corner disc count) * 10
     */
    function evaluateBoard(board, player) {
        var opponent = -player;
        var positional = 0;
        var stability = 0;

        for (var r = 0; r < BOARD_SIZE; r++) {
            for (var c = 0; c < BOARD_SIZE; c++) {
                if (board[r][c] === player) {
                    positional += WEIGHT_MATRIX[r][c];
                    if (isStableSquare(r, c)) {
                        stability += 10;
                    }
                } else if (board[r][c] === opponent) {
                    positional -= WEIGHT_MATRIX[r][c];
                    if (isStableSquare(r, c)) {
                        stability -= 10;
                    }
                }
            }
        }

        var playerMoves = getLegalMoves(board, player).length;
        var opponentMoves = getLegalMoves(board, opponent).length;
        var mobility = (playerMoves - opponentMoves) * 5;

        return positional + mobility + stability;
    }

    /**
     * Alpha-beta pruned minimax search. Returns the best score for `player`
     * (maximizing) from `board`, searching `depth` plies.
     */
    function alphaBeta(board, depth, player, rootPlayer, alpha, beta) {
        var blackHasMove = hasLegalMove(board, BLACK);
        var whiteHasMove = hasLegalMove(board, WHITE);

        if (depth === 0 || (!blackHasMove && !whiteHasMove)) {
            return evaluateBoard(board, rootPlayer);
        }

        var moves = getLegalMoves(board, player);
        if (moves.length === 0) {
            // Pass: same depth, opponent's turn.
            return alphaBeta(board, depth - 1, -player, rootPlayer, alpha, beta);
        }

        var maximizing = player === rootPlayer;
        var best = maximizing ? -Infinity : Infinity;

        for (var i = 0; i < moves.length; i++) {
            var move = moves[i];
            var result = applyMove(board, move.row, move.col, player);
            var score = alphaBeta(result.board, depth - 1, -player, rootPlayer, alpha, beta);

            if (maximizing) {
                if (score > best) {
                    best = score;
                }
                if (best > alpha) {
                    alpha = best;
                }
            } else {
                if (score < best) {
                    best = score;
                }
                if (best < beta) {
                    beta = best;
                }
            }

            if (alpha >= beta) {
                break;
            }
        }

        return best;
    }

    /**
     * Hard AI: alpha-beta pruned minimax. `depth` defaults to 5, but callers
     * (UI) may pass 4 if a prior move took more than 500ms, per requirements.
     */
    function chooseHardMove(board, player, depth) {
        var searchDepth = typeof depth === 'number' ? depth : 5;
        var moves = getLegalMoves(board, player);
        if (moves.length === 0) {
            return null;
        }

        var bestScore = -Infinity;
        var bestMoves = [];
        var alpha = -Infinity;
        var beta = Infinity;

        for (var i = 0; i < moves.length; i++) {
            var move = moves[i];
            var result = applyMove(board, move.row, move.col, player);
            var score = alphaBeta(result.board, searchDepth - 1, -player, player, alpha, beta);

            if (score > bestScore) {
                bestScore = score;
                bestMoves = [move];
            } else if (score === bestScore) {
                bestMoves.push(move);
            }

            if (bestScore > alpha) {
                alpha = bestScore;
            }
        }

        return randomChoice(bestMoves);
    }

    /**
     * Chooses a move for `player` on `board` given a difficulty level:
     * 'easy' | 'normal' | 'hard'. Returns null if no legal move exists.
     */
    function chooseAIMove(board, player, difficulty, options) {
        options = options || {};
        switch (difficulty) {
            case 'easy':
                return chooseEasyMove(board, player);
            case 'normal':
                return chooseNormalMove(board, player);
            case 'hard':
                return chooseHardMove(board, player, options.depth);
            default:
                return chooseNormalMove(board, player);
        }
    }

    root.ReversiGame = {
        BOARD_SIZE: BOARD_SIZE,
        EMPTY: EMPTY,
        BLACK: BLACK,
        WHITE: WHITE,
        WEIGHT_MATRIX: WEIGHT_MATRIX,

        createBoard: createBoard,
        cloneBoard: cloneBoard,
        getFlipsForMove: getFlipsForMove,
        getLegalMoves: getLegalMoves,
        hasLegalMove: hasLegalMove,
        applyMove: applyMove,
        getScore: getScore,
        isGameOver: isGameOver,
        getWinner: getWinner,

        createInitialState: createInitialState,
        cloneState: cloneState,
        makeMove: makeMove,
        advanceTurn: advanceTurn,

        evaluateBoard: evaluateBoard,
        chooseEasyMove: chooseEasyMove,
        chooseNormalMove: chooseNormalMove,
        chooseHardMove: chooseHardMove,
        chooseAIMove: chooseAIMove
    };
})(typeof window !== 'undefined' ? window : this);
