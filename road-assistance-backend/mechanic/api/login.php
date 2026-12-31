<?php
header("Content-Type: application/json");
require_once "../config/db.php";
require_once "../config/auth.php";

$data = json_decode(file_get_contents("php://input"), true);
$cnic = preg_replace("/\D/", "", $data["cnic"] ?? "");
$password = $data["password"] ?? "";

if (strlen($cnic) !== 13 || $password === "") {
    http_response_code(400);
    echo json_encode(["ok" => false, "error" => "CNIC aur password dein"]);
    exit;
}

$stmt = $conn->prepare("
    SELECT m.id, m.full_name, m.password_hash, m.verified, m.workshop_id
    FROM mechanics m
    WHERE m.cnic = ?
    LIMIT 1
");
$stmt->bind_param("s", $cnic);
$stmt->execute();
$mechanic = $stmt->get_result()->fetch_assoc();

if (!$mechanic || !password_verify($password, $mechanic["password_hash"])) {
    http_response_code(401);
    echo json_encode(["ok" => false, "error" => "CNIC ya password galat hai"]);
    exit;
}

if ((int)$mechanic["verified"] !== 1) {
    http_response_code(403);
    echo json_encode(["ok" => false, "error" => "Account admin approval ka intezar kar raha hai"]);
    exit;
}

$workshopName = "";
$badgeStatus = "";
if (!empty($mechanic["workshop_id"])) {
    $wStmt = $conn->prepare("SELECT * FROM workshops WHERE id = ? LIMIT 1");
    $wStmt->bind_param("i", $mechanic["workshop_id"]);
    $wStmt->execute();
    $workshop = $wStmt->get_result()->fetch_assoc();

    if ($workshop) {
        $workshopName = $workshop["workshop_name"] ?? $workshop["title"] ?? $workshop["business_name"] ?? $workshop["name"] ?? "";
        $badgeStatus = strtolower(trim((string)($workshop["status"] ?? $workshop["badge_status"] ?? "")));
    }
}

if ($badgeStatus === "suspended") {
    http_response_code(403);
    echo json_encode(["ok" => false, "error" => "Is workshop ka access suspend hai"]);
    exit;
}

session_regenerate_id(true);
$_SESSION["mechanic_id"] = (int)$mechanic["id"];
$_SESSION["workshop_id"] = (int)$mechanic["workshop_id"];
$_SESSION["role"] = "mechanic";

echo json_encode([
    "ok" => true,
    "mechanic" => [
        "id" => (int)$mechanic["id"],
        "name" => $mechanic["full_name"],
        "workshopName" => $workshopName
    ]
]);