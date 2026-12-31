<?php
require_once "../config/db.php";

$userId = intval($_GET["userId"] ?? 0);
if ($userId <= 0) {
    http_response_code(400);
    echo json_encode(["ok" => false, "error" => "Valid userId required"]);
    exit;
}

$uStmt = $conn->prepare("SELECT id, full_name, phone, is_verified, last_address, last_lat, last_lng FROM users WHERE id = ?");
$uStmt->bind_param("i", $userId);
$uStmt->execute();
$user = $uStmt->get_result()->fetch_assoc();

if (!$user) {
    http_response_code(404);
    echo json_encode(["ok" => false, "error" => "User not found"]);
    exit;
}

$eStmt = $conn->prepare("SELECT contact_name, contact_phone, sms_enabled FROM emergency_contacts WHERE user_id = ? LIMIT 1");
$eStmt->bind_param("i", $userId);
$eStmt->execute();
$emergencyContact = $eStmt->get_result()->fetch_assoc();

$rStmt = $conn->prepare("
    SELECT id, issue, vehicle_type, location_text, photo_path, recording_enabled, status, created_at
    FROM assistance_requests
    WHERE user_id = ?
    ORDER BY id DESC
");
$rStmt->bind_param("i", $userId);
$rStmt->execute();
$requests = $rStmt->get_result()->fetch_all(MYSQLI_ASSOC);

echo json_encode([
    "ok" => true,
    "user" => $user,
    "emergencyContact" => $emergencyContact,
    "requests" => $requests
]);