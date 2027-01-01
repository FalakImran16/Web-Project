<?php
header("Content-Type: application/json; charset=utf-8");
require_once "../config/db.php";

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    http_response_code(405);
    echo json_encode(["ok" => false, "error" => "Method not allowed"]);
    exit;
}

$data = json_decode((string)file_get_contents("php://input"), true);
if (!is_array($data)) {
    $data = [];
}

$userId               = intval($data["userId"] ?? $data["user_id"] ?? 0);
$fullName             = trim((string)($data["fullName"] ?? $data["full_name"] ?? ""));
$city                 = trim((string)($data["city"] ?? $data["address"] ?? ""));
$emergencyContactName = trim((string)($data["emergencyContactName"] ?? $data["contactName"] ?? ""));
$emergencyContactPhone = trim((string)($data["emergencyContactPhone"] ?? $data["contactPhone"] ?? ""));
$smsEnabled           = isset($data["smsEnabled"]) ? intval((bool)$data["smsEnabled"]) : 1;

if ($userId <= 0) {
    http_response_code(400);
    echo json_encode(["ok" => false, "error" => "Valid userId required"]);
    exit;
}

if ($fullName === "" || mb_strlen($fullName) < 2) {
    http_response_code(400);
    echo json_encode(["ok" => false, "error" => "Please enter your full name"]);
    exit;
}

if ($city === "") {
    http_response_code(400);
    echo json_encode(["ok" => false, "error" => "Please enter your city or area"]);
    exit;
}

// Validate optional emergency contact only if user filled either field
$saveEmergency = false;
if ($emergencyContactName !== "" || $emergencyContactPhone !== "") {
    $ecDigits = preg_replace("/\D+/", "", $emergencyContactPhone);
    if ($emergencyContactName === "" || strlen($ecDigits) < 10) {
        http_response_code(400);
        echo json_encode(["ok" => false, "error" => "Enter both emergency contact name and a valid phone number (or leave both blank)."]);
        exit;
    }
    $saveEmergency = true;
}

$uStmt = $conn->prepare("UPDATE users SET full_name = ?, last_address = ?, is_verified = 1 WHERE id = ?");
$uStmt->bind_param("ssi", $fullName, $city, $userId);
if (!$uStmt->execute()) {
    http_response_code(500);
    echo json_encode(["ok" => false, "error" => "Failed to update profile"]);
    exit;
}
$uStmt->close();

$emergencyContact = null;
if ($saveEmergency) {
    $chk = $conn->prepare("SELECT id FROM emergency_contacts WHERE user_id = ? LIMIT 1");
    $chk->bind_param("i", $userId);
    $chk->execute();
    $existing = $chk->get_result()->fetch_assoc();
    $chk->close();

    if ($existing) {
        $eStmt = $conn->prepare("UPDATE emergency_contacts SET contact_name = ?, contact_phone = ?, sms_enabled = ? WHERE user_id = ?");
        $eStmt->bind_param("ssii", $emergencyContactName, $emergencyContactPhone, $smsEnabled, $userId);
        $eStmt->execute();
        $eStmt->close();
    } else {
        $eStmt = $conn->prepare("INSERT INTO emergency_contacts (user_id, contact_name, contact_phone, sms_enabled) VALUES (?, ?, ?, ?)");
        $eStmt->bind_param("issi", $userId, $emergencyContactName, $emergencyContactPhone, $smsEnabled);
        $eStmt->execute();
        $eStmt->close();
    }
    $emergencyContact = [
        "contact_name" => $emergencyContactName,
        "contact_phone" => $emergencyContactPhone,
        "sms_enabled" => $smsEnabled,
    ];
} else {
    $ecRes = $conn->prepare("SELECT contact_name, contact_phone, sms_enabled FROM emergency_contacts WHERE user_id = ? LIMIT 1");
    $ecRes->bind_param("i", $userId);
    $ecRes->execute();
    $emergencyContact = $ecRes->get_result()->fetch_assoc() ?: null;
    $ecRes->close();
}

$fetch = $conn->prepare("SELECT id, full_name, phone, is_verified, last_address, last_lat, last_lng FROM users WHERE id = ? LIMIT 1");
$fetch->bind_param("i", $userId);
$fetch->execute();
$user = $fetch->get_result()->fetch_assoc();
$fetch->close();

if (!$user) {
    http_response_code(404);
    echo json_encode(["ok" => false, "error" => "User not found"]);
    exit;
}

$user["city"] = $user["last_address"];

echo json_encode([
    "ok" => true,
    "message" => "Profile completed",
    "profile_complete" => true,
    "user" => $user,
    "emergencyContact" => $emergencyContact,
], JSON_UNESCAPED_UNICODE);
