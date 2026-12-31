<?php
require_once "../config/db.php";

$data         = json_decode(file_get_contents("php://input"), true);
$userId       = intval($data["userId"] ?? 0);
$contactName  = trim($data["contactName"] ?? "");
$contactPhone = trim($data["contactPhone"] ?? "");
$smsEnabled   = isset($data["smsEnabled"]) ? intval((bool)$data["smsEnabled"]) : 1;

if ($userId <= 0 || $contactName === "" || strlen($contactPhone) < 10) {
    http_response_code(400);
    echo json_encode(["ok" => false, "error" => "userId, contactName, and valid contactPhone required"]);
    exit;
}

$check = $conn->prepare("SELECT id FROM emergency_contacts WHERE user_id = ? LIMIT 1");
$check->bind_param("i", $userId);
$check->execute();
$existing = $check->get_result()->fetch_assoc();

if ($existing) {
    $stmt = $conn->prepare("
        UPDATE emergency_contacts
        SET contact_name = ?, contact_phone = ?, sms_enabled = ?
        WHERE user_id = ?
    ");
    $stmt->bind_param("ssii", $contactName, $contactPhone, $smsEnabled, $userId);
    $stmt->execute();
} else {
    $stmt = $conn->prepare("
        INSERT INTO emergency_contacts (user_id, contact_name, contact_phone, sms_enabled)
        VALUES (?, ?, ?, ?)
    ");
    $stmt->bind_param("issi", $userId, $contactName, $contactPhone, $smsEnabled);
    $stmt->execute();
}

echo json_encode([
    "ok" => true,
    "message" => "Emergency contact saved",
    "sms_notice" => $smsEnabled ? "Emergency SMS automation enabled for dispatch" : "Emergency SMS automation disabled"
]);