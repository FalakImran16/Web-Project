<?php
$origin = rtrim(trim((string)($_SERVER['HTTP_ORIGIN'] ?? '')), '/');
if ($origin !== '') {
    $defaultAllowed = [
        'https://web-project-road-assistance-fronten.vercel.app',
    ];
    $allowedEnv = array_map(
        static fn(string $v): string => rtrim(trim($v), '/'),
        array_filter(explode(',', (string)(getenv('CORS_ALLOWED_ORIGINS') ?: '')))
    );
    $allowedOrigins = array_values(array_unique(array_merge($defaultAllowed, $allowedEnv)));
    $isLocalOrigin = (bool)preg_match('#^https?://(localhost|127\.0\.0\.1)(:\d+)?$#i', $origin);
    if ($isLocalOrigin || in_array($origin, $allowedOrigins, true)) {
        header("Access-Control-Allow-Origin: " . $origin);
        header("Vary: Origin");
        header("Access-Control-Allow-Credentials: true");
        header("Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With");
        header("Access-Control-Allow-Methods: GET, POST, OPTIONS");
    }
}
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
    http_response_code(204);
    exit;
}

header("Content-Type: application/json");
require_once "../config/auth.php";
session_destroy();
echo json_encode(["ok" => true]);
