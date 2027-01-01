<?php
header("Content-Type: application/json; charset=utf-8");
require_once "../config/db.php";

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    http_response_code(405);
    echo json_encode(["ok" => false, "error" => "Method not allowed"]);
    exit;
}

$data  = json_decode((string)file_get_contents("php://input"), true);
if (!is_array($data)) {
    $data = [];
}

$phone = trim((string)($data["phoneNumber"] ?? $data["phone"] ?? ""));
$otp   = trim((string)($data["otp"] ?? ""));

if ($phone === "" || strlen($otp) !== 4) {
    http_response_code(400);
    echo json_encode(["ok" => false, "error" => "Phone and 4-digit OTP required"]);
    exit;
}

// Normalize PK phone formats: 03XXXXXXXXX <-> +923XXXXXXXXX
$digits = preg_replace("/\D+/", "", $phone);
if (strpos($digits, "92") === 0 && strlen($digits) === 12) {
    $localPhone = "0" . substr($digits, 2);
    $intlPhone  = "+" . $digits;
} elseif (strpos($digits, "0") === 0 && strlen($digits) === 11) {
    $localPhone = $digits;
    $intlPhone  = "+92" . substr($digits, 1);
} else {
    $localPhone = $phone;
    $intlPhone  = $phone;
}

// 1. Find existing user across phone formats
$res = $conn->prepare(
    "SELECT id, full_name, phone, is_verified, last_address, last_lat, last_lng
     FROM users
     WHERE phone IN (?, ?, ?)
     LIMIT 1"
);
$res->bind_param("sss", $phone, $localPhone, $intlPhone);
$res->execute();
$user = $res->get_result()->fetch_assoc();
$res->close();

$isNewUser = false;

// 2. Auto-create first-time user account with blank profile if OTP row doesn't exist yet
if (!$user) {
    $blankName = "";
    $ins = $conn->prepare("INSERT INTO users (full_name, phone, is_verified) VALUES (?, ?, 1)");
    $ins->bind_param("ss", $blankName, $localPhone);
    if ($ins->execute()) {
        $newId = (int)$conn->insert_id;
        $user = [
            "id"           => $newId,
            "full_name"    => "",
            "phone"        => $localPhone,
            "is_verified"  => 1,
            "last_address" => null,
            "last_lat"     => null,
            "last_lng"     => null,
        ];
        $isNewUser = true;
    } else {
        http_response_code(500);
        echo json_encode(["ok" => false, "error" => "Failed to create user session"]);
        exit;
    }
    $ins->close();
} else {
    $isNewUser = ((int)($user["is_verified"] ?? 0) === 0);
    $stmt = $conn->prepare("UPDATE users SET is_verified = 1 WHERE id = ?");
    $stmt->bind_param("i", $user["id"]);
    $stmt->execute();
    $stmt->close();
    $user["is_verified"] = 1;
}

// Check emergency contact so onboarding knows whether it's already saved
$ecStmt = $conn->prepare("SELECT contact_name, contact_phone, sms_enabled FROM emergency_contacts WHERE user_id = ? LIMIT 1");
$ecStmt->bind_param("i", $user["id"]);
$ecStmt->execute();
$emergencyContact = $ecStmt->get_result()->fetch_assoc() ?: null;
$ecStmt->close();

$nameVal = trim((string)($user["full_name"] ?? ""));
$cityVal = trim((string)($user["last_address"] ?? ""));
$nameLooksLikePhone = (bool)preg_match('/^\+?\d{7,}$/', preg_replace('/\s+/', '', $nameVal));
$profileComplete = ($nameVal !== "" && !$nameLooksLikePhone && $cityVal !== "");

$user["city"] = $user["last_address"];

echo json_encode([
    "ok" => true,
    "user" => $user,
    "emergencyContact" => $emergencyContact,
    "is_new_user" => $isNewUser,
    "profile_complete" => $profileComplete,
], JSON_UNESCAPED_UNICODE);
