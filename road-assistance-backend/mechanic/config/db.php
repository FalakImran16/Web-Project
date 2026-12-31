<?php
$conn = new mysqli("localhost", "root", "", "roadrelief_db");

if ($conn->connect_error) {
    header("Content-Type: application/json");
    http_response_code(500);
    echo json_encode(["ok" => false, "error" => "Database connection failed"]);
    exit;
}

$conn->set_charset("utf8mb4");