<?php
require __DIR__ . '/lib.php'; tr_post_only(); tr_session(); tr_check_csrf();
if (!tr_rate('reg', 8, 600)) tr_json(['error' => 'Muitas tentativas. Aguarde alguns minutos.'], 429);
$in = tr_input(); $name = tr_clean_name((string)($in['name'] ?? '')); $email = tr_norm_email((string)($in['email'] ?? '')); $pass = (string)($in['password'] ?? '');
if (tr_len($name) < 2) tr_json(['error' => 'Informe o seu nome (mínimo 2 letras).'], 422);
if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 120) tr_json(['error' => 'E-mail inválido.'], 422);
if (strlen($pass) < 6 || strlen($pass) > 100) tr_json(['error' => 'A senha precisa ter de 6 a 100 caracteres.'], 422);
$u = tr_create_user($name, $email, $pass); if (!$u) tr_json(['error' => 'Este e-mail já está cadastrado. Use "Entrar".'], 409);
session_regenerate_id(true); $_SESSION['email'] = $email; $_SESSION['csrf'] = bin2hex(random_bytes(16));
tr_json(['ok' => true, 'csrf' => $_SESSION['csrf']]);
