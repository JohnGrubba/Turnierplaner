import { describe, test, expect } from 'bun:test';
import GameRules from '../api/services/GameRules.js';

global.GameRules = GameRules;
import TournamentEngine from '../api/services/TournamentEngine.js';

const TT = { setTarget: 11, winByTwo: true, setsToWin: 3, pointsWin: 2, pointsLoss: 0 };
const SN = { setTarget: 66, winByTwo: false, setsToWin: 7, pointsWin: 2, pointsLoss: 0 };
const DF = { setTarget: 5, winByTwo: false, setsToWin: 2, pointsWin: 2, pointsLoss: 0 };

describe('Tischtennis', () => {
  test('normal 11:9 set, match 3:0', () => {
    const r = GameRules.evaluateSets('tischtennis', TT, [{s1:11,s2:9},{s1:11,s2:3},{s1:11,s2:1}]);
    expect(r.valid).toBe(true); expect(r.winnerSide).toBe(1); expect(r.wins1).toBe(3);
  });
  test('deuce 12:10 valid, 11:10 incomplete', () => {
    expect(GameRules.evaluateSets('tischtennis', TT, [{s1:12,s2:10},{s1:11,s2:0},{s1:11,s2:0}]).valid).toBe(true);
    expect(GameRules.evaluateSets('tischtennis', TT, [{s1:11,s2:10},{s1:11,s2:0},{s1:11,s2:0}]).valid).toBe(false);
  });
  test('13:9 unreachable (would have ended 11:9)', () => {
    expect(GameRules.evaluateSets('tischtennis', TT, [{s1:13,s2:9},{s1:11,s2:0},{s1:11,s2:0}]).valid).toBe(false);
  });
  test('unfinished match rejected unless live; partial last set allowed live', () => {
    const sets = [{s1:11,s2:5},{s1:5,s2:3}];
    expect(GameRules.evaluateSets('tischtennis', TT, sets).valid).toBe(false);
    const live = GameRules.evaluateSets('tischtennis', TT, sets, { allowPartialLast: true, allowUnfinished: true });
    expect(live.valid).toBe(true); expect(live.winnerSide).toBe(null);
  });
  test('no sets after decision', () => {
    const r = GameRules.evaluateSets('tischtennis', TT, [{s1:11,s2:0},{s1:11,s2:0},{s1:11,s2:0},{s1:11,s2:0}]);
    expect(r.valid).toBe(false);
  });
  test('live deuce-zone partial 12:11 ok, impossible 13:9 not ok even live', () => {
    expect(GameRules.evaluateSets('tischtennis', TT, [{s1:12,s2:11}], { allowPartialLast: true, allowUnfinished: true }).valid).toBe(true);
    expect(GameRules.evaluateSets('tischtennis', TT, [{s1:13,s2:9}], { allowPartialLast: true, allowUnfinished: true }).valid).toBe(false);
  });
});

