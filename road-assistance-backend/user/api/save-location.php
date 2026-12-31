<?php
require_once "../config/db.php";

$data    = json_decode(file_get_contents("php://input"), true);
$userId  = intval($data["userId"] ?? 0);
$address = trim($data["address"] ?? "");
$lat     = isset($data["lat"]) ? floatval($data["lat"]) : null;
$lng     = isset($data["lng"]) ? floatval($data["lng"]) : null;

if ($userId <= 0 || $address === "") {
    http_response_code(400);
    echo json_encode(["ok" => false, "error" => "userId and address required"]);
    exit;
}

$stmt = $conn->prepare("UPDATE users SET last_address = ?, last_lat = ?, last_lng = ? WHERE id = ?");
$stmt->bind_param("sddi", $address, $lat, $lng, $userId);
$stmt->execute();

echo json_encode(["ok" => true, "message" => "Location saved"]);