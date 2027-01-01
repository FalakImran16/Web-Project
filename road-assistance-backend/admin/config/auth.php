<?php
declare(strict_types=1);

function rr_admin_json(int $status, array $payload): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store, no-cache, must-revalidate');
    echo json_encode($payload, JSON_UNESCAPED_UNICODE);
    exit;
}

function rr_admin_apply_cors(): void
{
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
            header('Access-Control-Allow-Origin: ' . $origin);
            header('Vary: Origin');
            header('Access-Control-Allow-Credentials: true');
            header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With');
            header('Access-Control-Allow-Methods: GET, POST, PATCH, PUT, DELETE, OPTIONS');
        }
    }
    if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
        http_response_code(204);
        exit;
    }
}

rr_admin_apply_cors();

function rr_admin_start_session(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }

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

function rr_admin_require_auth(): array
{
    rr_admin_start_session();
    $admin = $_SESSION['rr_admin'] ?? null;

    if (!is_array($admin) || ($admin['role'] ?? '') !== 'admin') {
        rr_admin_json(401, [
            'success' => false,
            'authenticated' => false,
            'message' => 'Unauthorized',
        ]);
    }

    $expiresAt = (int)($admin['expiresAt'] ?? 0);
    if ($expiresAt > 0 && (int)(microtime(true) * 1000) > $expiresAt) {
        $_SESSION = [];
        session_destroy();
        rr_admin_json(401, [
            'success' => false,
            'authenticated' => false,
            'message' => 'Session expired',
        ]);
    }

    return $admin;
}

function rr_admin_read_json_body(): array
{
    $raw = file_get_contents('php://input');
    if (is_string($raw) && trim($raw) !== '') {
        $decoded = json_decode($raw, true);
        if (is_array($decoded)) {
            return $decoded;
        }
    }
    return is_array($_POST) ? $_POST : [];
}

function rr_admin_storage_dir(): string
{
    $dir = dirname(__DIR__) . DIRECTORY_SEPARATOR . 'storage';
    if (!is_dir($dir)) {
        mkdir($dir, 0775, true);
    }
    return $dir;
}

function rr_admin_storage_path(string $name): string
{
    $safe = preg_replace('/[^a-zA-Z0-9_-]/', '', $name) ?: 'data';
    return rr_admin_storage_dir() . DIRECTORY_SEPARATOR . $safe . '.json';
}

function rr_admin_read_store(string $name, array $default): array
{
    $path = rr_admin_storage_path($name);
    if (!is_file($path)) {
        rr_admin_write_store($name, $default);
        return $default;
    }

    $raw = file_get_contents($path);
    if (!is_string($raw) || trim($raw) === '') {
        return $default;
    }

    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : $default;
}

function rr_admin_write_store(string $name, array $data): void
{
    $path = rr_admin_storage_path($name);
    $tmp = $path . '.tmp';
    $json = json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);
    file_put_contents($tmp, $json . PHP_EOL, LOCK_EX);
    rename($tmp, $path);
}