describe('2er Schnapsen (per-Bummerl scores, match to 1-3 Bummerl)', () => {
  const SN2 = { setTarget: 66, winByTwo: false, setsToWin: 2, pointsWin: 2, pointsLoss: 0 };
  test('match to 2 Bummerl: 7:2, 5:7, 7:4 -> wins 2:1, points 19:13', () => {
    const r = GameRules.evaluateSets('schnapsen', SN2, [{s1:7,s2:2},{s1:5,s2:7},{s1:7,s2:4}]);
    expect(r.valid).toBe(true); expect(r.winnerSide).toBe(1);
    expect(r.wins1).toBe(2); expect(r.wins2).toBe(1); expect(r.points1).toBe(19); expect(r.points2).toBe(13);
  });
  test('one Bummerl (7:3) does not finish a first-to-2 match', () => {
    expect(GameRules.evaluateSets('schnapsen', SN2, [{s1:7,s2:3}]).valid).toBe(false);
    const live = GameRules.evaluateSets('schnapsen', SN2, [{s1:7,s2:3},{s1:4,s2:2}], { allowPartialLast: true, allowUnfinished: true });
    expect(live.valid).toBe(true); expect(live.winnerSide).toBe(null); expect(live.wins1).toBe(1); expect(live.wins2).toBe(0);
  });
  test('match to 1 Bummerl: single 6:7 decides', () => {
    const r = GameRules.evaluateSets('schnapsen', { setsToWin: 1 }, [{s1:6,s2:7}]);
    expect(r.valid).toBe(true); expect(r.winnerSide).toBe(2);
  });
  test('invalid: both >=7 in a Bummerl, winner >9, unfinished Bummerl not last, extra Bummerl after decision', () => {
    expect(GameRules.evaluateSets('schnapsen', SN2, [{s1:7,s2:7}]).valid).toBe(false);
    expect(GameRules.evaluateSets('schnapsen', SN2, [{s1:10,s2:2}]).valid).toBe(false);
    expect(GameRules.evaluateSets('schnapsen', SN2, [{s1:4,s2:2},{s1:7,s2:1}]).valid).toBe(false);
    expect(GameRules.evaluateSets('schnapsen', SN2, [{s1:7,s2:1},{s1:7,s2:1},{s1:7,s2:1}]).valid).toBe(false);
  });
  test('individual parties (66 Augen) are rejected as Bummerl scores', () => {
    expect(GameRules.evaluateSets('schnapsen', SN2, [{s1:66,s2:47}]).valid).toBe(false);
  });
  test('Bummerl target clamp: default 2, max 3, min 1', () => {
    expect(GameRules.normalizeScoring('schnapsen', {}).setsToWin).toBe(2);
    expect(GameRules.normalizeScoring('schnapsen', { setsToWin: 7 }).setsToWin).toBe(3);
    expect(GameRules.normalizeScoring('schnapsen', { setsToWin: 1 }).setsToWin).toBe(1);
    expect(GameRules.normalizeScoring('schnapsen', { setsToWin: 1 }).setTarget).toBe(66);
  });
  test('schnapsen standings ranking: wins, then point difference (Spielpunkte), then head-to-head', () => {
    const tournament = { game: 'schnapsen', scoringConfig: SN, formatConfig: { groupAssignments: { A: [1, 2, 3, 4] } } };
    const playerMap = { 1: { name: 'Zeta' }, 2: { name: 'Alpha' }, 3: { name: 'Cäsar' }, 4: { name: 'Dora' } };
    const matches = [
      { stage: 'group', groupName: 'A', player1: 1, player2: 2, winner: 1, status: 'done', orderIndex: 1, sets: [{s1:7,s2:5}] },
      { stage: 'group', groupName: 'A', player1: 3, player2: 1, winner: 3, status: 'done', orderIndex: 2, sets: [{s1:7,s2:5}] },
      { stage: 'group', groupName: 'A', player1: 2, player2: 4, winner: 2, status: 'done', orderIndex: 3, sets: [{s1:7,s2:5}] },
    ];
    const st = TournamentEngine.computeStandings(tournament, matches, playerMap);
    // 1,2,3 all have 1 match win; Cäsar diff +2 first; Zeta vs Alpha diff 0, direct match Zeta won -> Zeta ahead of Alpha despite name
    expect(st.A.map(r => r.name)).toEqual(['Cäsar', 'Zeta', 'Alpha', 'Dora']);
    expect(st.A[0].setsWon - st.A[0].setsLost).toBe(2);
  });
});

