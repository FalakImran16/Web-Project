<?php
header("Content-Type: application/json; charset=utf-8");
require_once "../config/db.php";

$raw  = file_get_contents("php://input");
$data = json_decode($raw, true);
if (!is_array($data)) {
    $data = [];
}

$fullName = trim($data["fullName"] ?? $data["full_name"] ?? "");
$phone    = trim($data["phoneNumber"] ?? $data["phone"] ?? "");

if ($fullName === "" || strlen($phone) < 10) {
    http_response_code(400);
    echo json_encode(["ok" => false, "error" => "Valid name and phone required"]);
    exit;
}

$otp = rand(1000, 9999);

try {
    if (!isset($conn) || !($conn instanceof mysqli)) {
        throw new RuntimeException("Database connection unavailable");
    }

    $stmt = $conn->prepare("
        INSERT INTO users (full_name, phone, is_verified)
        VALUES (?, ?, 0)
        ON DUPLICATE KEY UPDATE full_name = VALUES(full_name)
    ");
    if (!$stmt) {
        throw new RuntimeException($conn->error);
    }

    $stmt->bind_param("ss", $fullName, $phone);
    if (!$stmt->execute()) {
        throw new RuntimeException($stmt->error);
    }
    $stmt->close();

    echo json_encode([
        "ok" => true,
        "message" => "OTP generated",
        "dev_otp" => $otp
    ]);
} catch (Throwable $e) {
    http_response_code(500);
    echo json_encode(["ok" => false, "error" => "DB error: " . $e->getMessage()]);
}