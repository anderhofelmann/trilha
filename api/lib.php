<?php
/* TRILHA — utilidades do servidor (contas em arquivos JSON, sessão, CSRF, limite de tentativas). */
declare(strict_types=1);
const TR_MAX_BODY = 40000;
function tr_data_dir(): string { $d = getenv('TR_DATA_DIR') ?: dirname(__DIR__) . '/data'; foreach ([$d, "$d/users", "$d/rate"] as $x) if (!is_dir($x)) @mkdir($x, 0775, true); return $d; }
/** A pasta data/ precisa aceitar gravação (contas e partidas ficam nela). */
function tr_data_ok(): bool { $d = tr_data_dir(); return is_dir("$d/users") && is_writable("$d/users") && is_writable("$d/rate"); }
function tr_session(): void {
    if (session_status() === PHP_SESSION_ACTIVE) return;
    session_name('TRILHASESS');
    // pasta própria: na pasta compartilhada do servidor, a limpeza de outros sites apagava as sessões paradas em ~25 min
    $sd = tr_data_dir() . '/sessions';
    if (!is_dir($sd)) @mkdir($sd, 0700, true);
    if (is_dir($sd) && is_writable($sd)) {
        session_set_save_handler(new class($sd) extends SessionHandler {
            private string $dir;
            public function __construct(string $d) { $this->dir = $d; }
            public function open(string $path, string $name): bool { return parent::open($this->dir, $name); }
            public function gc(int $max_lifetime): int|false { return parent::gc(60 * 60 * 24 * 60); }
        }, true);
    }
    $https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
    session_set_cookie_params(['lifetime' => 60 * 60 * 24 * 60, 'path' => rtrim(dirname(dirname((string)($_SERVER['SCRIPT_NAME'] ?? '/api/x.php'))), '/') . '/', 'httponly' => true, 'samesite' => 'Lax', 'secure' => $https]);
    @ini_set('session.gc_maxlifetime', (string)(60 * 60 * 24 * 60));
    session_start();
    if (empty($_SESSION['csrf'])) $_SESSION['csrf'] = bin2hex(random_bytes(16));
}
function tr_json($data, int $code = 200): void { http_response_code($code); header('Content-Type: application/json; charset=utf-8'); header('Cache-Control: no-store'); echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES); exit; }
function tr_input(): array { $raw = file_get_contents('php://input', false, null, 0, TR_MAX_BODY + 1); if ($raw === false || strlen($raw) > TR_MAX_BODY) tr_json(['error' => 'Requisição grande demais.'], 413); $j = json_decode($raw, true); return is_array($j) ? $j : []; }
function tr_post_only(): void { if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') tr_json(['error' => 'Método não permitido.'], 405); }
function tr_check_csrf(): void { $t = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? ''; if (empty($_SESSION['csrf']) || !hash_equals($_SESSION['csrf'], (string)$t)) tr_json(['error' => 'Sessão expirada. Recarregue a página.'], 403); }
function tr_norm_email(string $e): string { return strtolower(trim($e)); }
function tr_user_path(string $email): string { return tr_data_dir() . '/users/' . md5(tr_norm_email($email)) . '.json'; }
function tr_read_user(string $email): ?array { $p = tr_user_path($email); if (!is_file($p)) return null; $j = json_decode((string)file_get_contents($p), true); return is_array($j) ? $j : null; }
/** Lê, altera e grava a conta com trava de arquivo. $fn recebe &$u e devolve o resultado. */
function tr_with_user(string $email, callable $fn) {
    $p = tr_user_path($email); if (!is_file($p)) return null; $fp = fopen($p, 'c+'); if (!$fp) return null; flock($fp, LOCK_EX);
    $u = json_decode((string)stream_get_contents($fp), true); if (!is_array($u)) { flock($fp, LOCK_UN); fclose($fp); return null; }
    $r = $fn($u); ftruncate($fp, 0); rewind($fp); fwrite($fp, json_encode($u, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)); fflush($fp); flock($fp, LOCK_UN); fclose($fp); return $r;
}
function tr_create_user(string $name, string $email, ?string $password, string $via = 'senha'): ?array {
    $email = tr_norm_email($email); $p = tr_user_path($email); if (is_file($p)) return null;
    $u = ['id' => bin2hex(random_bytes(6)), 'name' => $name, 'email' => $email, 'pass' => $password === null ? null : password_hash($password, PASSWORD_DEFAULT), 'via' => $via, 'created_at' => time(),
        'stats' => tr_empty_stats(), 'prefs' => ['theme' => 'madeira', 'sound' => true, 'hints' => false], 'game' => null];
    $fp = fopen($p, 'x'); if (!$fp) return null; fwrite($fp, json_encode($u, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)); fclose($fp); return $u;
}
function tr_empty_stats(): array { $l = []; for ($i = 1; $i <= 5; $i++) $l[(string)$i] = ['w' => 0, 'l' => 0, 'd' => 0]; return ['games' => 0, 'wins' => 0, 'losses' => 0, 'draws' => 0, 'points' => 0, 'streak' => 0, 'best_streak' => 0, 'by_level' => $l, 'last_result_at' => 0]; }
function tr_public_user(array $u): array { return ['name' => $u['name'], 'email' => $u['email'], 'via' => $u['via'] ?? 'senha', 'stats' => $u['stats'] ?? tr_empty_stats(), 'prefs' => $u['prefs'] ?? [], 'game' => $u['game'] ?? null]; }
function tr_config(): array { $p = tr_data_dir() . '/config.json'; $j = is_file($p) ? json_decode((string)file_get_contents($p), true) : null; return is_array($j) ? $j : []; }
function tr_ip(): string { return (string)($_SERVER['REMOTE_ADDR'] ?? '0'); }
/** Limite de tentativas por IP: $max em $window segundos. Devolve false se estourou. */
function tr_rate(string $bucket, int $max, int $window): bool {
    $f = tr_data_dir() . '/rate/' . md5($bucket . '|' . tr_ip()) . '.json'; $now = time(); $a = [];
    if (is_file($f)) { $j = json_decode((string)file_get_contents($f), true); if (is_array($j)) $a = array_values(array_filter($j, fn($t) => $t > $now - $window)); }
    if (count($a) >= $max) return false; $a[] = $now; @file_put_contents($f, json_encode($a), LOCK_EX); return true;
}
function tr_len(string $s): int { return (int)preg_match_all('/./us', $s); }
function tr_clean_name(string $n): string { $n = trim((string)preg_replace('/\s+/u', ' ', strip_tags($n))); if (tr_len($n) > 30) { preg_match_all('/./us', $n, $m); $n = implode('', array_slice($m[0], 0, 30)); } return $n; }
