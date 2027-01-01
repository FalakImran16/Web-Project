<?php
header("Content-Type: application/json; charset=utf-8");
require_once "../config/db.php";

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    http_response_code(405);
    echo json_encode(["ok" => false, "error" => "Method not allowed"]);
    exit;
}

$raw  = file_get_contents("php://input");
$data = json_decode((string)$raw, true);
if (!is_array($data)) {
    $data = [];
}

$fullName = trim((string)($data["fullName"] ?? $data["full_name"] ?? ""));
$phone    = trim((string)($data["phoneNumber"] ?? $data["phone"] ?? ""));
$phoneDigits = preg_replace("/\D+/", "", $phone);

if (strlen($phoneDigits) < 10) {
    http_response_code(400);
    echo json_encode(["ok" => false, "error" => "Valid phone number required"]);
    exit;
}

$otp = rand(1000, 9999);

try {
    if (!isset($conn) || !($conn instanceof mysqli)) {
        throw new RuntimeException("Database connection unavailable");
    }

    // Check if phone already exists so returning users aren't blocked or overwritten with blank names
    $check = $conn->prepare("SELECT id, full_name FROM users WHERE phone = ? LIMIT 1");
    $check->bind_param("s", $phone);
    $check->execute();
    $existing = $check->get_result()->fetch_assoc();
    $check->close();

    $isNewUser = !$existing;

    if ($existing) {
        if ($fullName !== "") {
            $upd = $conn->prepare("UPDATE users SET full_name = ? WHERE id = ?");
            $upd->bind_param("si", $fullName, $existing["id"]);
            $upd->execute();
            $upd->close();
        }
    } else {
        $stmt = $conn->prepare("INSERT INTO users (full_name, phone, is_verified) VALUES (?, ?, 0)");
        if (!$stmt) {
            throw new RuntimeException($conn->error);
        }
        $stmt->bind_param("ss", $fullName, $phone);
        if (!$stmt->execute()) {
            throw new RuntimeException($stmt->error);
        }
        $stmt->close();
    }

    echo json_encode([
        "ok" => true,
        "message" => $isNewUser ? "Account created. OTP generated." : "OTP generated",
        "is_new_user" => $isNewUser,
        "dev_otp" => $otp
    ]);
} catch (Throwable $e) {
    error_log("request-otp error: " . $e->getMessage());
    http_response_code(500);
    echo json_encode(["ok" => false, "error" => "Database error while generating OTP"]);
}
