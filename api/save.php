<?php
/* Partida em andamento, resultado final (estatísticas e pontos) e preferências. */
require __DIR__ . '/lib.php'; tr_post_only(); tr_session(); tr_check_csrf();
if (empty($_SESSION['email'])) tr_json(['error' => 'Entre na sua conta.'], 401);
$in = tr_input(); $act = (string)($in['action'] ?? '');
$res = tr_with_user($_SESSION['email'], function (array &$u) use ($in, $act) {
    if (!isset($u['stats'])) $u['stats'] = tr_empty_stats();
    switch ($act) {
        case 'save': {
            $g = $in['game'] ?? null; if (!is_array($g)) return ['error' => 'Partida inválida.'];
            $v = (int)($g['v'] ?? 0); $lvl = (int)($g['level'] ?? 0); $moves = $g['moves'] ?? [];
            if (!in_array($v, [3, 9, 12], true) || $lvl < 1 || $lvl > 5 || !is_array($moves) || count($moves) > 600) return ['error' => 'Partida inválida.'];
            $max = $v === 3 ? 8 : 23; $clean = [];
            foreach ($moves as $m) {
                if (!is_array($m) || count($m) !== 3) return ['error' => 'Partida inválida.'];
                $row = []; foreach ($m as $k => $p) { $p = (int)$p; if ($p < -1 || $p > $max || ($k === 1 && $p < 0)) return ['error' => 'Partida inválida.']; $row[] = $p; }
                $clean[] = $row;
            }
            $u['game'] = ['v' => $v, 'fly' => !empty($g['fly']), 'protect' => !empty($g['protect']), 'mode' => ($g['mode'] ?? '') === '2p' ? '2p' : 'ai', 'level' => $lvl,
                'color' => ($g['color'] ?? '') === 'b' ? 'b' : 'w', 'hints' => !empty($g['hints']), 'hints_used' => !empty($g['hints_used']), 'undo_used' => !empty($g['undo_used']), 'moves' => $clean, 'at' => time()];
            return ['ok' => true];
        }
        case 'clear': $u['game'] = null; return ['ok' => true];
        case 'prefs': {
            $p = $in['prefs'] ?? []; if (!is_array($p)) return ['error' => 'Preferências inválidas.'];
            $theme = (string)($p['theme'] ?? 'madeira'); if (!in_array($theme, ['madeira', 'verde', 'azul', 'grafite'], true)) $theme = 'madeira';
            $u['prefs'] = ['theme' => $theme, 'sound' => !empty($p['sound']), 'hints' => !empty($p['hints'])]; return ['ok' => true];
        }
        case 'result': {
            $v = (int)($in['v'] ?? 9); $lvl = (int)($in['level'] ?? 0); $r = (string)($in['result'] ?? ''); $plies = (int)($in['plies'] ?? 0);
            if (!in_array($v, [3, 9, 12], true) || $lvl < 1 || $lvl > 5 || !in_array($r, ['win', 'loss', 'draw'], true)) return ['error' => 'Resultado inválido.'];
            $st = &$u['stats']; $now = time();
            if ($now - (int)($st['last_result_at'] ?? 0) < 8) return ['error' => 'Resultado repetido.'];
            // partida mínima: 5 lances na trilha de 3, 18 nas outras (a fase de colocar inteira)
            $assisted = !empty($in['hints']) || !empty($in['undo']); $pts = 0;
            if ($plies >= ($v === 3 ? 5 : 18)) { if ($r === 'win') $pts = $lvl * 10; elseif ($r === 'draw') $pts = $lvl * 3; if ($v === 3) $pts = (int)floor($pts / 2); if ($assisted) $pts = (int)floor($pts / 2); }
            $st['games']++; $st['last_result_at'] = $now;
            $k = $r === 'win' ? 'w' : ($r === 'loss' ? 'l' : 'd'); $st['by_level'][(string)$lvl][$k]++;
            if ($r === 'win') { $st['wins']++; $st['streak']++; $st['best_streak'] = max((int)$st['best_streak'], (int)$st['streak']); } elseif ($r === 'loss') { $st['losses']++; $st['streak'] = 0; } else $st['draws']++;
            $st['points'] += $pts; $u['game'] = null;
            return ['ok' => true, 'points' => $pts, 'stats' => $st];
        }
    }
    return ['error' => 'Ação inválida.'];
});
if ($res === null) tr_json(['error' => 'Falha ao acessar a sua conta.'], 500);
tr_json($res, isset($res['error']) ? 422 : 200);
