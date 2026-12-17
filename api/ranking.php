<?php
require __DIR__ . '/lib.php'; header('Cache-Control: public, max-age=30');
$rows = []; foreach (glob(tr_data_dir() . '/users/*.json') ?: [] as $f) { $u = json_decode((string)file_get_contents($f), true); if (!is_array($u) || empty($u['stats']) || (int)$u['stats']['games'] < 1) continue; $s = $u['stats']; $rows[] = ['name' => (string)$u['name'], 'points' => (int)$s['points'], 'wins' => (int)$s['wins'], 'games' => (int)$s['games'], 'best_streak' => (int)$s['best_streak']]; }
usort($rows, fn($a, $b) => [$b['points'], $b['wins']] <=> [$a['points'], $a['wins']]);
tr_json(['ranking' => array_slice($rows, 0, 20)]);
