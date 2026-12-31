<?php
header("Content-Type: application/json");
require_once "../config/db.php";
require_once "../config/auth.php";
requireMechanic();

$mechanicId = (int)$_SESSION["mechanic_id"];

$stmt = $conn->prepare("
    SELECT m.id, m.full_name, m.phone, w.workshop_name AS workshop_name
    FROM mechanics m
    LEFT JOIN workshops w ON w.id = m.workshop_id
    WHERE m.id = ?
    LIMIT 1
");
$stmt->bind_param("i", $mechanicId);
$stmt->execute();
$mechanic = $stmt->get_result()->fetch_assoc();

if (!$mechanic) {
    http_response_code(404);
    echo json_encode(["ok" => false, "message" => "Mechanic profile not found"]);
    exit;
}

echo json_encode(["ok" => true, "mechanic" => $mechanic]);