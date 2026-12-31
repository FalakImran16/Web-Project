<?php
if (session_status() !== PHP_SESSION_ACTIVE) {
    $isHttps = (
        (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (($_SERVER['SERVER_PORT'] ?? '') === '443')
        || (strtolower((string)($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '')) === 'https')
    );
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    $host = $_SERVER['HTTP_HOST'] ?? '';
    $isCrossOrigin = ($origin !== '' && $host !== '' && parse_url($origin, PHP_URL_HOST) !== preg_replace('/:\d+$/', '', $host));

    session_set_cookie_params([
        'lifetime' => 0,
        'path' => '/',
        'domain' => '',
        'secure' => $isHttps,
        'httponly' => true,
        'samesite' => ($isHttps && $isCrossOrigin) ? 'None' : 'Lax',
    ]);
    session_start();
}

function requireMechanic() {
    if (empty($_SESSION["mechanic_id"]) || ($_SESSION["role"] ?? "") !== "mechanic") {
        header("Content-Type: application/json");
        http_response_code(401);
        echo json_encode(["ok" => false, "error" => "Pehle login karein"]);
        exit;
    }
}
