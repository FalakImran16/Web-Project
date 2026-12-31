<?php
header("Content-Type: application/json");
require_once "../config/db.php";

$data  = json_decode(file_get_contents("php://input"), true);
$phone = trim($data["phoneNumber"] ?? "");
$otp   = trim($data["otp"] ?? "");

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

// 1. Existing user dhoondo (kisi bhi format mein)
$res = $conn->prepare(
    "SELECT id, full_name, phone, is_verified, last_address
     FROM users
     WHERE phone IN (?, ?, ?)
     LIMIT 1"
);
$res->bind_param("sss", $phone, $localPhone, $intlPhone);
$res->execute();
$user = $res->get_result()->fetch_assoc();

// 2. Agar dev/OTP flow mein row abhi tak nahi bani, toh create karo
if (!$user) {
    $defaultName = "Falak Imran";
    $ins = $conn->prepare(
        "INSERT INTO users (full_name, phone, is_verified) VALUES (?, ?, 1)"
    );
    $ins->bind_param("ss", $defaultName, $localPhone);
    if ($ins->execute()) {
        $newId = $conn->insert_id;
        $user = [
            "id"           => $newId,
            "full_name"    => $defaultName,
            "phone"        => $localPhone,
            "is_verified"  => 1,
            "last_address" => null
        ];
    } else {
        http_response_code(500);
        echo json_encode(["ok" => false, "error" => "Failed to create user session"]);
        exit;
    }
} else {
    $stmt = $conn->prepare("UPDATE users SET is_verified = 1 WHERE id = ?");
    $stmt->bind_param("i", $user["id"]);
    $stmt->execute();
    $user["is_verified"] = 1;
}

echo json_encode(["ok" => true, "user" => $user]);