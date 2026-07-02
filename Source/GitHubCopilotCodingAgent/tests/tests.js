/**
 * Minimal, dependency-free assertion-based test runner for the Reversi game
 * logic. Directly references the global `window.ReversiGame` object exposed
 * by ../game.js (no import statements, so this can run via a plain
 * <script> tag in tests.html).
 */
(function () {
    'use strict';

    var Reversi = window.ReversiGame;
    var results = [];

    function assert(condition, message) {
        if (!condition) {
            throw new Error(message || 'Assertion failed');
        }
    }

    function assertEqual(actual, expected, message) {
        if (actual !== expected) {
            throw new Error((message || 'Values not equal') +
                ' (expected: ' + JSON.stringify(expected) + ', actual: ' + JSON.stringify(actual) + ')');
        }
    }

    function boardsEqual(a, b) {
        for (var r = 0; r < a.length; r++) {
            for (var c = 0; c < a[r].length; c++) {
                if (a[r][c] !== b[r][c]) {
                    return false;
                }
            }
        }
        return true;
    }

    function sortMoves(moves) {
        return moves
            .map(function (m) { return m.row + ',' + m.col; })
            .sort();
    }

    function test(name, fn) {
        try {
            fn();
            results.push({ name: name, pass: true });
        } catch (err) {
            results.push({ name: name, pass: false, error: err.message });
        }
    }

    function emptyBoard() {
        var board = [];
        for (var r = 0; r < 8; r++) {
            board.push(new Array(8).fill(Reversi.EMPTY));
        }
        return board;
    }

    // -------------------------------------------------------------------
    // 1. testInitialSetup
    // -------------------------------------------------------------------
    test('testInitialSetup', function () {
        var board = Reversi.createBoard();
        assertEqual(board.length, 8, 'Board should have 8 rows');
        assertEqual(board[3][3], Reversi.WHITE, 'D4 should be white');
        assertEqual(board[3][4], Reversi.BLACK, 'E4 should be black');
        assertEqual(board[4][3], Reversi.BLACK, 'D5 should be black');
        assertEqual(board[4][4], Reversi.WHITE, 'E5 should be white');

        var score = Reversi.getScore(board);
        assertEqual(score.black, 2, 'Initial black count should be 2');
        assertEqual(score.white, 2, 'Initial white count should be 2');
    });

    // -------------------------------------------------------------------
    // 2. testLegalMoveGeneration
    // -------------------------------------------------------------------
    test('testLegalMoveGeneration', function () {
        var board = Reversi.createBoard();
        var moves = Reversi.getLegalMoves(board, Reversi.BLACK);
        var expected = ['2,3', '3,2', '4,5', '5,4'].sort();
        assertEqual(sortMoves(moves).join('|'), expected.join('|'), 'Black opening legal moves should match');

        var whiteMoves = Reversi.getLegalMoves(board, Reversi.WHITE);
        var expectedWhite = ['2,4', '4,2', '3,5', '5,3'].sort();
        assertEqual(sortMoves(whiteMoves).join('|'), expectedWhite.join('|'), 'White opening legal moves should match');
    });

    // -------------------------------------------------------------------
    // 3. testMoveExecutionAndFlipping
    // -------------------------------------------------------------------
    test('testMoveExecutionAndFlipping', function () {
        // Custom position where playing black at (3,3) flips discs in two
        // directions at once.
        var board = emptyBoard();
        // Horizontal flip: black(3,1) white(3,2) white(3,3)... wait set up carefully.
        // Row 3: B _ W W . ,  place Black at col 4 flips (3,2) and (3,3)
        board[3][1] = Reversi.BLACK;
        board[3][2] = Reversi.WHITE;
        board[3][3] = Reversi.WHITE;
        // Vertical flip: col 4 has White at (1,4) and (2,4), Black at (0,4)
        board[0][4] = Reversi.BLACK;
        board[1][4] = Reversi.WHITE;
        board[2][4] = Reversi.WHITE;

        var result = Reversi.applyMove(board, 3, 4, Reversi.BLACK);
        assertEqual(result.board[3][4], Reversi.BLACK, 'Destination cell should become black');
        assertEqual(result.board[3][2], Reversi.BLACK, 'Horizontal flip at (3,2) should occur');
        assertEqual(result.board[3][3], Reversi.BLACK, 'Horizontal flip at (3,3) should occur');
        assertEqual(result.board[1][4], Reversi.BLACK, 'Vertical flip at (1,4) should occur');
        assertEqual(result.board[2][4], Reversi.BLACK, 'Vertical flip at (2,4) should occur');
        assertEqual(result.flips.length, 4, 'Exactly 4 discs should have been flipped');
    });

    // -------------------------------------------------------------------
    // 4. testInvalidMoveRejection
    // -------------------------------------------------------------------
    test('testInvalidMoveRejection', function () {
        var board = Reversi.createBoard();

        // Off-board move.
        var offBoardFlips = Reversi.getFlipsForMove(board, -1, 0, Reversi.BLACK);
        assertEqual(offBoardFlips.length, 0, 'Off-board move should have zero flips');

        var offBoardFlips2 = Reversi.getFlipsForMove(board, 8, 8, Reversi.BLACK);
        assertEqual(offBoardFlips2.length, 0, 'Off-board move (8,8) should have zero flips');

        // Legal-looking cell but flips nothing (empty corner at game start).
        var noFlipMove = Reversi.getFlipsForMove(board, 0, 0, Reversi.BLACK);
        assertEqual(noFlipMove.length, 0, 'Move with no flips should be rejected');

        var threw = false;
        try {
            Reversi.applyMove(board, 0, 0, Reversi.BLACK);
        } catch (err) {
            threw = true;
        }
        assert(threw, 'applyMove should throw for an illegal move');

        // Occupied cell should also be rejected even if adjacent discs exist.
        var occupiedFlips = Reversi.getFlipsForMove(board, 3, 3, Reversi.BLACK);
        assertEqual(occupiedFlips.length, 0, 'Occupied cell should be rejected');
    });

    // -------------------------------------------------------------------
    // 5. testPassTurnBehavior
    // -------------------------------------------------------------------
    test('testPassTurnBehavior', function () {
        // Construct a board where White has no legal moves anywhere but
        // Black does, so playing a Black move should keep/return turn to
        // Black rather than crash, and currentPlayer should remain Black.
        //
        // Two isolated Black/White pairs are placed against the "edge" of
        // reachable space (column 0) so that White can never flank the lone
        // Black stone from the other side (that would require an off-board
        // cell). Black can capture in the row's "open" direction in both
        // clusters.
        var board = emptyBoard();
        board[3][0] = Reversi.BLACK;
        board[3][1] = Reversi.WHITE; // Black can play (3,2) to flip this.
        board[5][0] = Reversi.BLACK;
        board[5][1] = Reversi.WHITE; // Independent legal move at (5,2).

        assert(!Reversi.hasLegalMove(board, Reversi.WHITE), 'White should have no legal moves in this setup');
        assert(Reversi.hasLegalMove(board, Reversi.BLACK), 'Black should have a legal move');

        var state = {
            board: board,
            currentPlayer: Reversi.BLACK,
            status: 'playing',
            lastMove: null,
            winner: null
        };

        var newState = Reversi.makeMove(state, 3, 2);
        assertEqual(newState.currentPlayer, Reversi.BLACK, 'Turn should remain with Black because White must pass');
        assertEqual(newState.status, 'playing', 'Game should still be in progress');
        assert(Reversi.hasLegalMove(newState.board, Reversi.BLACK), 'Black should still have a legal move at (5,2)');
    });

    // -------------------------------------------------------------------
    // 6. testGameOverDetection
    // -------------------------------------------------------------------
    test('testGameOverDetection', function () {
        // Full board scenario.
        var fullBoard = [];
        for (var r = 0; r < 8; r++) {
            var row = [];
            for (var c = 0; c < 8; c++) {
                row.push((r + c) % 2 === 0 ? Reversi.BLACK : Reversi.WHITE);
            }
            fullBoard.push(row);
        }
        assert(Reversi.isGameOver(fullBoard), 'Full board should be detected as game over');
        var scoreFull = Reversi.getScore(fullBoard);
        assertEqual(scoreFull.black + scoreFull.white, 64, 'Full board score should total 64');

        // Neither player can move scenario (not full, but blocked).
        var blockedBoard = emptyBoard();
        // Small cluster where no flips are possible for either side.
        blockedBoard[0][0] = Reversi.BLACK;
        blockedBoard[0][1] = Reversi.BLACK;
        blockedBoard[1][0] = Reversi.BLACK;
        blockedBoard[7][7] = Reversi.WHITE;
        assert(Reversi.isGameOver(blockedBoard), 'Board with no legal moves for either side should be game over');
        var winner = Reversi.getWinner(blockedBoard);
        assertEqual(winner, Reversi.BLACK, 'Black should win with more discs (3 vs 1)');

        // Winner/score calculation via a state transition to 'over'.
        var state = {
            board: blockedBoard,
            currentPlayer: Reversi.BLACK,
            status: 'playing',
            lastMove: null,
            winner: null
        };
        var advanced = Reversi.advanceTurn(Reversi.cloneState(state));
        assertEqual(advanced.status, 'over', 'advanceTurn should detect game over');
        assertEqual(advanced.winner, Reversi.BLACK, 'advanceTurn should compute correct winner');
    });

    // -------------------------------------------------------------------
    // 7. testAIMoveLegality
    // -------------------------------------------------------------------
    test('testAIMoveLegality', function () {
        var board = Reversi.createBoard();
        var levels = ['easy', 'normal', 'hard'];

        levels.forEach(function (level) {
            var legalMoves = Reversi.getLegalMoves(board, Reversi.BLACK);
            var legalSet = {};
            legalMoves.forEach(function (m) { legalSet[m.row + ',' + m.col] = true; });

            var move = Reversi.chooseAIMove(board, Reversi.BLACK, level, { depth: 3 });
            assert(move !== null, 'AI (' + level + ') should return a move when legal moves exist');
            assert(legalSet[move.row + ',' + move.col], 'AI (' + level + ') move should be a legal move');
        });

        // With no legal moves, AI should return null.
        var blockedBoard = emptyBoard();
        var move = Reversi.chooseAIMove(blockedBoard, Reversi.BLACK, 'easy');
        assertEqual(move, null, 'AI should return null when there are no legal moves');
    });

    // -------------------------------------------------------------------
    // Render results
    // -------------------------------------------------------------------
    function renderResults() {
        var list = document.getElementById('results');
        var summary = document.getElementById('summary');
        var passCount = 0;

        results.forEach(function (result) {
            var li = document.createElement('li');
            var nameSpan = document.createElement('span');
            nameSpan.textContent = result.name;

            var statusSpan = document.createElement('span');
            statusSpan.className = 'status ' + (result.pass ? 'PASS' : 'FAIL');
            statusSpan.textContent = result.pass ? 'PASS' : 'FAIL';

            li.appendChild(nameSpan);
            li.appendChild(statusSpan);

            if (!result.pass) {
                var errorSpan = document.createElement('span');
                errorSpan.className = 'error-detail';
                errorSpan.textContent = result.error;
                li.appendChild(errorSpan);
            } else {
                passCount++;
            }

            list.appendChild(li);
        });

        var allPass = passCount === results.length;
        summary.textContent = passCount + ' / ' + results.length + ' tests passed';
        summary.className = allPass ? 'all-pass' : 'has-fail';
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', renderResults);
    } else {
        renderResults();
    }
})();