describe('Drehfußball', () => {
  test('5:3, 4:5, 5:1 = 2:1', () => {
    const r = GameRules.evaluateSets('drehfussball', DF, [{s1:5,s2:3},{s1:4,s2:5},{s1:5,s2:1}]);
    expect(r.valid).toBe(true); expect(r.winnerSide).toBe(1);
  });
  test('6:3 invalid (game ends at 5); 5:5 invalid', () => {
    expect(GameRules.evaluateSets('drehfussball', DF, [{s1:6,s2:3},{s1:5,s2:0}]).valid).toBe(false);
    expect(GameRules.evaluateSets('drehfussball', DF, [{s1:5,s2:5},{s1:5,s2:0}]).valid).toBe(false);
  });
  test('live partial 3:3 ok, 5:5 not ok even live', () => {
    expect(GameRules.evaluateSets('drehfussball', DF, [{s1:3,s2:3}], { allowPartialLast: true, allowUnfinished: true }).valid).toBe(true);
    expect(GameRules.evaluateSets('drehfussball', DF, [{s1:5,s2:5}], { allowPartialLast: true, allowUnfinished: true }).valid).toBe(false);
  });
});

describe('TournamentEngine pure helpers', () => {
  test('seed order for 8', () => {
    expect(TournamentEngine.seedOrder(8)).toEqual([1, 8, 4, 5, 2, 7, 3, 6]);
    expect(TournamentEngine.seedOrder(4)).toEqual([1, 4, 2, 3]);
  });
  test('nextPow2 / isPow2', () => {
    expect(TournamentEngine.nextPow2(5)).toBe(8);
    expect(TournamentEngine.nextPow2(8)).toBe(8);
    expect(TournamentEngine.isPow2(16)).toBe(true);
    expect(TournamentEngine.isPow2(12)).toBe(false);
  });
  test('circle rounds: 4 players -> 3 rounds, 6 unique pairs', () => {
    const rounds = TournamentEngine.circleRounds([1, 2, 3, 4]);
    expect(rounds.length).toBe(3);
    const pairs = rounds.flat().map(([a, b]) => [a, b].sort((x, y) => x - y).join('-')).sort();
    expect(new Set(pairs).size).toBe(6);
  });
  test('circle rounds odd: 5 players -> pairs without self, bye null present', () => {
    const rounds = TournamentEngine.circleRounds([1, 2, 3, 4, 5]);
    const pairs = rounds.flat();
    expect(pairs.every(([a, b]) => a !== b)).toBe(true);
    expect(pairs.filter(([a, b]) => a === null || b === null).length).toBe(5);
  });
  test('snake distribution into 2 groups of 4+4 balanced', () => {
    const g = TournamentEngine.distributeSnake([1, 2, 3, 4, 5, 6, 7, 8], 2);
    expect(g[0].length).toBe(4); expect(g[1].length).toBe(4);
    expect(g[0]).toContain(1); expect(g[1]).toContain(2);
  });
  test('standings sort: points, then set diff', () => {
    const tournament = { game: 'tischtennis', scoringConfig: TT, formatConfig: { groupAssignments: { A: [1, 2, 3] } } };
    const playerMap = { 1: { name: 'A' }, 2: { name: 'B' }, 3: { name: 'C' } };
    const matches = [
      { stage: 'group', groupName: 'A', player1: 1, player2: 2, winner: 1, status: 'done', orderIndex: 1, sets: [{s1:11,s2:0},{s1:11,s2:0},{s1:11,s2:0}] },
      { stage: 'group', groupName: 'A', player1: 2, player2: 3, winner: 2, status: 'done', orderIndex: 2, sets: [{s1:11,s2:9},{s1:11,s2:9},{s1:0,s2:11},{s1:11,s2:9}] },
      { stage: 'group', groupName: 'A', player1: 1, player2: 3, winner: 3, status: 'done', orderIndex: 3, sets: [{s1:0,s2:11},{s1:11,s2:9},{s1:9,s2:11},{s1:0,s2:11}] },
    ];
    const st = TournamentEngine.computeStandings(tournament, matches, playerMap);
    // all have 1 win / 2 pts; player1 set diff = 3 - 3 = 0 with points diff big; order must be deterministic
    expect(st.A.length).toBe(3);
    expect(st.A[0].points).toBe(2);
    expect(st.A.map(r => r.rank)).toEqual([1, 2, 3]);
  });
});
