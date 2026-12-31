<?php
declare(strict_types=1);

function rr_admin_db(): mysqli {
    static $conn = null;
    if ($conn instanceof mysqli) {
        return $conn;
    }

    $host = getenv('DB_HOST') ?: 'localhost';
    $port = (int)(getenv('DB_PORT') ?: 3306);
    $user = getenv('DB_USER') ?: 'root';
    $pass = getenv('DB_PASS') !== false ? getenv('DB_PASS') : '';
    $db   = getenv('DB_NAME') ?: 'roadrelief_db';
    $useSsl = in_array(strtolower((string)(getenv('DB_SSL') ?: '')), ['1', 'true', 'yes'], true);
    $caPath = getenv('DB_SSL_CA') ?: '/etc/ssl/certs/ca-certificates.crt';

    mysqli_report(MYSQLI_REPORT_OFF);
    $conn = mysqli_init();
    if ($useSsl) {
        if (is_file($caPath)) {
            $conn->options(MYSQLI_OPT_SSL_VERIFY_SERVER_CERT, true);
            $conn->ssl_set(null, null, $caPath, null, null);
        } else {
            $conn->ssl_set(null, null, null, null, null);
        }
        $connected = @$conn->real_connect($host, $user, $pass, $db, $port, null, MYSQLI_CLIENT_SSL);
    } else {
        $connected = @$conn->real_connect($host, $user, $pass, $db, $port);
    }

    if (!$connected || $conn->connect_error) {
        error_log('Admin DB connect error (' . mysqli_connect_errno() . '): ' . mysqli_connect_error());
        http_response_code(500);
        header('Content-Type: application/json');
        echo json_encode(['success' => false, 'message' => 'Database connection failed']);
        exit;
    }
    $conn->set_charset('utf8mb4');
    return $conn;
}
