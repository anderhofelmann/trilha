<?php
require __DIR__ . '/lib.php'; tr_post_only(); tr_session(); tr_check_csrf();
$_SESSION = []; session_regenerate_id(true); $_SESSION['csrf'] = bin2hex(random_bytes(16));
tr_json(['ok' => true, 'csrf' => $_SESSION['csrf']]);
