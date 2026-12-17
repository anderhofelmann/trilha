<?php
require __DIR__ . '/lib.php'; tr_post_only(); tr_session(); tr_check_csrf();
if (!tr_rate('login', 12, 600)) tr_json(['error' => 'Muitas tentativas. Aguarde alguns minutos.'], 429);
$in = tr_input(); $email = tr_norm_email((string)($in['email'] ?? '')); $pass = (string)($in['password'] ?? '');
$u = $email ? tr_read_user($email) : null;
if (!$u || empty($u['pass']) || !password_verify($pass, $u['pass'])) {
    if ($u && empty($u['pass'])) tr_json(['error' => 'Esta conta foi criada com o Google. Use o botão "Entrar com o Google".'], 401);
    tr_json(['error' => 'E-mail ou senha incorretos.'], 401);
}
session_regenerate_id(true); $_SESSION['email'] = $email; $_SESSION['csrf'] = bin2hex(random_bytes(16));
tr_json(['ok' => true, 'csrf' => $_SESSION['csrf']]);
